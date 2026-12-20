/**
 * Google Activity — planning a Flights import (pure; the routes feed it the
 * upload's entries).
 *
 * Every entry becomes a row:
 *   search   "Searched for flights ..."   a check-in on the timeline
 *   view     "Viewed flight on United"    kept (its link names the flights),
 *                                         never on the timeline
 * Rows are ordered oldest first. Each keeps a `source_ref` so importing a
 * later export skips what is already here.
 */

import { createHash } from 'crypto';
import { localDateInZone } from 'wwp-shared';
import { timezoneAt, type TimezoneAnchor } from '../../../server/src/services/timezoneAnchors';
import { decodeFlightLink, learnPlaceNames, parseFlightTitle, tripTypeOf, type FlightLeg, type FlightTripType } from './flightLink';
import { parseActivityTime, type RawActivityEntry } from './takeout';

export const PRODUCT_FLIGHTS = 'flights';

/** What's stored in `details` for a Flights entry. */
export interface FlightDetails {
  trip: FlightTripType | null;
  /** Names as the entry wrote them for the first leg ("San Francisco", "LIS"). */
  from_name: string | null;
  to_name: string | null;
  /** Viewed flights: the airline as written. */
  airline: string | null;
  legs: FlightLeg[];
  passengers: number;
  cabin: string | null;
  currency: string | null;
}

export interface PlannedEntry {
  index: number;
  kind: 'search' | 'view';
  source_file: string;
  title: string;
  /** Short label for the preview, e.g. "SFO → LIS · Jun 10 – Jun 18, 2020". */
  summary: string;
  url: string | null;
  details: FlightDetails;
  checked_in_at: string;
  timezone: string;
  local_date: string;
  tz_source: 'history' | 'fallback';
  source_ref: string;
  duplicate: 'imported' | 'batch' | null;
  selected_default: boolean;
  error: string | null;
}

export interface FlightsPlan {
  rows: PlannedEntry[];
}

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shortDate(iso: string | null, withYear: boolean): string | null {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return `${MONTH[m - 1]} ${d}${withYear ? `, ${y}` : ''}`;
}

/** "SFO → LIS · Jun 10 – Jun 18, 2020" (codes from the link, names when it has none). */
export function flightSummary(details: FlightDetails, names: Map<string, string> = new Map()): string {
  const legs = details.legs;
  if (details.airline) {
    const segs = legs.flatMap((l) => l.segments);
    const route = segs.length ? [segs[0].from, ...segs.map((s) => s.to)].join(' → ') : null;
    const date = shortDate(legs[0]?.date ?? null, true);
    return [details.airline, route, date].filter(Boolean).join(' · ');
  }
  const placeLabel = (id: string | undefined, fallback: string | null) =>
    id && /^[A-Z0-9]{3}$/.test(id) ? id : (id && names.get(id)) || fallback || '?';
  let route: string;
  if (details.trip === 'multi_city') {
    const stops = [placeLabel(legs[0]?.from?.id, details.from_name)];
    legs.forEach((l, i) => {
      // An open jaw (this leg starts somewhere other than where the last ended).
      if (i > 0 && l.from && legs[i - 1].to?.id !== l.from.id) stops.push(`… ${placeLabel(l.from.id, null)}`);
      stops.push(placeLabel(l.to?.id, i === 0 ? details.to_name : null));
    });
    route = stops.join(' → ');
  } else {
    route = `${placeLabel(legs[0]?.from?.id, details.from_name)} → ${placeLabel(legs[0]?.to?.id, details.to_name)}`;
  }
  const first = legs[0]?.date ?? null;
  const last = legs.length > 1 ? legs[legs.length - 1].date : null;
  const sameYear = first && last && first.slice(0, 4) === last.slice(0, 4);
  const dates = last ? `${shortDate(first, !sameYear)} – ${shortDate(last, true)}` : shortDate(first, true);
  return dates ? `${route} · ${dates}` : route;
}

export function sourceRef(instantMs: number, title: string, url: string | null): string {
  const hash = createHash('md5').update(`${Math.round(instantMs / 1000)}|${title}|${url ?? ''}`).digest('hex');
  return `google-activity:${PRODUCT_FLIGHTS}:${hash}`;
}

export function entryDetails(e: RawActivityEntry): { kind: 'search' | 'view'; details: FlightDetails } {
  const title = parseFlightTitle(e.title);
  const link = decodeFlightLink(e.url);
  return {
    kind: title.kind,
    details: {
      trip: title.kind === 'view' ? tripTypeOf(link) : title.trip ?? tripTypeOf(link),
      from_name: title.from,
      to_name: title.to,
      airline: title.airline,
      legs: link?.legs ?? [],
      passengers: link?.passengers ?? 0,
      cabin: link?.cabin ?? null,
      currency: link?.currency ?? null,
    },
  };
}

export function planFlightsImport(input: {
  files: { path: string; entries: RawActivityEntry[] }[];
  /** The zone the export's wall times are in (America/New_York for "EST"). */
  exportTimezone: string;
  anchors: TimezoneAnchor[];
  existingRefs: Set<string>;
}): FlightsPlan {
  const parsed = input.files.flatMap((file) => file.entries.map((e) => ({ file, e, ...entryDetails(e) })));
  const names = learnPlaceNames(parsed.map((p) => p.details));
  const items: Omit<PlannedEntry, 'index'>[] = [];
  for (const { file, e, kind, details } of parsed) {
    const ms = parseActivityTime(e.time, input.exportTimezone);
    const base = {
      kind,
      source_file: file.path,
      title: e.title.slice(0, 500),
      summary: flightSummary(details, names),
      url: e.url,
      details,
    };
    if (ms == null) {
      items.push({
        ...base,
        checked_in_at: '',
        timezone: input.exportTimezone,
        local_date: '',
        tz_source: 'fallback',
        source_ref: '',
        duplicate: null,
        selected_default: false,
        error: `Unreadable time: ${e.time.slice(0, 60)}`,
      });
      continue;
    }
    const tz = timezoneAt(input.anchors, ms, '');
    const timezone = tz || input.exportTimezone;
    items.push({
      ...base,
      checked_in_at: new Date(ms).toISOString(),
      timezone,
      local_date: localDateInZone(ms, timezone),
      tz_source: tz ? 'history' : 'fallback',
      source_ref: sourceRef(ms, e.title, e.url),
      duplicate: null,
      selected_default: true,
      error: null,
    });
  }
  // Oldest first; unreadable times last. Stable for equal times (file order).
  const order = items.map((item, i) => ({ item, i }));
  order.sort((a, b) => {
    const ta = a.item.checked_in_at ? Date.parse(a.item.checked_in_at) : Infinity;
    const tb = b.item.checked_in_at ? Date.parse(b.item.checked_in_at) : Infinity;
    return ta - tb || a.i - b.i;
  });
  const seen = new Set<string>();
  const rows = order.map(({ item }, index): PlannedEntry => {
    const row: PlannedEntry = { ...item, index };
    if (row.source_ref) {
      if (input.existingRefs.has(row.source_ref)) row.duplicate = 'imported';
      else if (seen.has(row.source_ref)) row.duplicate = 'batch';
      seen.add(row.source_ref);
      if (row.duplicate) row.selected_default = false;
    }
    return row;
  });
  return { rows };
}
