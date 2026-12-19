/**
 * My Future — deterministic stats that keep the forecast grounded: the
 * user's routines, how mood/sleep/energy usually go by weekday, how often
 * they keep recurring plans, and how busy each part of the period looks.
 */

import type { PlannedEvent } from 'wwp-shared';
import { allPlugins } from '../../plugins/registry';
import { queryTimeline } from '../../routes/timeline';
import { gatherDaySummaries, type DaySummaries } from '../daySummary';
import { dayEnergies, ENERGY_BASELINE_DAYS } from '../dayEnergy';
import { addDays, bucketOf, datesBetween, isoWeekday, localDateTime, type Period } from './periods';

/** Types whose check-ins say nothing routine-like (or are covered by the weekday stats). */
const NOT_ROUTINES = new Set(['music', 'mood', 'sleep', 'health', 'notes', 'calendar']);
const MAX_TIMELINE_ROWS = 20_000;
const TIMELINE_PAGE = 500;
const SUMMARY_CHUNK = 120;
/** Weekday stats look back at most this far (day summaries are not cheap). */
const MAX_STATS_DAYS = 120;
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

export interface Routine {
  type: string;
  label: string;
  count: number;
  /** Share of the history's weeks it happened in (0..1). */
  weekly_share: number;
  /** Weekdays it usually happens on (most common first). */
  weekdays: string[];
  time_of_day: TimeOfDay;
  last_seen: string;
}

export interface WeekdayBaseline {
  weekday: string;
  mood: number | null;
  energy: number | null;
  sleep_minutes: number | null;
  days: number;
}

export interface SeriesAttendance {
  series_key: string;
  title: string;
  attended: number;
  missed: number;
  unknown: number;
}

export interface BucketLoad {
  key: string;
  events: number;
  busy_minutes: number;
}

export interface Patterns {
  routines: Routine[];
  weekdays: WeekdayBaseline[];
  overall: { mood: number | null; energy: number | null; sleep_minutes: number | null; days: number };
  attendance: SeriesAttendance[];
  load: BucketLoad[];
}

export interface DayMetrics {
  mood: number | null;
  energy: number | null;
  sleep_minutes: number | null;
}

/** The text a timeline row is known by (venue, track, title, dish...). */
export function timelineLabel(row: Record<string, any>): string | null {
  const data = (row.data ?? {}) as Record<string, unknown>;
  const candidates = [row.venue_name, row.track_name, row.media_title, data.title, data.name, data.dish, data.site, data.activity];
  for (const c of candidates) if (typeof c === 'string' && c.trim()) return c.trim().slice(0, 120);
  return null;
}

function timeOfDay(hour: number): TimeOfDay {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'night';
}

