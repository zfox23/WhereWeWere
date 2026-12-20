/**
 * Google Activity — the Flights toy's model (pure): searches turned into
 * places, threads, routes, days and the trips they were for.
 *
 *   place    a metro area: every endpoint within METRO_KM of the first one
 *            seen there (SFO, OAK and "San Francisco" are one place)
 *   route    an unordered pair of places searched between
 *   thread   a route on one day it was searched (local date of the search)
 *   trip     a candidate trip: an outbound leg's destination and dates;
 *            whether it was taken is worked out from other data (trips.ts)
 *
 * Only searches count; viewed flights are stored but not drawn.
 */

import { distanceKm } from './airports';
import type { FlightLeg, FlightPlace } from './flightLink';
import type { FlightDetails } from './plan';

export const METRO_KM = 80;

export interface FlightEntry {
  id: string;
  kind: 'search' | 'view';
  occurred_at: string;
  timezone: string;
  local_date: string;
  /** Hour of the day (0-23) in the search's zone. */
  local_hour: number;
  details: FlightDetails;
}

/** A resolved endpoint (airport, or a city/region placed by its airport or a geocoder). */
export interface ResolvedPlace {
  /** IATA code or /m/ id. */
  id: string;
  lat: number;
  lng: number;
  /** "San Francisco", "Lisbon". */
  city: string | null;
  /** The airport code, when it is (or was placed at) an airport. */
  code: string | null;
}

export interface ToyPlace {
  id: string;
  label: string;
  code: string | null;
  lat: number;
  lng: number;
  searches: number;
  days: number;
  routes: number;
  /** Every code and name that fell in this place (for calendar matching). */
  aliases: string[];
}

export interface ToyRoute {
  key: string;
  a: string;
  b: string;
  searches: number;
  days: number;
  first: string;
  last: string;
}

export interface ToyThread {
  route: string;
  date: string;
  searches: number;
}

export interface ToyDay {
  date: string;
  searches: number;
  routes: string[];
}

export interface TripCandidate {
  key: string;
  origin: string;
  dest: string;
  depart: string;
  /** null for one-way searches. */
  return: string | null;
  searches: number;
  first_searched: string;
}

export interface ToyStats {
  searches: number;
  days: number;
  routes: number;
  places: number;
  /** Searches whose route couldn't be placed (e.g. "SFO to ?"). */
  unplaced: number;
  first: string | null;
  last: string | null;
  busiest_day: string | null;
  busiest_count: number;
  gap_days: number;
  gap_from: string | null;
  gap_to: string | null;
  peak_hour: number | null;
  late_share: number;
}

export interface FlightsModel {
  places: ToyPlace[];
  routes: ToyRoute[];
  threads: ToyThread[];
  days: ToyDay[];
  candidates: TripCandidate[];
  stats: ToyStats;
}

