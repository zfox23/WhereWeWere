/**
 * Notes plugin — planning the import of a LinkedIn data export (pure; the
 * routes in linkedinImportRoutes.ts feed it the archive's files).
 *
 * What becomes a note (one note per item, all timestamps UTC as LinkedIn
 * writes them):
 *   Shares.csv                      your posts ("Shared on LinkedIn"); reposts
 *                                   with no text of your own are skipped
 *   Articles/*.html                 your articles (their own titles; drafts too)
 *   Recommendations_Received.csv    "Recommendation Received"
 *   Recommendations_Given.csv       "Recommendation Given"
 * Each note keeps a `source_ref` (the post / article URL, or a content hash)
 * so importing a later export skips what is already there.
 */

import { createHash } from 'crypto';
import { parse } from 'csv-parse/sync';
import { localDateInZone } from 'wwp-shared';
import { timezoneAt, type TimezoneAnchor } from '../../../server/src/services/timezoneAnchors';
import { findElement, hasClass, parseHtml, renderBlocks, safeUrl, textContent, type HtmlElement } from '../../../server/src/services/htmlToMarkdown';
import { MAX_BODY_LENGTH, MAX_TITLE_LENGTH } from '../manifest';
import { firstLine, normalizeBody } from './notesRepo';

export type LinkedInKind = 'share' | 'article' | 'recommendation_received' | 'recommendation_given';

export const KIND_TITLES: Record<Exclude<LinkedInKind, 'article'>, string> = {
  share: 'Shared on LinkedIn',
  recommendation_received: 'Recommendation Received',
  recommendation_given: 'Recommendation Given',
};

/** Files a LinkedIn export always has some of: how an upload is recognized. */
export const LINKEDIN_MARKER_FILES = [
  'Profile.csv', 'Connections.csv', 'Shares.csv', 'Registration.csv', 'Positions.csv', 'Invitations.csv', 'Reactions.csv',
];

/** The raw files the plan is made from. */
export interface LinkedInExportFiles {
  shares: string | null;
  recommendationsReceived: string | null;
  recommendationsGiven: string | null;
  /** `path` is the archive path (e.g. `Articles/Articles/my-post.html`). */
  articles: { path: string; html: string }[];
}

export type LinkedInDuplicate = 'imported' | 'batch';

export interface PlannedLinkedInNote {
  index: number;
  kind: LinkedInKind;
  /** Which file of the export it came from (shown in the preview, kept as source_filename). */
  source_file: string;
  title: string;
  body: string;
  excerpt: string;
  checked_in_at: string;
  timezone: string;
  local_date: string;
  tz_source: 'history' | 'fallback';
  source_ref: string;
  duplicate: LinkedInDuplicate | null;
  /** An article that was never published. */
  draft: boolean;
  selected_default: boolean;
  error: string | null;
}

export interface LinkedInPlan {
  rows: PlannedLinkedInNote[];
  /** Shares without text of your own (reposts), left out. */
  skipped_reposts: number;
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function utc(y: number, mo: number, d: number, h = 0, mi = 0, s = 0): number | null {
  const ms = Date.UTC(y, mo - 1, d, h, mi, s);
  const t = new Date(ms);
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d || h > 23 || mi > 59 || s > 59) return null;
  return ms;
}

function hour12(h: number, ampm: string): number {
  const pm = ampm.toUpperCase() === 'PM';
  return (h % 12) + (pm ? 12 : 0);
}

/**
 * A LinkedIn export timestamp as epoch ms (UTC), or null. The export mixes
 * formats from file to file:
 *   2026-11-10 00:14:02 · 2026/09/18 05:12:42 UTC · 2018-08-06 23:54 UTC
 *   8/25/26, 12:57 PM · 07/20/2022 · Tue Oct 20 13:15:05 GMT 2026 · May 6, 2025 at 2:24 PM (GMT)
 */
