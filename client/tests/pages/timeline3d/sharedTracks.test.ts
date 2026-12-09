import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { LaneLayout } from '../../../src/pages/timeline3d/laneLayout';
import { farnessAt, farnessOfMeters, gapFor, mergeProximity, NEAR_GAP, FAR_GAP, UNKNOWN_FARNESS } from '../../../src/pages/timeline3d/proximity';
import { combineExtras, type SceneExtras } from '../../../src/pages/timeline3d/scene/extras';
import { baseLaneId, personLaneId } from '../../../src/pages/timeline3d/scene/TimelineScene';
import type { TrackItem } from '../../../src/pages/timeline3d/items';

const T = Date.UTC(2026, 11, 3, 12);
const H = 3_600_000;

describe('lane groups (other people beside the main track)', () => {
  it('places groups outside the main track, each side, at their gap', () => {
    const layout = new LaneLayout([[], [], [], [], []], 2, [
      { first: 2, count: 2, side: 1, gap: () => 3, maxGap: 4 },
      { first: 4, count: 1, side: -1, gap: () => 1, maxGap: 4 },
    ]);
    const half = layout.half(T);
    const right = layout.groupEdges(0, T);
    const left = layout.groupEdges(1, T);
    expect(right.inner).toBeCloseTo(half + 3);
    expect(right.outer).toBeGreaterThan(right.inner);
    expect(left.inner).toBeCloseTo(-(half + 1));
    expect(left.outer).toBeLessThan(left.inner);
    // Main lanes straddle the centre; group lanes sit within their edges.
    expect(layout.centre(0, T)).toBeLessThan(0);
    expect(layout.centre(1, T)).toBeGreaterThan(0);
    for (const i of [2, 3]) {
      expect(layout.centre(i, T)).toBeGreaterThan(right.inner);
      expect(layout.centre(i, T)).toBeLessThan(right.outer);
    }
    expect(layout.centre(4, T)).toBeLessThan(left.inner);
    expect(layout.maxExtent).toBeGreaterThan(right.outer);
  });

  it('keeps the old layout when there are no groups', () => {
    const plain = new LaneLayout([[], [{ start: T, end: T }]], 2);
    expect(plain.half(T)).toBeGreaterThan(0);
    expect(plain.groupEdges(0, T)).toEqual({ inner: 0, outer: 0 });
  });

  it('names lanes on other tracks by person', () => {
    expect(personLaneId('p1', 'mood')).toBe('@p1/mood');
    expect(baseLaneId('@p1/mood')).toBe('mood');
    expect(baseLaneId('mood')).toBe('mood');
  });
});

describe('track gap from proximity', () => {
  it('maps distance onto a log scale', () => {
    expect(farnessOfMeters(100)).toBe(0);
    expect(farnessOfMeters(5_000)).toBeGreaterThan(0.4);
    expect(farnessOfMeters(5_000)).toBeLessThan(0.7);
    expect(farnessOfMeters(1_000_000)).toBe(1);
  });

  it('sits alongside while together, far when far, middling when unknown', () => {
    const p = mergeProximity([
      {
        samples: [
          { t: T, d: 30, dt: 5 * 60_000 },
          { t: T + 10 * H, d: 200_000, dt: 10 * 60_000 },
        ],
        together: [{ start: T - H / 2, end: T + H / 2, place: null, closest: 30 }],
        sources: { a: { checkins: true, photos: true }, b: { checkins: true, photos: true } },
      },
    ]);
    expect(farnessAt(p, T)).toBe(0);
    expect(farnessAt(p, T + 10 * H)).toBeGreaterThan(0.9);
    expect(farnessAt(p, T + 100 * H)).toBeCloseTo(UNKNOWN_FARNESS);
    const gap = gapFor(p);
    expect(gap(T)).toBeCloseTo(NEAR_GAP);
    expect(gap(T + 10 * H)).toBeGreaterThan(FAR_GAP * 0.9);
    // Eases rather than jumps around a together span.
    expect(gap(T + H / 2 + 10 * 60_000)).toBeGreaterThan(NEAR_GAP);
    expect(gap(T + H / 2 + 10 * 60_000)).toBeLessThan(gap(T + 5 * H));
    expect(gapFor(null)(T)).toBeCloseTo(NEAR_GAP + (FAR_GAP - NEAR_GAP) * UNKNOWN_FARNESS);
  });
});

describe('combined extras', () => {
  const item = (type: string, realType: string): TrackItem =>
    ({ key: `${realType}:x`, type, start: T, end: T + H, ongoing: false, label: null, image: null, icon: null, pin: null, tint: null, item: { type: realType } }) as unknown as TrackItem;

  it("asks each person's extras about their own lanes and items, without the prefix", () => {
    const mine: SceneExtras = { spanColor: vi.fn(() => () => new THREE.Color(1, 0, 0)), recordsFor: vi.fn(() => null) };
    const theirs: SceneExtras = { spanColor: vi.fn(() => null), recordsFor: vi.fn(() => [{ start: T, end: T + H, image: 'x' }]) };
    const all = combineExtras([
      { prefix: '', extras: mine },
      { prefix: '@p1/', extras: theirs },
    ]);
    all.spanColor!(item('sleep', 'sleep'));
    expect(mine.spanColor).toHaveBeenCalledWith(expect.objectContaining({ type: 'sleep' }));
    expect(all.recordsFor!(item('@p1/music', 'music'))).toHaveLength(1);
    expect(theirs.recordsFor).toHaveBeenCalledWith(expect.objectContaining({ type: 'music' }));
    expect(mine.recordsFor).not.toHaveBeenCalled();
  });

  it('builds each person\'s day extras on their own lanes', () => {
    const seen: number[] = [];
    const probe: SceneExtras = {
      buildDay: (_g, _s, _e, ctx) => {
        seen.push(ctx.laneIndex('heart_rate'));
        return { dispose: () => {} };
      },
    };
    const all = combineExtras([
      { prefix: '', extras: probe },
      { prefix: '@p1/', extras: probe },
    ]);
    const lanes = ['mood', 'heart_rate', '@p1/heart_rate'];
    all.buildDay!(new THREE.Group(), T, T + 24 * H, {
      laneIndex: (id) => lanes.indexOf(id),
      layout: new LaneLayout([[], [], []], 2),
      unitsPerHour: 2,
      laneColor: () => undefined,
      addRecord: () => {},
    });
    expect(seen).toEqual([1, 2]);
  });
});
