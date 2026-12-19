/**
 * My Future — the period a forecast covers, in the user's zone.
 *
 *   week     today + 6 days    buckets per day      history: last 60 days
 *   month    today + 29 days   buckets per day      history: last 120 days
 *   quarter  today + 90 days   buckets per ISO week history: last 365 days
 *
 * Every horizon also looks at the same dates one and two years earlier.
 */

import { isValidTimeZone, localDateInZone, wallTimeToUtcMs, zoneOffsetMinutes } from 'wwp-shared';

export type Horizon = 'week' | 'month' | 'quarter';
export const HORIZONS: Horizon[] = ['week', 'month', 'quarter'];

export interface Bucket {
  /** YYYY-MM-DD: the day, or the first day of the week inside the period. */
  key: string;
  /** "Sat Dec 20" or "Week of Dec 22". */
  label: string;
  /** Inclusive local dates. */
  from: string;
  to: string;
}

export interface Period {
  horizon: Horizon;
  timezone: string;
  /** Inclusive local dates. */
  from: string;
  to: string;
  /** Instants: local midnight starting `from`, local midnight after `to`. */
  fromIso: string;
  toIso: string;
  buckets: Bucket[];
  bucketKind: 'day' | 'week';
  historyFrom: string;
  historyTo: string;
  historyDays: number;
  priorYears: { years: number; from: string; to: string }[];
}

const LENGTH_DAYS: Record<Horizon, number> = { week: 7, month: 30, quarter: 91 };
const HISTORY_DAYS: Record<Horizon, number> = { week: 60, month: 120, quarter: 365 };

export const HORIZON_LABEL: Record<Horizon, string> = {
  week: 'the next week',
  month: 'the next month',
  quarter: 'the next 3 months',
};

export function isHorizon(value: unknown): value is Horizon {
  return typeof value === 'string' && (HORIZONS as string[]).includes(value);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** 0 = Monday ... 6 = Sunday. */
export function isoWeekday(date: string): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function weekdayName(date: string): string {
  return WEEKDAYS[isoWeekday(date)];
}

export function shortDate(date: string): string {
  return `${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8, 10))}`;
}

/** The same calendar date `years` earlier (Feb 29 becomes Feb 28). */
export function shiftYears(date: string, years: number): string {
  const y = Number(date.slice(0, 4)) - years;
  const md = date.slice(5);
  if (md === '02-29') {
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return `${y}-${leap ? '02-29' : '02-28'}`;
  }
  return `${y}-${md}`;
}

export function localMidnightIso(date: string, timezone: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(wallTimeToUtcMs(y, m, d, 0, 0, 0, 0, timezone)).toISOString();
}

/** Today's local date in a zone. */
export function todayIn(timezone: string, now = Date.now()): string {
  return localDateInZone(now, timezone);
}

/** The period of a forecast that starts on `from` (a local date). */
export function periodFrom(horizon: Horizon, timezone: string, from: string): Period {
  const to = addDays(from, LENGTH_DAYS[horizon] - 1);
  const buckets: Bucket[] = [];
  if (horizon === 'quarter') {
    let start = from;
    while (start <= to) {
      const weekEnd = addDays(start, 6 - isoWeekday(start));
      const end = weekEnd > to ? to : weekEnd;
      buckets.push({ key: start, label: `Week of ${shortDate(start)}`, from: start, to: end });
      start = addDays(end, 1);
    }
  } else {
    for (let d = from; d <= to; d = addDays(d, 1)) {
      buckets.push({ key: d, label: `${weekdayName(d)} ${shortDate(d)}`, from: d, to: d });
    }
  }
  const historyDays = HISTORY_DAYS[horizon];
  return {
    horizon,
    timezone,
    from,
    to,
    fromIso: localMidnightIso(from, timezone),
    toIso: localMidnightIso(addDays(to, 1), timezone),
    buckets,
    bucketKind: horizon === 'quarter' ? 'week' : 'day',
    historyFrom: addDays(from, -historyDays),
    historyTo: addDays(from, -1),
    historyDays,
    priorYears: [1, 2].map((years) => ({ years, from: shiftYears(from, years), to: shiftYears(to, years) })),
  };
}

/** The period of a forecast asked for now. */
export function periodFor(horizon: Horizon, timezone: string, now = Date.now()): Period {
  return periodFrom(horizon, timezone, todayIn(timezone, now));
}

/** The bucket a local date falls in, or null outside the period. */
export function bucketOf(period: Period, date: string): Bucket | null {
  return period.buckets.find((b) => b.from <= date && date <= b.to) ?? null;
}

/** Local date and "HH:MM" of an instant in a zone (UTC when the zone is unknown). */
export function localDateTime(at: string | number | Date, timezone: string | null): { date: string; time: string; hour: number } {
  const ms = typeof at === 'number' ? at : new Date(at).getTime();
  const zone = timezone && isValidTimeZone(timezone) ? timezone : 'UTC';
  const wall = new Date(ms + zoneOffsetMinutes(ms, zone) * 60000).toISOString();
  return { date: wall.slice(0, 10), time: wall.slice(11, 16), hour: Number(wall.slice(11, 13)) };
}

/** Inclusive list of local dates. */
export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