export function parseLinkedInDate(raw: string | null | undefined): number | null {
  const s = (raw ?? '').trim();
  if (!s) return null;
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?\s*(?:UTC|GMT|Z)?$/i.exec(s);
  if (m) return utc(+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AP]M)?)?\s*(?:UTC|GMT)?$/i.exec(s);
  if (m) {
    const year = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    let h = +(m[4] ?? 0);
    if (m[7]) h = hour12(h, m[7]);
    return utc(year, +m[1], +m[2], h, +(m[5] ?? 0), +(m[6] ?? 0));
  }
  m = /^[a-z]{3}\s+([a-z]{3})\s+(\d{1,2})\s+(\d{1,2}):(\d{2}):(\d{2})\s+(?:UTC|GMT)\s+(\d{4})$/i.exec(s);
  if (m) {
    const mo = MONTHS.indexOf(m[1].toLowerCase()) + 1;
    return mo ? utc(+m[6], mo, +m[2], +m[3], +m[4], +m[5]) : null;
  }
  m = /^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})(?:,?\s+(?:at\s+)?(\d{1,2}):(\d{2})\s*([AP]M)?)?\s*(?:\(?(?:UTC|GMT)\)?)?$/i.exec(s);
  if (m) {
    const mo = MONTHS.indexOf(m[1].toLowerCase()) + 1;
    let h = +(m[4] ?? 0);
    if (m[6]) h = hour12(h, m[6]);
    return mo ? utc(+m[3], mo, +m[2], h, +(m[5] ?? 0)) : null;
  }
  return null;
}

/** `12-08-2026` in an export's file name (LinkedIn writes MM-DD-YYYY) as `2026-12-08`. */
export function exportDateFromFilename(filename: string): string | null {
  const m = /(\d{2})-(\d{2})-(\d{4})/.exec(filename);
  if (!m) return null;
  const ms = utc(+m[3], +m[1], +m[2]);
  return ms == null ? null : `${m[3]}-${m[1]}-${m[2]}`;
}

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

/**
 * Undo LinkedIn's quoting of multi-paragraph text and make it Markdown.
 *
 * The export writes each line of a post wrapped in its own quotes, so after
 * CSV unescaping a post reads `First para "\n""\n"Second para` (the outer quote
 * of the first and last line is the CSV field's). When every line follows that
 * pattern the wrapping quotes are removed. Single line breaks become hard
 * breaks (the app renders plain CommonMark, which would join them).
 */
export function cleanLinkedInText(raw: string): string {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  if (lines.length > 1) {
    const last = lines.length - 1;
    const wrapped = lines[0].endsWith('"') && lines[last].startsWith('"')
      && lines.slice(1, last).every((l) => l.length >= 2 && l.startsWith('"') && l.endsWith('"'));
    if (wrapped) {
      lines[0] = lines[0].slice(0, -1);
      for (let i = 1; i < last; i++) lines[i] = lines[i].slice(1, -1);
      lines[last] = lines[last].slice(1);
    }
  }
  let out = '';
  let blank = false;
  for (const line of lines.map((l) => l.replace(/\s+$/, ''))) {
    if (!line.trim()) {
      blank = out !== '';
      continue;
    }
    out += out === '' ? line : `${blank ? '\n\n' : '  \n'}${line}`;
    blank = false;
  }
  return out.trim();
}

/** `<url>` autolink, or null for an empty / non-web value. */
function autolink(raw: string | undefined): string | null {
  const url = safeUrl(raw);
  return url ? `<${url}>` : null;
}

function md5(text: string): string {
  return createHash('md5').update(text, 'utf8').digest('hex');
}

function parseCsv(text: string): Record<string, string>[] {
  return parse(text, {
    columns: (header: string[]) => header.map((h) => h.trim()),
    skip_empty_lines: true,
    relax_column_count: true,
    relax_quotes: true,
    bom: true,
  }) as Record<string, string>[];
}

/** A row-shaped item before zones and duplicates are decided. */
interface Item {
  kind: LinkedInKind;
  source_file: string;
  title: string;
  body: string;
  at: number | null;
  source_ref: string;
  draft: boolean;
}

// ---------------------------------------------------------------------------
// Shares
// ---------------------------------------------------------------------------

export function shareItems(csv: string): { items: Item[]; skipped: number } {
  const items: Item[] = [];
  let skipped = 0;
  for (const row of parseCsv(csv)) {
    const text = cleanLinkedInText(row.ShareCommentary ?? '');
    if (!text) {
      skipped += 1;
      continue;
    }
    const post = safeUrl(row.ShareLink);
    const links = [
      post ? `- [Original post on LinkedIn](${post})` : null,
      autolink(row.SharedUrl) ? `- Shared link: ${autolink(row.SharedUrl)}` : null,
      autolink(row.MediaUrl) ? `- Shared media: ${autolink(row.MediaUrl)}` : null,
    ].filter(Boolean);
    const at = parseLinkedInDate(row.Date);
    items.push({
      kind: 'share',
      source_file: 'Shares.csv',
      title: KIND_TITLES.share,
      body: links.length ? `${text}\n\n---\n\n${links.join('\n')}` : text,
      at,
      source_ref: post ? `linkedin:share:${row.ShareLink.trim()}` : `linkedin:share:${row.Date ?? ''}|${md5(text)}`,
      draft: false,
    });
  }
  return { items, skipped };
}

