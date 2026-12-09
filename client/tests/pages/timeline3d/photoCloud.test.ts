import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  burstRepresentatives,
  farFade,
  frameGeometry,
  photoOffset,
  nearFade,
  PhotoCloud,
  photoAngle,
  pickVisible,
  PHOTO_BUDGET,
  slotLength,
} from '../../../src/pages/timeline3d/scene/photoCloud';
import { LaneLayout } from '../../../src/pages/timeline3d/laneLayout';
import type { MosaicLevel } from '../../../src/pages/timeline3d/scene/mosaic';
import { HOUR_MS } from '../../../src/pages/timeline3d/timeScale';

const T = Date.UTC(2026, 11, 5, 12);
const min = (m: number) => T + m * 60_000;

describe('photo sampling', () => {
  it('keeps one photo per burst (its middle one)', () => {
    const reps = burstRepresentatives([
      { id: 'a', t: min(0) },
      { id: 'b', t: min(2) },
      { id: 'c', t: min(4) },
      { id: 'd', t: min(30) },
    ]);
    expect(reps.map((p) => p.id)).toEqual(['b', 'd']);
  });

  it('slots are a power-of-two number of minutes, steady as the span breathes', () => {
    expect(slotLength(30 * 60 * 60_000, 30)).toBe(64 * 60_000);
    expect(slotLength(30 * 60 * 60_000, 65)).toBe(32 * 60_000);
    expect(slotLength(31 * 60 * 60_000)).toBe(slotLength(30 * 60 * 60_000));
  });

  it('shows at most the budget, spread across the view, and the same photos as the view slides', () => {
    const photos = Array.from({ length: 2000 }, (_, i) => ({ id: `p${i}`, t: T + i * 3 * 60_000 }));
    const from = T + 10 * HOUR_MS;
    const to = from + 48 * HOUR_MS;
    const shown = pickVisible(photos, from, to, from);
    expect(shown.length).toBeLessThanOrEqual(PHOTO_BUDGET);
    expect(shown.length).toBeGreaterThan(PHOTO_BUDGET * 0.6);
    // Spread: some in each half of the view.
    const mid = (from + to) / 2;
    expect(shown.some((p) => p.t < mid)).toBe(true);
    expect(shown.some((p) => p.t > mid)).toBe(true);
    // Sliding the view a little keeps the photos it still covers.
    const slid = new Set(pickVisible(photos, from + HOUR_MS, to + HOUR_MS, from + HOUR_MS).map((p) => p.id));
    const stillCovered = shown.filter((p) => p.t > from + 3 * HOUR_MS && p.t < to - 3 * HOUR_MS);
    expect(stillCovered.every((p) => slid.has(p.id))).toBe(true);
  });
});

