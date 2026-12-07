import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  burstRepresentatives,
  coneRadius,
  PhotoCloud,
  photoAngle,
  pickVisible,
  PHOTO_BUDGET,
  slotLength,
} from '../../../src/pages/timeline3d/scene/photoCloud';
import { LaneLayout } from '../../../src/pages/timeline3d/laneLayout';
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
    expect(slotLength(30 * 60 * 60_000)).toBe(64 * 60_000);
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
  it('opens like a cone: further from the camera, further from the track', () => {
    expect(coneRadius(3, 0)).toBeGreaterThan(3);
    expect(coneRadius(3, 40)).toBeGreaterThan(coneRadius(3, 10) + 20);
    expect(coneRadius(3, -10)).toBe(coneRadius(3, 10));
  });

  it('directions run from the right, over the top, to the left', () => {
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const a = photoAngle(id);
      expect(a).toBeGreaterThanOrEqual(-0.25);
      expect(a).toBeLessThanOrEqual(Math.PI + 0.25);
    }
  });

  it('floats photos around the track, facing back along it, and clears them when hidden', () => {
    const cloud = new PhotoCloud(() => 'data:image/png;base64,');
    cloud.setPhotos([
      { id: 'near', t: T + 0.5 * HOUR_MS },
      { id: 'far', t: T + 20 * HOUR_MS },
    ]);
    const layout = new LaneLayout([[], []], 2);
    cloud.update(T, 2, 30 * HOUR_MS, HOUR_MS, layout);
    expect(cloud.shownIds().sort()).toEqual(['far', 'near']);
    const groups = cloud.group.children as THREE.Group[];
    const dist = (g: THREE.Group) => Math.hypot(g.position.x, g.position.y);
    const [near, far] = groups[0].children[0].userData.keys[0] === 'photo:near' ? groups : [groups[1], groups[0]];
    expect(dist(far)).toBeGreaterThan(dist(near) + 10);
    // Faces back toward the camera's end of the track (+z).
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(near.quaternion).z).toBeGreaterThan(0.8);
    cloud.visible = false;
    cloud.update(T, 2, 30 * HOUR_MS, HOUR_MS, layout);
    expect(cloud.shownIds()).toEqual([]);
    cloud.disposeAll();
  });
});