// ---------------------------------------------------------------------------
// Recommendations
// ---------------------------------------------------------------------------

export function recommendationItems(csv: string, kind: 'recommendation_received' | 'recommendation_given'): Item[] {
  const file = kind === 'recommendation_received' ? 'Recommendations_Received.csv' : 'Recommendations_Given.csv';
  const items: Item[] = [];
  for (const row of parseCsv(csv)) {
    const text = cleanLinkedInText(row.Text ?? '');
    if (!text) continue; // a recommendation without text says nothing worth keeping
    const name = [row['First Name'], row['Last Name']].map((s) => (s ?? '').trim()).filter(Boolean).join(' ');
    const role = [row['Job Title'], row.Company].map((s) => (s ?? '').trim()).filter(Boolean).join(' at ');
    // In Received the named person wrote it; in Given they're who it's about.
    const label = kind === 'recommendation_received' ? 'From' : 'For';
    const who = name ? `**${label}:** ${name}${role ? ` — ${role}` : ''}` : null;
    items.push({
      kind,
      source_file: file,
      title: KIND_TITLES[kind],
      body: who ? `${who}\n\n${text}` : text,
      at: parseLinkedInDate(row['Creation Date']),
      source_ref: `linkedin:${kind}:${md5(`${name}\n${text}`)}`,
      draft: false,
    });
  }
  return items;
}

// ---------------------------------------------------------------------------
// Articles
// ---------------------------------------------------------------------------

function removeChild(parent: HtmlElement, target: HtmlElement): boolean {
  const i = parent.children.indexOf(target);
  if (i >= 0) {
    parent.children.splice(i, 1);
    return true;
  }
  return parent.children.some((c) => c.kind === 'el' && removeChild(c, target));
}

/**
 * One exported article: `<h1><a href=URL>Title</a></h1>`, `p.created`,
 * `p.published` ("---" for a draft), an optional cover `<img>` before the
 * title (kept as the note's first image), and the content.
 */
export function articleItem(path: string, html: string): Item {
  const filename = path.split('/').pop() ?? path;
  const bodyHtml = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html;
  const root = parseHtml(bodyHtml);

  const h1 = findElement(root, (el) => el.tag === 'h1');
  const docTitle = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  const title = (h1 ? textContent(h1) : docTitle ?? '').replace(/\s+/g, ' ').trim()
    || filename.replace(/\.html?$/i, '');
  const link = h1 ? safeUrl(findElement(h1, (el) => el.tag === 'a')?.attrs.href) : null;

  const created = findElement(root, (el) => hasClass(el, 'created'));
  const published = findElement(root, (el) => hasClass(el, 'published'));
  const createdAt = parseLinkedInDate(created ? textContent(created).replace(/^\s*Created on\s*/i, '') : null);
  const publishedAt = parseLinkedInDate(published ? textContent(published).replace(/^\s*Published on\s*/i, '') : null);

  // What's left is the content, led by the cover image when the article has one.
  for (const el of [h1, created, published]) if (el) removeChild(root, el);

  const blocks = renderBlocks(root.children);
  const footer = [
    link ? `- [Original article on LinkedIn](${link})` : null,
    publishedAt == null ? '- Unpublished draft' : null,
  ].filter(Boolean);
  const content = blocks.join('\n\n');
  // A rule separates the article from its links; an empty draft is just the links.
  const links = footer.join('\n');
  const body = content ? (links ? `${content}\n\n---\n\n${links}` : content) : links;

  return {
    kind: 'article',
    source_file: path.includes('Articles/') ? path.slice(path.indexOf('Articles/')) : filename,
    title: title.slice(0, MAX_TITLE_LENGTH),
    body,
    at: publishedAt ?? createdAt,
    source_ref: link ? `linkedin:article:${link}` : `linkedin:article-file:${filename}`,
    draft: publishedAt == null,
  };
}

// ---------------------------------------------------------------------------
// The plan
// ---------------------------------------------------------------------------

export interface PlanLinkedInInput {
  files: LinkedInExportFiles;
  anchors: TimezoneAnchor[];
  fallbackTimezone: string;
  /** source_ref of every note already stored for this user. */
  existingRefs: Set<string>;
}