describe('photo placement', () => {
  it('gives each photo a fixed place: clear of the track, a few units out at most, low', () => {
    for (let i = 0; i < 200; i++) {
      const id = `p${i}`;
      const angle = photoAngle(id);
      const { sideways, up } = photoOffset(id, 3, angle);
      expect(Math.abs(sideways)).toBeLessThan(3 + 2.6 + 9 + 1e-9);
      expect(up).toBeLessThan(1.2 + 1.5 + 1e-9);
      // The same every time.
      expect(photoOffset(id, 3, angle)).toEqual({ sideways, up });
    }
  });

  it('directions are to either side, never straight overhead', () => {
    for (let i = 0; i < 200; i++) {
      const a = photoAngle(`p${i}`);
      const fromVertical = Math.abs(a - Math.PI / 2);
      expect(fromVertical).toBeGreaterThan(0.4);
      expect(a).toBeGreaterThanOrEqual(-0.21);
      expect(a).toBeLessThanOrEqual(Math.PI + 0.21);
    }
  });

  it('fades out as the camera comes close', () => {
    expect(nearFade(30)).toBe(1);
    expect(nearFade(2)).toBe(0);
    expect(nearFade(7)).toBeGreaterThan(0);
    expect(nearFade(7)).toBeLessThan(1);
  });

  it('floats photos around the track, facing the camera, and clears them when hidden', () => {
    const cloud = new PhotoCloud(() => 'data:image/png;base64,');
    cloud.setPhotos([
      { id: 'near', t: T + 3 * HOUR_MS },
      { id: 'far', t: T + 20 * HOUR_MS },
    ]);
    const layout = new LaneLayout([[], []], 2);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 5, 8);
    camera.updateMatrixWorld();
    cloud.update(T, 2, 30 * HOUR_MS, HOUR_MS, layout, camera);
    expect(cloud.shownIds().sort()).toEqual(['far', 'near']);
    const groups = cloud.group.children as THREE.Group[];
    const byId = (id: string) => groups.find((g) => g.children[0].userData.keys[0] === `photo:${id}`)!;
    const near = byId('near');
    const far = byId('far');
    // Photos stay put as the camera moves (relative to the track).
    const before = { x: near.position.x, y: near.position.y, z: near.position.z };
    cloud.update(T + HOUR_MS, 2, 30 * HOUR_MS, HOUR_MS, layout, camera);
    expect(near.position.x).toBeCloseTo(before.x);
    expect(near.position.z).toBeCloseTo(before.z + 2); // the camera moved 1 h (2 units) closer to it
    cloud.update(T, 2, 30 * HOUR_MS, HOUR_MS, layout, camera);
    // Each faces the camera.
    for (const g of [near, far]) {
      const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(g.quaternion);
      const toCamera = camera.position.clone().sub(g.position).normalize();
      expect(normal.dot(toCamera)).toBeGreaterThan(0.99);
    }
    // A photo right at the camera fades away.
    camera.position.copy(near.position).add(new THREE.Vector3(0, 0, 1));
    camera.updateMatrixWorld();
    cloud.update(T, 2, 30 * HOUR_MS, HOUR_MS, layout, camera);
    expect(near.visible).toBe(false);
    cloud.visible = false;
    cloud.update(T, 2, 30 * HOUR_MS, HOUR_MS, layout, camera);
    expect(cloud.shownIds()).toEqual([]);
    cloud.disposeAll();
  });

  it('blurred, a photo never shows its thumbnail: a plain tile until a blurred copy exists', () => {
    const cloud = new PhotoCloud(() => 'data:image/png;base64,');
    cloud.setPhotos([{ id: 'p', t: T + 3 * HOUR_MS }]);
    const layout = new LaneLayout([[], []], 2);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 5, 8);
    camera.updateMatrixWorld();
    cloud.update(T, 2, 30 * HOUR_MS, HOUR_MS, layout, camera);
    const face = () => {
      const g = cloud.group.children[0] as THREE.Group;
      return (g.getObjectByName('image') as THREE.Mesh).material as THREE.MeshBasicMaterial;
    };
    const thumb = face().map;
    expect(thumb).toBeTruthy();
    cloud.setBlurred(true);
    expect(face().map).toBeNull();
    // The thumbnail loading doesn't reveal it (no 2D canvas here: it stays a plain tile).
    thumb!.image = { width: 40, height: 30 };
    (cloud as unknown as { loaded(id: string, t: THREE.Texture): void }).loaded('p', thumb!);
    expect(face().map).toBeNull();
    // New photos arrive blurred too.
    cloud.setPhotos([{ id: 'p', t: T + 3 * HOUR_MS }, { id: 'q', t: T + 9 * HOUR_MS }]);
    cloud.update(T, 2, 30 * HOUR_MS, HOUR_MS, layout, camera);
    for (const g of cloud.group.children as THREE.Group[]) {
      expect(((g.getObjectByName('image') as THREE.Mesh).material as THREE.MeshBasicMaterial).map).toBeNull();
    }
    cloud.setBlurred(false);
    expect(face().map).toBe(thumb);
    cloud.disposeAll();
  });

  it('only shows photos from the next three days', () => {
    const cloud = new PhotoCloud(() => 'data:image/png;base64,');
    cloud.setPhotos([
      { id: 'soon', t: T + 30 * HOUR_MS },
      { id: 'later', t: T + 80 * HOUR_MS },
    ]);
    const camera = new THREE.PerspectiveCamera();
    camera.updateMatrixWorld();
    cloud.update(T, 0.5, 20 * 24 * HOUR_MS, HOUR_MS, new LaneLayout([[]], 0.5), camera);
    expect(cloud.shownIds()).toEqual(['soon']);
    cloud.disposeAll();
  });

  it('frames a photo with a ring, leaving nothing behind the image', () => {
    const g = frameGeometry(2, 1, 0.1);
    const pos = g.getAttribute('position');
    g.computeBoundingBox();
    expect(g.boundingBox!.max.x).toBeCloseTo(1.1);
    expect(g.boundingBox!.max.y).toBeCloseTo(0.6);
    // No triangle covers the middle of the photo.
    const inside = (px: number, py: number) => {
      for (let i = 0; i < pos.count; i += 3) {
        const [ax, ay, bx, by, cx, cy] = [pos.getX(i), pos.getY(i), pos.getX(i + 1), pos.getY(i + 1), pos.getX(i + 2), pos.getY(i + 2)];
        const d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        const u = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / d;
        const v = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / d;
        if (u > 0 && v > 0 && u + v < 1) return true;
      }
      return false;
    };
    expect(inside(0, 0)).toBe(false);
    expect(inside(0.9, 0.4)).toBe(false);
    expect(inside(1.05, 0)).toBe(true); // on the frame
  });

  it('fades the whole photo and frame to transparent, without blocking what is behind', () => {
    let clock = 0;
    const cloud = new PhotoCloud(() => 'data:image/png;base64,', () => clock);
    cloud.setPhotos([{ id: 'p', t: T + 3 * HOUR_MS }]);
    const layout = new LaneLayout([[]], 2);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 5, 30);
    camera.updateMatrixWorld();
    cloud.update(T, 2, 30 * HOUR_MS, HOUR_MS, layout, camera);
    const group = cloud.group.children[0] as THREE.Group;
    const materials = group.children.map((c) => (c as THREE.Mesh).material as THREE.MeshBasicMaterial);
    // Just appeared: fading in.
    expect(materials[0].opacity).toBe(0);
    clock = 1000;
    cloud.update(T, 2, 30 * HOUR_MS, HOUR_MS, layout, camera);
    expect(materials.every((m) => m.opacity === 1 && m.depthWrite)).toBe(true);
    // Move the camera to 7 units away: partway through the fade.
    camera.position.copy(group.position).add(new THREE.Vector3(0, 0, 7));
    camera.updateMatrixWorld();
    cloud.update(T, 2, 30 * HOUR_MS, HOUR_MS, layout, camera);
    expect(materials.every((m) => m.opacity > 0 && m.opacity < 1 && m.transparent && !m.depthWrite)).toBe(true);
    expect(materials[0].opacity).toBe(materials[1].opacity);
    cloud.disposeAll();
  });

  it('only ever loads thumbnails, even as photos come close', () => {
    const requested: string[] = [];
    const cloud = new PhotoCloud((id) => {
      requested.push(id);
      return `/api/v1/immich/thumbnail/${id}`;
    });
    cloud.setPhotos([{ id: 'p', t: T + 0.5 * HOUR_MS }]);
    const layout = new LaneLayout([[]], 2);
    const camera = new THREE.PerspectiveCamera();
    camera.updateMatrixWorld();
    // From far away, then right up close, over several frames.
    for (const camTime of [T - 20 * HOUR_MS, T - HOUR_MS, T, T + 0.4 * HOUR_MS]) {
      cloud.update(camTime, 2, 30 * HOUR_MS, 30 * HOUR_MS, layout, camera);
    }
    expect(requested).toEqual(['p']);
    cloud.disposeAll();
  });

  it('fades out toward the far end of the window instead of vanishing there', () => {
    const start = T;
    const end = T + 72 * HOUR_MS;
    expect(farFade(T + 10 * HOUR_MS, start, end)).toBe(1);
    expect(farFade(end, start, end)).toBe(0);
    const late = farFade(T + 70 * HOUR_MS, start, end);
    expect(late).toBeGreaterThan(0);
    expect(late).toBeLessThan(1);
    // It only drops toward the end.
    expect(farFade(T + 60 * HOUR_MS, start, end)).toBe(1);
  });

  it('shows up to 110 photos', () => {
    expect(PHOTO_BUDGET).toBe(110);
  });
});

