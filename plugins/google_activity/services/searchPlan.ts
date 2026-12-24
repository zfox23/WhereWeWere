/**
 * Google Activity — planning a Google Search history import (pure).
 *
 *   "Searched for X"   a search; `details.query` is X
 *   "Visited Y"        a result (or ad) that was opened; `url` is the page
 *   "Viewed Z"         a place card Google showed with the results. It has the
 *                      search's own timestamp and wasn't opened, so it becomes
 *                      a hint on that search (`details.places`), not a row
 * Anything else ("Used Search", a card with no search) is counted and left out.
 *
 * Searches typed in steps ("light", "lighthouse") all stay: what counts as one
 * search is for whatever reads them to decide.
 */

import { createHash } from 'crypto';
import { localDateInZone } from 'wwp-shared';
import { timezoneAt, type TimezoneAnchor } from '../../../server/src/services/timezoneAnchors';
import type { SearchDetails, SearchLocation, VisitDetails } from '../types';
import { cleanText } from './entries';
import { parseActivityTime, type RawActivityEntry } from './takeout';

export const PRODUCT_SEARCH = 'search';

const MAX_QUERY = 2000;

export interface PlannedSearchEntry {
  kind: 'search' | 'visit';
  source_file: string;
  title: string;
  /** The page a visit opened; null for searches (the query says it all). */
  url: string | null;
  details: SearchDetails | VisitDetails;
  /** Epoch milliseconds. */
  at: number;
  timezone: string;
  tz_source: 'history' | 'fallback';
  source_ref: string;
  /** 'deleted': imported before, and deleted since. */
  duplicate: 'imported' | 'deleted' | 'batch' | null;
}

export interface SearchPlan {
  /** Oldest first. */
  rows: PlannedSearchEntry[];
  unreadable: number;
  /** Kinds that aren't imported, by the words they start with, most first. */
  leftOut: { label: string; count: number }[];
}

/** The page behind a result link ("https://www.google.com/url?q=<page>&usg=..."), else the link itself. */
export function visitedUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (/(^|\.)google\.[a-z.]+$/.test(u.hostname) && u.pathname === '/url') {
      const target = u.searchParams.get('q') ?? u.searchParams.get('url');
      if (target && /^https?:/i.test(target)) return target;
    }
  } catch {
    // Not a URL we can read: keep it as written.
  }
  return url;
}

/** The rough area in a Maps link ("...&center=38.7,-75.1&zoom=12"). */
export function searchLocation(location: RawActivityEntry['location']): SearchLocation | null {
  const center = location && /[?&]center=(-?\d+(?:\.\d+)?)(?:,|%2C)(-?\d+(?:\.\d+)?)/i.exec(location.url);
  if (!center) return null;
  const latitude = Number(center[1]);
  const longitude = Number(center[2]);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  const zoom = /[?&]zoom=(\d+)/.exec(location.url);
  return {
    latitude,
    longitude,
    zoom: zoom ? Number(zoom[1]) : null,
    source: location.source ? cleanText(location.source, 100) : null,
  };
}

/**
 * Stable across exports and formats: HTML times have whole seconds and JSON's
 * have milliseconds, so the time is cut to the second.
 */
export function searchSourceRef(kind: 'search' | 'visit', at: number, title: string): string {
  const text = title.replace(/[\s  -​  　]+/g, ' ').trim();
  const hash = createHash('md5').update(`${kind}|${Math.floor(at / 1000)}|${text}`).digest('hex');
  return `google-activity:${PRODUCT_SEARCH}:${hash}`;
}

const isPlaceCard = (e: RawActivityEntry) => /^Viewed /.test(e.title) && /^https?:\/\/local\.google\./i.test(e.url ?? '');

