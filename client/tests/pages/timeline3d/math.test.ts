import { describe, expect, it } from 'vitest';
import {
  clampZoom,
  DEFAULT_UNITS_PER_HOUR,
  distanceAt,
  HOUR_MS,
  MAX_UNITS_PER_HOUR,
  MIN_UNITS_PER_HOUR,
  nearHours,
  timeAt,
} from '../../../src/pages/timeline3d/timeScale';
import { bendScale, centreAt, laneOffset, trackFrame, trackWidth } from '../../../src/pages/timeline3d/track';
import { clusterMoments } from '../../../src/pages/timeline3d/cluster';
import {
  windowDateParams,
  windowKey,
  windowRange,
  windowsToEvict,
  windowsToLoad,
  WINDOW_MS,
} from '../../../src/pages/timeline3d/windows';

describe('timeScale', () => {
  it('round-trips time and distance', () => {
    const origin = Date.UTC(2026, 11, 4, 12);
    for (const ms of [origin, origin - 5 * HOUR_MS, origin - 400 * 24 * HOUR_MS]) {
      expect(timeAt(distanceAt(ms, origin, 2), origin, 2)).toBeCloseTo(ms, 0);
    }
    expect(distanceAt(origin + HOUR_MS, origin, 3)).toBe(3);
  });

  it('shows about a day near the camera by default and clamps zoom', () => {
    expect(nearHours(DEFAULT_UNITS_PER_HOUR)).toBe(24);
    expect(clampZoom(1e9)).toBe(MAX_UNITS_PER_HOUR);
    expect(clampZoom(0)).toBe(MIN_UNITS_PER_HOUR);
    expect(clampZoom(Number.NaN)).toBe(DEFAULT_UNITS_PER_HOUR);
  });
});

describe('track', () => {
  it('is deterministic: a moment sits at the same place every time', () => {
    const t = Date.UTC(2025, 5, 1, 8);
    expect(centreAt(t, 2)).toEqual(centreAt(t, 2));
    // The camera's own moment doesn't change the bend, only z.
    const a = trackFrame(t, t, 2);
    const b = trackFrame(t, t - 10 * HOUR_MS, 2);
    expect(b.pos.x).toBeCloseTo(a.pos.x);
    expect(b.pos.y).toBeCloseTo(a.pos.y);
    expect(b.pos.z).toBeCloseTo(a.pos.z - 20);
  });

  it('is continuous: nearby moments are nearby points', () => {
    const t = Date.UTC(2025, 5, 1, 8);
    const step = HOUR_MS / 20;
    for (let i = 0; i < 200; i++) {
      const p = centreAt(t + i * step, 2);
      const q = centreAt(t + (i + 1) * step, 2);
      expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeLessThan(0.1);
    }
  });

  it('runs toward -z as time moves forward, with unit frame vectors', () => {
    const t = Date.UTC(2025, 1, 3);
    const f = trackFrame(t + HOUR_MS, t, 2);
    expect(f.pos.z).toBeCloseTo(-2);
    expect(f.tangent.z).toBeLessThan(0);
    for (const v of [f.tangent, f.right, f.up]) expect(Math.hypot(v.x, v.y, v.z)).toBeCloseTo(1);
    expect(f.up.y).toBeGreaterThan(0.8);
  });

  it('straightens when zoomed far out', () => {
    expect(bendScale(DEFAULT_UNITS_PER_HOUR)).toBe(1);
    expect(bendScale(MIN_UNITS_PER_HOUR)).toBeLessThan(0.2);
  });

  it('centres lanes', () => {
    expect(laneOffset(0, 1)).toBe(0);
    expect(laneOffset(0, 3)).toBeCloseTo(-laneOffset(2, 3));
    expect(trackWidth(3)).toBeGreaterThan(3);
  });
});

describe('clusterMoments', () => {
  const at = (min: number) => Date.UTC(2026, 0, 1) + min * 60_000;
  it('merges moments in a lane closer than the gap, per lane', () => {
    const clusters = clusterMoments(
      [
        { key: 'a', type: 'location', start: at(0) },
        { key: 'b', type: 'location', start: at(5) },
        { key: 'c', type: 'location', start: at(60) },
        { key: 'd', type: 'mood', start: at(2) },
      ],
      10 * 60_000,
    );
    const loc = clusters.filter((c) => c.type === 'location');
    expect(loc.map((c) => c.members.map((m) => m.key))).toEqual([['a', 'b'], ['c']]);
    expect(loc[0].at).toBe(at(2.5));
    expect(clusters.filter((c) => c.type === 'mood')).toHaveLength(1);
  });

  it("doesn't chain a long run of close moments into one cluster", () => {
    const items = Array.from({ length: 10 }, (_, i) => ({ key: String(i), type: 'music', start: at(i * 8) }));
    const clusters = clusterMoments(items, 10 * 60_000);
    expect(clusters.length).toBeGreaterThan(3);
  });
});

describe('windows', () => {
  it('keys and ranges line up', () => {
    const t = Date.UTC(2026, 11, 4, 15);
    const k = windowKey(t);
    const { start, end } = windowRange(k);
    expect(start).toBeLessThanOrEqual(t);
    expect(end).toBeGreaterThan(t);
    expect(end - start).toBe(WINDOW_MS);
  });

  it('pads date params by a day each side', () => {
    const k = windowKey(Date.UTC(2026, 11, 4));
    const { start, end } = windowRange(k);
    const { from, to } = windowDateParams(k);
    expect(from).toBe(new Date(start - 24 * HOUR_MS).toISOString().slice(0, 10));
    expect(to).toBe(new Date(end).toISOString().slice(0, 10));
  });

  it('loads around the camera, newest first, never past now', () => {
    const now = Date.UTC(2026, 11, 4, 12);
    const keys = windowsToLoad(now - 12 * HOUR_MS, 3 * 24 * HOUR_MS, 24 * HOUR_MS, now);
    expect(keys[0]).toBe(windowKey(now));
    expect(Math.max(...keys)).toBe(windowKey(now));
    expect(keys).toContain(windowKey(now) - 1);
    expect([...keys].sort((a, b) => b - a)).toEqual(keys);
  });

  it('evicts windows far from the wanted ones', () => {
    expect(windowsToEvict([1, 5, 10, 20], [9, 10, 11])).toEqual([1, 5, 20]);
    expect(windowsToEvict([1, 2], [])).toEqual([]);
  });
});