describe('photos leaving', () => {
  it('fade out instead of vanishing, then are freed', () => {
    let clock = 0;
    const cloud = new PhotoCloud(() => 'data:image/png;base64,', () => clock);
    cloud.setPhotos([{ id: 'a', t: T + 20 * HOUR_MS }]);
    const layout = new LaneLayout([[], []], 2);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 5, 8);
    camera.updateMatrixWorld();
    cloud.update(T, 2, 30 * HOUR_MS, HOUR_MS, layout, camera);
    clock = 2000;
    cloud.update(T, 2, 30 * HOUR_MS, HOUR_MS, layout, camera);
    const g = cloud.group.children[0] as THREE.Group;
    const face = (g.getObjectByName('image') as THREE.Mesh).material as THREE.MeshBasicMaterial;
    expect(face.opacity).toBeGreaterThan(0.5);
    // Out of the window now: still there, fading.
    cloud.update(T + 40 * HOUR_MS, 2, 30 * HOUR_MS, HOUR_MS, layout, camera);
    expect(cloud.shownIds()).toEqual([]);
    clock += 200;
    cloud.update(T + 40 * HOUR_MS, 2, 30 * HOUR_MS, HOUR_MS, layout, camera);
    expect(cloud.group.children).toHaveLength(1);
    expect(face.opacity).toBeLessThan(0.9);
    expect(face.opacity).toBeGreaterThan(0);
    clock += 1000;
    cloud.update(T + 40 * HOUR_MS, 2, 30 * HOUR_MS, HOUR_MS, layout, camera);
    expect(cloud.group.children).toHaveLength(0);
    cloud.disposeAll();
  });
});

