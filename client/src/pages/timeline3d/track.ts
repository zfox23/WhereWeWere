/**
 * Shape of the 3D track: a centreline that bends and rises.
 *
 * The shape is a function of absolute time, so a given moment always sits
 * at the same place on the curve and scrolling never makes the track shift.
 * How much it bends depends on the day's energy (see energy.ts): quiet days
 * run nearly straight, energetic days swing wide on a slow wave, add a
 * faster wave (turning more often), and rise and fall more.
 *
 * The lanes must never fold over themselves: on a bend tighter than half
 * the track's width the inner lanes would cross. Each wave's size is capped
 * so its curvature uses at most a share of that limit at the current zoom,
 * and its slope stays gentle. Zoomed far out the caps flatten the track.
 *
 * World axes: the track runs toward -z as time moves forward (toward the
 * present), x is to the right, y is up. Positions are relative to the
 * camera's distance along the track (a floating origin).
 */

import { HOUR_MS } from './timeScale';
import { neutralEnergy, type EnergyFn } from './energy';

/** World width of one lane. */
export const LANE_WIDTH = 1;
/** Gap between neighbouring lanes. */
export const LANE_GAP = 0.18;

/** Half the widest track the curve allows for (12 lanes is about 7), with room to spare. */
export const SAFE_HALF_WIDTH = 8;
/** Curvature each sideways wave may use: two of them together stay well inside 1 / half-width. */
const BEND_CURVATURE = 1 / (SAFE_HALF_WIDTH * 3.5);
const MAX_BEND_SLOPE = 0.8;
const MAX_HILL_SLOPE = 0.3;

/** Fixed reference for the waves' phase (2020-01-01 UTC). */
const CURVE_EPOCH_MS = Date.UTC(2020, 0, 1);

interface Wave {
  periodHours: number;
  phase: number;
}
const SLOW_BEND: Wave = { periodHours: 53, phase: 0.7 };
const FAST_BEND: Wave = { periodHours: 17, phase: 2.1 };
const SLOW_HILL: Wave = { periodHours: 41, phase: 1.3 };
const FAST_HILL: Wave = { periodHours: 13, phase: 0.2 };

function smooth(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Largest wave sizes (world units), reached on the most energetic days. */
const MAX_SIZE = { slowBend: 9, fastBend: 2.6, slowHill: 1.85, fastHill: 0.6 };

/**
 * Share (0..1) of each wave's largest size at this energy. The capped size
 * is scaled by this (rather than the size being capped afterwards) so a
 * change in energy always spreads over the whole range, smoothly.
 */
export function waveShares(energy: number) {
  const e = Math.max(0, Math.min(1, energy));
  const fast = smooth(0.35, 1, e);
  return {
    slowBend: 0.06 + 0.94 * Math.pow(e, 1.3),
    fastBend: fast,
    slowHill: 0.13 + 0.87 * e,
    fastHill: fast,
  };
}

/** The largest amplitude a wave may have at this zoom. */
function cap(wave: Wave, unitsPerHour: number, curvature: number | null, slope: number): number {
  const k = (2 * Math.PI) / (wave.periodHours * unitsPerHour); // radians per world unit
  const bySlope = slope / k;
  return curvature === null ? bySlope : Math.min(bySlope, curvature / (k * k));
}

function wave(hours: number, w: Wave): number {
  return Math.sin((2 * Math.PI * hours) / w.periodHours + w.phase);
}

let energyAt: EnergyFn = neutralEnergy;

/**
 * Where the track's energy comes from. There is one track on screen at a
 * time, so this is module state; the scene sets it when scores load.
 */
export function setTrackEnergy(fn: EnergyFn | null) {
  energyAt = fn ?? neutralEnergy;
}

/** Sideways (x) and height (y) of the centreline at moment `ms`. */
export function centreAt(ms: number, unitsPerHour: number): { x: number; y: number } {
  const hours = (ms - CURVE_EPOCH_MS) / HOUR_MS;
  const share = waveShares(energyAt(ms));
  const U = unitsPerHour;
  const x =
    Math.min(MAX_SIZE.slowBend, cap(SLOW_BEND, U, BEND_CURVATURE, MAX_BEND_SLOPE)) * share.slowBend * wave(hours, SLOW_BEND) +
    Math.min(MAX_SIZE.fastBend, cap(FAST_BEND, U, BEND_CURVATURE, MAX_BEND_SLOPE)) * share.fastBend * wave(hours, FAST_BEND);
  const y =
    Math.min(MAX_SIZE.slowHill, cap(SLOW_HILL, U, null, MAX_HILL_SLOPE)) * share.slowHill * wave(hours, SLOW_HILL) +
    Math.min(MAX_SIZE.fastHill, cap(FAST_HILL, U, null, MAX_HILL_SLOPE)) * share.fastHill * wave(hours, FAST_HILL);
  return { x, y };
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