/**
 * Every item the export offers as a note, in a stable order (shares, articles
 * by path, recommendations received, then given) so the preview's indexes
 * still point at the same items when the import re-reads the file.
 */
export function planLinkedInImport({ files, anchors, fallbackTimezone, existingRefs }: PlanLinkedInInput): LinkedInPlan {
  const items: Item[] = [];
  let skippedReposts = 0;
  if (files.shares) {
    const shares = shareItems(files.shares);
    items.push(...shares.items);
    skippedReposts = shares.skipped;
  }
  for (const a of [...files.articles].sort((x, y) => x.path.localeCompare(y.path))) items.push(articleItem(a.path, a.html));
  if (files.recommendationsReceived) items.push(...recommendationItems(files.recommendationsReceived, 'recommendation_received'));
  if (files.recommendationsGiven) items.push(...recommendationItems(files.recommendationsGiven, 'recommendation_given'));

  const seen = new Set<string>();
  const rows = items.map((item, index): PlannedLinkedInNote => {
    const body = normalizeBody(item.body);
    let error: string | null = null;
    if (item.at == null) error = 'No valid date';
    else if (body.length > MAX_BODY_LENGTH) error = `Too long to import (max ${MAX_BODY_LENGTH} characters)`;
    const instant = item.at ?? Date.now();
    const timezone = timezoneAt(anchors, instant, fallbackTimezone);
    let duplicate: LinkedInDuplicate | null = null;
    if (existingRefs.has(item.source_ref)) duplicate = 'imported';
    else if (seen.has(item.source_ref)) duplicate = 'batch';
    seen.add(item.source_ref);
    return {
      index,
      kind: item.kind,
      source_file: item.source_file,
      title: item.title,
      body,
      excerpt: firstLine(item.kind === 'article' ? body.replace(/^!\[[^\]]*\]\([^)]*\)\s*/, '') : body),
      checked_in_at: new Date(instant).toISOString(),
      timezone,
      local_date: localDateInZone(instant, timezone),
      tz_source: anchors.length > 0 && anchors[0].at <= instant ? 'history' : 'fallback',
      source_ref: item.source_ref,
      duplicate,
      draft: item.draft,
      selected_default: error == null && duplicate == null,
      error,
    };
  });
  return { rows, skipped_reposts: skippedReposts };
}

// ---------------------------------------------------------------------------
// The note that keeps the export itself
// ---------------------------------------------------------------------------

const KIND_COUNT_LABEL: Record<LinkedInKind, [string, string]> = {
  share: ['post', 'posts'],
  article: ['article', 'articles'],
  recommendation_received: ['recommendation received', 'recommendations received'],
  recommendation_given: ['recommendation given', 'recommendations given'],
};

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(Math.round(bytes / 1024), 1)} KB`;
}

function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

export interface ArchiveNoteInput {
  filename: string;
  bytes: number;
  fileCount: number;
  exportDate: string | null;
  imported: Record<LinkedInKind, number>;
  skippedReposts: number;
  /** Items offered but not imported (unticked, already imported, or unreadable). */
  leftOut: number;
}

/** The body of the note the original export is attached to: what it is and what came of it. */
export function archiveNoteBody(o: ArchiveNoteInput): string {
  const name = o.filename.replace(/`/g, "'");
  const facts = [formatBytes(o.bytes), plural(o.fileCount, 'file', 'files'), o.exportDate ? `exported ${o.exportDate}` : null]
    .filter(Boolean)
    .join(', ');
  const parts = [`The original LinkedIn data export, kept as a backup: \`${name}\` (${facts}).`];
  const lines = (Object.keys(KIND_COUNT_LABEL) as LinkedInKind[])
    .filter((k) => o.imported[k] > 0)
    .map((k) => `- ${plural(o.imported[k], ...KIND_COUNT_LABEL[k])}`);
  parts.push(lines.length ? `Imported from it as notes:\n\n${lines.join('\n')}` : 'Nothing from it was imported as notes.');
  const notImported = [
    o.skippedReposts > 0 ? plural(o.skippedReposts, 'repost with no text of its own', 'reposts with no text of their own') : null,
    o.leftOut > 0 ? `${plural(o.leftOut, 'item', 'items')} left unticked or already imported` : null,
  ].filter(Boolean);
  if (notImported.length) parts.push(`Not imported: ${notImported.join('; ')}.`);
  parts.push('Everything else in the export (connections, messages, reactions, profile, ...) is only in the attached file.');
  return parts.join('\n\n');
}
