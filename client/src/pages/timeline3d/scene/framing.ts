/**
 * How wide a stretch of track the camera frames.
 *
 * Lanes shrink to thin bands when nothing is happening (see LaneLayout), so
 * framing every lane at full width wastes most of a phone screen. Instead
 * the camera frames the widest the track gets over the stretch on screen
 * (and a little behind the camera, so it eases back before a busy stretch
 * scrolls in), smoothed so it doesn't breathe as you scroll: it widens
 * fairly quickly, so check-ins aren't cut off, and closes in slowly.
 */

import { HOUR_MS, NEAR_UNITS } from '../timeScale';
import type { LaneLayout } from '../laneLayout';

/** Never frame less than this much track (world units): a quiet track isn't blown up. */
export const MIN_FRAMED_WIDTH = 5;
/** Room either side of the widest point. */
const MARGIN = 1.2;
/** Track behind the camera's moment that counts (world units). */
const LOOK_BEHIND_UNITS = 8;
/** Track ahead that counts: most of the screen. */
const LOOK_AHEAD_UNITS = NEAR_UNITS * 0.7;
const SAMPLES = 56;
/** Smoothing rates (per second): widening, closing in. */
const WIDEN_RATE = 2.4;
const NARROW_RATE = 0.6;

/** The width to frame with the camera at `camTime`, between MIN_FRAMED_WIDTH and `fullWidth`. */
export function framedWidthTarget(layout: LaneLayout, camTime: number, unitsPerHour: number, fullWidth: number): number {
  const from = camTime - (LOOK_BEHIND_UNITS / unitsPerHour) * HOUR_MS;
  const to = camTime + (LOOK_AHEAD_UNITS / unitsPerHour) * HOUR_MS;
  let half = 0;
  for (let i = 0; i <= SAMPLES; i++) half = Math.max(half, layout.half(from + ((to - from) * i) / SAMPLES));
  const width = 2 * half + MARGIN;
  return Math.min(Math.max(fullWidth, MIN_FRAMED_WIDTH), Math.max(MIN_FRAMED_WIDTH, width));
}

/** One frame of smoothing toward `target`. */
export function stepFramedWidth(current: number, target: number, dtSeconds: number): number {
  if (!(current > 0)) return target;
  const rate = target > current ? WIDEN_RATE : NARROW_RATE;
  return current + (target - current) * (1 - Math.exp(-rate * Math.max(0, dtSeconds)));
}
