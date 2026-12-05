/**
 * How wide each lane is at each moment, and where its centre sits.
 *
 * A lane is a thin band while nothing is happening in it and swells to full
 * width around its check-ins (held for a moment either side, then easing
 * back down). Lanes sit side by side, centred on the track, so as lanes
 * swell and shrink their neighbours shift sideways and the track undulates.
 */

import { HOUR_MS } from './timeScale';
import { LANE_WIDTH } from './track';

export interface Interval {
  start: number;
  end: number;
}

/** Width of an empty lane. */
export const MIN_LANE_WIDTH = 0.1;
/** Gap between neighbouring lanes. */
export const LANE_SPACING = 0.12;
/** Track length (world units) kept at full width either side of a check-in. */
const HOLD_UNITS = 0.7;
/** Track length over which a lane eases from full width to the thin band. */
const RAMP_UNITS = 3.5;

function smootherstep(w: number): number {
  return w * w * w * (w * (w * 6 - 15) + 10);
}

/** Sort and merge overlapping intervals. */
export function mergeIntervals(list: Interval[]): Interval[] {
  const sorted = list.filter((i) => Number.isFinite(i.start)).sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const i of sorted) {
    const end = Math.max(i.start, i.end);
    const last = out[out.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, end);
    else out.push({ start: i.start, end });
  }
  return out;
}

/** Distance (ms) from `t` to the nearest interval; 0 inside one. */
function distanceTo(list: Interval[], t: number): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].start <= t) lo = mid + 1;
    else hi = mid;
  }
  let best = Infinity;
  const before = list[lo - 1];
  if (before) best = t <= before.end ? 0 : t - before.end;
  const after = list[lo];
  if (after) best = Math.min(best, after.start - t);
  return best;
}

export interface LayoutAt {
  centres: number[];
  widths: number[];
  /** Half the track's total width. */
  half: number;
}

export class LaneLayout {
  private readonly lanes: Interval[][];
  private readonly holdMs: number;
  private readonly rampMs: number;
  private cache = new Map<number, LayoutAt>();

  /** `intervals[i]` are lane i's busy stretches (moments as zero-length intervals). */
  constructor(intervals: Interval[][], unitsPerHour: number) {
    this.lanes = intervals.map(mergeIntervals);
    this.holdMs = (HOLD_UNITS / unitsPerHour) * HOUR_MS;
    this.rampMs = (RAMP_UNITS / unitsPerHour) * HOUR_MS;
  }

  get count(): number {
    return this.lanes.length;
  }

  /** 0 (empty) .. 1 (full width) for lane `i` at `t`. */
  occupancy(i: number, t: number): number {
    const list = this.lanes[i];
    if (!list || list.length === 0) return 0;
    const d = distanceTo(list, t) - this.holdMs;
    if (d <= 0) return 1;
    if (d >= this.rampMs) return 0;
    return 1 - smootherstep(d / this.rampMs);
  }

  at(t: number): LayoutAt {
    const hit = this.cache.get(t);
    if (hit) return hit;
    const widths = this.lanes.map((_, i) => MIN_LANE_WIDTH + (LANE_WIDTH - MIN_LANE_WIDTH) * this.occupancy(i, t));
    const total = widths.reduce((a, b) => a + b, 0) + LANE_SPACING * Math.max(0, widths.length - 1);
    const centres: number[] = [];
    let x = -total / 2;
    for (const w of widths) {
      centres.push(x + w / 2);
      x += w + LANE_SPACING;
    }
    const layout = { centres, widths, half: total / 2 };
    if (this.cache.size > 20_000) this.cache.clear();
    this.cache.set(t, layout);
    return layout;
  }

  centre(i: number, t: number): number {
    return this.at(t).centres[i] ?? 0;
  }

  width(i: number, t: number): number {
    return this.at(t).widths[i] ?? MIN_LANE_WIDTH;
  }

  half(t: number): number {
    return this.at(t).half;
  }
}

/** A layout with no busy stretches (every lane thin), until data arrives. */
export function emptyLayout(count: number, unitsPerHour: number): LaneLayout {
  return new LaneLayout(Array.from({ length: count }, () => []), unitsPerHour);
}
