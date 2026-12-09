/**
 * How far apart two people's tracks sit in the 3D view, from how far apart
 * they really were (see the server's services/proximity.ts): side by side
 * when together, drifting out and sinking far below as the real distance
 * grows (on a log scale), and far away when there's nothing to go on.
 * Most of the distance is depth: sideways, the curve's tightest turns only
 * leave room for a few units before a track would fold over itself.
 */

import type { Proximity } from '../../api/client';
import type { Interval } from './laneLayout';

/** Gap between tracks when together, and when furthest apart (world units). */
export const NEAR_GAP = 0.45;
export const FAR_GAP = 6;
/** How far below yours another person's track sinks when you were furthest apart (world units). */
export const SINK_DEPTH = 24;
/**
 * Around a together span a track stays level and alongside for this long
 * either side (sparse sightings make spans short; better to look together
 * a little too long than to spike up and straight back down)...
 */
const TOGETHER_HOLD_MS = 6 * 60 * 60_000;
/** ...then sinks over this long (an S-curve), and rises the same way before one. */
const DEPTH_RAMP_MS = 24 * 60 * 60_000;
/** Depth follows farness averaged over about this long either side, so it rolls rather than jumps. */
const DEPTH_SMOOTH_MS = 90 * 60_000;
/** Real distances mapped onto the gap: this close is "together", this far is as far as it goes. */
const NEAR_METERS = 250;
const FAR_METERS = 50_000;
/** Farness with nothing to go on: as far as it goes. */
export const UNKNOWN_FARNESS = 1;
/** How far in time a sample speaks for (the weight halves about here). */
const REACH_MS = 50 * 60_000;
/** Samples further from t than this are ignored. */
const SEARCH_MS = 3 * 60 * 60_000;
/** Sideways, tracks ease together over this long before a together span's hold (and apart after). */
const TOGETHER_RAMP_MS = 24 * 60 * 60_000;
/** Together spans at most this far apart count as together all the way between (for level, not bridges). */
const TOGETHER_FILL_MS = 24 * 60 * 60_000;

/**
 * How much of the farness shows at `toTogether` from a together span:
 * none within the hold, then easing in over `rampMs`.
 */
function togetherPull(toTogether: number, rampMs: number): number {
  if (toTogether <= TOGETHER_HOLD_MS) return 0;
  return smooth((toTogether - TOGETHER_HOLD_MS) / rampMs);
}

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
  /** Confirmed together spans (bridged in the view). */
  together: Interval[];
  /** Where the track counts as together for its level: the spans with gaps up to TOGETHER_FILL_MS filled. */
  level?: Interval[];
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
  const level: Interval[] = [];
  for (const span of merged) {
    const last = level[level.length - 1];
    if (last && span.start - last.end <= TOGETHER_FILL_MS) last.end = Math.max(last.end, span.end);
    else level.push({ ...span });
  }
  return { samples, together: merged, level };
}

/**
 * Farness at `t`, 0..1: a weighted average (in log distance) of the
 * samples near t, each counting less the further away in time it is and the
 * rougher it is; blended toward UNKNOWN_FARNESS when there's little to go
 * on, and pulled to 0 in and just around together spans.
 */
export function farnessAt(p: PairProximity, t: number, rampMs = TOGETHER_RAMP_MS): number {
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
  const toTogether = timeToTogether(p, t);
  if (toTogether < TOGETHER_HOLD_MS + rampMs) f = Math.min(f, togetherPull(toTogether, rampMs) * f);
  return f;
}

/** Time from t to the nearest together span (0 inside one; Infinity with none). */
function timeToTogether(p: PairProximity, t: number): number {
  let best = Infinity;
  for (const span of p.level ?? p.together) {
    if (t >= span.start && t <= span.end) return 0;
    best = Math.min(best, t < span.start ? span.start - t : t - span.end);
  }
  return best;
}

/** The gap function for a track: `far` scales the furthest it drifts (crowded sides drift less). */
export function gapFor(p: PairProximity | null, far = FAR_GAP): (t: number) => number {
  if (!p) return () => NEAR_GAP + (far - NEAR_GAP) * UNKNOWN_FARNESS;
  return (t) => NEAR_GAP + (far - NEAR_GAP) * farnessAt(p, t);
}

/** How far below the main track another track sits over time: level while together, sinking as you drift apart. */
export function depthFor(p: PairProximity | null, depth = SINK_DEPTH): (t: number) => number {
  if (!p) return () => depth * UNKNOWN_FARNESS;
  return (t) => {
    const toTogether = timeToTogether(p, t);
    if (toTogether <= TOGETHER_HOLD_MS) return 0;
    // Farness averaged over a few hours, so a deep track rolls up and down.
    let sum = 0;
    let weight = 0;
    for (let k = -4; k <= 4; k++) {
      const w = Math.exp(-(k * k) / 8);
      sum += w * farnessAt(p, t + (k * DEPTH_SMOOTH_MS) / 4, DEPTH_RAMP_MS);
      weight += w;
    }
    const f = Math.min(sum / weight, togetherPull(toTogether, DEPTH_RAMP_MS));
    return depth * f;
  };
}

export interface ProximityExplanation {
  /** The sample nearest in time to t (distance m, sighting gap ms, how far from t ms). */
  nearest: { d: number; dt: number; offset: number } | null;
  /** Samples within the search window either side of t. */
  nearby: number;
  /** How much the samples near t count (1: fully known). */
  confidence: number;
  /** Their weighted estimate (0..1) before blending with unknown, or null without samples. */
  known: number | null;
  /** Time to the nearest together span (0 inside one). */
  toTogether: number;
  farness: number;
}

/** Why the farness at t is what it is (the 3D view's proximity debug readout). */
export function explainAt(p: PairProximity | null, t: number): ProximityExplanation {
  if (!p) return { nearest: null, nearby: 0, confidence: 0, known: null, toTogether: Infinity, farness: UNKNOWN_FARNESS };
  let nearest: ProximityExplanation['nearest'] = null;
  let nearby = 0;
  let weight = 0;
  let sum = 0;
  for (const s of p.samples) {
    const offset = s.t - t;
    if (!nearest || Math.abs(offset) < Math.abs(nearest.offset)) nearest = { d: s.d, dt: s.dt, offset };
    if (Math.abs(offset) > SEARCH_MS) continue;
    nearby++;
    const near = offset / REACH_MS;
    const rough = s.dt / (2 * REACH_MS);
    const w = Math.exp(-near * near) * Math.exp(-rough * rough);
    weight += w;
    sum += w * farnessOfMeters(s.d);
  }
  return {
    nearest,
    nearby,
    confidence: Math.min(1, weight / 0.6),
    known: weight > 0 ? sum / weight : null,
    toTogether: timeToTogether(p, t),
    farness: farnessAt(p, t),
  };
}
