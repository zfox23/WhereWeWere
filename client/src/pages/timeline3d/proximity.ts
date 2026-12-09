/**
 * How far apart two people's tracks sit in the 3D view, from how far apart
 * they really were (see the server's services/proximity.ts): side by side
 * when together, drifting out as the real distance grows (on a log scale),
 * and at a middling distance when there's nothing to go on.
 */

import type { Proximity } from '../../api/client';
import type { Interval } from './laneLayout';

/** Gap between tracks when together, and when furthest apart (world units). */
export const NEAR_GAP = 0.45;
export const FAR_GAP = 4.5;
/** How far below yours another person's track sinks when you were furthest apart (world units). */
export const SINK_DEPTH = 3;
/** Real distances mapped onto the gap: this close is "together", this far is as far as it goes. */
const NEAR_METERS = 250;
const FAR_METERS = 50_000;
/** Farness with nothing to go on. */
export const UNKNOWN_FARNESS = 0.8;
/** How far in time a sample speaks for (the weight halves about here). */
const REACH_MS = 50 * 60_000;
/** Samples further from t than this are ignored. */
const SEARCH_MS = 3 * 60 * 60_000;
/** Tracks ease together over this long before a together span (and apart after). */
const TOGETHER_RAMP_MS = 25 * 60_000;

/** 0 (together, or within NEAR_METERS) .. 1 (FAR_METERS or more). */
export function farnessOfMeters(d: number): number {
  if (!(d > NEAR_METERS)) return 0;
  const f = Math.log(d / NEAR_METERS) / Math.log(FAR_METERS / NEAR_METERS);
  return Math.min(1, Math.max(0, f));
}

function smooth(x: number): number {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
}

export interface PairProximity {
  samples: Proximity['samples'];
  together: Interval[];
}

/** Merge proximity results for one pair from several windows (samples sorted, de-duplicated). */
export function mergeProximity(parts: Proximity[]): PairProximity {
  const seen = new Set<string>();
  const samples: Proximity['samples'] = [];
  for (const p of parts) {
    for (const s of p.samples) {
      const key = `${s.t}:${s.d}`;
      if (seen.has(key)) continue;
      seen.add(key);
      samples.push(s);
    }
  }
  samples.sort((a, b) => a.t - b.t);
  const together = parts
    .flatMap((p) => p.together.map((s) => ({ start: s.start, end: s.end })))
    .sort((a, b) => a.start - b.start);
  const merged: Interval[] = [];
  for (const span of together) {
    const last = merged[merged.length - 1];
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end);
    else merged.push({ ...span });
  }
  return { samples, together: merged };
}

/**
 * Farness at `t`, 0..1: a weighted average (in log distance) of the
 * samples near t, each counting less the further away in time it is and the
 * rougher it is; blended toward UNKNOWN_FARNESS when there's little to go
 * on, and pulled to 0 in and just around together spans.
 */
export function farnessAt(p: PairProximity, t: number): number {
  const { samples } = p;
  let lo = 0;
  let hi = samples.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t < t - SEARCH_MS) lo = mid + 1;
    else hi = mid;
  }
  let weight = 0;
  let sum = 0;
  for (let i = lo; i < samples.length && samples[i].t <= t + SEARCH_MS; i++) {
    const s = samples[i];
    const near = (t - s.t) / REACH_MS;
    const rough = s.dt / (2 * REACH_MS);
    const w = Math.exp(-near * near) * Math.exp(-rough * rough);
    weight += w;
    sum += w * farnessOfMeters(s.d);
  }
  const known = weight > 0 ? sum / weight : UNKNOWN_FARNESS;
  const confidence = Math.min(1, weight / 0.6);
  let f = UNKNOWN_FARNESS + (known - UNKNOWN_FARNESS) * confidence;
  // Together: right alongside, easing in and out.
  let toTogether = Infinity;
  for (const span of p.together) {
    if (t >= span.start && t <= span.end) {
      toTogether = 0;
      break;
    }
    toTogether = Math.min(toTogether, t < span.start ? span.start - t : t - span.end);
  }
  if (toTogether < TOGETHER_RAMP_MS) f = Math.min(f, smooth(toTogether / TOGETHER_RAMP_MS) * f);
  return f;
}

/** The gap function for a track: `far` scales the furthest it drifts (crowded sides drift less). */
export function gapFor(p: PairProximity | null, far = FAR_GAP): (t: number) => number {
  if (!p) return () => NEAR_GAP + (far - NEAR_GAP) * UNKNOWN_FARNESS;
  return (t) => NEAR_GAP + (far - NEAR_GAP) * farnessAt(p, t);
}

/** How far below the main track another track sits over time: level while together, sinking as you drift apart. */
export function depthFor(p: PairProximity | null, depth = SINK_DEPTH): (t: number) => number {
  if (!p) return () => depth * UNKNOWN_FARNESS;
  return (t) => depth * farnessAt(p, t);
}
