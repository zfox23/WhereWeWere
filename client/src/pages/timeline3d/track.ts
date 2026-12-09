/**
 * Shape of the 3D track: a centreline that meanders and rises.
 *
 * The track is built straight ("track space": x across it, y up from it,
 * -z along it toward the present, z = 0 at the camera's moment) and bent
 * onto the curve as it is drawn (see curve.ts and scene/bend.ts), so the
 * curve can change shape every frame without rebuilding anything.
 *
 * The curve is defined by its heading (which way it points) as a function
 * of absolute time, so a given moment always turns the same way and
 * scrolling never makes the track shift. Its position comes from adding up
 * the heading along the track. How hard it swings depends on the day's
 * energy (see energy.ts): quiet days run nearly straight, energetic days
 * meander. Zoomed out (the `exaggeration`, 0..1) the meanders grow into
 * switchbacks, like a river seen from above, and the whole belt drifts.
 *
 * The lanes must never fold over themselves or another stretch of track:
 * the turns stay wider than the widest track, and the meanders stay short
 * of the point where a loop closes on itself (checked in the tests).
 */

import { HOUR_MS, DEFAULT_UNITS_PER_HOUR } from './timeScale';
import { neutralEnergy, type EnergyFn } from './energy';

/** World width of one lane. */
export const LANE_WIDTH = 1;
/** Gap between neighbouring lanes. */
export const LANE_GAP = 0.18;

/** Half the widest track the curve allows for (12 lanes is about 7), with room to spare. */
export const SAFE_HALF_WIDTH = 8;

/** Fixed reference for the waves' phase (2020-01-01 UTC). */
const CURVE_EPOCH_MS = Date.UTC(2020, 0, 1);

interface Wave {
  periodHours: number;
  phase: number;
}
/** The main meander: swings that grow into switchbacks when zoomed out. */
const MEANDER: Wave = { periodHours: 110, phase: 0.7 };
/** How far the meander's phase wanders (radians), from two slow waves. */
const MEANDER_WANDER = [1.2, 2.0] as const;
/** How much the meander's size breathes (share of it). */
const MEANDER_BREATHE = 0.35;
/** Size of the second wave riding on the meander (share of it). */
const MEANDER_SECOND = 0.3;
/** Quicker turns on busy days, close in only. */
const WIGGLE: Wave = { periodHours: 17, phase: 2.1 };
/** A slow drift of the whole meander belt, zoomed out, so it fills the view. */
const DRIFT: Wave = { periodHours: 1400, phase: 4.0 };
const SLOW_HILL: Wave = { periodHours: 41, phase: 1.3 };
const FAST_HILL: Wave = { periodHours: 13, phase: 0.2 };

/** Heading swing (radians) at full energy: close in, then fully zoomed out. */
const MEANDER_SWING = [0.5, 1.4] as const;
const WIGGLE_SWING = [0.2, 0.02] as const;
const DRIFT_SWING = [0, 1.5] as const;
/** Share of the meander every day gets, however quiet: close in, zoomed out (so far views fill up). */
const MEANDER_FLOOR = [0.06, 0.65] as const;

/**
 * What the curve guarantees at any zoom and energy (checked in the tests):
 * its tightest turn's radius, and the least distance between separate
 * stretches of its centreline (world units). How wide the track may grow
 * when zoomed out comes from these.
 */
export const CURVE_MIN_RADIUS = 14;
export const CURVE_MIN_SPACING = 28;

/** Largest hill sizes (world units), reached on the most energetic days. */
const MAX_HILL = { slow: 1.85, fast: 0.6 };
const MAX_HILL_SLOPE = 0.3;

