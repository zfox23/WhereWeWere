/**
 * Google Activity — reading Takeout's "My Activity" files (pure).
 *
 * Takeout writes each product's activity as My Activity/<Product>/MyActivity.html
 * (or .json, when JSON was picked at export time). An HTML entry looks like:
 *
 *   <div class="outer-cell ...">
 *     <div class="header-cell ..."><p class="mdl-typography--title">Flights<br></p></div>
 *     <div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">
 *       Searched for <a href="https://www.google.com/travel/flights?tfs=...">flights from
 *       Kalamazoo to DEN on Mar 3, 2027 returning Mar 9, 2027</a><br>Mar 2, 2026, 11:17:26 AM EST<br></div>
 *     ... <b>Products:</b><br>&emsp;Flights<br> ...
 *
 * The HTML's times are wall-clock times in the account's zone, labelled with
 * one abbreviation whatever the season ("EST" in July): they are read as
 * wall time in an IANA zone (America/New_York for EST/EDT), DST-aware. The
 * JSON's times are UTC instants.
 */

import { isValidTimeZone, wallTimeToUtcMs } from 'wwp-shared';

export interface RawActivityEntry {
  /** The product heading, e.g. "Flights". */
  header: string;
  /** The entry's text, e.g. "Searched for flights from SFO to LIS on Jun 10, 2020". */
  title: string;
  /** The entry's first link (a Google Flights search), when it has one. */
  url: string | null;
  /** HTML: the time as written ("Mar 2, 2026, 11:17:26 AM EST"); JSON: an ISO instant. */
  time: string;
  /** Products listed under the entry ("Flights"). */
  products: string[];
  /** Notes under the entry ("From Google Ads"), when it has any. */
  details?: string[];
  /** The rough area Google recorded: a Maps link and where it got it ("From your device"). */
  location?: { url: string; source: string | null };
}

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', emsp: ' ', ensp: ' ', thinsp: ' ',
  ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', middot: '·',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : whole;
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? whole;
  });
}

/** Tags out, entities decoded, whitespace (incl. narrow no-break spaces) collapsed. */
export function htmlText(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, ' '))
    .replace(/[\s\u00a0\u2000-\u200b\u202f\u205f\u3000]+/g, ' ')
    .trim();
}

// ---------------------------------------------------------------------------
// HTML
// ---------------------------------------------------------------------------

const CONTENT_CELL = /<div class="content-cell mdl-cell mdl-cell--6-col mdl-typography--body-1">([\s\S]*?)<\/div>/;
const HEADER = /<p class="mdl-typography--title">([\s\S]*?)<\/p>/;
const CAPTION = /<div class="content-cell mdl-cell mdl-cell--12-col mdl-typography--caption">([\s\S]*?)<\/div>/;

/** Every entry in a My Activity .html file, in file order (newest first). */
export function parseActivityHtml(html: string): RawActivityEntry[] {
  const out: RawActivityEntry[] = [];
  const blocks = html.split(HTML_ENTRY_START).slice(1);
  for (const block of blocks) {
    const entry = entryFromHtml(block);
    if (entry) out.push(entry);
  }
  return out;
}

/** What each entry's markup begins with. */
export const HTML_ENTRY_START = '<div class="outer-cell';

/** The lines under a caption heading ("Products", "Details", "Locations"), as HTML. */
function captionLines(caption: string, heading: string): string[] {
  const m = new RegExp(`<b>${heading}:</b>([\\s\\S]*?)(?:<b>|$)`, 'i').exec(caption);
  return m ? m[1].split(/<br\s*\/?>/i).filter((line) => htmlText(line) !== '') : [];
}

