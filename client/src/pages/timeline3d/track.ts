/**
 * Shape of the 3D track: a centreline that bends and rises gently.
 *
 * The bends are a function of absolute time (a few slow sines), so a given
 * moment always sits at the same place on the curve: scrolling never makes
 * the track shift. Zoomed far out the bends would crowd together, so their
 * size eases off as the zoom drops below the default.
 *
 * World axes: the track runs toward -z as time moves forward (toward the
 * present), x is to the right, y is up. Positions are relative to the
 * camera's distance along the track (a floating origin).
 */

import { DEFAULT_UNITS_PER_HOUR, HOUR_MS } from './timeScale';

/** World width of one lane. */
export const LANE_WIDTH = 1;
/** Gap between neighbouring lanes. */
export const LANE_GAP = 0.18;

/** Fixed reference for the bends' phase (2020-01-01 UTC). */
const CURVE_EPOCH_MS = Date.UTC(2020, 0, 1);

// [amplitude, period (hours), phase]
const BENDS: [number, number, number][] = [
  [3.2, 53, 0.7],
  [1.7, 131, 2.1],
];
const HILLS: [number, number, number][] = [
  [1.1, 41, 1.3],
  [0.8, 97, 0.2],
];

function waves(hours: number, terms: [number, number, number][]): number {
  let v = 0;
  for (const [amp, period, phase] of terms) v += amp * Math.sin((2 * Math.PI * hours) / period + phase);
  return v;
}

/** How much of the bends to show at this zoom (0 = straight, 1 = full). */
export function bendScale(unitsPerHour: number): number {
  const r = unitsPerHour / (DEFAULT_UNITS_PER_HOUR * 0.75);
  return Math.max(0, Math.min(1, r));
}

/** Sideways (x) and height (y) of the centreline at moment `ms`. */
export function centreAt(ms: number, unitsPerHour: number): { x: number; y: number } {
  const hours = (ms - CURVE_EPOCH_MS) / HOUR_MS;
  const k = bendScale(unitsPerHour);
  return { x: waves(hours, BENDS) * k, y: waves(hours, HILLS) * k };
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface TrackFrame {
  /** Centreline point. */
  pos: Vec3;
  /** Unit vector along the track toward the present. */
  tangent: Vec3;
  /** Unit vector to the right of the track, level with the ground. */
  right: Vec3;
  /** Unit vector up from the track surface. */
  up: Vec3;
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

/**
 * Position and orientation of the track at moment `ms`. `z` is measured
 * from `zeroMs` (whatever moment sits at z = 0, normally the camera's).
 */
export function trackFrame(ms: number, zeroMs: number, unitsPerHour: number): TrackFrame {
  const c = centreAt(ms, unitsPerHour);
  const z = -((ms - zeroMs) / HOUR_MS) * unitsPerHour;
  // Numerical derivative over one world unit of track.
  const dMs = HOUR_MS / unitsPerHour;
  const a = centreAt(ms - dMs / 2, unitsPerHour);
  const b = centreAt(ms + dMs / 2, unitsPerHour);
  const tangent = normalize({ x: b.x - a.x, y: b.y - a.y, z: -1 });
  const right = normalize(cross(tangent, { x: 0, y: 1, z: 0 }));
  const up = normalize(cross(right, tangent));
  return { pos: { x: c.x, y: c.y, z }, tangent, right, up };
}

/** Sideways offset of lane `index` of `count`, centred on the track. */
export function laneOffset(index: number, count: number): number {
  const pitch = LANE_WIDTH + LANE_GAP;
  return (index - (count - 1) / 2) * pitch;
}

/** Total width of `count` lanes. */
export function trackWidth(count: number): number {
  return Math.max(1, count) * (LANE_WIDTH + LANE_GAP) - LANE_GAP;
}

/** A point `offset` to the right of the centreline and `lift` above it. */
export function pointOnTrack(frame: TrackFrame, offset: number, lift = 0): Vec3 {
  return {
    x: frame.pos.x + frame.right.x * offset + frame.up.x * lift,
    y: frame.pos.y + frame.right.y * offset + frame.up.y * lift,
    z: frame.pos.z + frame.right.z * offset + frame.up.z * lift,
  };
}
