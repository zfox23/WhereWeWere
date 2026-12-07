/**
 * Keeping text labels from overlapping: each frame, every candidate label's
 * on-screen rectangle is known, and labels are accepted greedily by
 * importance (class: now, days, item names, hours), nearer first within a
 * class. A label that would overlap one already accepted is hidden. Labels
 * already showing get a head start, so two close rivals don't flicker as
 * the camera moves.
 */

import type * as THREE from 'three';

/** Label importance, most important first. */
export const LABEL_CLASS = { now: 0, day: 1, item: 2, hour: 3 } as const;

export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface LabelCandidate {
  id: number;
  cls: number;
  /** Distance from the camera (view depth); nearer wins within a class. */
  depth: number;
  rect: ScreenRect;
  /** Currently showing (gets a head start). */
  shown: boolean;
}

/** Pixels of breathing room around each label. */
const PAD = 4;
/** A showing label competes as if this much nearer. */
const SHOWN_BONUS = 0.8;

function overlaps(a: ScreenRect, b: ScreenRect): boolean {
  return a.left - PAD < b.right && b.left - PAD < a.right && a.top - PAD < b.bottom && b.top - PAD < a.bottom;
}

/** Ids of the labels to show. */
export function chooseLabels(candidates: LabelCandidate[]): Set<number> {
  const order = [...candidates].sort(
    (a, b) => a.cls - b.cls || a.depth * (a.shown ? SHOWN_BONUS : 1) - b.depth * (b.shown ? SHOWN_BONUS : 1),
  );
  const accepted: ScreenRect[] = [];
  const out = new Set<number>();
  for (const c of order) {
    if (accepted.some((r) => overlaps(r, c.rect))) continue;
    accepted.push(c.rect);
    out.add(c.id);
  }
  return out;
}

/**
 * Where a sprite lands on screen, or null when it is behind the camera or
 * off screen. Matrices must be current (updateMatrixWorld). `at` is where
 * it is drawn, when that isn't its own world position (bent onto the curve).
 */
export function spriteRect(
  sprite: THREE.Sprite,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  scratch: THREE.Vector3,
  at?: THREE.Vector3,
): { rect: ScreenRect; depth: number } | null {
  if (at) scratch.copy(at);
  else sprite.getWorldPosition(scratch);
  scratch.applyMatrix4(camera.matrixWorldInverse);
  const depth = -scratch.z;
  if (depth <= camera.near) return null;
  scratch.applyMatrix4(camera.projectionMatrix);
  const sx = ((scratch.x + 1) / 2) * width;
  const sy = ((1 - scratch.y) / 2) * height;
  const perUnit = height / (2 * depth * Math.tan((camera.fov * Math.PI) / 360));
  const w = sprite.scale.x * perUnit;
  const h = sprite.scale.y * perUnit;
  const left = sx - sprite.center.x * w;
  const top = sy - (1 - sprite.center.y) * h;
  const rect = { left, top, right: left + w, bottom: top + h };
  if (rect.right < 0 || rect.left > width || rect.bottom < 0 || rect.top > height) return null;
  return { rect, depth };
}
