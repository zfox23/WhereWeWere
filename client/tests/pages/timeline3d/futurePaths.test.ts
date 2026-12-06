import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  FUTURE_LENGTH,
  futureFade,
  futurePathAt,
  futurePathSpec,
  futureStripGeometry,
  seededRandom,
} from '../../../src/pages/timeline3d/scene/futurePaths';
import { LANE_WIDTH, trackFrame } from '../../../src/pages/timeline3d/track';

describe('future paths', () => {
  it('start exactly where the lane is at Now, at its width there', () => {
    const spec = futurePathSpec('mood:Sat Dec 05 2026', 2, 8, -1.3, 0.1);
    const p = futurePathAt(spec, 0);
    expect(p.x).toBeCloseTo(-1.3);
    expect(p.y).toBeCloseTo(0);
    expect(p.halfWidth).toBeCloseTo(0.05);
  });

  it('widen to a full lane and fan out wide: left lanes left, right lanes right', () => {
    const left = futurePathSpec('a:day', 0, 10, -3, 0.1);
    const right = futurePathSpec('b:day', 9, 10, 3, 0.1);
    expect(futurePathAt(left, 20).halfWidth).toBeCloseTo(LANE_WIDTH / 2);
    // Far out, the outermost paths are far apart: wide enough to fill the view.
    const gap = futurePathAt(right, 150).x - futurePathAt(left, 150).x;
    expect(gap).toBeGreaterThan(120);
  });

  it('are the same all day and new the next day', () => {
    const today = futurePathSpec('music:Sat Dec 05 2026', 3, 8, 0, 1);
    const again = futurePathSpec('music:Sat Dec 05 2026', 3, 8, 0, 1);
    const tomorrow = futurePathSpec('music:Sun Dec 06 2026', 3, 8, 0, 1);
    expect(futurePathAt(today, 80)).toEqual(futurePathAt(again, 80));
    expect(futurePathAt(today, 80).x).not.toBeCloseTo(futurePathAt(tomorrow, 80).x, 3);
  });

  it('wander smoothly: never so sharply that a full lane would fold', () => {
    for (let lane = 0; lane < 10; lane++) {
      const spec = futurePathSpec(`lane${lane}:day`, lane, 10, 0, 1);
      const h = 0.5;
      for (let d = h; d < FUTURE_LENGTH - h; d += 2) {
        const a = futurePathAt(spec, d - h).x;
        const b = futurePathAt(spec, d).x;
        const c = futurePathAt(spec, d + h).x;
        const d1 = (c - a) / (2 * h);
        const d2 = (c - 2 * b + a) / (h * h);
        const curvature = Math.abs(d2) / Math.pow(1 + d1 * d1, 1.5);
        expect(curvature * (LANE_WIDTH / 2)).toBeLessThan(0.5);
      }
    }
  });

  it('fade from solid at Now to nothing at the far end', () => {
    expect(futureFade(0)).toBe(1);
    expect(futureFade(60)).toBeLessThan(futureFade(10));
    expect(futureFade(FUTURE_LENGTH)).toBe(0);
  });

  it('build a strip with an RGBA colour fading along it', () => {
    const spec = futurePathSpec('x:day', 1, 3, 0, 1);
    const frame = trackFrame(Date.UTC(2026, 11, 5, 12), Date.UTC(2026, 11, 5, 12), 2);
    const g = futureStripGeometry(spec, frame, -1, 1, new THREE.Color(1, 0, 0));
    const color = g.getAttribute('color');
    expect(color.itemSize).toBe(4);
    expect(color.getW(0)).toBe(1);
    expect(color.getW(color.count - 1)).toBe(0);
    const pos = g.getAttribute('position').array as Float32Array;
    expect([...pos].every(Number.isFinite)).toBe(true);
    // It runs away from the camera (toward -z) from Now.
    expect(pos[pos.length - 1]).toBeLessThan(-FUTURE_LENGTH * 0.8);
  });

  it('seeded random numbers are repeatable and in [0, 1)', () => {
    const a = seededRandom('seed');
    const b = seededRandom('seed');
    const xs = Array.from({ length: 50 }, () => a());
    expect(xs).toEqual(Array.from({ length: 50 }, () => b()));
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
  });
});
