/**
 * The Flights toy's words: the sections the user writes, the prompt each
 * shows until they do, and the {placeholders} that put live numbers into
 * their text (pure).
 */

import type { FlightsModel, TakenTrip, ToyPlace } from '../api';

export interface ProseSection {
  id: string;
  label: string;
  /** One line (titles), or paragraphs. */
  kind: 'line' | 'text';
  /** Shown in place of the text until the user writes it; {placeholders} filled in. */
  prompt: string;
  /** Used when the user hasn't written one (titles only). */
  fallback?: string;
}

export const SECTIONS: ProseSection[] = [
  { id: 'title', label: 'Title', kind: 'line', prompt: 'Give this piece a name.', fallback: 'Flights' },
  {
    id: 'lede',
    label: 'Over the globe',
    kind: 'text',
    prompt:
      'A sentence or two to sit over the globe. Every blue thread is a route you looked up on a day ({routes} routes over {days} days); every gold one a trip you took ({trips} so far). What are they to you?',
  },
  {
    id: 'intro',
    label: 'Why you looked',
    kind: 'text',
    prompt:
      'How did you come to pull this out of Google, and what did it feel like to see {searches} searches from {first_year} to {last_year} again? Was anything a surprise?',
  },
  { id: 'home_title', label: 'Your route: headline', kind: 'line', prompt: 'A headline for {home_from} → {home_to}.' },
  {
    id: 'home',
    label: 'Your route',
    kind: 'text',
    prompt:
      'You searched {home_from} → {home_to} {home_searches} times on {home_days} days between {home_first_year} and {home_last_year}, and made the trip {home_trips} times. Who or what was at the other end? Why did you keep looking?',
  },
  { id: 'days_title', label: 'Days of searching: headline', kind: 'line', prompt: 'A headline for your days of searching.' },
  {
    id: 'days',
    label: 'Days of searching',
    kind: 'text',
    prompt:
      'Your busiest day of looking was {busiest_day}: {busiest_count} searches. What was going on then? The longest you went without looking was {gap_months} months, {gap_from} to {gap_to}. What changed?',
  },
  {
    id: 'closing',
    label: 'Closing',
    kind: 'text',
    prompt: 'The flights you never took: which ones do you still think about? What should someone take away from all these threads?',
  },
  {
    id: 'footer',
    label: 'Footer',
    kind: 'line',
    prompt: 'A line about what this was made from (your Google Flights searches, and how you know which trips you took).',
  },
];

export const SECTION_BY_ID = new Map(SECTIONS.map((s) => [s.id, s]));

export const PLACEHOLDERS: { name: string; description: string }[] = [
  { name: 'searches', description: 'flight searches' },
  { name: 'days', description: 'days you searched' },
  { name: 'routes', description: 'routes searched' },
  { name: 'places', description: 'places searched to or from' },
  { name: 'trips', description: 'trips taken' },
  { name: 'first_year', description: 'year of the first search' },
  { name: 'last_year', description: 'year of the latest search' },
  { name: 'home_from', description: 'your route: from' },
  { name: 'home_to', description: 'your route: to' },
  { name: 'home_searches', description: 'searches for your route' },
  { name: 'home_days', description: 'days you searched it' },
  { name: 'home_trips', description: 'trips taken on it' },
  { name: 'home_per_trip', description: 'searches per trip taken' },
  { name: 'home_first_year', description: 'first year you searched it' },
  { name: 'home_last_year', description: 'latest year you searched it' },
  { name: 'busiest_day', description: 'your busiest day of searching' },
  { name: 'busiest_count', description: 'searches that day' },
  { name: 'gap_months', description: 'longest stretch without searching, in months' },
  { name: 'gap_from', description: 'when that stretch began' },
  { name: 'gap_to', description: 'when it ended' },
  { name: 'peak_hour', description: 'the hour you searched most' },
  { name: 'late_pct', description: '% of searches between 10 pm and 2 am' },
];

