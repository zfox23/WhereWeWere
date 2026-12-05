import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { chooseLabels, LABEL_CLASS, spriteRect, type LabelCandidate } from '../../../src/pages/timeline3d/scene/declutter';

const rect = (left: number, top: number, w = 100, h = 20) => ({ left, top, right: left + w, bottom: top + h });
const cand = (id: number, cls: number, depth: number, r: ReturnType<typeof rect>, shown = false): LabelCandidate => ({
  id, cls, depth, rect: r, shown,
});

describe('chooseLabels', () => {
  it('keeps every label that fits', () => {
    expect(chooseLabels([cand(1, LABEL_CLASS.item, 5, rect(0, 0)), cand(2, LABEL_CLASS.item, 9, rect(0, 100))])).toEqual(new Set([1, 2]));
  });

  it('the nearer of two overlapping item names wins', () => {
    const chosen = chooseLabels([cand(1, LABEL_CLASS.item, 9, rect(0, 0)), cand(2, LABEL_CLASS.item, 5, rect(50, 10))]);
    expect(chosen).toEqual(new Set([2]));
  });

  it('more important classes win regardless of distance', () => {
    const chosen = chooseLabels([
      cand(1, LABEL_CLASS.item, 1, rect(0, 0)),
      cand(2, LABEL_CLASS.day, 50, rect(10, 5)),
      cand(3, LABEL_CLASS.hour, 1, rect(400, 0)),
      cand(4, LABEL_CLASS.now, 80, rect(390, 5)),
    ]);
    expect(chosen).toEqual(new Set([2, 4]));
  });

  it('a label already showing keeps its place against a slightly nearer rival', () => {
    const chosen = chooseLabels([cand(1, LABEL_CLASS.item, 10, rect(0, 0), true), cand(2, LABEL_CLASS.item, 9, rect(20, 0))]);
    expect(chosen).toEqual(new Set([1]));
  });

  it('labels just apart still need a little room', () => {
    expect(chooseLabels([cand(1, 2, 1, rect(0, 0)), cand(2, 2, 2, rect(102, 0))]).size).toBe(1);
    expect(chooseLabels([cand(1, 2, 1, rect(0, 0)), cand(2, 2, 2, rect(110, 0))]).size).toBe(2);
  });
});

describe('spriteRect', () => {
  const camera = new THREE.PerspectiveCamera(60, 2, 0.1, 100);
  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const v = new THREE.Vector3();

  it('projects a sprite to a screen rectangle sized by distance', () => {
    const near = new THREE.Sprite();
    near.scale.set(2, 1, 1);
    near.updateMatrixWorld();
    const far = new THREE.Sprite();
    far.position.set(0, 0, -10);
    far.scale.set(2, 1, 1);
    far.updateMatrixWorld();
    const a = spriteRect(near, camera, 800, 400, v)!;
    const b = spriteRect(far, camera, 800, 400, v)!;
    expect(a.depth).toBeCloseTo(10);
    expect((a.rect.left + a.rect.right) / 2).toBeCloseTo(400);
    expect((a.rect.top + a.rect.bottom) / 2).toBeCloseTo(200);
    expect(a.rect.right - a.rect.left).toBeCloseTo(2 * (b.rect.right - b.rect.left));
  });

  it('anchors by the sprite centre, and skips sprites behind or off screen', () => {
    const left = new THREE.Sprite();
    left.center.set(0, 0.5);
    left.updateMatrixWorld();
    expect(spriteRect(left, camera, 800, 400, v)!.rect.left).toBeCloseTo(400);
    const behind = new THREE.Sprite();
    behind.position.set(0, 0, 20);
    behind.updateMatrixWorld();
    expect(spriteRect(behind, camera, 800, 400, v)).toBeNull();
    const off = new THREE.Sprite();
    off.position.set(100, 0, 0);
    off.updateMatrixWorld();
    expect(spriteRect(off, camera, 800, 400, v)).toBeNull();
  });
});