function smooth(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function lerp(range: readonly [number, number], x: number): number {
  return range[0] + (range[1] - range[0]) * x;
}

/** Share (0..1) of each hill's largest size at this energy: smooth in energy so changes spread out. */
function hillShares(energy: number) {
  const e = Math.max(0, Math.min(1, energy));
  return { slow: 0.13 + 0.87 * e, fast: smooth(0.35, 1, e) };
}

function wave(hours: number, w: Wave): number {
  return Math.sin((2 * Math.PI * hours) / w.periodHours + w.phase);
}

const TAU = 2 * Math.PI;

/**
 * The meander's wave (about -1..1). Not a plain sine, which reads as a
 * pattern when zoomed out: its wavelength wanders (the phase is nudged by
 * two slow waves of unrelated periods), its size breathes, and a second
 * smaller wave with its own wandering phase rides on it, so no two bends
 * look alike.
 */
function meander(hours: number): number {
  const phase =
    (TAU * hours) / MEANDER.periodHours +
    MEANDER.phase +
    MEANDER_WANDER[0] * Math.sin((TAU * hours) / 337 + 1.1) +
    MEANDER_WANDER[1] * Math.sin((TAU * hours) / 1013 + 2.3);
  const size = 1 - MEANDER_BREATHE * (0.5 + 0.5 * Math.sin((TAU * hours) / 211 + 0.4));
  const second = Math.sin((TAU * hours) / 53.7 + 1.9 + 0.9 * Math.sin((TAU * hours) / 149 + 0.6));
  return (size * Math.sin(phase) + MEANDER_SECOND * second) / (1 + MEANDER_SECOND * 0.6);
}

/** The belt's slow drift: two slow waves of unrelated periods, so it doesn't settle into a rhythm either. */
function drift(hours: number): number {
  return 0.7 * wave(hours, DRIFT) + 0.3 * Math.sin((TAU * hours) / 530 + 1.0);
}

/** A hill's size, kept to a gentle slope. */
function hillSize(w: Wave, max: number): number {
  const k = (2 * Math.PI) / (w.periodHours * DEFAULT_UNITS_PER_HOUR); // radians per world unit
  return Math.min(max, MAX_HILL_SLOPE / k);
}

let energyAt: EnergyFn = neutralEnergy;
let energyVersion = 0;

/**
 * Where the track's energy comes from. There is one track on screen at a
 * time, so this is module state; the scene sets it when scores load.
 */
export function setTrackEnergy(fn: EnergyFn | null) {
  energyAt = fn ?? neutralEnergy;
  energyVersion++;
}

/** Bumps whenever the energy source changes (for caches of the shape). */
export function trackEnergyVersion(): number {
  return energyVersion;
}

/**
 * Energy for the track's shape: averaged over about a day, so a jump
 * between a quiet and a busy day turns the track gradually.
 */
function shapeEnergy(ms: number): number {
  const half = 12 * HOUR_MS;
  return (energyAt(ms - half) + 2 * energyAt(ms) + energyAt(ms + half)) / 4;
}

/**
 * The parts of the heading at a moment that don't depend on the zoom, so
 * a zoom gesture can reshape the curve without working them out again:
 * the meander's wave and energy, the wiggle (wave times its share), the drift's wave.
 */
export function headingTerms(ms: number, out = new Float64Array(4)): Float64Array {
  const hours = (ms - CURVE_EPOCH_MS) / HOUR_MS;
  const e = Math.max(0, Math.min(1, shapeEnergy(ms)));
  out[0] = meander(hours);
  out[1] = Math.pow(e, 1.3);
  out[2] = smooth(0.35, 1, e) * wave(hours, WIGGLE);
  out[3] = drift(hours);
  return out;
}

/** The heading from its terms (see headingTerms) at `exaggeration` 0..1. */
export function headingFrom(terms: ArrayLike<number>, exaggeration: number, offset = 0): number {
  const x = Math.max(0, Math.min(1, exaggeration));
  // Every day gets the meander's floor share; energy adds the rest.
  const floor = lerp(MEANDER_FLOOR, x);
  return (
    lerp(MEANDER_SWING, x) * (floor + (1 - floor) * terms[offset + 1]) * terms[offset] +
    lerp(WIGGLE_SWING, x) * terms[offset + 2] +
    lerp(DRIFT_SWING, x) * terms[offset + 3]
  );
}

/**
 * Which way the track heads at moment `ms` (radians; 0 is straight ahead,
 * toward -z; positive turns right, toward +x), `exaggeration` 0..1.
 */
export function headingAt(ms: number, exaggeration = 0): number {
  return headingFrom(headingTerms(ms), exaggeration);
}

/** Height of the centreline at moment `ms` (hills and dips). */
export function heightAt(ms: number): number {
  const hours = (ms - CURVE_EPOCH_MS) / HOUR_MS;
  const share = hillShares(energyAt(ms));
  return (
    hillSize(SLOW_HILL, MAX_HILL.slow) * share.slow * wave(hours, SLOW_HILL) +
    hillSize(FAST_HILL, MAX_HILL.fast) * share.fast * wave(hours, FAST_HILL)
  );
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
  /** The moment this frame is at (set by trackFrame). */
  ms?: number;
}

const STRAIGHT = {
  tangent: { x: 0, y: 0, z: -1 },
  right: { x: 1, y: 0, z: 0 },
  up: { x: 0, y: 1, z: 0 },
} as const;

/**
 * Position and orientation of the track at moment `ms`, in track space
 * (straight; bent onto the curve when drawn). `z` is measured from
 * `zeroMs` (whatever moment sits at z = 0, normally the camera's).
 */
export function trackFrame(ms: number, zeroMs: number, unitsPerHour: number): TrackFrame {
  const z = -((ms - zeroMs) / HOUR_MS) * unitsPerHour;
  return { pos: { x: 0, y: 0, z }, tangent: { ...STRAIGHT.tangent }, right: { ...STRAIGHT.right }, up: { ...STRAIGHT.up }, ms };
}

/**
 * While building geometry, how far below the track surface a point sits,
 * by how far across it is and when (other people's tracks sink while you
 * were apart, see LaneLayout.sinkAt). Null: everything level.
 */
let sinkField: ((offset: number, ms: number) => number) | null = null;

/** Run `build` with points placed by pointOnTrack dropped by `field` (see sinkField). */
export function withSink<T>(field: ((offset: number, ms: number) => number) | null, build: () => T): T {
  const before = sinkField;
  sinkField = field;
  try {
    return build();
  } finally {
    sinkField = before;
  }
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
  const l = lift + (sinkField && frame.ms !== undefined ? sinkField(offset, frame.ms) : 0);
  return {
    x: frame.pos.x + frame.right.x * offset + frame.up.x * l,
    y: frame.pos.y + frame.right.y * offset + frame.up.y * l,
    z: frame.pos.z + frame.right.z * offset + frame.up.z * l,
  };
}
