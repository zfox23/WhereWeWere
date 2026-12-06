import { describe, expect, it } from 'vitest';
import { framedWidthTarget, MIN_FRAMED_WIDTH, stepFramedWidth } from '../../../src/pages/timeline3d/scene/framing';
import { LaneLayout } from '../../../src/pages/timeline3d/laneLayout';
import { HOUR_MS } from '../../../src/pages/timeline3d/timeScale';

const T = Date.UTC(2026, 11, 3, 12);
const lanes = (busy: number[]) =>
  new LaneLayout(Array.from({ length: 10 }, (_, i) => (busy.includes(i) ? [{ start: T, end: T }] : [])), 2);

describe('framedWidthTarget', () => {
  const FULL = 15;

  it('frames close on a quiet stretch, never below the minimum', () => {
    expect(framedWidthTarget(lanes([]), T, 2, FULL)).toBe(MIN_FRAMED_WIDTH);
  });

  it('widens for a busy moment on screen', () => {
    const quiet = framedWidthTarget(lanes([]), T, 2, FULL);
    const busy = framedWidthTarget(lanes([0, 1, 2, 3, 4, 5, 6]), T + 3 * HOUR_MS, 2, FULL);
    expect(busy).toBeGreaterThan(quiet + 3);
    expect(busy).toBeLessThanOrEqual(FULL);
  });

  it('looks a little behind the camera, so it eases back before busy track scrolls in', () => {
    const layout = lanes([0, 1, 2, 3, 4, 5, 6]);
    // Camera 2h after the busy moment: 4 units behind, inside the look-behind.
    expect(framedWidthTarget(layout, T + 2 * HOUR_MS, 2, FULL)).toBeGreaterThan(MIN_FRAMED_WIDTH);
    // Well past it: quiet again.
    expect(framedWidthTarget(layout, T + 12 * HOUR_MS, 2, FULL)).toBe(MIN_FRAMED_WIDTH);
  });

  it('never frames more than every lane at full width', () => {
    expect(framedWidthTarget(lanes([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]), T, 2, 9)).toBe(9);
  });
});

describe('stepFramedWidth', () => {
  it('starts at the target, widens faster than it closes in', () => {
    expect(stepFramedWidth(0, 8, 1 / 60)).toBe(8);
    const widen = stepFramedWidth(6, 10, 0.5) - 6;
    const narrow = 10 - stepFramedWidth(10, 6, 0.5);
    expect(widen).toBeGreaterThan(narrow * 2);
    expect(stepFramedWidth(6, 10, 100)).toBeCloseTo(10);
  });
});