export function planSearchImport(input: {
  files: { path: string; entries: RawActivityEntry[] }[];
  /** The zone of an HTML file's wall times, and of times before the first check-in. */
  exportTimezone: string;
  anchors: TimezoneAnchor[];
  existingRefs: Set<string>;
  deletedRefs?: Set<string>;
}): SearchPlan {
  const rows: PlannedSearchEntry[] = [];
  const places: { at: number; name: string }[] = [];
  const searchAt = new Map<number, SearchDetails>();
  const leftOut = new Map<string, number>();
  const leave = (label: string) => leftOut.set(label, (leftOut.get(label) ?? 0) + 1);
  let unreadable = 0;

  for (const file of input.files) {
    for (const e of file.entries) {
      const searched = /^Searched for (.+)$/s.exec(e.title);
      const visited = /^Visited (.+)$/s.exec(e.title);
      const card = isPlaceCard(e);
      if (!searched && !visited && !card) {
        leave(e.title.split(' ', 2).join(' ').slice(0, 40));
        continue;
      }
      const at = parseActivityTime(e.time, input.exportTimezone);
      if (at == null) {
        unreadable += 1;
        continue;
      }
      if (card) {
        places.push({ at, name: cleanText(e.title.slice('Viewed '.length), 200) });
        continue;
      }
      let details: SearchDetails | VisitDetails;
      if (searched) {
        const location = searchLocation(e.location);
        details = { query: cleanText(searched[1], MAX_QUERY), ...(location ? { location } : {}) };
        if (!searchAt.has(at)) searchAt.set(at, details);
      } else {
        const page = visited![1];
        details = {
          page_title: /^https?:\/\//i.test(page) ? null : cleanText(page, 500),
          ad: Boolean(e.details?.some((d) => /Google Ads/i.test(d))),
        };
      }
      const kind = searched ? 'search' : 'visit';
      const url = searched ? null : visitedUrl(e.url);
      const timezone = timezoneAt(input.anchors, at, '');
      rows.push({
        kind,
        source_file: file.path,
        title: cleanText(e.title, 500),
        url: url && cleanText(url, 4000),
        details,
        at,
        timezone: timezone || input.exportTimezone,
        tz_source: timezone ? 'history' : 'fallback',
        source_ref: searchSourceRef(kind, at, e.title),
        duplicate: null,
      });
    }
  }

  for (const { at, name } of places) {
    const search = searchAt.get(at);
    if (!search) leave('Viewed (a place, with no search)');
    else if (!search.places?.includes(name)) (search.places ??= []).push(name);
  }

  rows.sort((a, b) => a.at - b.at);
  const seen = new Set<string>();
  for (const row of rows) {
    if (input.existingRefs.has(row.source_ref)) row.duplicate = 'imported';
    else if (input.deletedRefs?.has(row.source_ref)) row.duplicate = 'deleted';
    else if (seen.has(row.source_ref)) row.duplicate = 'batch';
    seen.add(row.source_ref);
  }
  return {
    rows,
    unreadable,
    leftOut: [...leftOut].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
  };
}

/** The local year of a row. Only days around New Year need the zone looked up. */
function localYear(row: PlannedSearchEntry): number {
  const utc = new Date(row.at);
  const day = utc.getUTCDate();
  const month = utc.getUTCMonth();
  if ((month === 0 && day === 1) || (month === 11 && day === 31)) {
    return Number(localDateInZone(row.at, row.timezone).slice(0, 4));
  }
  return utc.getUTCFullYear();
}

const SAMPLES = 12;

/** What the preview shows: totals, years, and a few entries spread over the whole history. */
export function describeSearchPlan(plan: SearchPlan) {
  const { rows } = plan;
  const fresh = rows.filter((r) => !r.duplicate);
  const counts = { searches: 0, visits: 0, ads: 0, places: 0, located: 0 };
  const years = new Map<number, { year: number; searches: number; visits: number }>();
  for (const row of rows) {
    const year = localYear(row);
    let y = years.get(year);
    if (!y) years.set(year, (y = { year, searches: 0, visits: 0 }));
    if (row.kind === 'search') {
      const d = row.details as SearchDetails;
      counts.searches += 1;
      y.searches += 1;
      if (d.places?.length) counts.places += 1;
      if (d.location) counts.located += 1;
    } else {
      counts.visits += 1;
      y.visits += 1;
      if ((row.details as VisitDetails).ad) counts.ads += 1;
    }
  }
  const from = fresh.length ? fresh : rows;
  const samples = Array.from({ length: Math.min(SAMPLES, from.length) }, (_, i) =>
    from[from.length <= SAMPLES ? i : Math.round((i * (from.length - 1)) / (SAMPLES - 1))]);
  return {
    total: rows.length,
    new_count: fresh.length,
    already_imported: rows.filter((r) => r.duplicate === 'imported').length,
    deleted_before: rows.filter((r) => r.duplicate === 'deleted').length,
    repeats: rows.filter((r) => r.duplicate === 'batch').length,
    unreadable: plan.unreadable,
    fallback_count: rows.filter((r) => r.tz_source === 'fallback').length,
    counts,
    left_out: plan.leftOut.slice(0, 10),
    years: [...years.values()],
    samples: samples.reverse().map((r) => {
      const search = r.kind === 'search' ? (r.details as SearchDetails) : null;
      const visit = r.kind === 'visit' ? (r.details as VisitDetails) : null;
      return {
        kind: r.kind,
        text: search ? search.query : visit?.page_title || r.url || r.title,
        places: search?.places ?? [],
        ad: Boolean(visit?.ad),
        checked_in_at: new Date(r.at).toISOString(),
        timezone: r.timezone,
      };
    }),
  };
}
