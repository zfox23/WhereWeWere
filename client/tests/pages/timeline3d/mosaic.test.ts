import { describe, expect, it } from 'vitest';
import { levelOrder, packMosaic, spotKey, spotPosition, type MosaicSpot } from '../../../src/pages/timeline3d/scene/mosaic';
import { HOUR_MS } from '../../../src/pages/timeline3d/timeScale';

const T = Date.UTC(2026, 11, 5, 12);

/** A straight track along -z: two units an hour. */
const straight = (t: number) => ({
  pos: { x: 0, y: 0, z: -((t - T) / HOUR_MS) * 2 },
  heading: 0,
  tangent: { x: 0, y: 0, z: -1 },
  right: { x: 1, y: 0, z: 0 },
  up: { x: 0, y: 1, z: 0 },
});
const atOrigin = () => straight(T);
/** The straight track's own centreline, every unit, as its own stretch. */
const ownTrack = Array.from({ length: 60 }, (_, i) => ({ x: 0, z: -i, r: 2.35, t: T + i * HOUR_MS / 2 }));
const base = { frameAt: straight, half: () => 2, tile: 1, yaw: 0, clearances: ownTrack, maxOut: 12, ownMs: 30 * HOUR_MS };

describe('packMosaic', () => {
  it('packs tiles beside the track: clear of the track and of each other, outward from it, both sides', () => {
    const photos = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, t: T + i * 6 * 60_000 }));
    // 40 photos 0.2 units apart: they stack outward rather than being left out.
    const tiles = packMosaic(photos, base);
    expect(tiles.size).toBeGreaterThan(20);
    const placed = [...tiles.values()];
    for (const a of placed) {
      // Clear of the track (half width 2) by its own half and a gap.
      expect(Math.abs(a.x)).toBeGreaterThan(2.8);
      for (const b of placed) {
        if (a === b) continue;
        const clear = (a.scale + b.scale) / 2;
        expect(Math.abs(a.x - b.x) < clear && Math.abs(a.z - b.z) < clear).toBe(false);
      }
    }
    expect(placed.some((p) => p.x > 0) && placed.some((p) => p.x < 0)).toBe(true);
    expect(Math.max(...placed.map((p) => Math.abs(p.x)))).toBeGreaterThan(5);
  });

  it("never hops over another stretch of track, and sits right beside its own when there's room", () => {
    // Other stretches of track run 5 units to either side, with open space beyond them.
    const others = [
      ...Array.from({ length: 21 }, (_, i) => ({ x: 5, z: i - 10, r: 2.35 })),
      ...Array.from({ length: 21 }, (_, i) => ({ x: -5, z: i - 10, r: 2.35 })),
    ];
    const opts = { ...base, frameAt: atOrigin, clearances: [{ x: 0, z: 0, r: 2.35, t: T }, ...others] };
    expect(packMosaic([{ id: 'a', t: T }], opts).size).toBe(0);
    const roomy = packMosaic([{ id: 'a', t: T }], { ...opts, clearances: opts.clearances.map((c) => ({ ...c, x: c.x * 2 })) });
    expect(Math.abs(roomy.get('a')!.x)).toBeCloseTo(2.85);
  });

  it('reaches further out when allowed', () => {
    const photos = Array.from({ length: 60 }, (_, i) => ({ id: `p${i}`, t: T }));
    const opts = { ...base, frameAt: atOrigin, clearances: [{ x: 0, z: 0, r: 2.35, t: T }] };
    const near = packMosaic(photos, { ...opts, maxOut: 3 });
    const far = packMosaic(photos, { ...opts, maxOut: 20 });
    expect(far.size).toBeGreaterThan(near.size);
    expect(Math.max(...[...far.values()].map((t) => Math.abs(t.x)))).toBeGreaterThan(10);
  });

  it('keeps tiles where they were when a newcomer arrives (it fills a gap instead)', () => {
    const photos = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, t: T + i * 12 * 60_000 }));
    const first = packMosaic(photos, base);
    const previous = new Map<string, MosaicSpot>(first);
    // A newcomer in the middle of them, laid out last.
    const second = packMosaic([...photos, { id: 'new', t: T + 66 * 60_000 }], { ...base, previous });
    for (const [id, tile] of first) expect(second.get(id)).toEqual(tile);
    expect(second.has('new')).toBe(true);
  });

  it('places a spot out from the track, along it, and keys it by where it is', () => {
    const spot = { scale: 1, row: 1, side: -1, slide: 2 };
    // Half width 2, gap 0.35, tile 1: the first row's centre at 2.85, each row 1.35 further.
    expect(spotPosition(atOrigin(), 2, 1, spot)).toEqual({ x: -(2.85 + 1.35), z: -2.7 });
    expect(spotKey(spot)).not.toBe(spotKey({ ...spot, row: 0 }));
  });
});

describe('levelOrder', () => {
  it('orders by day, taking turns, each day best first, capped per day', () => {
    const day = (d: number, h: number) => T + d * 24 * HOUR_MS + h * HOUR_MS;
    const photos = [
      ...Array.from({ length: 6 }, (_, i) => ({ id: `a${i}`, t: day(0, i) })),
      { id: 'b0', t: day(1, 1) },
      ...Array.from({ length: 3 }, (_, i) => ({ id: `c${i}`, t: day(2, i) })),
    ];
    const ranks = new Map<string, number>();
    const order = levelOrder(photos, day(-1, 0), day(5, 0), 2, ranks);
    expect(order).toHaveLength(5);
    // First round: one from each day, in day order; then the second round.
    expect(order.slice(0, 3).map((p) => p.id[0])).toEqual(['a', 'b', 'c']);
    expect(order.slice(3).map((p) => p.id[0])).toEqual(['a', 'c']);
    expect(order.map((p) => ranks.get(p.id))).toEqual([0, 0, 0, 1, 1]);
    // Fixed: the same photos give the same order however they're passed in.
    expect(levelOrder([...photos].reverse(), day(-1, 0), day(5, 0), 2)).toEqual(order);
  });
});

describe('LevelMosaic order cache', () => {
  it('lays out again when photos join the stretch, not when only the clock moves', async () => {
    const { LevelMosaic } = await import('../../../src/pages/timeline3d/scene/mosaic');
    const { emptyLayout } = await import('../../../src/pages/timeline3d/laneLayout');
    const layout = emptyLayout(3, 2);
    const frameAt = straight;
    const photos = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, t: T + i * HOUR_MS }));
    const level = { key: 'k', tileLong: 1, reach: 6, widthScale: 1, frameAt, from: T - HOUR_MS, to: T + 3.5 * HOUR_MS, perDay: 16 };
    const mosaic = new LevelMosaic();
    mosaic.update(level, photos, layout, 2);
    const tiles = mosaic.tiles;
    expect(mosaic.placed.map((p) => p.id)).toEqual(['p0', 'p1', 'p2', 'p3']);
    // The clock moves on: nothing new in the stretch, nothing laid out again.
    mosaic.update({ ...level, to: level.to + 60_000 }, photos, layout, 2);
    expect(mosaic.tiles).toBe(tiles);
    // The stretch reaches another photo: it's laid out.
    mosaic.update({ ...level, to: T + 4.5 * HOUR_MS }, photos, layout, 2);
    expect(mosaic.placed.map((p) => p.id)).toEqual(['p0', 'p1', 'p2', 'p3', 'p4']);
  });
});
