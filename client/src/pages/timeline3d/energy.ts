/**
 * A day's energy (0 = quiet, 1 = one of your biggest days) as a smooth
 * function of time, for shaping the track: energetic days turn wider and
 * more often, and rise and fall more.
 *
 * Scores come per local date. Each is softened toward its neighbours, then
 * the curve passes through each day's softened score at noon and eases
 * between noons (smootherstep), so the track's shape changes gradually.
 */

import { DAY_MS } from './timeScale';

/** Energy assumed for a day whose score hasn't loaded (or can't be known). */
export const NEUTRAL_ENERGY = 0.4;

export type EnergyFn = (ms: number) => number;

export const neutralEnergy: EnergyFn = () => NEUTRAL_ENERGY;

/** Day number of a 'YYYY-MM-DD' date (days since 1970-01-01). */
export function dayNumber(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

function smootherstep(w: number): number {
  return w * w * w * (w * (w * 6 - 15) + 10);
}

/**
 * An energy function from per-date scores (null = no signal that day, read
 * as 0). `tzOffsetMs` is the browser's offset from UTC, fixed so the
 * function is cheap and stable (a DST hour doesn't matter for a curve).
 */
export function energyCurve(
  scores: Map<string, number | null>,
  tzOffsetMs = -new Date().getTimezoneOffset() * 60_000,
): EnergyFn {
  const byDay = new Map<number, number>();
  for (const [date, score] of scores) byDay.set(dayNumber(date), Math.max(0, Math.min(1, score ?? 0)));
  const raw = (day: number) => byDay.get(day) ?? NEUTRAL_ENERGY;
  const soft = new Map<number, number>();
  const softened = (day: number) => {
    let v = soft.get(day);
    if (v === undefined) {
      v = 0.25 * raw(day - 1) + 0.5 * raw(day) + 0.25 * raw(day + 1);
      soft.set(day, v);
    }
    return v;
  };
  return (ms: number) => {
    // Days measured from local noon: position p in [n, n + 1) lies between
    // the noons of day n and day n + 1.
    const p = (ms + tzOffsetMs) / DAY_MS - 0.5;
    const n = Math.floor(p);
    const w = smootherstep(p - n);
    return softened(n) * (1 - w) + softened(n + 1) * w;
  };
}
