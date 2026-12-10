/**
 * Geometry swept along the curved track: lane ribbons, markers and the
 * slabs that stand for spans.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HOUR_MS } from '../timeScale';
import { pointOnTrack, trackFrame } from '../track';

/** Distance between samples along the track, in world units (finer on desktops, see setTrackDetail). */
let STEP_UNITS = 0.5;
let MAX_SAMPLES = 600;

/** Build track geometry twice as finely (smoother bends and edges; desktops). Set before building. */
export function setTrackDetail(fine: boolean) {
  STEP_UNITS = fine ? 0.25 : 0.5;
  MAX_SAMPLES = fine ? 1200 : 600;
}

function sampleTimes(t0: number, t1: number, unitsPerHour: number): number[] {
  const lengthUnits = ((t1 - t0) / HOUR_MS) * unitsPerHour;
  const n = Math.min(MAX_SAMPLES, Math.max(1, Math.ceil(lengthUnits / STEP_UNITS)));
  const out: number[] = [];
  for (let i = 0; i <= n; i++) out.push(t0 + ((t1 - t0) * i) / n);
  return out;
}

/** A value that may vary along the track. */
export type Along = number | ((t: number) => number);

function along(v: Along, t: number): number {
  return typeof v === 'number' ? v : v(t);
}

/**
 * A flat strip on the track from `t0` to `t1` between two sideways offsets
 * from the centreline (`left`, `right`, either may vary with time), `lift`
 * above the surface. Positions are relative to `zeroMs` (see trackFrame).
 */
export function stripGeometry(
  t0: number,
  t1: number,
  zeroMs: number,
  unitsPerHour: number,
  left: Along,
  right: Along,
  lift = 0,
  withUv = false,
  colorAt?: (t: number) => THREE.Color,
): THREE.BufferGeometry {
  const times = sampleTimes(t0, t1, unitsPerHour);
  const positions = new Float32Array(times.length * 6);
  const colors = colorAt ? new Float32Array(times.length * 6) : null;
  // Texture coordinates for laying an image flat along the strip: u runs
  // left to right across it, v along it in units of its width (so an image
  // keeps its shape; the texture's repeat sets how long one copy is).
  const uvs = withUv ? new Float32Array(times.length * 4) : null;
  let v = 0;
  let prev: { x: number; y: number; z: number; w: number } | null = null;
  times.forEach((t, i) => {
    const f = trackFrame(t, zeroMs, unitsPerHour);
    const l = pointOnTrack(f, along(left, t), lift);
    const r = pointOnTrack(f, along(right, t), lift);
    positions.set([l.x, l.y, l.z, r.x, r.y, r.z], i * 6);
    if (colors && colorAt) {
      const c = colorAt(t);
      colors.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6);
    }
    if (uvs) {
      const mid = { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2, z: (l.z + r.z) / 2 };
      const w = Math.max(1e-3, Math.hypot(r.x - l.x, r.y - l.y, r.z - l.z));
      if (prev) v += Math.hypot(mid.x - prev.x, mid.y - prev.y, mid.z - prev.z) / ((w + prev.w) / 2);
      prev = { ...mid, w };
      uvs.set([0, v, 1, v], i * 4);
    }
  });
  const index: number[] = [];
  for (let i = 0; i < times.length - 1; i++) {
    const a = i * 2;
    // Counter-clockwise seen from above, so the strip faces up.
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  if (uvs) g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (colors) g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setIndex(index);
  return g;
}

/** A strip of constant width `halfWidth` either side of `offset`. */
export function ribbonGeometry(
  t0: number,
  t1: number,
  zeroMs: number,
  unitsPerHour: number,
  offset: Along,
  halfWidth: Along,
  lift = 0,
): THREE.BufferGeometry {
  return stripGeometry(
    t0,
    t1,
    zeroMs,
    unitsPerHour,
    (t) => along(offset, t) - along(halfWidth, t),
    (t) => along(offset, t) + along(halfWidth, t),
    lift,
  );
}

/**
 * A thin strip across the track at moment `at` (an hour tick or a day
 * line): `thickness` world units along the track.
 */
export function crossbarGeometry(
  at: number,
  zeroMs: number,
  unitsPerHour: number,
  halfWidth: number,
  thickness: number,
  lift = 0.01,
): THREE.BufferGeometry {
  const dt = (thickness / unitsPerHour) * HOUR_MS;
  return ribbonGeometry(at - dt / 2, at + dt / 2, zeroMs, unitsPerHour, 0, halfWidth, lift);
}

/** How far a bar's underside sits above the lane. */
export const SLAB_LIFT = 0.04;

/**
 * A raised bar from `t0` to `t1` in one lane: a top face and two sides.
 * `colorAt` gives an optional per-sample color (e.g. sleep stages).
 */
