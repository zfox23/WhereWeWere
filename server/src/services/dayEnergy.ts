/**
 * A day's "energy": how big a day it was compared with the user's own
 * normal, from 0 (a quiet day) to 1 (one of their biggest).
 *
 * Built from the day summary stats every plugin already produces, in four
 * groups:
 *   - movement: steps, active calories, workout, track and dive minutes
 *     (the strongest of these counts, so one long hike is a big day)
 *   - places: distinct places checked in
 *   - check-ins: moods, meals, notes, dives and tracks logged
 *   - listening: minutes of music
 * Each group is ranked against the same stat on the previous
 * ENERGY_BASELINE_DAYS days (a percentile), and the day's score is the mean
 * of the groups it has. Movement stats only count on days that have them
 * (a day without the watch or a track isn't a day of zero movement), so a
 * day with none of them is ranked on the other groups alone.
 */

import type { DaySummaries } from './daySummary';
import { addDays } from './daySummaryHelpers';

export const ENERGY_BASELINE_DAYS = 90;
/** Fewer baseline days than this with a value and the rank is a rough guess. */
const MIN_BASELINE = 7;

interface StatRef {
  plugin: string;
  key: string;
  /** A day without this stat counts as 0 (true for counts), or as unknown (watch data). */
  zeroWhenMissing: boolean;
}

interface Group {
  name: string;
  /** Each stat ranks separately; the group takes the highest rank. */
  stats?: StatRef[];
  /** Or one value summed from several stats. */
  sum?: StatRef[];
}

const s = (plugin: string, key: string, zeroWhenMissing = true): StatRef => ({ plugin, key, zeroWhenMissing });

export const ENERGY_GROUPS: Group[] = [
  {
    name: 'movement',
    stats: [
      s('health', 'steps', false),
      s('health', 'active_kcal', false),
      s('health', 'workout_minutes', false),
      s('tracks', 'moving_minutes', false),
      s('scuba', 'bottom_minutes', false),
    ],
  },
  { name: 'places', stats: [s('location', 'places')] },
  { name: 'checkins', sum: [s('mood', 'entries'), s('food', 'meals'), s('notes', 'notes'), s('scuba', 'dives'), s('tracks', 'tracks')] },
  { name: 'listening', stats: [s('music', 'minutes')] },
];

/** The stat's value on a day: a number, 0 for a missing count, or null when unknown. */
function statValue(summaries: DaySummaries, date: string, ref: StatRef): number | null {
  const stat = summaries[date]?.[ref.plugin]?.stats.find((x) => x.key === ref.key);
  const v = stat ? Number(stat.value) : Number.NaN;
  if (Number.isFinite(v)) return v;
  return ref.zeroWhenMissing ? 0 : null;
}

function groupValueFor(summaries: DaySummaries, date: string, refs: StatRef[]): number | null {
  let total: number | null = null;
  for (const ref of refs) {
    const v = statValue(summaries, date, ref);
    if (v !== null) total = (total ?? 0) + v;
  }
  return total;
}

/**
 * Where `value` falls among `baseline` (0..1, ties count half). Zero is
 * always 0: nothing happened. With too little history, any activity is 0.5.
 */
export function percentileRank(value: number, baseline: number[]): number {
  if (!(value > 0)) return 0;
  if (baseline.length < MIN_BASELINE) return 0.5;
  let below = 0;
  let equal = 0;
  for (const b of baseline) {
    if (b < value) below++;
    else if (b === value) equal++;
  }
  return (below + equal / 2) / baseline.length;
}

export interface DayEnergy {
  /** 0..1, or null when the day has no signal at all. */
  score: number | null;
  /** Each group's rank, for explaining the score. */
  parts: Record<string, number>;
}

/**
 * Energy for each of `dates`, given `summaries` covering those dates and the
 * ENERGY_BASELINE_DAYS before the first of them.
 */
export function dayEnergies(summaries: DaySummaries, dates: string[]): Record<string, DayEnergy> {
  const out: Record<string, DayEnergy> = {};
  for (const date of dates) {
    const baselineDates = Array.from({ length: ENERGY_BASELINE_DAYS }, (_, i) => addDays(date, i - ENERGY_BASELINE_DAYS));
    const parts: Record<string, number> = {};
    for (const group of ENERGY_GROUPS) {
      if (group.sum) {
        const v = groupValueFor(summaries, date, group.sum);
        if (v === null) continue;
        const base = baselineDates.map((d) => groupValueFor(summaries, d, group.sum!)).filter((x): x is number => x !== null);
        parts[group.name] = percentileRank(v, base);
        continue;
      }
      let best: number | null = null;
      for (const ref of group.stats ?? []) {
        const v = statValue(summaries, date, ref);
        if (v === null) continue;
        const base = baselineDates.map((d) => statValue(summaries, d, ref)).filter((x): x is number => x !== null);
        const r = percentileRank(v, base);
        best = best === null ? r : Math.max(best, r);
      }
      if (best !== null) parts[group.name] = best;
    }
    const ranks = Object.values(parts);
    out[date] = {
      score: ranks.length ? ranks.reduce((a, b) => a + b, 0) / ranks.length : null,
      parts,
    };
  }
  return out;
}
