import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { LaneLayout } from '../../../src/pages/timeline3d/laneLayout';
import { depthFor, farnessAt, farnessOfMeters, gapFor, mergeProximity, NEAR_GAP, FAR_GAP, SINK_DEPTH, UNKNOWN_FARNESS } from '../../../src/pages/timeline3d/proximity';
import { pointOnTrack, trackFrame, withSink } from '../../../src/pages/timeline3d/track';
import { stripGeometry } from '../../../src/pages/timeline3d/scene/geometry';
import { PhotoCloud } from '../../../src/pages/timeline3d/scene/photoCloud';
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

  it('outerEdge reaches the furthest track on each side', () => {
    const layout = new LaneLayout([[], [], [], [], []], 2, [
      { first: 2, count: 2, side: 1, gap: () => 3, maxGap: 4 },
      { first: 4, count: 1, side: -1, gap: () => 1, maxGap: 4 },
    ]);
    expect(layout.outerEdge(T, 1)).toBeCloseTo(layout.groupEdges(0, T).outer);
    expect(layout.outerEdge(T, -1)).toBeCloseTo(-layout.groupEdges(1, T).outer);
    const plain = new LaneLayout([[], []], 2);
    expect(plain.outerEdge(T, 1)).toBe(plain.half(T));
  });

  it("floating photos never land on a track: clear of every track on their side, and someone's only outside theirs", () => {
    const layout = new LaneLayout([[], [], [], [], []], 2, [
      { first: 2, count: 2, side: 1, gap: () => 1, maxGap: 4 },
    ]);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 40, 60);
    camera.updateMatrixWorld();
    const photos = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, t: T + (i + 1) * 0.5 * H }));
    const xs = (cloud: PhotoCloud) =>
      (cloud.group.children as THREE.Group[]).map((g) => g.position.x);

    // Your photos clear their track and theirs beside it.
    const mine = new PhotoCloud(() => 'data:image/png;base64,');
    mine.setPhotos(photos);
    mine.update(T, 2, 30 * H, H, layout, camera, {
      bend: (p, out) => Object.assign(out, p),
      frameAt: () => ({ pos: { x: 0, y: 0, z: 0 }, heading: 0, tangent: { x: 0, y: 0, z: -1 }, right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 } }),
      flatness: 0,
      yaw: 0,
      clearance: (t, side) => layout.outerEdge(t, side),
    });
    const right = layout.outerEdge(T, 1);
    const left = layout.outerEdge(T, -1);
    const placed = xs(mine);
    expect(placed.length).toBeGreaterThan(10);
    for (const x of placed) expect(x > right || x < -left).toBe(true);

    // Theirs (centred on their track) go outside it only.
    const e = layout.groupEdges(0, T);
    const centre = (e.inner + e.outer) / 2;
    const theirs = new PhotoCloud(() => 'data:image/png;base64,');
    theirs.setPhotos(photos);
    theirs.update(T, 2, 30 * H, H, layout, camera, {
      bend: (p, out) => Object.assign(out, { ...p, x: p.x + centre }),
      frameAt: () => ({ pos: { x: 0, y: 0, z: 0 }, heading: 0, tangent: { x: 0, y: 0, z: -1 }, right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 } }),
      flatness: 0,
      yaw: 0,
      side: 1,
      clearance: (t) => layout.outerEdge(t, 1) - Math.abs(centre),
    });
    const outside = xs(theirs);
    expect(outside.length).toBeGreaterThan(10);
    for (const x of outside) expect(x).toBeGreaterThan(right);
    mine.disposeAll();
    theirs.disposeAll();
  });

  it('keeps the old layout when there are no groups', () => {
    const plain = new LaneLayout([[], [{ start: T, end: T }]], 2);
    expect(plain.half(T)).toBeGreaterThan(0);
    expect(plain.groupEdges(0, T)).toEqual({ inner: 0, outer: 0, depth: 0 });
    expect(plain.sinkAt(3, T)).toBe(0);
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

  it('sits alongside while together, far when far, unknown counts as far', () => {
    const p = mergeProximity([
      {
        samples: [
          { t: T, d: 30, dt: 5 * 60_000 },
          { t: T + 60 * H, d: 200_000, dt: 10 * 60_000 },
        ],
        together: [{ start: T - H / 2, end: T + H / 2, place: null, closest: 30 }],
        sources: { a: { checkins: true, photos: true }, b: { checkins: true, photos: true } },
      },
    ]);
    expect(farnessAt(p, T)).toBe(0);
    expect(farnessAt(p, T + 60 * H)).toBeGreaterThan(0.9);
    expect(farnessAt(p, T + 200 * H)).toBeCloseTo(UNKNOWN_FARNESS);
    const gap = gapFor(p);
    expect(gap(T)).toBeCloseTo(NEAR_GAP);
    expect(gap(T + 60 * H)).toBeGreaterThan(FAR_GAP * 0.9);
    // Stays alongside for six hours after a together span, then eases out over a day.
    expect(gap(T + H / 2 + 5.5 * H)).toBeCloseTo(NEAR_GAP);
    const easing = gap(T + H / 2 + 12 * H);
    expect(easing).toBeGreaterThan(NEAR_GAP);
    expect(easing).toBeLessThan(gap(T + 60 * H));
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

describe('sinking other tracks while apart', () => {
  const layout = new LaneLayout([[], [], []], 2, [
    { first: 1, count: 1, side: 1, gap: () => 4, maxGap: 4, depth: (t) => (t < T ? 2 : 0) },
    { first: 2, count: 1, side: -1, gap: () => 1, maxGap: 4, depth: () => 1 },
  ]);

  it('drops a group\'s zone (from half way across its gap) by its depth; the main track stays level', () => {
    const half = layout.half(T - H);
    expect(layout.sinkAt(0, T - H)).toBeCloseTo(0);
    expect(layout.sinkAt(half + 1, T - H)).toBeCloseTo(0);
    expect(layout.sinkAt(half + 3, T - H)).toBeCloseTo(-2);
    expect(layout.sinkAt(half + 3, T + H)).toBeCloseTo(0);
    expect(layout.sinkAt(-(half + 2), T - H)).toBeCloseTo(-1);
    expect(layout.groupEdges(0, T - H).depth).toBe(2);
  });

  it('applies to geometry built inside withSink only', () => {
    const x = layout.half(T - H) + 3;
    const f = trackFrame(T - H, T - 2 * H, 2);
    expect(pointOnTrack(f, x, 0.5).y).toBeCloseTo(0.5);
    expect(withSink((ox, t) => layout.sinkAt(ox, t), () => pointOnTrack(f, x, 0.5).y)).toBeCloseTo(-1.5);
    const g = withSink((ox, t) => layout.sinkAt(ox, t), () => stripGeometry(T - 2 * H, T - H, T - 2 * H, 2, x - 0.2, x + 0.2));
    const ys = [...(g.getAttribute('position').array as Float32Array)].filter((_, i) => i % 3 === 1);
    expect(Math.max(...ys)).toBeCloseTo(-2);
  });

  it('sinks with distance: level while together, deepest when far, part way when unknown', () => {
    const p = mergeProximity([
      {
        samples: [{ t: T + 60 * H, d: 500_000, dt: 60_000 }],
        together: [{ start: T - H, end: T + H, place: null, closest: 5 }],
        sources: { a: { checkins: true, photos: true }, b: { checkins: true, photos: true } },
      },
    ]);
    expect(depthFor(p)(T)).toBe(0);
    expect(depthFor(p)(T + 60 * H)).toBeGreaterThan(SINK_DEPTH * 0.9);
    expect(depthFor(null)(T)).toBeCloseTo(SINK_DEPTH * UNKNOWN_FARNESS);
  });

  it('stays level six hours either side of a together span, then sinks gently over a day; unknown is far', () => {
    expect(UNKNOWN_FARNESS).toBe(1);
    const p = mergeProximity([
      {
        samples: [],
        together: [{ start: T, end: T + H / 2, place: null, closest: 5 }],
        sources: { a: { checkins: true, photos: true }, b: { checkins: true, photos: true } },
      },
    ]);
    const depth = depthFor(p);
    for (const h of [-6, -3, 0.25, 3, 6.5]) expect(depth(T + h * H)).toBe(0);
    const after = [7, 12, 18, 24, 30, 36].map((h) => depth(T + H / 2 + h * H));
    for (let i = 1; i < after.length; i++) expect(after[i]).toBeGreaterThanOrEqual(after[i - 1]);
    expect(after[0]).toBeLessThan(SINK_DEPTH * 0.05);
    expect(after[2]).toBeGreaterThan(SINK_DEPTH * 0.3);
    expect(after[2]).toBeLessThan(SINK_DEPTH * 0.7);
    expect(after[5]).toBeGreaterThan(SINK_DEPTH * 0.95);
    // Gentle everywhere: no more than about a unit per 15 minutes.
    for (let m = -40 * 60; m < 40 * 60; m += 15) {
      expect(Math.abs(depth(T + (m + 15) * 60_000) - depth(T + m * 60_000))).toBeLessThan(1);
    }
  });

  it('stays level between together moments up to a day apart; bridges only the confirmed ones', () => {
    const p = mergeProximity([
      {
        samples: [],
        together: [
          { start: T, end: T + H, place: null, closest: 5 },
          { start: T + 20 * H, end: T + 21 * H, place: null, closest: 5 },
          { start: T + 80 * H, end: T + 81 * H, place: null, closest: 5 },
        ],
        sources: { a: { checkins: true, photos: true }, b: { checkins: true, photos: true } },
      },
    ]);
    expect(p.together).toHaveLength(3);
    expect(p.level).toHaveLength(2);
    expect(depthFor(p)(T + 10 * H)).toBe(0);
    // 59 hours apart: down in the middle.
    expect(depthFor(p)(T + 51 * H)).toBeGreaterThan(SINK_DEPTH * 0.5);
  });
});

describe('photo frames', () => {
  it("frames someone else's photos in their colour", () => {
    const cloud = new PhotoCloud(() => 'data:,');
    cloud.setBorderColor('#e11d48');
    cloud.setPhotos([{ id: 'p1', t: T }]);
    const camera = new THREE.PerspectiveCamera();
    cloud.update(T, 2, 24 * H, H, new LaneLayout([[]], 2), camera);
    const border = cloud.group.getObjectByName('border') as THREE.Mesh;
    expect((border.material as THREE.MeshBasicMaterial).color.getHexString()).toBe('e11d48');
  });
});