export function slabGeometry(
  t0: number,
  t1: number,
  zeroMs: number,
  unitsPerHour: number,
  offset: Along,
  halfWidth: Along,
  height: number,
  colorAt?: (t: number) => THREE.Color,
): THREE.BufferGeometry {
  // A span shorter than a sliver still gets a visible length.
  const minMs = (0.12 / unitsPerHour) * HOUR_MS;
  if (t1 - t0 < minMs) {
    const mid = (t0 + t1) / 2;
    t0 = mid - minMs / 2;
    t1 = mid + minMs / 2;
  }
  const times = colorAt ? sampleTimesFine(t0, t1, unitsPerHour) : sampleTimes(t0, t1, unitsPerHour);
  const lift = SLAB_LIFT;
  // 4 vertices per sample: left-bottom, left-top, right-top, right-bottom.
  const positions = new Float32Array(times.length * 12);
  const colors = colorAt ? new Float32Array(times.length * 12) : null;
  times.forEach((t, i) => {
    const f = trackFrame(t, zeroMs, unitsPerHour);
    const c = along(offset, t);
    const hw = along(halfWidth, t);
    const lb = pointOnTrack(f, c - hw, lift);
    const lt = pointOnTrack(f, c - hw, lift + height);
    const rt = pointOnTrack(f, c + hw, lift + height);
    const rb = pointOnTrack(f, c + hw, lift);
    positions.set([lb.x, lb.y, lb.z, lt.x, lt.y, lt.z, rt.x, rt.y, rt.z, rb.x, rb.y, rb.z], i * 12);
    if (colors && colorAt) {
      const c = colorAt(t);
      for (let v = 0; v < 4; v++) colors.set([c.r, c.g, c.b], i * 12 + v * 3);
    }
  });
  const index: number[] = [];
  for (let i = 0; i < times.length - 1; i++) {
    const a = i * 4;
    const b = a + 4;
    // left side, top, right side
    index.push(a, b, a + 1, a + 1, b, b + 1);
    index.push(a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
    index.push(a + 2, b + 2, a + 3, a + 3, b + 2, b + 3);
  }
  // End caps.
  const last = (times.length - 1) * 4;
  index.push(0, 1, 2, 0, 2, 3);
  index.push(last, last + 2, last + 1, last, last + 3, last + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  if (colors) g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Samples at least every minute, so stage colors change at the right place. */
function sampleTimesFine(t0: number, t1: number, unitsPerHour: number): number[] {
  const coarse = sampleTimes(t0, t1, unitsPerHour);
  const minutes = Math.ceil((t1 - t0) / 60_000);
  if (minutes <= coarse.length || minutes > 1440) return coarse;
  const out: number[] = [];
  for (let i = 0; i <= minutes; i++) out.push(t0 + ((t1 - t0) * i) / minutes);
  return out;
}

/**
 * A waveform: a narrow flat ribbon raised above the lane to `v` (0..1) of
 * `maxHeight` at each sample. A flat ribbon reads well from the camera,
 * which sits behind and above; a vertical wall would be seen edge-on. Null
 * values break the line. Samples may carry a colour (drawn with vertex colours).
 */
export function waveGeometry(
  samples: { t: number; v: number | null; color?: THREE.Color }[],
  zeroMs: number,
  unitsPerHour: number,
  offset: Along,
  maxHeight: number,
  halfWidth: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  let prev = -1;
  for (const s of samples) {
    if (s.v === null) {
      prev = -1;
      continue;
    }
    const f = trackFrame(s.t, zeroMs, unitsPerHour);
    const lift = 0.05 + Math.max(0, Math.min(1, s.v)) * maxHeight;
    const c = along(offset, s.t);
    const l = pointOnTrack(f, c - halfWidth, lift);
    const r = pointOnTrack(f, c + halfWidth, lift);
    const i = positions.length / 3;
    positions.push(l.x, l.y, l.z, r.x, r.y, r.z);
    if (s.color) colors.push(s.color.r, s.color.g, s.color.b, s.color.r, s.color.g, s.color.b);
    if (prev >= 0) index.push(prev, prev + 1, i, prev + 1, i + 1, i);
    prev = i;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  // Per-sample colours, when every sample has one.
  if (colors.length === positions.length) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  return g;
}

/**
 * Give every vertex of `g` a colour: `color`, or the one it already has
 * (from a colour attribute), plus `alpha` as a fourth component when given
 * (for materials that blend by vertex alpha). Returns `g`.
 */
export function paintGeometry(g: THREE.BufferGeometry, color: THREE.Color | null, alpha?: number): THREE.BufferGeometry {
  const n = g.getAttribute('position').count;
  const own = g.getAttribute('color') as THREE.BufferAttribute | undefined;
  const size = alpha === undefined ? 3 : 4;
  const out = new Float32Array(n * size);
  for (let i = 0; i < n; i++) {
    out[i * size] = own ? own.getX(i) : color?.r ?? 1;
    out[i * size + 1] = own ? own.getY(i) : color?.g ?? 1;
    out[i * size + 2] = own ? own.getZ(i) : color?.b ?? 1;
    if (alpha !== undefined) out[i * size + 3] = alpha;
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, size));
  return g;
}

/**
 * One geometry from many with the same attributes (so they draw in one
 * call), the parts disposed; null when there are none.
 */
export function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0];
  const merged = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  if (!merged) throw new Error('mergeParts: geometries have different attributes');
  return merged;
}