export function routeKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function addDays(date: string, days: number): string {
  const t = Date.parse(`${date}T00:00:00Z`) + days * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

type Cluster = ToyPlace & { labelVotes: Map<string, number>; codeVotes: Map<string, number> };

/** Group resolved endpoints into metro places. */
function clusterPlaces(
  endpoints: { place: ResolvedPlace; weight: number; name: string | null }[],
): { places: Map<string, Cluster>; placeOf: Map<string, string> } {
  const sorted = [...endpoints].sort((x, y) => y.weight - x.weight || x.place.id.localeCompare(y.place.id));
  const places = new Map<string, Cluster>();
  const placeOf = new Map<string, string>();
  for (const { place, weight, name } of sorted) {
    let home: Cluster | undefined;
    for (const p of places.values()) {
      if (distanceKm(p, place) <= METRO_KM) {
        home = p;
        break;
      }
    }
    if (!home) {
      home = {
        id: `p${places.size + 1}`,
        label: '',
        code: null,
        lat: place.lat,
        lng: place.lng,
        searches: 0,
        days: 0,
        routes: 0,
        aliases: [],
        labelVotes: new Map(),
        codeVotes: new Map(),
      };
      places.set(home.id, home);
    }
    placeOf.set(place.id, home.id);
    const label = place.city ?? name ?? place.code ?? place.id;
    home.labelVotes.set(label, (home.labelVotes.get(label) ?? 0) + weight);
    if (place.code) home.codeVotes.set(place.code, (home.codeVotes.get(place.code) ?? 0) + weight);
    for (const alias of [place.code, place.city, name]) if (alias && !home.aliases.includes(alias)) home.aliases.push(alias);
  }
  const top = (votes: Map<string, number>) => [...votes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
  for (const p of places.values()) {
    p.label = top(p.labelVotes) ?? p.id;
    p.code = top(p.codeVotes);
  }
  return { places, placeOf };
}

/** Destinations a search was for: each outbound leg's, with the date back (or null). */
function outboundLegs(details: FlightDetails, legs: { leg: FlightLeg; from: string | null; to: string | null }[]) {
  const out: { origin: string; dest: string; depart: string; ret: string | null }[] = [];
  if (legs.length === 0) return out;
  const start = legs[0].from;
  legs.forEach(({ leg, from, to }, i) => {
    if (!from || !to || !leg.date || from === to) return;
    // The way home is not a trip of its own.
    if (i > 0 && to === start) return;
    if (details.trip === 'round_trip' && i > 0) return;
    const next = legs[i + 1]?.leg.date ?? null;
    out.push({ origin: from, dest: to, depart: leg.date, ret: next });
  });
  return out;
}

export function buildFlightsModel(entries: FlightEntry[], resolved: Map<string, ResolvedPlace>, names: Map<string, string>): FlightsModel {
  const searches = entries.filter((e) => e.kind === 'search');

  // Endpoints, weighted by how often they were searched.
  const weights = new Map<string, number>();
  for (const e of searches) {
    for (const leg of e.details.legs) {
      for (const p of [leg.from, leg.to]) if (p && resolved.has(p.id)) weights.set(p.id, (weights.get(p.id) ?? 0) + 1);
    }
  }
  const nameFor = (id: string): string | null => names.get(id) ?? null;
  const { places, placeOf } = clusterPlaces(
    [...weights.entries()].map(([id, weight]) => ({ place: resolved.get(id)!, weight, name: nameFor(id) })),
  );
  const nodeOf = (p: FlightPlace | null): string | null => (p ? placeOf.get(p.id) ?? null : null);

  const routes = new Map<string, ToyRoute & { daySet: Set<string> }>();
  const threads = new Map<string, ToyThread>();
  const days = new Map<string, { searches: number; routes: Set<string> }>();
  const placeDays = new Map<string, Set<string>>();
  const placeRoutes = new Map<string, Set<string>>();
  const candidates = new Map<string, TripCandidate>();
  const hours = new Array(24).fill(0);
  let unplaced = 0;

  for (const e of searches) {
    const day = days.get(e.local_date) ?? { searches: 0, routes: new Set<string>() };
    day.searches += 1;
    days.set(e.local_date, day);
    hours[e.local_hour] += 1;

    const legs = e.details.legs.map((leg) => ({ leg, from: nodeOf(leg.from), to: nodeOf(leg.to) }));
    const pairs = new Set<string>();
    for (const { from, to } of legs) if (from && to && from !== to) pairs.add(routeKey(from, to));
    if (pairs.size === 0) unplaced += 1;
    for (const key of pairs) {
      const [a, b] = key.split('|');
      const r = routes.get(key) ?? { key, a, b, searches: 0, days: 0, first: e.local_date, last: e.local_date, daySet: new Set() };
      r.searches += 1;
      r.daySet.add(e.local_date);
      if (e.local_date < r.first) r.first = e.local_date;
      if (e.local_date > r.last) r.last = e.local_date;
      routes.set(key, r);
      const tKey = `${key}@${e.local_date}`;
      const t = threads.get(tKey) ?? { route: key, date: e.local_date, searches: 0 };
      t.searches += 1;
      threads.set(tKey, t);
      day.routes.add(key);
      for (const node of [a, b]) {
        const pd = placeDays.get(node) ?? new Set();
        pd.add(e.local_date);
        placeDays.set(node, pd);
        const pr = placeRoutes.get(node) ?? new Set();
        pr.add(key);
        placeRoutes.set(node, pr);
      }
    }
    for (const node of new Set(legs.flatMap((l) => [l.from, l.to]).filter((n): n is string => Boolean(n)))) {
      const p = places.get(node);
      if (p) p.searches += 1;
    }
    for (const o of outboundLegs(e.details, legs)) {
      const key = `${o.origin}>${o.dest}@${o.depart}~${o.ret ?? ''}`;
      const c = candidates.get(key) ?? { key, origin: o.origin, dest: o.dest, depart: o.depart, return: o.ret, searches: 0, first_searched: e.local_date };
      c.searches += 1;
      if (e.local_date < c.first_searched) c.first_searched = e.local_date;
      candidates.set(key, c);
    }
  }

  for (const p of places.values()) {
    p.days = placeDays.get(p.id)?.size ?? 0;
    p.routes = placeRoutes.get(p.id)?.size ?? 0;
  }

  const dayList = [...days.entries()]
    .map(([date, d]) => ({ date, searches: d.searches, routes: [...d.routes].sort() }))
    .sort((a, b) => a.date.localeCompare(b.date));
  let busiest: ToyDay | null = null;
  for (const d of dayList) if (!busiest || d.searches > busiest.searches) busiest = d;
  let gap = { days: 0, from: null as string | null, to: null as string | null };
  for (let i = 1; i < dayList.length; i++) {
    const n = daysBetween(dayList[i - 1].date, dayList[i].date);
    if (n > gap.days) gap = { days: n, from: dayList[i - 1].date, to: dayList[i].date };
  }
  const total = searches.length;
  const peak = total ? hours.indexOf(Math.max(...hours)) : null;
  const late = hours.reduce((sum, n, h) => sum + (h >= 22 || h < 2 ? n : 0), 0);

  return {
    places: [...places.values()]
      .map(({ id, label, code, lat, lng, searches: s, days: d, routes: r, aliases }) => ({ id, label, code, lat, lng, searches: s, days: d, routes: r, aliases }))
      .sort((a, b) => b.searches - a.searches || a.id.localeCompare(b.id)),
    routes: [...routes.values()]
      .map(({ daySet, ...r }) => ({ ...r, days: daySet.size }))
      .sort((a, b) => b.searches - a.searches || a.key.localeCompare(b.key)),
    threads: [...threads.values()].sort((a, b) => a.date.localeCompare(b.date) || a.route.localeCompare(b.route)),
    days: dayList,
    candidates: [...candidates.values()].sort((a, b) => a.depart.localeCompare(b.depart) || a.key.localeCompare(b.key)),
    stats: {
      searches: total,
      days: dayList.length,
      routes: routes.size,
      places: places.size,
      unplaced,
      first: dayList[0]?.date ?? null,
      last: dayList[dayList.length - 1]?.date ?? null,
      busiest_day: busiest?.date ?? null,
      busiest_count: busiest?.searches ?? 0,
      gap_days: gap.days,
      gap_from: gap.from,
      gap_to: gap.to,
      peak_hour: peak,
      late_share: total ? late / total : 0,
    },
  };
}

/** The window a trip's evidence is looked for in: a day either side of its dates. */
export function tripWindow(c: { depart: string; return: string | null }): { from: string; to: string } {
  const end = c.return && c.return >= c.depart ? c.return : addDays(c.depart, 4);
  return { from: addDays(c.depart, -1), to: addDays(end, 1) };
}

export { addDays };
