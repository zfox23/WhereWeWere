/**
 * Google Activity — which searched trips were taken (pure).
 *
 * A candidate trip (an outbound destination and dates, flights.ts) counts as
 * taken when, within its window (a day either side of its dates):
 *   - location: the user was seen within METRO_KM of the destination (a
 *     check-in, a photo, imported location history, a track), and the last
 *     sighting in the week before wasn't already there (so a search for a
 *     flight home, while home, isn't a trip); or
 *   - calendar: an event (not marked missed) names the destination (its city,
 *     airport code or name), e.g. "Flight to Cincinnati (DL 1234)".
 * Taken candidates to the same place with overlapping windows are one trip.
 */

import { distanceKm } from './airports';
import { METRO_KM, tripWindow, type ToyPlace, type TripCandidate } from './flights';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** How far back the "were you already there?" check looks. */
const BEFORE_MS = 7 * DAY;

export interface Sighting {
  t: number;
  lat: number;
  lng: number;
  kind: string;
}

export interface CalendarItem {
  title: string;
  location: string | null;
  starts_at: string;
  ends_at: string;
  attendance: 'attended' | 'missed' | 'unknown' | null;
}

export interface TakenTrip {
  id: string;
  origin: string;
  dest: string;
  depart: string;
  return: string | null;
  /** Candidate searches this trip stands for. */
  candidates: number;
  evidence: {
    sightings: number;
    kinds: string[];
    first_seen: string | null;
    last_seen: string | null;
    calendar: string[];
  };
}

export interface TripVerdict {
  key: string;
  taken: boolean;
  trip: string | null;
}

function windowMs(c: TripCandidate): { from: number; to: number } {
  const w = tripWindow(c);
  // Local dates; widen by half a day each way for zones.
  return { from: Date.parse(`${w.from}T00:00:00Z`) - 12 * HOUR, to: Date.parse(`${w.to}T00:00:00Z`) + 36 * HOUR };
}

/** The span sightings are needed for: every past candidate's window and the week before it, merged. */
export function sightingStretches(candidates: TripCandidate[], now: number): { from: number; to: number }[] {
  const spans = candidates
    .map(windowMs)
    .filter((w) => w.to <= now + DAY)
    .map((w) => ({ from: w.from - BEFORE_MS, to: w.to }))
    .sort((a, b) => a.from - b.from);
  const out: { from: number; to: number }[] = [];
  for (const s of spans) {
    const last = out[out.length - 1];
    if (last && s.from <= last.to) last.to = Math.max(last.to, s.to);
    else out.push({ ...s });
  }
  return out;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** True when the text names one of the place's aliases (codes in capitals, names case-insensitively). */
export function textNamesPlace(text: string, place: Pick<ToyPlace, 'aliases' | 'label'>): boolean {
  for (const alias of [place.label, ...place.aliases]) {
    if (!alias) continue;
    if (/^[A-Z0-9]{3}$/.test(alias)) {
      if (new RegExp(`(^|[^A-Za-z0-9])${alias}([^A-Za-z0-9]|$)`).test(text)) return true;
      continue;
    }
    for (const part of alias.split(/\s*[/,(]\s*/)) {
      if (part.length < 3) continue;
      if (new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(part)}([^\\p{L}\\p{N}]|$)`, 'iu').test(text)) return true;
    }
  }
  return false;
}

/** First index in sorted sightings with t >= ms. */
function lowerBound(sightings: Sighting[], ms: number): number {
  let lo = 0;
  let hi = sightings.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sightings[mid].t < ms) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function evaluateTrips(input: {
  candidates: TripCandidate[];
  places: ToyPlace[];
  /** Sorted by t. */
  sightings: Sighting[];
  events: CalendarItem[];
  now: number;
}): { trips: TakenTrip[]; verdicts: TripVerdict[] } {
  const placeById = new Map(input.places.map((p) => [p.id, p]));
  type Hit = { c: TripCandidate; w: { from: number; to: number }; seen: Sighting[]; calendar: string[] };
  const hits: Hit[] = [];
  const verdicts = new Map<string, TripVerdict>();

  for (const c of input.candidates) {
    verdicts.set(c.key, { key: c.key, taken: false, trip: null });
    const dest = placeById.get(c.dest);
    const w = windowMs(c);
    if (!dest || w.to > input.now) continue;

    const seen: Sighting[] = [];
    for (let i = lowerBound(input.sightings, w.from); i < input.sightings.length && input.sightings[i].t <= w.to; i++) {
      const s = input.sightings[i];
      if (distanceKm(s, dest) <= METRO_KM) seen.push(s);
    }
    if (seen.length) {
      // Already there in the week before (and so not travelling there)?
      const before = lowerBound(input.sightings, w.from) - 1;
      const prior = before >= 0 && input.sightings[before].t >= w.from - BEFORE_MS ? input.sightings[before] : null;
      if (prior && distanceKm(prior, dest) <= METRO_KM) seen.length = 0;
    }

    const calendar: string[] = [];
    for (const e of input.events) {
      if (e.attendance === 'missed') continue;
      const start = Date.parse(e.starts_at);
      const end = Date.parse(e.ends_at);
      if (!(start <= w.to && end >= w.from)) continue;
      const text = `${e.title} ${e.location ?? ''}`;
      if (textNamesPlace(text, dest)) calendar.push(e.title.slice(0, 120));
    }

    if (seen.length || calendar.length) hits.push({ c, w, seen, calendar });
  }

  // Overlapping hits to the same place are one trip.
  hits.sort((a, b) => a.c.dest.localeCompare(b.c.dest) || a.w.from - b.w.from);
  const groups: Hit[][] = [];
  let end = -Infinity;
  for (const h of hits) {
    const last = groups[groups.length - 1];
    if (last && last[0].c.dest === h.c.dest && h.w.from <= end) {
      last.push(h);
      end = Math.max(end, h.w.to);
    } else {
      groups.push([h]);
      end = h.w.to;
    }
  }

  const trips: TakenTrip[] = groups.map((group) => {
    const origins = new Map<string, number>();
    for (const h of group) origins.set(h.c.origin, (origins.get(h.c.origin) ?? 0) + h.c.searches);
    const origin = [...origins.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
    const seen = [...new Map(group.flatMap((h) => h.seen).map((s) => [`${s.t}:${s.lat}:${s.lng}`, s])).values()].sort((a, b) => a.t - b.t);
    const calendar = [...new Set(group.flatMap((h) => h.calendar))];
    const depart = group.map((h) => h.c.depart).sort()[0];
    const returns = group.map((h) => h.c.return).filter((r): r is string => Boolean(r)).sort();
    const id = `${group[0].c.dest}@${depart}`;
    for (const h of group) verdicts.set(h.c.key, { key: h.c.key, taken: true, trip: id });
    return {
      id,
      origin,
      dest: group[0].c.dest,
      depart,
      return: returns[returns.length - 1] ?? null,
      candidates: group.length,
      evidence: {
        sightings: seen.length,
        kinds: [...new Set(seen.map((s) => s.kind))].sort(),
        first_seen: seen.length ? isoDate(seen[0].t) : null,
        last_seen: seen.length ? isoDate(seen[seen.length - 1].t) : null,
        calendar: calendar.slice(0, 5),
      },
    };
  });
  trips.sort((a, b) => a.depart.localeCompare(b.depart) || a.id.localeCompare(b.id));
  return { trips, verdicts: [...verdicts.values()] };
}
