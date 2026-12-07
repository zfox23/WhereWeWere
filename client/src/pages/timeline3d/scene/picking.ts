/**
 * Picking check-ins on screen. They're bent onto the curve on the GPU, so
 * three.js can't ray cast them; instead each offers pick shapes (points,
 * or a line along a bar, in track space; see ItemLayer.picksIn), which are
 * bent on the CPU and projected, and the tap takes the nearest one within
 * reach.
 */

import * as THREE from 'three';
import type { Vec3 } from '../track';
import type { PickShape } from './itemLayer';

/** A tap counts within this many pixels of a shape, or its own size on screen if bigger. */
const MIN_REACH_PX = 16;

export interface ScreenPick {
  keys: string[];
  /** Distance from the camera (world units). */
  depth: number;
}

/**
 * The shape nearest a tap at (x, y) (pixels) among `groups` of pick shapes,
 * each with the track-space offset of its day. `toWorld` bends a
 * track-space point into world space. Null when none is within reach.
 */
export function pickOnScreen(
  x: number,
  y: number,
  groups: { shapes: PickShape[]; dz: number }[],
  toWorld: (p: Vec3, out: THREE.Vector3) => THREE.Vector3,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
): ScreenPick | null {
  const p = new THREE.Vector3();
  const trackPoint: Vec3 = { x: 0, y: 0, z: 0 };
  // Pixels per world unit at unit distance.
  const perUnit = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  let best: (ScreenPick & { score: number }) | null = null;
  for (const { shapes, dz } of groups) {
    for (const shape of shapes) {
      let prev: { x: number; y: number } | null = null;
      for (const point of shape.points) {
        trackPoint.x = point.x;
        trackPoint.y = point.y;
        trackPoint.z = point.z + dz;
        toWorld(trackPoint, p);
        const depth = p.distanceTo(camera.position);
        p.project(camera);
        if (p.z > 1 || p.z < -1) {
          prev = null;
          continue;
        }
        const sx = ((p.x + 1) / 2) * width;
        const sy = ((1 - p.y) / 2) * height;
        // Distance from the tap to this point, or to the segment from the last one.
        const dist = prev ? segmentDistance(x, y, prev.x, prev.y, sx, sy) : Math.hypot(sx - x, sy - y);
        prev = { x: sx, y: sy };
        const score = dist / Math.max(MIN_REACH_PX, (shape.radius * perUnit) / depth);
        if (score > 1) continue;
        if (!best || score < best.score || (score === best.score && depth < best.depth)) best = { keys: shape.keys, score, depth };
      }
    }
  }
  return best && { keys: best.keys, depth: best.depth };
}

/** Distance from (px, py) to the segment (ax, ay)-(bx, by). */
export function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const len = vx * vx + vy * vy;
  const k = len > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len)) : 0;
  return Math.hypot(px - (ax + vx * k), py - (ay + vy * k));
}