const fmtDay = (iso: string | null) =>
  iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '—';
const fmtMonth = (iso: string | null) =>
  iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : '—';
const fmtHour = (h: number | null) => (h == null ? '—' : `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'am' : 'pm'}`);

export interface HomeRoute {
  key: string;
  from: ToyPlace;
  to: ToyPlace;
  searches: number;
  days: number;
  first: string;
  last: string;
  trips: TakenTrip[];
}

/** Trips taken between two places (either way). */
export function tripsOnRoute(trips: TakenTrip[], a: string, b: string): TakenTrip[] {
  return trips.filter((t) => (t.origin === a && t.dest === b) || (t.origin === b && t.dest === a));
}

/**
 * The home route: the user's choice (by its places' labels, "San Francisco|Lisbon"),
 * else the most searched. Its "from" end is where more of its searches started.
 */
export function pickHomeRoute(model: FlightsModel, trips: TakenTrip[], choice: string | null): HomeRoute | null {
  const places = new Map(model.places.map((p) => [p.id, p]));
  const labelKey = (a: string, b: string) => [places.get(a)?.label ?? a, places.get(b)?.label ?? b].sort().join('|');
  const route =
    (choice && model.routes.find((r) => labelKey(r.a, r.b) === choice.split('|').sort().join('|'))) || model.routes[0];
  if (!route) return null;
  let from = places.get(route.a)!;
  let to = places.get(route.b)!;
  // The end searched from more often (outbound candidates) is "from".
  const outA = model.candidates.filter((c) => c.origin === route.a && c.dest === route.b).length;
  const outB = model.candidates.filter((c) => c.origin === route.b && c.dest === route.a).length;
  if (outB > outA) [from, to] = [to, from];
  return {
    key: route.key,
    from,
    to,
    searches: route.searches,
    days: route.days,
    first: route.first,
    last: route.last,
    trips: tripsOnRoute(trips, route.a, route.b),
  };
}

export function routeChoiceKey(model: FlightsModel, routeKey: string): string {
  const places = new Map(model.places.map((p) => [p.id, p]));
  const [a, b] = routeKey.split('|');
  return [places.get(a)?.label ?? a, places.get(b)?.label ?? b].sort().join('|');
}

export function placeholderValues(model: FlightsModel, trips: TakenTrip[] | null, home: HomeRoute | null): Record<string, string> {
  const s = model.stats;
  const n = (v: number) => v.toLocaleString('en-US');
  const homeTrips = home ? home.trips.length : 0;
  return {
    searches: n(s.searches),
    days: n(s.days),
    routes: n(s.routes),
    places: n(s.places),
    trips: trips ? n(trips.length) : '…',
    first_year: s.first?.slice(0, 4) ?? '—',
    last_year: s.last?.slice(0, 4) ?? '—',
    home_from: home?.from.label ?? '—',
    home_to: home?.to.label ?? '—',
    home_searches: home ? n(home.searches) : '—',
    home_days: home ? n(home.days) : '—',
    home_trips: trips ? n(homeTrips) : '…',
    home_per_trip: home && homeTrips ? n(Math.round(home.searches / homeTrips)) : '—',
    home_first_year: home?.first.slice(0, 4) ?? '—',
    home_last_year: home?.last.slice(0, 4) ?? '—',
    busiest_day: fmtDay(s.busiest_day),
    busiest_count: n(s.busiest_count),
    gap_months: s.gap_days ? String(Math.max(1, Math.round(s.gap_days / 30.44))) : '0',
    gap_from: fmtMonth(s.gap_from),
    gap_to: fmtMonth(s.gap_to),
    peak_hour: fmtHour(s.peak_hour),
    late_pct: String(Math.round(s.late_share * 100)),
  };
}

/** Replace {name} with its value; unknown names stay as written. */
export function fillPlaceholders(text: string, values: Record<string, string>): string {
  return text.replace(/\{([a-z_]+)\}/g, (whole, name: string) => (name in values ? values[name] : whole));
}