describe('lying flat in a mosaic level', () => {
  const straight = (t: number) => ({ pos: { x: 0, y: 0, z: -((t - T) / HOUR_MS) * 2 }, heading: 0, tangent: { x: 0, y: 0, z: -1 }, right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 } });
  const flatView = (level: Partial<MosaicLevel>) => ({
    bend: (p: { x: number; y: number; z: number }, out: { x: number; y: number; z: number }) => Object.assign(out, p),
    frameAt: straight,
    flatness: 1,
    yaw: 0,
    level: { key: 'L', tileLong: 2, reach: 20, widthScale: 1, frameAt: straight, from: T - 48 * HOUR_MS, to: T + 200 * HOUR_MS, perDay: 10, ...level },
  });
  const layout = new LaneLayout([[], []], 2);
  const overhead = () => {
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 300, 0);
    camera.updateMatrixWorld();
    return camera;
  };

  it('lays photos flat, face up and at the tile size, their tops toward the present', () => {
    const cloud = new PhotoCloud(() => 'data:image/png;base64,');
    cloud.setPhotos([{ id: 'a', t: T + 3 * HOUR_MS }]);
    // A tile half the size of a floating photo (2.9 units).
    cloud.update(T, 2, 30 * HOUR_MS, 30 * HOUR_MS, layout, overhead(), flatView({ tileLong: 1.45 }));
    const g = cloud.group.children[0] as THREE.Group;
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(g.quaternion).y).toBeCloseTo(1);
    expect(new THREE.Vector3(0, 1, 0).applyQuaternion(g.quaternion).z).toBeCloseTo(-1);
    expect(g.position.y).toBeLessThan(0.2);
    expect(g.scale.x).toBeCloseTo(0.5);
    cloud.disposeAll();
  });

  it('only shows photos the mosaic found room for: none appears just to fade away', () => {
    const cloud = new PhotoCloud(() => 'data:image/png;base64,', () => 0);
    // Many photos close together, with room for only a few tiles.
    cloud.setPhotos(Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, t: T + 2 * HOUR_MS + i * 6 * 60_000 })));
    const view = flatView({ tileLong: 3, reach: 4 });
    cloud.update(T, 2, 30 * HOUR_MS, 30 * HOUR_MS, layout, overhead(), view);
    const shown = cloud.shownIds().sort();
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.length).toBeLessThan(40);
    cloud.update(T, 2, 30 * HOUR_MS, 30 * HOUR_MS, layout, overhead(), view);
    expect(cloud.shownIds().sort()).toEqual(shown);
    cloud.disposeAll();
  });

  it('keeps photos in place as the camera scrolls', () => {
    const cloud = new PhotoCloud(() => 'data:image/png;base64,', () => 0);
    cloud.setPhotos(Array.from({ length: 30 }, (_, i) => ({ id: `p${i}`, t: T + i * 2 * HOUR_MS })));
    const camera = overhead();
    const view = flatView({ reach: 8, from: T - 24 * HOUR_MS, to: T + 80 * HOUR_MS });
    const positions = () => {
      const out = new Map<string, string>();
      for (const g of cloud.group.children) {
        const id = (g.children[0].userData.keys[0] as string).slice(6);
        if (cloud.shownIds().includes(id)) out.set(id, `${g.position.x.toFixed(3)},${g.position.z.toFixed(3)}`);
      }
      return out;
    };
    cloud.update(T + 20 * HOUR_MS, 2, 20 * HOUR_MS, 20 * HOUR_MS, layout, camera, view);
    const first = positions();
    expect(first.size).toBeGreaterThan(5);
    // Scrolled on by ten hours: those still on screen haven't moved.
    cloud.update(T + 30 * HOUR_MS, 2, 20 * HOUR_MS, 20 * HOUR_MS, layout, camera, view);
    const second = positions();
    let shared = 0;
    for (const [id, pos] of second) {
      if (!first.has(id)) continue;
      shared++;
      expect(pos).toBe(first.get(id));
    }
    expect(shared).toBeGreaterThan(3);
    cloud.disposeAll();
  });

  it('shows more of each day near the camera than far from it', () => {
    const cloud = new PhotoCloud(() => 'data:image/png;base64,', () => 0);
    // Ten photos a day for six days, the camera at the middle.
    cloud.setPhotos(Array.from({ length: 60 }, (_, i) => ({ id: `p${i}`, t: T + Math.floor(i / 10) * 24 * HOUR_MS + (i % 10) * HOUR_MS })));
    const level = { tileLong: 0.5, reach: 40, shownPerDay: (share: number) => 10 - 8 * Math.min(1, share) };
    const cam = T + 3 * 24 * HOUR_MS;
    cloud.update(cam, 2, 3 * 24 * HOUR_MS, 3 * 24 * HOUR_MS, layout, overhead(), flatView(level));
    const shown = cloud.shownIds().map((id) => Number(id.slice(1)));
    const near = shown.filter((i) => Math.floor(i / 10) === 3).length;
    const far = shown.filter((i) => Math.floor(i / 10) === 0).length;
    expect(near).toBeGreaterThan(far + 3);
    cloud.disposeAll();
  });

  it('glides from where a tile was drawn when the level changes, rather than snapping', () => {
    let clock = 0;
    const cloud = new PhotoCloud(() => 'data:image/png;base64,', () => clock);
    cloud.setPhotos([{ id: 'a', t: T }]);
    const camera = overhead();
    const level = { key: 'A', from: T - 10 * HOUR_MS, to: T + 10 * HOUR_MS, perDay: 4 };
    cloud.update(T, 2, 10 * HOUR_MS, 10 * HOUR_MS, layout, camera, flatView(level));
    clock = 1000;
    cloud.update(T, 2, 10 * HOUR_MS, 10 * HOUR_MS, layout, camera, flatView(level));
    const g = cloud.group.children[0];
    const before = { x: g.position.x, s: g.scale.x };
    // A level with tiles twice as big: a moment later, it has barely moved or grown.
    const bigger = { ...level, key: 'B', tileLong: 4 };
    clock = 1001;
    cloud.update(T, 2, 10 * HOUR_MS, 10 * HOUR_MS, layout, camera, flatView(bigger));
    expect(g.position.x).toBeCloseTo(before.x, 1);
    expect(g.scale.x).toBeCloseTo(before.s, 1);
    // Once the glide is done, it's at its new size.
    clock = 3000;
    cloud.update(T, 2, 10 * HOUR_MS, 10 * HOUR_MS, layout, camera, flatView(bigger));
    expect(g.scale.x).toBeCloseTo(before.s * 2, 1);
    cloud.disposeAll();
  });
});

