import { describe, expect, it } from 'vitest';
import { DAY_MS, DEFAULT_UNITS_PER_HOUR, distanceAt, HOUR_MS, nearHours, timeAt } from '../../../src/pages/timeline3d/timeScale';
import { CURVE_MIN_RADIUS, CURVE_MIN_SPACING, headingAt, laneOffset, SAFE_HALF_WIDTH, setTrackEnergy, trackFrame, trackWidth } from '../../../src/pages/timeline3d/track';
import { CurveTable } from '../../../src/pages/timeline3d/curve';
import { clampZoom, DEFAULT_ZOOM, exaggerationFor, MAX_ZOOM, MIN_ZOOM, overheadFor, photoFlatness, widenFor, mosaicLevel, MOSAIC_LEVELS } from '../../../src/pages/timeline3d/zoom';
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

  it('shows about a day near the camera at the fixed time scale', () => {
    expect(nearHours(DEFAULT_UNITS_PER_HOUR)).toBe(24);
  });
});

describe('zoom', () => {
  it('clamps, and swells the curve and tilts the camera only when pulling back', () => {
    expect(clampZoom(1e9)).toBe(MAX_ZOOM);
    expect(clampZoom(1e-9)).toBe(MIN_ZOOM);
    expect(clampZoom(Number.NaN)).toBe(DEFAULT_ZOOM);
    expect(exaggerationFor(DEFAULT_ZOOM)).toBe(0);
    expect(exaggerationFor(MAX_ZOOM)).toBe(0);
    expect(overheadFor(2)).toBe(0);
    expect(exaggerationFor(1 / 3)).toBeGreaterThan(0);
    expect(exaggerationFor(1 / 3)).toBeLessThan(exaggerationFor(1 / 6));
    expect(exaggerationFor(MIN_ZOOM)).toBe(1);
    expect(overheadFor(MIN_ZOOM)).toBe(1);
  });

  it('widens the track only past the overview, up to the room given', () => {
    expect(widenFor(1)).toBe(1);
    expect(widenFor(1 / 4)).toBe(1);
    expect(widenFor(1 / 10)).toBeGreaterThan(1);
    expect(widenFor(MIN_ZOOM, 2)).toBe(2);
    expect(widenFor(MIN_ZOOM, 0.5)).toBe(1);
  });

  it('picks the mosaic level by zoom, holding it near a boundary', () => {
    expect(mosaicLevel(1 / 3)).toBe(0);
    expect(mosaicLevel(1 / 10)).toBe(1);
    expect(mosaicLevel(MIN_ZOOM)).toBe(MOSAIC_LEVELS.length - 1);
    const edge = MOSAIC_LEVELS[0].until;
    // Just past the boundary: a fresh pick moves on, the current level holds.
    expect(mosaicLevel(edge * 0.97)).toBe(1);
    expect(mosaicLevel(edge * 0.97, 0)).toBe(0);
    expect(mosaicLevel(edge * 0.8, 0)).toBe(1);
    expect(mosaicLevel(edge * 1.03, 1)).toBe(1);
  });

  it('lays photos flat only once well pulled back', () => {
    expect(photoFlatness(1)).toBe(0);
    expect(photoFlatness(1 / 2)).toBe(0);
    expect(photoFlatness(1 / 3)).toBeGreaterThan(0);
    expect(photoFlatness(1 / 4)).toBe(1);
    expect(photoFlatness(MIN_ZOOM)).toBe(1);
  });
});

