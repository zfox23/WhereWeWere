import { describe, expect, it } from 'vitest';
import { LaneLayout, LANE_SPACING, mergeIntervals, MIN_LANE_WIDTH } from '../../../src/pages/timeline3d/laneLayout';
import { HOUR_MS } from '../../../src/pages/timeline3d/timeScale';
import { LANE_WIDTH } from '../../../src/pages/timeline3d/track';

const T = Date.UTC(2026, 11, 3, 12);

describe('LaneLayout', () => {
  // Lane 0: a check-in at T. Lane 1: a span T+5h..T+8h. Lane 2: empty.
  const layout = new LaneLayout(
    [[{ start: T, end: T }], [{ start: T + 5 * HOUR_MS, end: T + 8 * HOUR_MS }], []],
    2,
  );

  it('is full width at a check-in and through a span, thin when empty', () => {
    expect(layout.width(0, T)).toBe(LANE_WIDTH);
    expect(layout.width(1, T + 6 * HOUR_MS)).toBe(LANE_WIDTH);
    expect(layout.width(2, T)).toBe(MIN_LANE_WIDTH);
    expect(layout.width(0, T + 10 * HOUR_MS)).toBe(MIN_LANE_WIDTH);
  });

  it('eases smoothly between thin and full', () => {
    let prev = layout.width(0, T);
    for (let m = 1; m <= 180; m++) {
      const w = layout.width(0, T + m * 60_000);
      expect(w).toBeLessThanOrEqual(prev + 1e-9);
      expect(prev - w).toBeLessThan(0.08);
      prev = w;
    }
    expect(prev).toBe(MIN_LANE_WIDTH);
  });

  it('packs lanes side by side, centred, so the track narrows and widens', () => {
    const at = layout.at(T);
    expect(at.centres[0]).toBeLessThan(at.centres[1]);
    expect(at.centres[1]).toBeLessThan(at.centres[2]);
    const total = at.widths.reduce((a, b) => a + b, 0) + 2 * LANE_SPACING;
    expect(at.half).toBeCloseTo(total / 2);
    expect(at.centres[0] - at.widths[0] / 2).toBeCloseTo(-at.half);
    // Quiet moment: everything thin.
    expect(layout.half(T + 30 * HOUR_MS)).toBeCloseTo((3 * MIN_LANE_WIDTH + 2 * LANE_SPACING) / 2);
    expect(layout.half(T)).toBeGreaterThan(layout.half(T + 30 * HOUR_MS));
  });

  it('holds and eases over track lengths, so zooming in narrows the busy time', () => {
    const wide = new LaneLayout([[{ start: T, end: T }]], 2);
    const close = new LaneLayout([[{ start: T, end: T }]], 8);
    const t = T + HOUR_MS;
    expect(close.width(0, t)).toBeLessThan(wide.width(0, t));
  });
});

describe('mergeIntervals', () => {
  it('sorts and merges overlaps', () => {
    expect(mergeIntervals([{ start: 5, end: 9 }, { start: 1, end: 2 }, { start: 8, end: 12 }, { start: 2, end: 3 }])).toEqual([
      { start: 1, end: 3 },
      { start: 5, end: 12 },
    ]);
  });
});

describe('laneChanges', () => {
  it('lists the stretches only one side has, lane by lane', async () => {
    const { laneChanges } = await import('../../../src/pages/timeline3d/laneLayout');
    const a = { start: 0, end: 10 };
    const b = { start: 20, end: 30 };
    const c = { start: 40, end: 50 };
    expect(laneChanges([[a, b], [c]], [[a, b], [c]])).toEqual([]);
    const changed = laneChanges([[a, b], []], [[a], [c]]);
    expect(changed).toHaveLength(2);
    expect(changed).toEqual(expect.arrayContaining([b, c]));
  });
});
