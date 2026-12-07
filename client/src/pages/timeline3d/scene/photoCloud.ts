/**
 * Photos as a cloud around the track instead of a lane.
 *
 * - Sampling: photos taken within a few minutes of each other are a burst;
 *   each burst offers one photo (its middle one).
 * - Cap: at most PHOTO_BUDGET on screen. The visible stretch is cut into
 *   that many slots on a fixed time grid, and each slot shows the burst
 *   with the lowest seeded score in it, so coverage is even from near to
 *   far and photos don't come and go as you scroll (the grid only changes
 *   with the zoom).
 * - Placement: each photo has a fixed direction around the track (from its
 *   id: left, overhead or right) and sits further from the track the further
 *   it is from the camera's moment, so the cloud opens like a cone into the
 *   distance and photos glide in toward the track as they come near.
 * - Look: the photo's own shape, about two lanes on its long side, with a
 *   thin white border, facing back along the track, fading into the fog,
 *   drawn after the glow in its true colours. Thumbnails first, swapped for
 *   Immich's sharper preview up close.
 */

import * as THREE from 'three';
import { HOUR_MS, NEAR_UNITS } from '../timeScale';
import { trackFrame } from '../track';
import { LABEL_LAYER } from './labels';
import type { LaneLayout } from '../laneLayout';

export interface CloudPhoto {
  id: string;
  /** When it was taken (ms). */
  t: number;
}

/** Most photos on screen at once. */
export const PHOTO_BUDGET = 30;
/** Photos closer together than this are one burst. */
export const BURST_GAP_MS = 5 * 60_000;
/** A photo's longer side (world units): about two lanes. */
const PHOTO_LONG = 2.4;
const BORDER = 0.07;
/** How far the cone opens: extra distance from the track per unit away from the camera's moment. */
const CONE_SLOPE = 0.75;
/** Clearance from the track's edge for the nearest photos. */
const CONE_CLEARANCE = 1.8;
/** Swap the thumbnail for the sharp preview within this distance of the camera's moment. */
const SHARP_WITHIN = NEAR_UNITS * 0.5;