function round(value: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

function mean(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

/** Every timeline row of the user's in [from, to] (local dates), newest first, capped. */
export async function timelineRows(userId: string, from: string, to: string, types: Set<string> | null = null): Promise<any[]> {
  const out: any[] = [];
  for (let offset = 0; offset < MAX_TIMELINE_ROWS; offset += TIMELINE_PAGE) {
    const rows = await queryTimeline({
      sources: [{ userId, types: null }],
      from,
      to,
      q: null,
      companion: null,
      types,
      pluginFilterParams: new Map(),
      limit: TIMELINE_PAGE,
      offset,
    });
    out.push(...rows);
    if (rows.length < TIMELINE_PAGE) break;
  }
  return out;
}

/** Recurring (type, label) pairs in the rows, most regular first. */
export function findRoutines(rows: any[], historyFrom: string, historyTo: string, limit = 25): Routine[] {
  const weeks = Math.max(1, Math.round(datesBetween(historyFrom, historyTo).length / 7));
  const groups = new Map<string, { type: string; label: string; count: number; weeks: Set<string>; weekdays: number[]; hours: number[]; last: string }>();
  for (const row of rows) {
    if (NOT_ROUTINES.has(row.type)) continue;
    const label = timelineLabel(row);
    if (!label) continue;
    const { date, hour } = localDateTime(row.checked_in_at, row.timezone ?? null);
    const key = `${row.type}\u0000${label.toLowerCase()}`;
    let g = groups.get(key);
    if (!g) {
      g = { type: row.type, label, count: 0, weeks: new Set(), weekdays: [0, 0, 0, 0, 0, 0, 0], hours: [], last: date };
      groups.set(key, g);
    }
    g.count++;
    const wd = isoWeekday(date);
    g.weeks.add(addDays(date, -wd));
    g.weekdays[wd]++;
    g.hours.push(hour);
    if (date > g.last) g.last = date;
  }
  return [...groups.values()]
    .filter((g) => g.count >= 3 && g.weeks.size >= 2)
    .map((g): Routine => {
      const order = g.weekdays
        .map((n, i) => ({ n, i }))
        .filter((x) => x.n > 0 && x.n >= g.count * 0.2)
        .sort((a, b) => b.n - a.n)
        .slice(0, 3)
        .map((x) => WEEKDAYS[x.i]);
      const hours = [...g.hours].sort((a, b) => a - b);
      return {
        type: g.type,
        label: g.label,
        count: g.count,
        weekly_share: round(Math.min(1, g.weeks.size / weeks), 2),
        weekdays: order,
        time_of_day: timeOfDay(hours[Math.floor(hours.length / 2)]),
        last_seen: g.last,
      };
    })
    .sort((a, b) => b.weekly_share - a.weekly_share || b.count - a.count)
    .slice(0, limit);
}

/** Day summaries for `dates` plus the baseline days energy needs, fetched in chunks. */
async function summariesFor(userId: string, dates: string[]): Promise<DaySummaries> {
  if (dates.length === 0) return {};
  const sorted = [...dates].sort();
  const all = datesBetween(addDays(sorted[0], -ENERGY_BASELINE_DAYS), sorted[sorted.length - 1]);
  const out: DaySummaries = {};
  for (let i = 0; i < all.length; i += SUMMARY_CHUNK) {
    Object.assign(out, await gatherDaySummaries(userId, all.slice(i, i + SUMMARY_CHUNK), false));
  }
  return out;
}

function statOf(summaries: DaySummaries, date: string, plugin: string, key: string): number | null {
  const stat = summaries[date]?.[plugin]?.stats.find((s) => s.key === key);
  const v = stat ? Number(stat.value) : Number.NaN;
  return Number.isFinite(v) ? v : null;
}

/** Mood (1–5 average), energy (0–1) and sleep minutes for each date. */
export async function dayMetrics(userId: string, dates: string[]): Promise<Record<string, DayMetrics>> {
  const summaries = await summariesFor(userId, dates);
  const energies = dayEnergies(summaries, dates);
  const out: Record<string, DayMetrics> = {};
  for (const date of dates) {
    out[date] = {
      mood: statOf(summaries, date, 'mood', 'avg_mood'),
      energy: energies[date]?.score ?? null,
      sleep_minutes: statOf(summaries, date, 'sleep', 'minutes'),
    };
  }
  return out;
}

export function weekdayBaselines(metrics: Record<string, DayMetrics>): { weekdays: WeekdayBaseline[]; overall: Patterns['overall'] } {
  const per = WEEKDAYS.map(() => ({ mood: [] as number[], energy: [] as number[], sleep: [] as number[], days: 0 }));
  const all = { mood: [] as number[], energy: [] as number[], sleep: [] as number[], days: 0 };
  for (const [date, m] of Object.entries(metrics)) {
    if (m.mood === null && m.energy === null && m.sleep_minutes === null) continue;
    const p = per[isoWeekday(date)];
    p.days++;
    all.days++;
    if (m.mood !== null) { p.mood.push(m.mood); all.mood.push(m.mood); }
    if (m.energy !== null) { p.energy.push(m.energy); all.energy.push(m.energy); }
    if (m.sleep_minutes !== null) { p.sleep.push(m.sleep_minutes); all.sleep.push(m.sleep_minutes); }
  }
  const r = (v: number | null, d: number) => (v === null ? null : round(v, d));
  return {
    weekdays: per.map((p, i) => ({
      weekday: WEEKDAYS[i],
      mood: r(mean(p.mood), 2),
      energy: r(mean(p.energy), 2),
      sleep_minutes: r(mean(p.sleep), 0),
      days: p.days,
    })),
    overall: { mood: r(mean(all.mood), 2), energy: r(mean(all.energy), 2), sleep_minutes: r(mean(all.sleep), 0), days: all.days },
  };
}

/** How often each repeating plan was kept, from past events with known attendance. */
export function seriesAttendance(events: PlannedEvent[]): SeriesAttendance[] {
  const groups = new Map<string, SeriesAttendance>();
  for (const e of events) {
    if (!e.attendance) continue;
    let g = groups.get(e.series_key);
    if (!g) {
      g = { series_key: e.series_key, title: e.title, attended: 0, missed: 0, unknown: 0 };
      groups.set(e.series_key, g);
    }
    g[e.attendance]++;
  }
  return [...groups.values()]
    .filter((g) => g.attended + g.missed + g.unknown >= 2)
    .sort((a, b) => b.attended + b.missed + b.unknown - (a.attended + a.missed + a.unknown))
    .slice(0, 40);
}

/** The local date an event starts on (clamped to the period for ones already under way). */
export function eventDate(event: PlannedEvent, period: Period): string {
  const date = event.all_day && event.start_date ? event.start_date : localDateTime(event.starts_at, period.timezone).date;
  return date < period.from ? period.from : date;
}

export function bucketLoad(events: PlannedEvent[], period: Period): BucketLoad[] {
  const load = new Map(period.buckets.map((b) => [b.key, { key: b.key, events: 0, busy_minutes: 0 }]));
  for (const e of events) {
    const bucket = bucketOf(period, eventDate(e, period));
    if (!bucket) continue;
    const l = load.get(bucket.key)!;
    l.events++;
    if (!e.all_day) {
      const minutes = (new Date(e.ends_at).getTime() - new Date(e.starts_at).getTime()) / 60000;
      if (minutes > 0) l.busy_minutes += Math.min(minutes, 24 * 60);
    }
  }
  return [...load.values()].map((l) => ({ ...l, busy_minutes: Math.round(l.busy_minutes) }));
}

/** Every planned-events provider (calendar), for features that span plugins. */
export function plannedProviders() {
  return allPlugins()
    .filter((p) => p.server.planned)
    .map((p) => ({ id: p.id, hook: p.server.planned! }));
}

/** Planned events from every provider overlapping [fromIso, toIso). */
export async function listPlanned(
  userId: string,
  fromIso: string,
  toIso: string,
  opts: { forecast?: boolean } = {},
): Promise<(PlannedEvent & { plugin: string })[]> {
  const lists = await Promise.all(
    plannedProviders().map(async ({ id, hook }) => {
      try {
        return (await hook.list(userId, fromIso, toIso, opts)).map((e) => ({ ...e, plugin: id }));
      } catch (err) {
        console.error(`Plugin "${id}" planned.list failed:`, err);
        return [];
      }
    }),
  );
  return lists.flat().sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

export async function hasPlannedSources(userId: string, opts: { forecast?: boolean } = {}): Promise<boolean> {
  for (const { id, hook } of plannedProviders()) {
    try {
      if (await hook.hasSources(userId, opts)) return true;
    } catch (err) {
      console.error(`Plugin "${id}" planned.hasSources failed:`, err);
    }
  }
  return false;
}

/** Everything deterministic the forecast is built on. */
export async function computePatterns(
  userId: string,
  period: Period,
  upcoming: PlannedEvent[],
  pastPlanned: PlannedEvent[],
): Promise<Patterns> {
  const rows = await timelineRows(userId, period.historyFrom, period.historyTo);
  const statsFrom = addDays(period.historyTo, -(Math.min(period.historyDays, MAX_STATS_DAYS) - 1));
  const metrics = await dayMetrics(userId, datesBetween(statsFrom, period.historyTo));
  const { weekdays, overall } = weekdayBaselines(metrics);
  return {
    routines: findRoutines(rows, period.historyFrom, period.historyTo),
    weekdays,
    overall,
    attendance: seriesAttendance(pastPlanned),
    load: bucketLoad(upcoming, period),
  };
}

/** The usual mood and energy for a bucket: its weekday's for days, the overall average for weeks. */
export function bucketBaseline(patterns: Patterns, period: Period, key: string): { mood: number | null; energy: number | null } {
  if (period.bucketKind === 'day') {
    const wd = patterns.weekdays[isoWeekday(key)];
    return { mood: wd?.mood ?? patterns.overall.mood, energy: wd?.energy ?? patterns.overall.energy };
  }
  return { mood: patterns.overall.mood, energy: patterns.overall.energy };
}
