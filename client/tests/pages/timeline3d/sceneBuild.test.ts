import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { crossbarGeometry, ribbonGeometry, slabGeometry, stripGeometry, waveGeometry } from '../../../src/pages/timeline3d/scene/geometry';
import { ItemLayer } from '../../../src/pages/timeline3d/scene/itemLayer';
import { HOUR_MS } from '../../../src/pages/timeline3d/timeScale';
import type { TrackItem } from '../../../src/pages/timeline3d/items';
import { LaneLayout } from '../../../src/pages/timeline3d/laneLayout';
import { trackFrame } from '../../../src/pages/timeline3d/track';
import { LABEL_LAYER } from '../../../src/pages/timeline3d/scene/labels';
import type { TimelineItem } from '../../../src/types';

const DAY = Date.UTC(2026, 11, 3);

// jsdom has no 2D canvas; labels draw nothing but still build.
let spy: ReturnType<typeof vi.spyOn>;
beforeAll(() => {
  spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterAll(() => spy.mockRestore());

function normalY(g: THREE.BufferGeometry): number {
  const pos = g.getAttribute('position');
  const idx = g.getIndex()!;
  const v = (i: number) => new THREE.Vector3().fromBufferAttribute(pos, idx.getX(i));
  const [a, b, c] = [v(0), v(1), v(2)];
  return new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).y;
}

describe('track geometry', () => {
  it('ribbons face up and run toward -z', () => {
    const g = ribbonGeometry(DAY, DAY + 6 * HOUR_MS, DAY, 2, 0, 0.5);
    expect(normalY(g)).toBeGreaterThan(0);
    g.computeBoundingBox();
    expect(g.boundingBox!.min.z).toBeCloseTo(-12, 0);
    expect(g.boundingBox!.max.z).toBeCloseTo(0, 0);
  });

  it('strips can carry texture coordinates: across 0..1, along in widths', () => {
    // 2 units wide, 6 hours at 2 units/hour = 12 units long: v reaches about 6.
    const g = stripGeometry(DAY, DAY + 6 * HOUR_MS, DAY, 8, -1, 1, 0, true);
    const uv = g.getAttribute('uv');
    expect(uv.getX(0)).toBe(0);
    expect(uv.getX(1)).toBe(1);
    expect(uv.getY(0)).toBe(0);
    expect(uv.getY(uv.count - 1)).toBeGreaterThan(23);
    expect(uv.getY(uv.count - 1)).toBeLessThan(26);
    expect(ribbonGeometry(DAY, DAY + HOUR_MS, DAY, 2, 0, 0.5).getAttribute('uv')).toBeUndefined();
  });

  it('crossbars and slabs build without NaNs', () => {
    for (const g of [
      crossbarGeometry(DAY, DAY, 2, 6, 0.1),
      slabGeometry(DAY, DAY + 8 * HOUR_MS, DAY, 2, 1, 0.3, 0.1),
      slabGeometry(DAY, DAY, DAY, 2, 1, 0.3, 0.1),
      slabGeometry(DAY, DAY + HOUR_MS, DAY, 2, 1, 0.3, 0.1, () => new THREE.Color(1, 0, 0)),
    ]) {
      const arr = g.getAttribute('position').array as Float32Array;
      expect(arr.length).toBeGreaterThan(0);
      expect([...arr].every(Number.isFinite)).toBe(true);
    }
  });
});

function track(
  type: string,
  id: string,
  startH: number,
  endH: number | null,
  image: string | null = null,
  extra: Partial<TrackItem> = {},
): TrackItem {
  return {
    image,
    icon: null,
    pin: null,
    tint: null,
    key: `${type}:${id}`,
    type,
    start: DAY + startH * HOUR_MS,
    end: endH === null ? null : DAY + endH * HOUR_MS,
    ongoing: false,
    label: id,
    item: { type, id } as TimelineItem,
    ...extra,
  };
}

describe('waveGeometry', () => {
  it('raises the line with the value, faces up, and breaks at gaps', () => {
    const t = (h: number) => DAY + h * HOUR_MS;
    const g = waveGeometry(
      [
        { t: t(0), v: 0 },
        { t: t(1), v: 1 },
        { t: t(2), v: null },
        { t: t(3), v: 0.5 },
        { t: t(4), v: 0.5 },
      ],
      DAY,
      2,
      0,
      1.4,
      0.05,
    );
    // 4 points with values -> 8 vertices; segments 0-1 and 3-4 only -> 4 triangles.
    expect(g.getAttribute('position').count).toBe(8);
    expect(g.getIndex()!.count).toBe(12);
    expect(normalY(g)).toBeGreaterThan(0);
    const ys = g.getAttribute('position').array as Float32Array;
    // Vertex 2 is the left edge at v = 1, vertex 0 at v = 0 (hills move y by under 0.2 in an hour).
    expect(ys[2 * 3 + 1] - ys[0 * 3 + 1]).toBeGreaterThan(1.2);
  });

  it('carries per-sample colours when given', () => {
    const red = new THREE.Color(1, 0, 0);
    const g = waveGeometry(
      [
        { t: DAY, v: 0.2, color: red },
        { t: DAY + HOUR_MS, v: 0.4, color: red },
      ],
      DAY,
      2,
      0,
      1.4,
      0.07,
    );
    const c = g.getAttribute('color');
    expect(c.count).toBe(4);
    expect([c.getX(3), c.getY(3), c.getZ(3)]).toEqual([1, 0, 0]);
    expect(waveGeometry([{ t: DAY, v: 0 }, { t: DAY + HOUR_MS, v: 1 }], DAY, 2, 0, 1, 0.05).getAttribute('color')).toBeUndefined();
  });
});

describe('ItemLayer', () => {
  const lanes = [
    { id: 'location', color: '#f97316', title: 'Location' },
    { id: 'sleep', color: '#6366f1', title: 'Sleep' },
  ];
  const ctx = {
    lanes,
    laneIndex: (id: string) => lanes.findIndex((l) => l.id === id),
    unitsPerHour: 2,
    extras: null,
    layout: new LaneLayout([[], []], 2),
  };

  /** Each tappable shape's check-ins, as a list. */
  const pickKeys = (layer: ItemLayer, group: THREE.Group) => layer.picksIn(group).map((p) => p.keys);

  it('builds gems (clustered) and span bars for a day, each tappable as its check-ins', () => {
    const layer = new ItemLayer();
    layer.setLaneColors(new Map(lanes.map((l) => [l.id, new THREE.Color(l.color)])));
    layer.setItems([
      track('location', 'a', 9, null),
      track('location', 'b', 9.05, null),
      track('location', 'c', 15, null),
      track('sleep', 's', 1, 7),
      track('mood', 'hidden', 10, null), // no lane: skipped
      track('location', 'tomorrow', 30, null), // another day
    ]);
    const group = new THREE.Group();
    layer.buildChunk(group, DAY, DAY + 24 * HOUR_MS, DAY + 48 * HOUR_MS, ctx);
    const gems = group.children.find((c) => (c as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh;
    expect(gems.count).toBe(2);
    expect(pickKeys(layer, group)).toEqual([['location:a', 'location:b'], ['location:c'], ['sleep:s']]);

    // Labels appear for items near the camera only.
    layer.updateLabels(DAY + 8 * HOUR_MS, 2);
    expect(group.children.filter((c) => (c as THREE.Sprite).isSprite).length).toBeGreaterThan(0);
    layer.updateLabels(DAY - 30 * 24 * HOUR_MS, 2);
    expect(group.children.filter((c) => (c as THREE.Sprite).isSprite)).toHaveLength(0);

    layer.clearChunk(group);
    expect(group.children).toHaveLength(0);
    layer.dispose();
  });

  it('shows an item\'s image as a picture card, clickable and drawn without the glow', () => {
    const layer = new ItemLayer();
    layer.setLaneColors(new Map(lanes.map((l) => [l.id, new THREE.Color(l.color)])));
    layer.setItems([track('location', 'poster', 12, null, '/api/v1/media/items/m1/image'), track('location', 'plain', 18, null)]);
    const group = new THREE.Group();
    layer.buildChunk(group, DAY, DAY + 24 * HOUR_MS, DAY + 48 * HOUR_MS, ctx);
    const card = group.children.find((c) => (c as THREE.Mesh).geometry?.type === 'BoxGeometry') as THREE.Mesh;
    expect(card).toBeTruthy();
    expect(pickKeys(layer, group)).toEqual([['location:poster'], ['location:plain']]);
    expect(card.layers.mask).toBe(1 << LABEL_LAYER);
    const front = (card.material as THREE.Material[])[4] as THREE.MeshBasicMaterial;
    expect(front.map).toBeTruthy();
    const gems = group.children.find((c) => (c as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh;
    expect(gems.count).toBe(1);
    layer.dispose();
  });

  it('lays an image flat along a bar, not on a card', () => {
    const layer = new ItemLayer();
    layer.setLaneColors(new Map(lanes.map((l) => [l.id, new THREE.Color(l.color)])));
    layer.setItems([track('sleep', 'film', 20, 22, '/api/v1/media/items/m1/image')]);
    const group = new THREE.Group();
    layer.buildChunk(group, DAY, DAY + 24 * HOUR_MS, DAY + 48 * HOUR_MS, ctx);
    const meshes = group.children.filter((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh[];
    expect(meshes).toHaveLength(2); // the bar and the picture on top
    const picture = meshes.find((m) => (m.material as THREE.MeshBasicMaterial).map)!;
    expect(picture.layers.mask).toBe(1 << LABEL_LAYER);
    expect(picture.geometry.getAttribute('uv')).toBeTruthy();
    const map = (picture.material as THREE.MeshBasicMaterial).map!;
    expect(map.wrapT).toBe(THREE.RepeatWrapping);
    // Flat: every vertex is at the same height above the (gently curving) track.
    picture.geometry.computeBoundingBox();
    expect(picture.geometry.boundingBox!.max.y - picture.geometry.boundingBox!.min.y).toBeLessThan(1);
    layer.dispose();
  });

  it('lays an icon flat on the lane instead of a gem, and skips type-only labels', () => {
    const layer = new ItemLayer();
    layer.setLaneColors(new Map(lanes.map((l) => [l.id, new THREE.Color(l.color)])));
    layer.setItems([
      track('location', 'moodish', 10, null, null, { icon: 'data:image/svg+xml,x', label: null }),
      track('location', 'unnamed', 15, null, null, { label: null }),
    ]);
    const group = new THREE.Group();
    layer.buildChunk(group, DAY, DAY + 24 * HOUR_MS, DAY + 48 * HOUR_MS, ctx);
    const flat = group.children.find((c) => ((c as THREE.Mesh).material as THREE.MeshBasicMaterial)?.map) as THREE.Mesh;
    const material = flat.material as THREE.MeshBasicMaterial;
    expect(material.map).toBeTruthy();
    expect(material.transparent).toBe(true);
    expect(flat.layers.mask).toBe(1 << LABEL_LAYER);
    // Flat: lies on the lane, no taller than a hair.
    flat.geometry.computeBoundingBox();
    expect(flat.geometry.boundingBox!.max.y - flat.geometry.boundingBox!.min.y).toBeLessThan(0.3);
    const gems = group.children.find((c) => (c as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh;
    expect(gems.count).toBe(1);
    expect(pickKeys(layer, group)).toEqual([['location:moodish'], ['location:unnamed']]);
    layer.updateLabels(DAY + 12 * HOUR_MS, 2);
    expect(layer.labelSprites()).toHaveLength(0);
    layer.dispose();
  });

  it('tints a lane from each check-in, blending toward the next', () => {
    const layer = new ItemLayer();
    layer.setItems([
      track('mood', 'a', 8, null, null, { tint: '#ff0000' }),
      track('mood', 'b', 12, null, null, { tint: '#0000ff' }),
      track('location', 'x', 9, null),
    ]);
    const tint = layer.tintFor('mood')!;
    expect(tint(DAY + 7 * HOUR_MS)).toBeNull(); // before the first mood
    expect(tint(DAY + 8 * HOUR_MS)!.getHexString()).toBe('ff0000');
    const mid = tint(DAY + 10 * HOUR_MS)!;
    expect(mid.r).toBeCloseTo(0.5);
    expect(mid.b).toBeCloseTo(0.5);
    expect(tint(DAY + 20 * HOUR_MS)!.getHexString()).toBe('0000ff'); // the last holds
    expect(layer.tintFor('location')).toBeNull();
  });

  it('puts album records on a music bar that tilt up at the reading spot', () => {
    const layer = new ItemLayer();
    layer.setLaneColors(new Map(lanes.map((l) => [l.id, new THREE.Color(l.color)])));
    layer.setItems([track('sleep', 'session', 20, 22)]);
    const extras = {
      recordsFor: () => [
        { start: DAY + 20 * HOUR_MS, end: DAY + 21.5 * HOUR_MS, image: '/api/v1/music/albums/a/art' },
        { start: DAY + 21.5 * HOUR_MS, end: DAY + 21.6 * HOUR_MS, image: null },
      ],
    };
    const group = new THREE.Group();
    layer.buildChunk(group, DAY, DAY + 24 * HOUR_MS, DAY + 48 * HOUR_MS, { ...ctx, extras });
    const pictured = group.children.filter((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh[];
    // The bar, one record (the coverless run has none), and its cover laid along the rest of its 1.5 h run.
    expect(pictured).toHaveLength(3);
    const record = pictured.find((m) => m.geometry.type === 'PlaneGeometry')!;
    expect(record.layers.mask).toBe(1 << LABEL_LAYER);
    const faceUp = () => new THREE.Vector3(0, 0, 1).applyQuaternion(record.quaternion).y;
    expect(faceUp()).toBeGreaterThan(0.9); // flat
    // Camera at 19:00, reading spot 2 units ahead: the record at 20:00 (2 units ahead at 2 u/h) is propped up.
    layer.updateRecords(DAY + 19 * HOUR_MS, 2, 2);
    expect(faceUp()).toBeGreaterThan(0.2);
    expect(faceUp()).toBeLessThan(0.5);
    // Camera well before it (record 20 units ahead, spot at 2): still flat.
    layer.updateRecords(DAY + 10 * HOUR_MS, 2, 2);
    expect(faceUp()).toBeGreaterThan(0.9);
    // Camera past it (record behind the spot): stays propped up, leaning.
    layer.updateRecords(DAY + 21 * HOUR_MS, 2, 2);
    expect(faceUp()).toBeGreaterThan(0.2);
    expect(faceUp()).toBeLessThan(0.5);
    layer.dispose();
  });

  it('lays a location flat on the lane as a round badge with its icon, the size of a mood icon', () => {
    const layer = new ItemLayer();
    layer.setLaneColors(new Map(lanes.map((l) => [l.id, new THREE.Color(l.color)])));
    layer.setItems([
      track('location', 'cafe', 9, null, null, { pin: '<svg viewBox="0 0 24 24"><path d="M1 1"/></svg>', label: 'Cafe' }),
      track('location', 'mood', 15, null, null, { icon: 'data:image/svg+xml,x', label: null }),
    ]);
    const group = new THREE.Group();
    layer.buildChunk(group, DAY, DAY + 24 * HOUR_MS, DAY + 48 * HOUR_MS, ctx);
    // No stem, nothing standing up or turning to face the camera.
    expect(group.children.some((c) => (c as THREE.Sprite).isSprite)).toBe(false);
    expect(group.children.some((c) => (c as THREE.InstancedMesh).isInstancedMesh)).toBe(false);
    const [badge, icon] = group.children.filter((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh[];
    expect((badge.material as THREE.MeshBasicMaterial).map).toBeTruthy();
    expect((badge.material as THREE.MeshBasicMaterial).transparent).toBe(true);
    expect(badge.layers.mask).toBe(1 << LABEL_LAYER);
    // Flat on the lane, and as big as a mood icon.
    badge.geometry.computeBoundingBox();
    icon.geometry.computeBoundingBox();
    const box = badge.geometry.boundingBox!;
    expect(box.max.y - box.min.y).toBeLessThan(0.3);
    expect(box.max.x - box.min.x).toBeCloseTo(icon.geometry.boundingBox!.max.x - icon.geometry.boundingBox!.min.x);
    expect(pickKeys(layer, group)).toEqual([['location:cafe'], ['location:mood']]);
    layer.dispose();
  });

  it('lets extras (photos) register records that tilt like albums', () => {
    const layer = new ItemLayer();
    const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6).translate(0, 0.3, 0));
    const extras = {
      buildDay: (group: THREE.Group, dayStart: number, _end: number, ectx: { unitsPerHour: number; addRecord: (m: THREE.Mesh, at: number, f: ReturnType<typeof trackFrame>) => void }) => {
        group.add(photo);
        const at = DAY + 20 * HOUR_MS;
        ectx.addRecord(photo, at, trackFrame(at, dayStart, ectx.unitsPerHour));
        return { dispose: () => {} };
      },
    };
    const group = new THREE.Group();
    layer.buildChunk(group, DAY, DAY + 24 * HOUR_MS, DAY + 48 * HOUR_MS, { ...ctx, extras: extras as never });
    const faceUp = () => new THREE.Vector3(0, 0, 1).applyQuaternion(photo.quaternion).y;
    layer.updateRecords(DAY + 10 * HOUR_MS, 2, 2); // far ahead: flat
    expect(faceUp()).toBeGreaterThan(0.9);
    layer.updateRecords(DAY + 20 * HOUR_MS, 2, 2); // past the spot: propped up
    expect(faceUp()).toBeLessThan(0.5);
    layer.dispose();
  });

  it('reports busy stretches per lane for the layout', () => {
    const layer = new ItemLayer();
    layer.setItems([track('location', 'a', 9, null), track('sleep', 's', 1, 7)]);
    const busy = layer.busyIntervals(['location', 'sleep', 'mood'], DAY);
    expect(busy[0]).toEqual([{ start: DAY + 9 * HOUR_MS, end: DAY + 9 * HOUR_MS }]);
    expect(busy[1]).toEqual([{ start: DAY + HOUR_MS, end: DAY + 7 * HOUR_MS }]);
    expect(busy[2]).toEqual([]);
  });
});

describe('bending onto the curve', () => {
  it('patches mesh and sprite shaders to bend each vertex, and stops three.js culling by straight bounds', async () => {
    const { bendObject } = await import('../../../src/pages/timeline3d/scene/bend');
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial());
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial());
    group.add(mesh, sprite);
    bendObject(group);
    expect(mesh.frustumCulled).toBe(false);
    const meshShader = {
      uniforms: {} as Record<string, unknown>,
      vertexShader: '#include <common>\nvoid main() {\n#include <project_vertex>\n}',
      fragmentShader: '',
    };
    mesh.material.onBeforeCompile(meshShader as never, {} as never);
    expect(meshShader.vertexShader).toContain('curveBend( ( modelMatrix * mvPosition ).xyz )');
    expect(meshShader.vertexShader).not.toContain('#include <project_vertex>');
    expect(meshShader.uniforms.uCurveTex).toBeDefined();
    const spriteShader = {
      uniforms: {} as Record<string, unknown>,
      vertexShader: '#include <common>\nvoid main() {\nvec4 mvPosition = modelViewMatrix[ 3 ];\n}',
      fragmentShader: '',
    };
    sprite.material.onBeforeCompile(spriteShader as never, {} as never);
    expect(spriteShader.vertexShader).toContain('curveBend( modelMatrix[ 3 ].xyz )');
    // Bent programs don't share a cache entry with plain ones.
    expect(mesh.material.customProgramCacheKey()).toContain('curve-bend');
  });
});

describe('ItemLayer picking and overview', () => {
  const lanes = [
    { id: 'location', color: '#f97316', title: 'Location' },
    { id: 'sleep', color: '#6366f1', title: 'Sleep' },
  ];
  const ctx = {
    lanes,
    laneIndex: (id: string) => lanes.findIndex((l) => l.id === id),
    unitsPerHour: 2,
    extras: null,
    layout: new LaneLayout([[], []], 2),
  };

  it('offers pick shapes in track space: a point per gem, a line along each bar', () => {
    const layer = new ItemLayer();
    layer.setLaneColors(new Map(lanes.map((l) => [l.id, new THREE.Color(l.color)])));
    layer.setItems([track('location', 'a', 9, null), track('sleep', 's', 1, 7)]);
    const group = new THREE.Group();
    layer.buildChunk(group, DAY, DAY + 24 * HOUR_MS, DAY + 48 * HOUR_MS, ctx);
    const picks = layer.picksIn(group);
    const gem = picks.find((p) => p.keys[0] === 'location:a')!;
    expect(gem.points).toHaveLength(1);
    expect(gem.points[0].z).toBeCloseTo(-18); // 9 h at 2 units an hour
    const bar = picks.find((p) => p.keys[0] === 'sleep:s')!;
    expect(bar.points.length).toBeGreaterThan(10);
    expect(bar.points[0].z).toBeCloseTo(-2);
    expect(bar.points[bar.points.length - 1].z).toBeCloseTo(-14);
    layer.dispose();
  });

  it('swaps gems for dots when zoomed out, keeping bars', () => {
    const layer = new ItemLayer();
    layer.setLaneColors(new Map(lanes.map((l) => [l.id, new THREE.Color(l.color)])));
    layer.setItems([track('location', 'a', 9, null), track('location', 'b', 12, null), track('sleep', 's', 1, 7)]);
    const group = new THREE.Group();
    layer.buildChunk(group, DAY, DAY + 24 * HOUR_MS, DAY + 48 * HOUR_MS, ctx);
    const gems = group.children.find((c) => (c as THREE.InstancedMesh).isInstancedMesh)!;
    const dots = group.children.find((c) => (c as THREE.Points).isPoints) as THREE.Points;
    const bar = group.children.find((c) => (c as THREE.Mesh).isMesh && !(c as THREE.InstancedMesh).isInstancedMesh)!;
    expect(dots.geometry.getAttribute('position').count).toBe(2);
    expect([gems.visible, dots.visible, bar.visible]).toEqual([true, false, true]);
    layer.setOverview(true);
    expect([gems.visible, dots.visible, bar.visible]).toEqual([false, true, true]);
    // Days built while zoomed out start that way too.
    const other = new THREE.Group();
    layer.buildChunk(other, DAY, DAY + 24 * HOUR_MS, DAY + 48 * HOUR_MS, ctx);
    expect(other.children.find((c) => (c as THREE.InstancedMesh).isInstancedMesh)!.visible).toBe(false);
    layer.setOverview(false);
    expect([gems.visible, dots.visible]).toEqual([true, false]);
    layer.dispose();
  });
});

describe('ItemLayer.setItems changes', () => {
  it('reports only the stretches of items added, removed or changed', () => {
    const layer = new ItemLayer();
    const a = track('location', 'a', 9, null);
    const s = track('sleep', 's', 1, 7);
    expect(layer.setItems([a, s])).toHaveLength(2);
    // The same items again (new objects): nothing changed.
    expect(layer.setItems([{ ...a }, { ...s }])).toEqual([]);
    // One renamed, one removed, one added.
    const b = track('location', 'b', 12, null);
    const changed = layer.setItems([{ ...a, label: 'renamed' }, b]);
    expect(changed).toEqual(expect.arrayContaining([
      { start: a.start, end: a.start },
      { start: s.start, end: s.end },
      { start: b.start, end: b.start },
    ]));
    expect(changed).toHaveLength(3);
  });

  it('widens a tinted item to the tinted items either side, and ignores an ongoing span\'s moving end', () => {
    const layer = new ItemLayer();
    const mood = (id: string, h: number) => track('mood', id, h, null, null, { tint: '#ff0000' });
    layer.setItems([mood('m1', 2), mood('m2', 8), mood('m3', 14)]);
    expect(layer.setItems([mood('m1', 2), { ...mood('m2', 8), tint: '#00ff00' }, mood('m3', 14)])).toEqual([
      { start: mood('m1', 2).start, end: mood('m3', 14).start },
    ]);
    const live = track('sleep', 'live', 20, 21, null, { ongoing: true });
    layer.setItems([live]);
    expect(layer.setItems([{ ...live, end: live.end! + HOUR_MS }])).toEqual([]);
  });
});

describe('paintGeometry and mergeParts', () => {
  it('colours every vertex (keeping its own colours), and merges parts into one', async () => {
    const { paintGeometry, mergeParts } = await import('../../../src/pages/timeline3d/scene/geometry');
    const red = new THREE.Color(1, 0, 0);
    const a = paintGeometry(stripGeometry(DAY, DAY + HOUR_MS, DAY, 2, -1, 1), red, 0.5);
    const color = a.getAttribute('color');
    expect(color.itemSize).toBe(4);
    expect([color.getX(0), color.getY(0), color.getZ(0), color.getW(0)]).toEqual([1, 0, 0, 0.5]);
    const own = stripGeometry(DAY, DAY + HOUR_MS, DAY, 2, -1, 1, 0, false, () => new THREE.Color(0, 1, 0));
    const b = paintGeometry(own, red, 0.5);
    expect(b.getAttribute('color').getY(0)).toBe(1);
    const merged = mergeParts([a, b])!;
    expect(merged.getAttribute('position').count).toBe(a.getAttribute('position').count * 2);
    expect(merged.index!.count).toBe(a.index!.count * 2);
    expect(mergeParts([])).toBeNull();
  });
});
