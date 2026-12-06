/**
 * The future: past the Now line the lanes stop being a measured track.
 * Each lane picks up where it is at Now, peels away from the others in a
 * wide fan, and meanders on its own path into the distance, wandering more
 * the further it goes, at slightly different heights so paths that cross
 * pass over and under each other. They widen to a full lane and fade out
 * toward the draw distance. No hour or day lines: it isn't measured time.
 *
 * Paths are seeded from the lane and today's date: the same all day, new
 * tomorrow. They're built in world units from the Now point (not from time),
 * so zooming doesn't change them.
 */

import * as THREE from 'three';
import { LANE_WIDTH, type TrackFrame, type Vec3 } from '../track';

/** How far the paths run (world units), past any draw distance. */
export const FUTURE_LENGTH = 240;
const STEP = 0.6;
/** Track length over which the lanes peel apart. */
const FAN_LENGTH = 14;
/** Track length over which a lane eases from its width at Now to full width. */
const WIDEN_LENGTH = 5;
/** Widest fan: sideways units per unit ahead, at the outermost lanes. */
const FAN_SLOPE = 0.62;
/** Most a path wanders either side of its fan line. */
const MAX_WANDER = 11;
const MAX_RISE = 2.4;

/** Small deterministic random generator (mulberry32) from a string seed. */
export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface FuturePathSpec {
  /** Sideways offset of the lane at Now. */
  startOffset: number;
  /** Lane width at Now. */
  startWidth: number;
  /** Width it eases to. */
  width: number;
  /** Sideways units per unit ahead once fanned out. */
  slope: number;
  /** Wander waves: [amplitude share, wavelength (units per radian), phase]. */
  wander: [number, number, number][];
  rise: [number, number, number][];
}

function smoothstep(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

/**
 * A lane's future path. `index` of `count` sets which way it fans (left
 * lanes go left); `seed` (lane id and date) shapes its wandering.
 */
export function futurePathSpec(
  seed: string,
  index: number,
  count: number,
  startOffset: number,
  startWidth: number,
  width = LANE_WIDTH,
): FuturePathSpec {
  const rand = seededRandom(seed);
  const side = count > 1 ? (index + 0.5) / count - 0.5 : 0; // -0.5 .. 0.5
  const slope = 2 * side * FAN_SLOPE + (rand() - 0.5) * 0.14;
  const wave = (): [number, number, number] => [0.35 + rand() * 0.65, 7 + rand() * 16, rand() * Math.PI * 2];
  return { startOffset, startWidth, width, slope, wander: [wave(), wave()], rise: [wave(), wave()] };
}

/** Sideways (x), height (y) and half-width of a path at `d` units past Now. */
export function futurePathAt(spec: FuturePathSpec, d: number): { x: number; y: number; halfWidth: number } {
  const fan = smoothstep(d / FAN_LENGTH);
  // Wandering grows with distance: near Now the lanes are still recognisable.
  const wanderAmp = Math.min(MAX_WANDER, d * 0.12) * fan;
  const riseAmp = Math.min(MAX_RISE, d * 0.04) * fan;
  const sum = (waves: [number, number, number][]) => {
    let v = 0;
    let total = 0;
    for (const [amp, len, phase] of waves) {
      v += amp * (Math.sin(d / len + phase) - Math.sin(phase)); // 0 at Now
      total += amp;
    }
    return total ? v / total : 0;
  };
  const x = spec.startOffset + spec.slope * d * fan + wanderAmp * sum(spec.wander);
  const y = riseAmp * sum(spec.rise);
  const w = spec.startWidth + (spec.width - spec.startWidth) * smoothstep(d / WIDEN_LENGTH);
  return { x, y, halfWidth: w / 2 };
}

/** How opaque a path is at `d` units past Now: solid near Now, gone by the far end. */
export function futureFade(d: number): number {
  return Math.max(0, 1 - Math.pow(d / (FUTURE_LENGTH * 0.92), 0.85));
}

/**
 * Geometry for a strip along a future path, between `from` and `to` (as
 * shares of the half-width, -1 = left edge, 1 = right edge), with an RGBA
 * colour per vertex fading with distance. Positions are in the frame at
 * Now (`frame`), the same space as the track built from Now.
 */
export function futureStripGeometry(
  spec: FuturePathSpec,
  frame: TrackFrame,
  from: number,
  to: number,
  color: THREE.Color,
  lift = 0,
): THREE.BufferGeometry {
  const n = Math.ceil(FUTURE_LENGTH / STEP);
  const positions = new Float32Array((n + 1) * 6);
  const colors = new Float32Array((n + 1) * 8);
  const { pos, tangent, right, up } = frame;
  const at = (d: number): Vec3 => {
    const p = futurePathAt(spec, d);
    return {
      x: pos.x + tangent.x * d + right.x * p.x + up.x * (p.y + lift),
      y: pos.y + tangent.y * d + right.y * p.x + up.y * (p.y + lift),
      z: pos.z + tangent.z * d + right.z * p.x + up.z * (p.y + lift),
    };
  };
  for (let i = 0; i <= n; i++) {
    const d = i * STEP;
    const c = at(d);
    const ahead = at(d + 0.05);
    // Sideways direction across the path, level with the ground.
    let sx = -(ahead.z - c.z);
    let sz = ahead.x - c.x;
    const len = Math.hypot(sx, sz) || 1;
    sx /= len;
    sz /= len;
    const hw = futurePathAt(spec, d).halfWidth;
    const l = { x: c.x + sx * hw * from, z: c.z + sz * hw * from };
    const r = { x: c.x + sx * hw * to, z: c.z + sz * hw * to };
    positions.set([l.x, c.y, l.z, r.x, c.y, r.z], i * 6);
    const a = futureFade(d);
    colors.set([color.r, color.g, color.b, a, color.r, color.g, color.b, a], i * 8);
  }
  const index: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  g.setIndex(index);
  return g;
}
