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

/**
 * Where two sets of lanes' busy stretches (each merged, see mergeIntervals)
 * differ: every stretch in one but not the other. Lane widths only change
 * within reach (see LaneLayout.reachMs) of these.
 */
export function laneChanges(before: Interval[][], after: Interval[][]): Interval[] {
  const out: Interval[] = [];
  const key = (i: Interval) => `${i.start}:${i.end}`;
  after.forEach((list, lane) => {
    const was = before[lane] ?? [];
    const had = new Set(was.map(key));
    const has = new Set(list.map(key));
    for (const i of list) if (!had.has(key(i))) out.push(i);
    for (const i of was) if (!has.has(key(i))) out.push(i);
  });
  return out;
}

export interface LayoutAt {
  centres: number[];
  widths: number[];
  /** Half the main track's width (the lanes not in a group). */
  half: number;
  /**
   * Each group's inner and outer edge (signed x; see LaneGroup), where its
   * zone starts (|x| from half way across the gap inside it), and how far
   * it has sunk.
   */
  groups: { inner: number; outer: number; zoneFrom: number; depth: number }[];
}

/**
 * A set of lanes beside the main track: someone else's track. Its lanes
 * are `first..first+count-1` (after the main track's lanes), and it sits
 * `gap(t)` out from whatever is inside it on its side (the main track, or
 * the group before it on that side), so it can drift toward and away.
 */
export interface LaneGroup {
  first: number;
  count: number;
  /** 1: right of the main track; -1: left. */
  side: 1 | -1;
  gap: (t: number) => number;
  /** The most `gap` ever is (for the widest the whole thing can get). */
  maxGap: number;
  /** How far below the main track it sits at t (0: level). */
  depth?: (t: number) => number;
  /** The most `depth` ever is. */
  maxDepth?: number;
}

export class LaneLayout {
  private readonly lanes: Interval[][];
  private readonly holdMs: number;
  private readonly rampMs: number;
  private cache = new Map<number, LayoutAt>();
  readonly groups: LaneGroup[];
  /** Lanes of the main track (the first ones, before any group's). */
  private readonly mainCount: number;

  /**
   * `intervals[i]` are lane i's busy stretches (moments as zero-length
   * intervals). `groups` are other tracks beside the main one; their lanes
   * come after the main track's.
   */
  constructor(intervals: Interval[][], unitsPerHour: number, groups: LaneGroup[] = []) {
    this.lanes = intervals.map(mergeIntervals);
    this.holdMs = (HOLD_UNITS / unitsPerHour) * HOUR_MS;
    this.rampMs = (RAMP_UNITS / unitsPerHour) * HOUR_MS;
    this.groups = groups;
    this.mainCount = groups.length ? Math.min(...groups.map((g) => g.first)) : intervals.length;
  }

  /** The deepest any group can sink. */
  /** How far (ms) from a busy stretch a lane's width still feels it. */
  get reachMs(): number {
    return this.holdMs + this.rampMs;
  }

  get maxDepth(): number {
    return Math.max(0, ...this.groups.map((g) => g.maxDepth ?? 0));
  }

  /**
   * The furthest any lane can ever be from the centreline: every lane at
   * full width and every group at its furthest.
   */
  get maxExtent(): number {
    const full = (n: number) => n * LANE_WIDTH + LANE_SPACING * Math.max(0, n - 1);
    const mainHalf = full(this.mainCount) / 2;
    let best = mainHalf;
    for (const side of [1, -1] as const) {
      let edge = mainHalf;
      for (const g of this.groups) if (g.side === side) edge += g.maxGap + full(g.count);
      best = Math.max(best, edge);
    }
    return best;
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
    const spanOf = (first: number, count: number) =>
      widths.slice(first, first + count).reduce((a, b) => a + b, 0) + LANE_SPACING * Math.max(0, count - 1);
    const total = spanOf(0, this.mainCount);
    const centres: number[] = new Array(widths.length).fill(0);
    let x = -total / 2;
    for (let i = 0; i < this.mainCount; i++) {
      centres[i] = x + widths[i] / 2;
      x += widths[i] + LANE_SPACING;
    }
    // Groups stack outward on their side, each `gap` out from the last edge.
    const edges = { 1: total / 2, [-1]: total / 2 } as Record<1 | -1, number>;
    const groups = this.groups.map((g) => {
      const width = spanOf(g.first, g.count);
      const gap = Math.max(0, g.gap(t));
      const zoneFrom = edges[g.side] + gap / 2;
      const inner = edges[g.side] + gap;
      const outer = inner + width;
      edges[g.side] = outer;
      // Lanes run left to right whichever side the group is on.
      let lx = g.side === 1 ? inner : -outer;
      for (let i = g.first; i < g.first + g.count; i++) {
        centres[i] = lx + widths[i] / 2;
        lx += widths[i] + LANE_SPACING;
      }
      return { inner: g.side * inner, outer: g.side * outer, zoneFrom, depth: Math.max(0, g.depth?.(t) ?? 0) };
    });
    const layout = { centres, widths, half: total / 2, groups };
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

  /** Half the main track's width. */
  half(t: number): number {
    return this.at(t).half;
  }

  /**
   * How far out (|x|) the outermost track on `side` (1: right, -1: left)
   * reaches at `t`: the main track's edge, or the furthest group's outer
   * edge on that side.
   */
  outerEdge(t: number, side: 1 | -1): number {
    const at = this.at(t);
    let edge = at.half;
    this.groups.forEach((g, i) => {
      if (g.side === side) edge = Math.max(edge, Math.abs(at.groups[i].outer));
    });
    return edge;
  }

  /** Group `g`'s inner and outer edges (signed x) at `t`, and how far it has sunk. */
  groupEdges(g: number, t: number): { inner: number; outer: number; depth: number } {
    return this.at(t).groups[g] ?? { inner: 0, outer: 0, depth: 0 };
  }

  /**
   * The drop (0 or negative) of a point `x` across at `t`: a group's zone
   * (from half way across the gap inside it, outward) sinks with it; the
   * main track and the near half of each gap stay level.
   */
  sinkAt(x: number, t: number): number {
    if (this.groups.length === 0) return 0;
    const side = x >= 0 ? 1 : -1;
    const ax = Math.abs(x);
    const at = this.at(t);
    let depth = 0;
    let from = -Infinity;
    this.groups.forEach((g, i) => {
      const z = at.groups[i];
      if (g.side === side && ax >= z.zoneFrom && z.zoneFrom > from) {
        from = z.zoneFrom;
        depth = z.depth;
      }
    });
    return -depth;
  }
}

/** A layout with no busy stretches (every lane thin), until data arrives. */
export function emptyLayout(count: number, unitsPerHour: number): LaneLayout {
  return new LaneLayout(Array.from({ length: count }, () => []), unitsPerHour);
}