describe('nearestFirst', () => {
  it('takes photos nearest the focus first, within the stretch, up to the budget', async () => {
    const { nearestFirst } = await import('../../../src/pages/timeline3d/scene/photoCloud');
    const photos = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => ({ id: `p${i}`, t: i * 10 }));
    expect(nearestFirst(photos, 42, 0, 90, () => true, 4).map((p) => p.t)).toEqual([40, 50, 30, 60]);
    expect(nearestFirst(photos, 42, 25, 55, () => true, 10).map((p) => p.t)).toEqual([40, 50, 30]);
    expect(nearestFirst(photos, 42, 0, 90, (p) => p.t % 20 === 0, 3).map((p) => p.t)).toEqual([40, 60, 20]);
  });
});

describe('settling', () => {
  it('says it is animating while photos fade in or out, and not once they have settled', () => {
    let clock = 0;
    const cloud = new PhotoCloud(() => 'data:image/png;base64,', () => clock);
    cloud.setPhotos([{ id: 'p', t: T + 3 * HOUR_MS }]);
    const layout = new LaneLayout([[], []], 2);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 5, 8);
    camera.updateMatrixWorld();
    const step = (ms: number) => {
      clock += ms;
      return cloud.update(T, 2, 30 * HOUR_MS, HOUR_MS, layout, camera);
    };
    expect(step(0)).toBe(true);
    expect(step(200)).toBe(true);
    expect(step(1000)).toBe(false);
    expect(step(16)).toBe(false);
    // Hidden: it fades out, then everything is still again.
    cloud.visible = false;
    expect(step(16)).toBe(true);
    expect(step(1000)).toBe(false);
  });
});