/** Small deterministic hash in [0, 1). */
export function hash01(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** One photo per burst (its middle one), in time order. */
export function burstRepresentatives(photos: CloudPhoto[], gapMs = BURST_GAP_MS): CloudPhoto[] {
  const sorted = photos.filter((p) => Number.isFinite(p.t)).sort((a, b) => a.t - b.t);
  const out: CloudPhoto[] = [];
  let burst: CloudPhoto[] = [];
  const flush = () => {
    if (burst.length) out.push(burst[Math.floor((burst.length - 1) / 2)]);
    burst = [];
  };
  for (const p of sorted) {
    if (burst.length && p.t - burst[burst.length - 1].t > gapMs) flush();
    burst.push(p);
  }
  flush();
  return out;
}

/**
 * Slot length for spreading `budget` photos over `spanMs`: rounded up to a
 * power-of-two number of minutes, so it doesn't change as the view breathes.
 */
export function slotLength(spanMs: number, budget = PHOTO_BUDGET): number {
  const minutes = Math.max(1, spanMs / budget / 60_000);
  return 2 ** Math.ceil(Math.log2(minutes)) * 60_000;
}

/**
 * The photos to show between `from` and `to`: at most one per slot (the
 * lowest seeded score in it), at most `budget`, nearest `focus` first when
 * over budget. `photos` must be sorted by time.
 */
export function pickVisible(photos: CloudPhoto[], from: number, to: number, focus: number, budget = PHOTO_BUDGET): CloudPhoto[] {
  const slot = slotLength(to - from, budget);
  const best = new Map<number, { photo: CloudPhoto; score: number }>();
  for (const p of photos) {
    if (p.t < from || p.t > to) continue;
    const key = Math.floor(p.t / slot);
    const score = hash01(p.id);
    const held = best.get(key);
    if (!held || score < held.score) best.set(key, { photo: p, score });
  }
  const picked = [...best.values()].map((b) => b.photo);
  if (picked.length <= budget) return picked;
  return picked.sort((a, b) => Math.abs(a.t - focus) - Math.abs(b.t - focus)).slice(0, budget);
}

/** A photo's fixed direction around the track: from a little below level on the right, over the top, to a little below on the left. */
export function photoAngle(id: string): number {
  return -0.25 + hash01(`angle:${id}`) * (Math.PI + 0.5);
}

/** How far from the track's centreline a photo sits, `away` units from the camera's moment. */
export function coneRadius(trackHalf: number, away: number): number {
  return trackHalf + CONE_CLEARANCE + CONE_SLOPE * Math.abs(away);
}

interface ActivePhoto {
  group: THREE.Group;
  face: THREE.MeshBasicMaterial;
  thumb: THREE.Texture;
  sharp: THREE.Texture | null;
  aspect: number;
}

export class PhotoCloud {
  readonly group = new THREE.Group();
  private photos: CloudPhoto[] = [];
  private active = new Map<string, ActivePhoto>();
  private loader = new THREE.TextureLoader();
  private plane = new THREE.PlaneGeometry(1, 1);
  private borderMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private basis = new THREE.Matrix4();
  private x = new THREE.Vector3();
  private y = new THREE.Vector3();
  private z = new THREE.Vector3();
  visible = true;

  constructor(private urlFor: (id: string, size: 'thumbnail' | 'preview') => string) {}

  /** All loaded photos (any order). */
  setPhotos(photos: CloudPhoto[]) {
    this.photos = burstRepresentatives(photos);
  }

  private create(photo: CloudPhoto): ActivePhoto {
    const thumb = this.loader.load(this.urlFor(photo.id, 'thumbnail'), (t) => this.fitAspect(photo.id, t));
    thumb.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.MeshBasicMaterial({ map: thumb, side: THREE.DoubleSide });
    const group = new THREE.Group();
    const border = new THREE.Mesh(this.plane, this.borderMaterial);
    border.position.z = -0.01;
    border.name = 'border';
    const image = new THREE.Mesh(this.plane, face);
    image.name = 'image';
    for (const m of [border, image]) {
      m.userData.keys = [`photo:${photo.id}`];
      // Drawn after the glow, in true colours (fog still applies).
      m.layers.set(LABEL_LAYER);
      group.add(m);
    }
    const entry: ActivePhoto = { group, face, thumb, sharp: null, aspect: 4 / 3 };
    this.applyAspect(entry);
    this.group.add(group);
    return entry;
  }

  private fitAspect(id: string, texture: THREE.Texture) {
    const entry = this.active.get(id);
    const img = texture.image as { width?: number; height?: number } | undefined;
    if (!entry || !img?.width || !img.height) return;
    entry.aspect = img.width / img.height;
    this.applyAspect(entry);
  }

  /** Size the photo to its shape: PHOTO_LONG on its longer side, with a border. */
  private applyAspect(entry: ActivePhoto) {
    const w = entry.aspect >= 1 ? PHOTO_LONG : PHOTO_LONG * entry.aspect;
    const h = entry.aspect >= 1 ? PHOTO_LONG / entry.aspect : PHOTO_LONG;
    for (const child of entry.group.children) {
      const pad = child.name === 'border' ? BORDER * 2 : 0;
      child.scale.set(w + pad, h + pad, 1);
    }
  }

  private dispose(entry: ActivePhoto) {
    this.group.remove(entry.group);
    entry.face.dispose();
    entry.thumb.dispose();
    entry.sharp?.dispose();
  }

  /**
   * Place the cloud for the camera at `camTime`: which photos show (between
   * `behindMs` before and `aheadMs` after it) and where they float.
   */
  update(camTime: number, unitsPerHour: number, aheadMs: number, behindMs: number, layout: LaneLayout) {
    const wanted = this.visible ? pickVisible(this.photos, camTime - behindMs, camTime + aheadMs, camTime) : [];
    const keep = new Set(wanted.map((p) => p.id));
    for (const [id, entry] of this.active) {
      if (!keep.has(id)) {
        this.dispose(entry);
        this.active.delete(id);
      }
    }
    for (const photo of wanted) {
      let entry = this.active.get(photo.id);
      if (!entry) {
        entry = this.create(photo);
        this.active.set(photo.id, entry);
      }
      const away = ((photo.t - camTime) / HOUR_MS) * unitsPerHour;
      const frame = trackFrame(photo.t, camTime, unitsPerHour);
      const angle = photoAngle(photo.id);
      const radius = coneRadius(layout.half(photo.t), away);
      const sideways = Math.cos(angle) * radius;
      const up = Math.sin(angle) * radius;
      const { pos, right, up: u, tangent } = frame;
      entry.group.position.set(
        pos.x + right.x * sideways + u.x * up,
        pos.y + right.y * sideways + u.y * up,
        pos.z + right.z * sideways + u.z * up,
      );
      // Facing back along the track, toward the camera's end.
      this.x.set(right.x, right.y, right.z);
      this.y.set(u.x, u.y, u.z);
      this.z.set(-tangent.x, -tangent.y, -tangent.z);
      this.basis.makeBasis(this.x, this.y, this.z);
      entry.group.quaternion.setFromRotationMatrix(this.basis);
      // Sharpen up close.
      if (!entry.sharp && Math.abs(away) < SHARP_WITHIN) {
        const sharp = this.loader.load(this.urlFor(photo.id, 'preview'), () => {
          if (this.active.get(photo.id) === entry) {
            entry.face.map = sharp;
            entry.face.needsUpdate = true;
          }
        });
        sharp.colorSpace = THREE.SRGBColorSpace;
        entry.sharp = sharp;
      }
    }
  }

  /** Photo ids currently shown (for tests). */
  shownIds(): string[] {
    return [...this.active.keys()];
  }

  disposeAll() {
    for (const entry of this.active.values()) this.dispose(entry);
    this.active.clear();
    this.plane.dispose();
    this.borderMaterial.dispose();
  }
}
