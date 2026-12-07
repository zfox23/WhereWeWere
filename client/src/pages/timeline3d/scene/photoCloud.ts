/**
 * Photos as a cloud around the track instead of a lane.
 *
 * - Sampling: photos taken within a few minutes of each other are a burst;
 *   each burst offers one photo (its middle one). Only the next three days'
 *   photos (ahead of the camera's moment) show.
 * - Cap: at most PHOTO_BUDGET on screen. The visible stretch is cut into
 *   that many slots on a fixed time grid, and each slot shows the burst
 *   with the lowest seeded score in it, so coverage is even from near to
 *   far and photos don't come and go as you scroll (the grid only changes
 *   with the zoom).
 * - Placement: each photo has a fixed place beside the track at its time
 *   (from its id: either side, from a little below level up to about 60°,
 *   never straight overhead, a few units out at most). Photos stay put as
 *   the camera moves.
 * - Look: the photo's own shape, about 1.6 lanes on its long side, with a
 *   thin white border, always turned to face the camera, fading into the
 *   fog, and fading out when the camera comes close. Drawn after the glow
 *   in its true colours. Only Immich's small thumbnails are loaded (sharper
 *   previews made scrolling hitch); they keep the photo's shape, which the
 *   card takes once one loads.
 */

import * as THREE from 'three';
import { trackFrame } from '../track';
import { LABEL_LAYER } from './labels';
import type { LaneLayout } from '../laneLayout';

export interface CloudPhoto {
  id: string;
  /** When it was taken (ms). */
  t: number;
}

/** Most photos on screen at once. */
export const PHOTO_BUDGET = 110;
/** Photos closer together than this are one burst. */
export const BURST_GAP_MS = 5 * 60_000;
/** Only photos from this far ahead of the camera's moment show. */
export const PHOTO_AHEAD_MS = 3 * 24 * 3_600_000;
/** A photo's longer side (world units): a little over one and a half lanes. */
const PHOTO_LONG = 1.9;
const BORDER = 0.07;
/** How much further out than the nearest a photo may sit, sideways and upward (world units). */
const SPREAD_SIDEWAYS = 4;
const SPREAD_UP = 1.5;
/** Clearance from the track's edge for photos that have arrived. */
const CONE_CLEARANCE = 2.6;
/** Height of the lowest photos' band above the track. */
const CONE_BASE_UP = 1.2;
/** Photos fade out as the camera comes within these distances (world units). */
const FADE_START = 10;
const FADE_END = 4;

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

/** Highest a photo's direction rises from level (radians): never straight overhead, where it would hide the track. */
const MAX_ELEVATION = 1.05;

/**
 * A photo's fixed direction around the track (radians, 0 = right, π = left):
 * either side, from a little below level up to about 60°, never in the
 * column straight above the track.
 */
export function photoAngle(id: string): number {
  const elevation = -0.2 + hash01(`elevation:${id}`) * (MAX_ELEVATION + 0.2);
  return hash01(`side:${id}`) < 0.5 ? elevation : Math.PI - elevation;
}

/**
 * Where a photo sits off the track's centreline (sideways, up): fixed for
 * each photo (seeded from its id), so photos stay put as the camera moves.
 * Each is somewhere between just clear of the track's edge and a few units
 * further out, along its direction (see photoAngle).
 */
export function photoOffset(id: string, trackHalf: number, angle: number): { sideways: number; up: number } {
  const spread = hash01(`spread:${id}`);
  const sideways = Math.cos(angle) * (trackHalf + CONE_CLEARANCE + SPREAD_SIDEWAYS * spread);
  const lift = Math.sin(angle);
  const up = lift >= 0 ? lift * (CONE_BASE_UP + SPREAD_UP * spread) : lift * CONE_BASE_UP;
  return { sideways, up };
}

/** How opaque a photo is at `distance` from the camera: fades out as the camera gets close. */
/** Share of the visible window, at its far end, over which photos fade out. */
const FAR_FADE_SHARE = 0.15;
/** How long a photo that has just appeared takes to fade in (ms). */
const APPEAR_MS = 450;