/** One entry's markup (what follows HTML_ENTRY_START); null when it holds no entry. */
export function entryFromHtml(block: string): RawActivityEntry | null {
  const content = CONTENT_CELL.exec(block);
  if (!content) return null;
  const parts = content[1]
    .split(/<br\s*\/?>/i)
    .filter((p) => htmlText(p) !== '');
  if (parts.length < 2) return null;
  const titleHtml = parts.slice(0, -1).join(' ');
  const href = /<a\s[^>]*href="([^"]*)"/i.exec(titleHtml);
  const header = HEADER.exec(block);
  const caption = CAPTION.exec(block)?.[1] ?? '';
  const entry: RawActivityEntry = {
    header: header ? htmlText(header[1]) : '',
    title: htmlText(titleHtml),
    url: href ? decodeEntities(href[1]) : null,
    time: htmlText(parts[parts.length - 1]),
    products: captionLines(caption, 'Products').map(htmlText),
  };
  const details = captionLines(caption, 'Details').map(htmlText);
  if (details.length) entry.details = details;
  for (const line of captionLines(caption, 'Locations')) {
    const link = /<a\s[^>]*href="([^"]*\bcenter=[^"]*)"/i.exec(line);
    if (!link) continue;
    const source = /\b(From your .*|Based on .*)$/i.exec(htmlText(line));
    entry.location = { url: decodeEntities(link[1]), source: source ? source[1] : null };
    break;
  }
  return entry;
}

// ---------------------------------------------------------------------------
// JSON
// ---------------------------------------------------------------------------

/** Every entry in a My Activity .json file. Throws on JSON that isn't an activity list. */
export function parseActivityJson(text: string): RawActivityEntry[] {
  const data = JSON.parse(text.replace(/^\uFEFF/, ''));
  if (!Array.isArray(data)) throw new Error('not a list');
  const out: RawActivityEntry[] = [];
  for (const item of data) {
    const entry = entryFromJson(item);
    if (entry) out.push(entry);
  }
  return out;
}

/** One item of a My Activity .json file; null when it has no title or time. */
export function entryFromJson(value: unknown): RawActivityEntry | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;
  const title = typeof item.title === 'string' ? item.title.replace(/\s+/g, ' ').trim() : '';
  const time = typeof item.time === 'string' ? item.time : '';
  if (!title || !time) return null;
  const entry: RawActivityEntry = {
    header: typeof item.header === 'string' ? item.header : '',
    title,
    url: typeof item.titleUrl === 'string' ? item.titleUrl : null,
    time,
    products: Array.isArray(item.products) ? item.products.filter((p: unknown): p is string => typeof p === 'string') : [],
  };
  if (Array.isArray(item.details)) {
    const details = item.details.map((d) => d?.name).filter((n): n is string => typeof n === 'string');
    if (details.length) entry.details = details;
  }
  if (Array.isArray(item.locationInfos)) {
    const info = item.locationInfos.find((l) => typeof l?.url === 'string' && /\bcenter=/.test(l.url));
    if (info) entry.location = { url: info.url, source: typeof info.source === 'string' ? info.source : null };
  }
  return entry;
}

// ---------------------------------------------------------------------------
// Times
// ---------------------------------------------------------------------------

/** Zone abbreviations Takeout writes, and the IANA zone whose wall time they label. */
const ZONE_LABELS: Record<string, string> = {
  EST: 'America/New_York', EDT: 'America/New_York',
  CST: 'America/Chicago', CDT: 'America/Chicago',
  MST: 'America/Denver', MDT: 'America/Denver',
  PST: 'America/Los_Angeles', PDT: 'America/Los_Angeles',
  AKST: 'America/Anchorage', AKDT: 'America/Anchorage',
  HST: 'Pacific/Honolulu',
  GMT: 'UTC', UTC: 'UTC', BST: 'Europe/London',
  CET: 'Europe/Paris', CEST: 'Europe/Paris',
  EET: 'Europe/Athens', EEST: 'Europe/Athens',
  IST: 'Asia/Kolkata', JST: 'Asia/Tokyo', KST: 'Asia/Seoul',
  AEST: 'Australia/Sydney', AEDT: 'Australia/Sydney',
};

