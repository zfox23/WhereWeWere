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
import { centreAt, laneOffset, setTrackEnergy, trackFrame, trackWidth } from '../../../src/pages/timeline3d/track';
import { energyCurve, NEUTRAL_ENERGY } from '../../../src/pages/timeline3d/energy';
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

  /** Largest sideways swing over a stretch of hours. */
  function swing(from: number, hours: number, U: number): number {
    let max = 0;
    for (let h = 0; h < hours; h += 0.25) max = Math.max(max, Math.abs(centreAt(from + h * HOUR_MS, U).x));
    return max;
  }

  it('energetic days swing wider than quiet ones', () => {
    const t = Date.UTC(2026, 0, 1);
    setTrackEnergy(() => 0);
    const quiet = swing(t, 120, DEFAULT_UNITS_PER_HOUR);
    setTrackEnergy(() => 1);
    const busy = swing(t, 120, DEFAULT_UNITS_PER_HOUR);
    setTrackEnergy(null);
    expect(quiet).toBeLessThan(1);
    expect(busy).toBeGreaterThan(5);
  });

  it('flattens when zoomed far out', () => {
    setTrackEnergy(() => 1);
    expect(swing(Date.UTC(2026, 0, 1), 24 * 14, MIN_UNITS_PER_HOUR)).toBeLessThan(0.3);
    setTrackEnergy(null);
  });

  it('never bends tighter than half the widest track, however energy swings', () => {
    const half = trackWidth(12) / 2;
    // Worst cases: alternating quiet and huge days, and a sudden jump.
    const days = new Map<string, number | null>();
    for (let d = 1; d <= 28; d++) days.set(`2026-02-${String(d).padStart(2, '0')}`, d % 2 ? 0 : 1);
    for (let d = 1; d <= 28; d++) days.set(`2026-03-${String(d).padStart(2, '0')}`, d < 14 ? 0 : 1);
    setTrackEnergy(energyCurve(days, 0));
    for (const U of [MIN_UNITS_PER_HOUR, 0.5, 1, DEFAULT_UNITS_PER_HOUR, 4, 8, MAX_UNITS_PER_HOUR]) {
      const ds = 0.25; // world units
      const dtMs = (ds / U) * HOUR_MS;
      let worst = 0;
      for (let t = Date.UTC(2026, 1, 1); t < Date.UTC(2026, 2, 29); t += dtMs * 7) {
        const a = centreAt(t - dtMs, U).x;
        const b = centreAt(t, U).x;
        const c = centreAt(t + dtMs, U).x;
        const d1 = (c - a) / (2 * ds);
        const d2 = (c - 2 * b + a) / (ds * ds);
        worst = Math.max(worst, Math.abs(d2) / Math.pow(1 + d1 * d1, 1.5));
      }
      expect(worst * half, `zoom ${U}`).toBeLessThan(0.9);
    }
    setTrackEnergy(null);
  });

  it('centres lanes', () => {
    expect(laneOffset(0, 1)).toBe(0);
    expect(laneOffset(0, 3)).toBeCloseTo(-laneOffset(2, 3));
    expect(trackWidth(3)).toBeGreaterThan(3);
  });
});

describe('energyCurve', () => {
  it('passes near each day\'s score at noon and eases between days', () => {
    const f = energyCurve(new Map([['2026-01-01', 0], ['2026-01-02', 1], ['2026-01-03', 0], ['2026-01-04', null]]), 0);
    const noon = (d: number) => Date.UTC(2026, 0, d, 12);
    // Softened toward neighbours: 0.25*0 + 0.5*1 + 0.25*0.
    expect(f(noon(2))).toBeCloseTo(0.5);
    expect(f(noon(1))).toBeLessThan(f(noon(2)));
    // Continuous across midnight and between noons.
    expect(Math.abs(f(Date.UTC(2026, 0, 2) - 1) - f(Date.UTC(2026, 0, 2)))).toBeLessThan(0.001);
    // Unknown days are neutral; null means no signal (0).
    expect(f(noon(20))).toBeCloseTo(NEUTRAL_ENERGY);
    expect(f(noon(4))).toBeCloseTo(0.25 * 0 + 0.5 * 0 + 0.25 * NEUTRAL_ENERGY);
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