function smooth01(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

/**
 * How opaque a photo is near the far end of the window it can show in
 * (`windowEnd` - `windowStart`): photos fade out over the last stretch
 * instead of vanishing where the window ends.
 */
export function farFade(t: number, windowStart: number, windowEnd: number): number {
  const span = (windowEnd - windowStart) * FAR_FADE_SHARE;
  return span > 0 ? smooth01((windowEnd - t) / span) : 1;
}

export function nearFade(distance: number): number {
  const t = Math.max(0, Math.min(1, (distance - FADE_END) / (FADE_START - FADE_END)));
  return t * t * (3 - 2 * t);
}

/**
 * A picture frame: a ring `border` wide around a `w` by `h` photo, with
 * nothing behind the photo (so a fading photo shows the scene, not white).
 */
export function frameGeometry(w: number, h: number, border: number): THREE.BufferGeometry {
  const x0 = -w / 2 - border;
  const x1 = -w / 2;
  const x2 = w / 2;
  const x3 = w / 2 + border;
  const y0 = -h / 2 - border;
  const y1 = -h / 2;
  const y2 = h / 2;
  const y3 = h / 2 + border;
  // Four strips: bottom, top (full width), left, right (between them).
  const quads: [number, number, number, number][] = [
    [x0, y0, x3, y1],
    [x0, y2, x3, y3],
    [x0, y1, x1, y2],
    [x2, y1, x3, y2],
  ];
  const positions: number[] = [];
  for (const [ax, ay, bx, by] of quads) {
    positions.push(ax, ay, 0, bx, ay, 0, bx, by, 0, ax, ay, 0, bx, by, 0, ax, by, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return g;
}

interface ActivePhoto {
  group: THREE.Group;
  face: THREE.MeshBasicMaterial;
  border: THREE.MeshBasicMaterial;
  frame: THREE.Mesh;
  thumb: THREE.Texture;
  aspect: number;
  /** When it appeared (performance.now), to fade it in. */
  born: number;
}

export class PhotoCloud {
  readonly group = new THREE.Group();
  private photos: CloudPhoto[] = [];
  private active = new Map<string, ActivePhoto>();
  private loader = new THREE.TextureLoader();
  private plane = new THREE.PlaneGeometry(1, 1);
  private eye = new THREE.Vector3();
  private eyeWorld = new THREE.Vector3();
  private photoPos = new THREE.Vector3();
  visible = true;

  /**
   * `urlFor` gives a photo's thumbnail URL; `now` is the clock for fading
   * new photos in (replaceable in tests).
   */
  constructor(
    private urlFor: (id: string) => string,
    private now: () => number = () => performance.now(),
  ) {}

  /** All loaded photos (any order). */
  setPhotos(photos: CloudPhoto[]) {
    this.photos = burstRepresentatives(photos);
  }

  private create(photo: CloudPhoto): ActivePhoto {
    const thumb = this.loader.load(this.urlFor(photo.id), (t) => this.fitAspect(photo.id, t));
    thumb.colorSpace = THREE.SRGBColorSpace;
    // Each photo has its own materials so it can fade on its own.
    const face = new THREE.MeshBasicMaterial({ map: thumb, side: THREE.DoubleSide, transparent: true });
    const borderMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true });
    const group = new THREE.Group();
    const border = new THREE.Mesh(frameGeometry(1, 1, BORDER), borderMaterial);
    border.name = 'border';
    const image = new THREE.Mesh(this.plane, face);
    image.name = 'image';
    for (const m of [border, image]) {
      m.userData.keys = [`photo:${photo.id}`];
      // Drawn after the glow, in true colours (fog still applies).
      m.layers.set(LABEL_LAYER);
      group.add(m);
    }
    // Until the thumbnail loads (and gives the photo's shape), assume 4:3.
    const entry: ActivePhoto = { group, face, border: borderMaterial, frame: border, thumb, aspect: 4 / 3, born: this.now() };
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
    entry.group.getObjectByName('image')?.scale.set(w, h, 1);
    // The frame is rebuilt at this size, so its edges stay an even width.
    entry.frame.geometry.dispose();
    entry.frame.geometry = frameGeometry(w, h, BORDER);
  }

  private dispose(entry: ActivePhoto) {
    this.group.remove(entry.group);
    entry.face.dispose();
    entry.border.dispose();
    entry.frame.geometry.dispose();
    entry.thumb.dispose();
  }

  /**
   * Place the cloud for the camera at `camTime`: which photos show (between
   * `behindMs` before and `aheadMs` after it), where they float, turning
   * them to face `camera`, and fading out those it comes close to.
   */
  update(camTime: number, unitsPerHour: number, aheadMs: number, behindMs: number, layout: LaneLayout, camera: THREE.Camera) {
    // The camera's position in the cloud's own space (scaled around you in a headset).
    // (Read from the camera's world matrix: in a headset it's set directly.)
    this.eyeWorld.setFromMatrixPosition(camera.matrixWorld);
    this.group.updateWorldMatrix(true, false);
    this.eye.copy(this.eyeWorld);
    this.group.worldToLocal(this.eye);
    const ahead = Math.min(aheadMs, PHOTO_AHEAD_MS);
    const wanted = this.visible ? pickVisible(this.photos, camTime - behindMs, camTime + ahead, camTime) : [];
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
      const frame = trackFrame(photo.t, camTime, unitsPerHour);
      const { sideways, up } = photoOffset(photo.id, layout.half(photo.t), photoAngle(photo.id));
      const { pos, right, up: u } = frame;
      this.photoPos.set(
        pos.x + right.x * sideways + u.x * up,
        pos.y + right.y * sideways + u.y * up,
        pos.z + right.z * sideways + u.z * up,
      );
      entry.group.position.copy(this.photoPos);
      // Face the camera (turning left-right and up-down, never rolling).
      entry.group.up.set(0, 1, 0);
      entry.group.lookAt(this.eyeWorld);
      // Fade in when it appears, out as the camera comes close, and out
      // toward the far end of the window (rather than vanishing there).
      const appear = smooth01((this.now() - entry.born) / APPEAR_MS);
      const alpha = nearFade(this.photoPos.distanceTo(this.eye)) * farFade(photo.t, camTime, camTime + ahead) * appear;
      entry.face.opacity = alpha;
      entry.border.opacity = alpha;
      // While fading, don't hide what's behind it (no pop when it vanishes).
      const solid = alpha > 0.99;
      entry.face.depthWrite = solid;
      entry.border.depthWrite = solid;
      entry.group.visible = alpha > 0.01;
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
  }
}
