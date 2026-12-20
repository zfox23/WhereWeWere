/**
 * Band Class — edits to the era boundaries (pure; the era bar uses them).
 * Segments are in order; each runs to the next one's start.
 */

import { monthRange, segmentIdFor, type BandSegment } from './state';

/** Split a segment so a new one starts at `month` (inside it, not its first month). */
export function splitSegment(segs: BandSegment[], id: string, month: string, lastMonth: string): BandSegment[] {
  const i = segs.findIndex((s) => s.id === id);
  if (i < 0) return segs;
  const end = segs[i + 1]?.start ?? null;
  if (month <= segs[i].start || (end && month >= end) || (!end && month > lastMonth)) return segs;
  const taken = new Set(segs.map((s) => s.id));
  const added: BandSegment = { id: segmentIdFor(month, taken), start: month, kind: segs[i].kind };
  return [...segs.slice(0, i + 1), added, ...segs.slice(i + 1)];
}

/** Fold the next segment into this one (this one keeps its id and story). */
export function mergeWithNext(segs: BandSegment[], id: string): BandSegment[] {
  const i = segs.findIndex((s) => s.id === id);
  if (i < 0 || i === segs.length - 1) return segs;
  return [...segs.slice(0, i + 1), ...segs.slice(i + 2)];
}

/** Student ↔ interlude. */
export function toggleKind(segs: BandSegment[], id: string): BandSegment[] {
  return segs.map((s) => (s.id === id ? { ...s, kind: s.kind === 'era' ? 'interlude' : 'era' } : s));
}

/** Move the boundary before segment `index` to `month`, keeping every segment at least a month long. */
export function moveBoundary(segs: BandSegment[], index: number, month: string, lastMonth: string): BandSegment[] {
  if (index <= 0 || index >= segs.length) return segs;
  const lo = segs[index - 1].start;
  const hi = segs[index + 1]?.start ?? null;
  const months = monthRange(lo, hi ?? lastMonth);
  // Allowed: after the previous start, and before the next start (or up to the last month).
  const allowed = months.filter((m) => m > lo && (hi ? m < hi : m <= lastMonth));
  if (allowed.length === 0) return segs;
  const clamped = month < allowed[0] ? allowed[0] : month > allowed[allowed.length - 1] ? allowed[allowed.length - 1] : month;
  return segs.map((s, k) => (k === index ? { ...s, start: clamped } : s));
}

/** The months of segment `i`, first to last. */
export function monthsOf(segs: BandSegment[], i: number, lastMonth: string): string[] {
  const next = segs[i + 1]?.start;
  const all = monthRange(segs[i].start, next ?? lastMonth);
  return next ? all.slice(0, -1) : all;
}