/** The IANA zone a Takeout time label stands for (null when unknown). */
export function zoneForLabel(label: string | null): string | null {
  if (!label) return null;
  const upper = label.toUpperCase();
  if (ZONE_LABELS[upper]) return ZONE_LABELS[upper];
  if (isValidTimeZone(label) && label.includes('/')) return label;
  return null;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function monthIndex(name: string): number {
  return MONTHS.indexOf(name.slice(0, 3).toLowerCase());
}

function validDate(y: number, mo: number, d: number): boolean {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990 || y > 2200) return false;
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

/** The zone label at the end of an HTML time ("EST"), or null. */
export function timeLabel(text: string): string | null {
  const m = /\s([A-Z]{2,5}|UTC[+-]\d{1,2}(?::?\d{2})?|GMT[+-]\d{1,2}(?::?\d{2})?)$/.exec(text.trim());
  return m ? m[1] : null;
}

/**
 * The UTC instant (ms) of a Takeout time, or null when it can't be read.
 *   "Mar 2, 2026, 11:17:26 AM EST"   US English (narrow no-break space before AM is fine)
 *   "30 Nov 2026, 11:17:26 EST"       day-first English, 24-hour
 *   "2020-02-16T05:15:16.123Z"        JSON (ISO, an instant)
 * Wall times are read in `zone` (the label's own offset when it's "UTC+2" style).
 */
export function parseActivityTime(text: string, zone: string): number | null {
  const s = text.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const ms = Date.parse(s);
    return Number.isFinite(ms) ? ms : null;
  }
  let y: number, mo: number, d: number, h: number, mi: number, sec: number;
  let rest: string;
  let m = /^([A-Za-z]{3,9})\.? (\d{1,2}), (\d{4}),? (\d{1,2}):(\d{2})(?::(\d{2}))? ?([AaPp]\.?[Mm]\.?)?(.*)$/.exec(s);
  if (m) {
    mo = monthIndex(m[1]) + 1;
    d = Number(m[2]);
    y = Number(m[3]);
    h = Number(m[4]);
    mi = Number(m[5]);
    sec = Number(m[6] ?? 0);
    const ampm = m[7]?.replace(/\./g, '').toLowerCase();
    if (ampm) {
      if (h < 1 || h > 12) return null;
      h = (h % 12) + (ampm === 'pm' ? 12 : 0);
    }
    rest = m[8];
  } else {
    m = /^(\d{1,2}) ([A-Za-z]{3,9})\.? (\d{4}),? (\d{1,2}):(\d{2})(?::(\d{2}))?(.*)$/.exec(s);
    if (!m) return null;
    d = Number(m[1]);
    mo = monthIndex(m[2]) + 1;
    y = Number(m[3]);
    h = Number(m[4]);
    mi = Number(m[5]);
    sec = Number(m[6] ?? 0);
    rest = m[7];
  }
  if (!validDate(y, mo, d) || h > 23 || mi > 59 || sec > 59) return null;
  const offset = /(?:UTC|GMT)([+-])(\d{1,2})(?::?(\d{2}))?/.exec(rest);
  if (offset) {
    const minutes = (Number(offset[2]) * 60 + Number(offset[3] ?? 0)) * (offset[1] === '-' ? -1 : 1);
    return Date.UTC(y, mo - 1, d, h, mi, sec) - minutes * 60_000;
  }
  return wallTimeToUtcMs(y, mo, d, h, mi, sec, 0, zone);
}

/** The most common zone label among HTML times (for the preview's "read as" default). */
export function commonTimeLabel(entries: RawActivityEntry[]): string | null {
  const counts = new Map<string, number>();
  for (const e of entries) {
    const label = timeLabel(e.time);
    if (label) counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  let best: string | null = null;
  let n = 0;
  for (const [label, c] of counts) {
    if (c > n) {
      best = label;
      n = c;
    }
  }
  return best;
}

/** True for an entry of Google Flights. */
export function isFlightsEntry(e: RawActivityEntry): boolean {
  if (e.header === 'Flights' || e.products.includes('Flights')) return true;
  return Boolean(e.url && /google\.[a-z.]+\/(travel\/)?flights/i.test(e.url));
}