describe('track', () => {
  const T = Date.UTC(2026, 0, 1);

  /** The curve over `days` days from T, fully worked out. */
  function curve(exaggeration: number, days = 60): CurveTable {
    const table = new CurveTable(DEFAULT_UNITS_PER_HOUR);
    table.build(T + (days / 2) * DAY_MS, T, T + days * DAY_MS, exaggeration);
    return table;
  }

  it('is built straight in track space: -z toward the present, x right, y up', () => {
    const f = trackFrame(T + HOUR_MS, T, 2);
    expect(f.pos).toEqual({ x: 0, y: 0, z: -2 });
    expect(f.tangent).toEqual({ x: 0, y: 0, z: -1 });
    expect(f.right).toEqual({ x: 1, y: 0, z: 0 });
    expect(f.up).toEqual({ x: 0, y: 1, z: 0 });
  });

  it('turns by absolute time: the same moment heads the same way every time', () => {
    const t = Date.UTC(2025, 5, 1, 8);
    expect(headingAt(t, 0.4)).toBe(headingAt(t, 0.4));
    // Worked out from different anchors, the curve has the same shape (only shifted).
    const a = new CurveTable(2);
    a.build(T + 10 * DAY_MS, T, T + 20 * DAY_MS, 0.5);
    const b = new CurveTable(2);
    b.build(T + 3 * DAY_MS, T, T + 20 * DAY_MS, 0.5);
    const p = (c: CurveTable, ms: number) => c.frame(ms).pos;
    const t1 = T + 5 * DAY_MS;
    const t2 = T + 7 * DAY_MS + 5 * HOUR_MS;
    for (const k of ['x', 'y', 'z'] as const) {
      expect(p(a, t2)[k] - p(a, t1)[k]).toBeCloseTo(p(b, t2)[k] - p(b, t1)[k], 3);
    }
    expect(a.frame(t2).heading).toBeCloseTo(b.frame(t2).heading, 5);
  });

  it('is continuous, a unit of track per half hour, with unit frame vectors', () => {
    const table = curve(1, 4);
    const step = HOUR_MS / 20;
    for (let i = 0; i < 400; i++) {
      const p = table.frame(T + DAY_MS + i * step).pos;
      const q = table.frame(T + DAY_MS + (i + 1) * step).pos;
      // 0.1 units of track per step; never further in a straight line.
      expect(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)).toBeLessThan(0.11);
    }
    const f = table.frame(T + 2 * DAY_MS);
    for (const v of [f.tangent, f.right, f.up]) expect(Math.hypot(v.x, v.y, v.z)).toBeCloseTo(1);
    expect(f.right.x * f.tangent.x + f.right.y * f.tangent.y + f.right.z * f.tangent.z).toBeCloseTo(0);
    expect(f.up.y).toBeGreaterThan(0.8);
  });

  it('bends a track-space point the way the GPU does: across along right, up along up', () => {
    const table = curve(0.7, 4);
    const zero = T + 2 * DAY_MS;
    const f = table.frame(zero + 3 * HOUR_MS);
    const p = table.bend({ x: 1.5, y: 0.5, z: -6 }, zero);
    expect(p.x).toBeCloseTo(f.pos.x + f.right.x * 1.5 + f.up.x * 0.5);
    expect(p.y).toBeCloseTo(f.pos.y + f.right.y * 1.5 + f.up.y * 0.5);
    expect(p.z).toBeCloseTo(f.pos.z + f.right.z * 1.5 + f.up.z * 0.5);
  });

  /** Largest heading swing over a stretch of hours. */
  function swing(from: number, hours: number, exaggeration: number): number {
    let max = 0;
    for (let h = 0; h < hours; h += 0.25) max = Math.max(max, Math.abs(headingAt(from + h * HOUR_MS, exaggeration)));
    return max;
  }

  it('energetic days swing wider than quiet ones', () => {
    setTrackEnergy(() => 0);
    const quiet = swing(T, 120, 0);
    setTrackEnergy(() => 1);
    const busy = swing(T, 120, 0);
    setTrackEnergy(null);
    expect(quiet).toBeLessThan(0.1);
    expect(busy).toBeGreaterThan(0.4);
  });

  it('swells into switchbacks when zoomed out (heading past square to the way it goes)', () => {
    setTrackEnergy(() => 1);
    expect(swing(T, 24 * 10, 0)).toBeLessThan(1);
    expect(swing(T, 24 * 10, 1)).toBeGreaterThan(Math.PI / 2);
    setTrackEnergy(null);
  });

  /** Worst cases for the shape: alternating quiet and huge days, sudden jumps, and noise. */
  const energies: [string, () => void][] = [
    ['neutral', () => setTrackEnergy(null)],
    ['busy', () => setTrackEnergy(() => 1)],
    ['quiet', () => setTrackEnergy(() => 0)],
    [
      'alternating',
      () => {
        const days = new Map<string, number | null>();
        for (let d = 0; d < 170; d++) days.set(new Date(T + d * DAY_MS).toISOString().slice(0, 10), d % 2 ? 0 : 1);
        setTrackEnergy(energyCurve(days, 0));
      },
    ],
    [
      'blocks',
      () => {
        const days = new Map<string, number | null>();
        for (let d = 0; d < 170; d++) days.set(new Date(T + d * DAY_MS).toISOString().slice(0, 10), Math.floor(d / 4) % 2);
        setTrackEnergy(energyCurve(days, 0));
      },
    ],
    [
      'noisy',
      () => {
        const days = new Map<string, number | null>();
        let seed = 7;
        for (let d = 0; d < 170; d++) {
          seed = (seed * 16807) % 2147483647;
          days.set(new Date(T + d * DAY_MS).toISOString().slice(0, 10), seed / 2147483647);
        }
        setTrackEnergy(energyCurve(days, 0));
      },
    ],
  ];

  it('never bends tighter than the widest track, at any zoom, however energy swings', () => {
    for (const [name, apply] of energies) {
      apply();
      for (const x of [0, 0.3, 0.6, 1]) {
        // Long enough for the meander's slow wandering to come round.
        const table = curve(x, 160);
        const d = table.data;
        let worst = 0;
        for (let i = 1; i < table.count - 1; i++) worst = Math.max(worst, Math.abs(d[(i + 1) * 4 + 3] - d[(i - 1) * 4 + 3]) / 1);
        // Curvature (radians per unit) times the half width: under 1 means no fold.
        expect(worst * SAFE_HALF_WIDTH, `${name} at ${x}`).toBeLessThan(0.75);
        expect(1 / worst, `${name} at ${x}`).toBeGreaterThan(CURVE_MIN_RADIUS);
      }
    }
    setTrackEnergy(null);
  });

  it('never runs over itself: separate stretches stay more than a track apart', () => {
    for (const [name, apply] of energies) {
      apply();
      for (const x of [0.5, 1]) {
        const table = curve(x);
        const d = table.data;
        const pts: number[] = [];
        for (let i = 0; i < table.count; i += 4) pts.push(i);
        let closest = Infinity;
        for (let a = 0; a < pts.length; a++) {
          if (closest < CURVE_MIN_SPACING) break;
          for (let b = a + 1; b < pts.length; b++) {
            const i = pts[a];
            const j = pts[b];
            // Stretches closer than this along the track are the same stretch.
            if ((j - i) * 0.5 < 45) continue;
            closest = Math.min(closest, Math.hypot(d[i * 4] - d[j * 4], d[i * 4 + 2] - d[j * 4 + 2]));
          }
        }
        expect(closest, `${name} at ${x}`).toBeGreaterThan(CURVE_MIN_SPACING);
      }
    }
    setTrackEnergy(null);
  });

  it('fills the view when zoomed out: a month covers an area, not a thin strip', () => {
    const table = curve(1, 30);
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < table.count; i++) {
      minX = Math.min(minX, table.data[i * 4]);
      maxX = Math.max(maxX, table.data[i * 4]);
      minZ = Math.min(minZ, table.data[i * 4 + 2]);
      maxZ = Math.max(maxZ, table.data[i * 4 + 2]);
    }
    const [short, long] = [maxX - minX, maxZ - minZ].sort((a, b) => a - b);
    expect(short / long).toBeGreaterThan(0.2);
    // Much more compact than the month laid out straight (30 days of 48 units).
    expect(long).toBeLessThan(30 * 48 * 0.6);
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

describe('hourText', () => {
  it('writes hours as 6am, 12pm, 2pm, 12am', async () => {
    const { hourText } = await import('../../../src/pages/timeline3d/scene/TimelineScene');
    const at = (h: number) => new Date(2026, 11, 9, h, 30).getTime();
    expect(hourText(at(6))).toBe('6am');
    expect(hourText(at(12))).toBe('12pm');
    expect(hourText(at(14))).toBe('2pm');
    expect(hourText(at(0))).toBe('12am');
  });
});
