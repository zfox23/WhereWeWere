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
 * - Look: the photo's own shape, nearly two and a half lanes on its long side, with a
 *   thin white border, always turned to face the camera, fading into the
 *   fog, and fading out when the camera comes close. Drawn after the glow
 *   in its true colours. Only Immich's small thumbnails are loaded (sharper
 *   previews made scrolling hitch); they keep the photo's shape, which the
 *   card takes once one loads.
 * - Zoomed out: photos settle flat into the mosaic beside the track (see
 *   mosaic.ts), from the whole stretch on screen.
 * - Changes are gradual: photos fade in and out, and a tile whose spot
 *   changes glides to it.
 * - Blurred (privacy mode): each photo shows a heavily blurred copy (see
 *   blur.ts), and a plain tile until its thumbnail has loaded, so the
 *   photo itself never shows.
 */

import * as THREE from 'three';
import { trackFrame, type Vec3 } from '../track';
import type { CurveFrame } from '../curve';
import { LABEL_LAYER } from './labels';
import type { LaneLayout } from '../laneLayout';
import { hash01 } from '../seeded';
import { blurredTexture } from './blur';
import { firstAtOrAfter, LevelMosaic, spotKey, spotPosition, type MosaicLevel, type MosaicPhoto } from './mosaic';

export type CloudPhoto = MosaicPhoto;

/** Most photos on screen at once. */
export const PHOTO_BUDGET = 110;
/** Photos closer together than this are one burst. */
export const BURST_GAP_MS = 5 * 60_000;
/** Only photos from this far ahead of the camera's moment show. */
export const PHOTO_AHEAD_MS = 3 * 24 * 3_600_000;
/** A photo's longer side (world units): nearly two and a half lanes. */
const PHOTO_LONG = 2.9;
const BORDER = 0.07;
/** How much further out than the nearest a photo may sit, sideways and upward (world units). */
const SPREAD_SIDEWAYS = 9;
const SPREAD_UP = 1.5;
/** Clearance from the track's edge for photos that have arrived. */
const CONE_CLEARANCE = 2.6;
/** Height of the lowest photos' band above the track. */
const CONE_BASE_UP = 1.2;
/** Photos fade out as the camera comes within these distances (world units). */
const FADE_START = 10;
const FADE_END = 4;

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
export function pickVisible(
  photos: CloudPhoto[],
  from: number,
  to: number,
  focus: number,
  budget = PHOTO_BUDGET,
  slot = slotLength(to - from, budget),
): CloudPhoto[] {
  const best = new Map<number, { photo: CloudPhoto; score: number }>();
  for (let i = firstAtOrAfter(photos, from); i < photos.length; i++) {
    const p = photos[i];
    if (p.t > to) break;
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

/** How opaque a photo is at `distance` from the camera: fades out as the camera gets close. */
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

/**
 * Where the track is: how a track-space point (relative to the camera's
 * moment) lands in the cloud's space, the curve's frame at a moment, how
 * far photos have gone from floating to lying flat (0..1), which way is up
 * on screen, and the mosaic level they lie flat in.
 */
export interface PhotoView {
  bend: (p: Vec3, out: Vec3) => Vec3;
  frameAt: (ms: number) => CurveFrame;
  flatness: number;
  /** Up on screen (a heading, see headingAt): flat tiles are squared to it. */
  yaw: number;
  /** The mosaic level; without one, photos float. */
  level?: MosaicLevel;
  /**
   * How far out from the cloud's centreline floating photos on `side`
   * (1: right, -1: left) must sit to clear every track there (default: the
   * layout's half width).
   */
  clearance?: (t: number, side: 1 | -1) => number;
  /** Float photos on this side only (someone else's go outside their track, away from yours). */
  side?: 1 | -1;
}

/** Straight track (no curve), photos floating: for tests and before the curve is ready. */
const STRAIGHT_VIEW: PhotoView = {
  bend: (p, out) => Object.assign(out, p),
  frameAt: () => ({ pos: { x: 0, y: 0, z: 0 }, heading: 0, tangent: { x: 0, y: 0, z: -1 }, right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 } }),
  flatness: 0,
  yaw: 0,
};

/** Most photos lying flat at once (zoomed out there's room for more). */
const FLAT_PHOTO_BUDGET = 200;
/** How long a dropped photo takes to fade out (ms). */
const LEAVE_MS = 450;
/** How long a tile takes to glide to a new spot and size (ms). */
const GLIDE_MS = 700;

/** Where a flat tile goes this frame: its spot's position now, its size as a share of a floating photo, and its spot's key. */
interface FlatPlace {
  x: number;
  z: number;
  size: number;
  key: string;
}

interface ActivePhoto {
  group: THREE.Group;
  face: THREE.MeshBasicMaterial;
  border: THREE.MeshBasicMaterial;
  frame: THREE.Mesh;
  thumb: THREE.Texture;
  /** Whether the thumbnail has loaded, and its blurred copy (made when first needed). */
  loaded: boolean;
  blur: THREE.Texture | null;
  aspect: number;
  /** When it appeared (performance.now), to fade it in. */
  born: number;
  /** Its opacity last frame (a leaving photo fades out from there). */
  alpha: number;
  /** Its mosaic spot's key, and a glide from where it was when the spot changed. */
  spot: string | null;
  glide: { x: number; z: number; size: number; at: number } | null;
  /** Where it was drawn last frame, and how big (the start of any glide). */
  shown: { x: number; z: number; size: number } | null;
  /** Whether it has room in the mosaic (0..1), eased so it fades rather than pops; and when that was last eased. */
  room: number;
  roomAt: number;
}

/** A photo no longer wanted, fading out before it's freed. */
interface LeavingPhoto {
  entry: ActivePhoto;
  /** When it started leaving, and its opacity then. */
  at: number;
  from: number;
}

export class PhotoCloud {
  readonly group = new THREE.Group();
  private photos: CloudPhoto[] = [];
  private active = new Map<string, ActivePhoto>();
  private leaving = new Map<string, LeavingPhoto>();
  private mosaic = new LevelMosaic();
  private loader = new THREE.TextureLoader();
  private plane = new THREE.PlaneGeometry(1, 1);
  private eye = new THREE.Vector3();
  private eyeWorld = new THREE.Vector3();
  private photoPos = new THREE.Vector3();
  private trackPoint: Vec3 = { x: 0, y: 0, z: 0 };
  private bent: Vec3 = { x: 0, y: 0, z: 0 };
  private faceCamera = new THREE.Quaternion();
  private lieFlat = new THREE.Quaternion();
  private basis = new THREE.Matrix4();
  /** The floating photos' sampling slot, changed only when well off (see choose). */
  private slotMs = 0;
  visible = true;
  private blurred = false;

  /**
   * `urlFor` gives a photo's thumbnail URL; `now` is the clock for fading
   * photos in and out (replaceable in tests).
   */
  constructor(
    private urlFor: (id: string) => string,
    private now: () => number = () => performance.now(),
    /** What a tap on the photo reports (see TimelineScene's picks). */
    private pickKey: (id: string) => string = (id) => `photo:${id}`,
  ) {}

  /** The frame colour: white for your own photos, theirs for someone else's. */
  private borderColor = new THREE.Color(0xffffff);

  setBorderColor(color: THREE.ColorRepresentation) {
    this.borderColor.set(color);
    for (const entry of this.entries()) {
      entry.border.color.copy(this.borderColor);
    }
  }

  /** Blur every photo (privacy mode), or show them clearly again. */
  setBlurred(blurred: boolean) {
    if (blurred === this.blurred) return;
    this.blurred = blurred;
    for (const entry of this.entries()) this.applyLook(entry);
  }

  private entries(): ActivePhoto[] {
    return [...this.active.values(), ...[...this.leaving.values()].map((l) => l.entry)];
  }

  /**
   * The photo's face: the thumbnail, or blurred, its blurred copy (a plain
   * tile until there is one).
   */
  private applyLook(entry: ActivePhoto) {
    let map: THREE.Texture | null = entry.thumb;
    if (this.blurred) {
      if (entry.loaded && !entry.blur) entry.blur = blurredTexture(entry.thumb.image);
      map = entry.blur;
    }
    if (entry.face.map !== map) {
      entry.face.map = map;
      entry.face.needsUpdate = true;
    }
    entry.face.color.set(map ? 0xffffff : PLAIN_TILE);
  }

  /** All loaded photos (any order). */
  setPhotos(photos: CloudPhoto[]) {
    this.photos = burstRepresentatives(photos);
  }

  /**
   * Place the cloud for the camera at `camTime`: which photos show (between
   * `behindMs` before and `aheadMs` after it), where they float, turning
   * them to face `camera`, and fading out those it comes close to. Zoomed
   * out (`view.flatness`), they settle flat into the mosaic instead.
   * Returns whether any photo is still fading or gliding (so the scene
   * keeps drawing).
   */
  update(
    camTime: number,
    unitsPerHour: number,
    aheadMs: number,
    behindMs: number,
    layout: LaneLayout,
    camera: THREE.Camera,
    view: PhotoView = STRAIGHT_VIEW,
  ): boolean {
    // The camera's position in the cloud's own space (scaled around you in a headset).
    // (Read from the camera's world matrix: in a headset it's set directly.)
    this.eyeWorld.setFromMatrixPosition(camera.matrixWorld);
    this.group.updateWorldMatrix(true, false);
    this.eye.copy(this.eyeWorld);
    this.group.worldToLocal(this.eye);
    const flat = view.level ? view.flatness : 0;
    // Floating, they come from the next few days; lying flat, from all on screen.
    const from = camTime - behindMs;
    const to = camTime + (flat > 0.5 ? aheadMs : Math.min(aheadMs, PHOTO_AHEAD_MS));
    const { wanted, places } = this.choose(camTime, from, to, flat, layout, unitsPerHour, view);
    const now = this.now();
    this.sync(wanted, now);
    // Flat tiles lie face up, squared to the screen.
    const yc = Math.cos(view.yaw);
    const ys = Math.sin(view.yaw);
    this.basis.makeBasis(new THREE.Vector3(yc, 0, ys), new THREE.Vector3(ys, 0, -yc), new THREE.Vector3(0, 1, 0));
    this.lieFlat.setFromRotationMatrix(this.basis);
    let animating = this.leaving.size > 0;
    for (const photo of wanted) {
      const entry = this.active.get(photo.id) as ActivePhoto;
      let alpha = this.float(entry, photo, camTime, to, unitsPerHour, layout, view);
      if (places) alpha = this.lay(entry, photo, places.get(photo.id) ?? null, flat, alpha, now, view);
      alpha *= smooth01((now - entry.born) / APPEAR_MS);
      if (now - entry.born < APPEAR_MS || entry.glide || (places && Math.abs(entry.room - (places.has(photo.id) ? 1 : 0)) > 0.002)) animating = true;
      this.setAlpha(entry, alpha);
      entry.group.visible = alpha > 0.01;
    }
    return animating;
  }

  /**
   * The photos to show and, lying flat, where their tiles go. Floating,
   * photos are sampled evenly over the window (pickVisible). Lying flat,
   * they're those the level's mosaic placed in the window (none appears
   * just to fade away for want of room), days near the camera showing more
   * of theirs, nearest first within the budget.
   */
  private choose(
    camTime: number,
    from: number,
    to: number,
    flat: number,
    layout: LaneLayout,
    unitsPerHour: number,
    view: PhotoView,
  ): { wanted: CloudPhoto[]; places: Map<string, FlatPlace> | null } {
    if (!this.visible) return { wanted: [], places: null };
    // The sampling slot follows the stretch shown, but only when it's well
    // off (twice too short, or four times too long), so more track coming
    // into view doesn't reshuffle which photos show.
    const ideal = slotLength(to - from);
    if (!this.slotMs || ideal >= this.slotMs * 2 || ideal <= this.slotMs / 4) this.slotMs = ideal;
    const sampled = () => pickVisible(this.photos, from, to, camTime, PHOTO_BUDGET, this.slotMs);
    const level = view.level;
    if (!level || flat <= 0) return { wanted: sampled(), places: null };

    this.mosaic.update(level, this.photos, layout, unitsPerHour);
    const { tiles, ranks, placed } = this.mosaic;
    const shown = (p: CloudPhoto) => {
      if (!level.shownPerDay) return true;
      // Days near the camera show more of their photos.
      const span = p.t < camTime ? camTime - from : to - camTime;
      const share = span > 0 ? Math.abs(p.t - camTime) / span : 0;
      return (ranks.get(p.id) ?? 0) < level.shownPerDay(share);
    };
    const wanted = flat > 0.5 ? nearestFirst(placed, camTime, from, to, shown, FLAT_PHOTO_BUDGET) : sampled();
    // Each tile's spot, following the track as it is now.
    const places = new Map<string, FlatPlace>();
    const size = level.tileLong / PHOTO_LONG;
    for (const p of wanted) {
      const tile = tiles.get(p.id);
      if (!tile) continue;
      const { x, z } = spotPosition(view.frameAt(p.t), layout.half(p.t) * level.widthScale, level.tileLong, tile);
      places.set(p.id, { x, z, size: size * tile.scale, key: `${level.key}|${spotKey(tile)}` });
    }
    return { wanted, places };
  }

  /** Start showing photos newly wanted (or bring back those fading out), and fade out those no longer wanted. */
  private sync(wanted: CloudPhoto[], now: number) {
    const keep = new Set(wanted.map((p) => p.id));
    for (const [id, entry] of this.active) {
      if (keep.has(id)) continue;
      this.active.delete(id);
      if (entry.alpha > 0.01) this.leaving.set(id, { entry, at: now, from: entry.alpha });
      else this.dispose(entry);
    }
    for (const photo of wanted) {
      if (this.active.has(photo.id)) continue;
      const back = this.leaving.get(photo.id);
      if (back) {
        // Wanted again while fading out: carry on from its opacity now.
        this.leaving.delete(photo.id);
        back.entry.born = now - leavingAlpha(back, now) * APPEAR_MS;
        this.active.set(photo.id, back.entry);
      } else this.active.set(photo.id, this.create(photo));
    }
    for (const [id, gone] of this.leaving) {
      const alpha = leavingAlpha(gone, now);
      if (alpha <= 0.01) {
        this.dispose(gone.entry);
        this.leaving.delete(id);
      } else this.setAlpha(gone.entry, alpha);
    }
  }

  /**
   * Floating: a fixed spot off the track, turned to face the camera.
   * Returns how opaque it is there: fading as the camera comes close, and
   * toward the far end of the window (rather than vanishing there).
   */
  private float(
    entry: ActivePhoto,
    photo: CloudPhoto,
    camTime: number,
    to: number,
    unitsPerHour: number,
    layout: LaneLayout,
    view: PhotoView,
  ): number {
    let angle = photoAngle(photo.id);
    // Mirrored across when it's on the side this cloud keeps clear.
    if (view.side && Math.sign(Math.cos(angle)) !== view.side) angle = Math.PI - angle;
    const side = Math.cos(angle) >= 0 ? 1 : -1;
    const half = view.clearance ? view.clearance(photo.t, side) : layout.half(photo.t);
    const { sideways, up } = photoOffset(photo.id, half, angle);
    this.trackPoint.x = sideways;
    this.trackPoint.y = up;
    this.trackPoint.z = trackFrame(photo.t, camTime, unitsPerHour).pos.z;
    view.bend(this.trackPoint, this.bent);
    this.photoPos.set(this.bent.x, this.bent.y, this.bent.z);
    entry.group.position.copy(this.photoPos);
    entry.group.up.set(0, 1, 0);
    entry.group.lookAt(this.eyeWorld);
    entry.group.scale.setScalar(1);
    return nearFade(this.photoPos.distanceTo(this.eye)) * farFade(photo.t, camTime, to);
  }

  /**
   * Lying flat (as far as `flat`) at its tile's place, gliding there when
   * its spot changes. Returns its opacity: flat tiles don't fade with
   * distance, and one without a place fades out gently.
   */
  private lay(
    entry: ActivePhoto,
    photo: CloudPhoto,
    place: FlatPlace | null,
    flat: number,
    alpha: number,
    now: number,
    view: PhotoView,
  ): number {
    let size = place?.size ?? 1;
    if (place) {
      let { x, z } = place;
      // A new spot (e.g. at another mosaic level): glide there, and to the
      // new size, from exactly where and how big it was drawn.
      if (entry.spot && place.key !== entry.spot && entry.shown && entry.group.visible) entry.glide = { ...entry.shown, at: now };
      entry.spot = place.key;
      if (entry.glide) {
        const k = smooth01((now - entry.glide.at) / GLIDE_MS);
        if (k >= 1) entry.glide = null;
        else {
          x = entry.glide.x + (x - entry.glide.x) * k;
          z = entry.glide.z + (z - entry.glide.z) * k;
          size = entry.glide.size + (size - entry.glide.size) * k;
        }
      }
      entry.shown = { x, z, size };
      entry.group.position.lerp(this.photoPos.set(x, view.frameAt(photo.t).pos.y + 0.06, z), flat);
    } else {
      entry.spot = null;
      entry.glide = null;
      entry.shown = null;
    }
    this.faceCamera.copy(entry.group.quaternion);
    entry.group.quaternion.slerpQuaternions(this.faceCamera, this.lieFlat, flat);
    entry.group.scale.setScalar(1 + (size - 1) * flat);
    const step = Math.min(1, (now - entry.roomAt) / LEAVE_MS);
    entry.room += ((place ? 1 : 0) - entry.room) * step;
    entry.roomAt = now;
    return alpha + (entry.room - alpha) * flat;
  }

  private setAlpha(entry: ActivePhoto, alpha: number) {
    entry.alpha = alpha;
    entry.face.opacity = alpha;
    entry.border.opacity = alpha;
    // While fading, don't hide what's behind it (no pop when it vanishes).
    const solid = alpha > 0.99;
    entry.face.depthWrite = solid;
    entry.border.depthWrite = solid;
  }

  private create(photo: CloudPhoto): ActivePhoto {
    const thumb = this.loader.load(this.urlFor(photo.id), (t) => this.loaded(photo.id, t));
    thumb.colorSpace = THREE.SRGBColorSpace;
    // Each photo has its own materials so it can fade on its own.
    const face = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true });
    const borderMaterial = new THREE.MeshBasicMaterial({ color: this.borderColor.clone(), side: THREE.DoubleSide, transparent: true });
    const group = new THREE.Group();
    const border = new THREE.Mesh(frameGeometry(1, 1, BORDER), borderMaterial);
    border.name = 'border';
    const image = new THREE.Mesh(this.plane, face);
    image.name = 'image';
    for (const m of [border, image]) {
      m.userData.keys = [this.pickKey(photo.id)];
      // Drawn after the glow, in true colours (fog still applies).
      m.layers.set(LABEL_LAYER);
      group.add(m);
    }
    const now = this.now();
    // Until the thumbnail loads (and gives the photo's shape), assume 4:3.
    const entry: ActivePhoto = {
      group,
      face,
      border: borderMaterial,
      frame: border,
      thumb,
      loaded: false,
      blur: null,
      aspect: 4 / 3,
      born: now,
      alpha: 0,
      spot: null,
      glide: null,
      shown: null,
      room: 1,
      roomAt: now,
    };
    this.applyAspect(entry);
    this.applyLook(entry);
    this.group.add(group);
    return entry;
  }

  /** A thumbnail loaded: take its shape, and blur it if need be. */
  private loaded(id: string, texture: THREE.Texture) {
    const entry = this.active.get(id) ?? this.leaving.get(id)?.entry;
    if (!entry || entry.thumb !== texture) return;
    entry.loaded = true;
    this.applyLook(entry);
    const img = texture.image as { width?: number; height?: number } | undefined;
    if (!img?.width || !img.height) return;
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
    entry.blur?.dispose();
  }

  /** Photo ids currently shown (for tests). */
  shownIds(): string[] {
    return [...this.active.keys()];
  }

  disposeAll() {
    for (const entry of this.active.values()) this.dispose(entry);
    for (const gone of this.leaving.values()) this.dispose(gone.entry);
    this.active.clear();
    this.leaving.clear();
    this.plane.dispose();
  }
}

/**
 * Up to `budget` of `photos` (sorted by time) between `from` and `to` that
 * pass `keep`, nearest `focus` first: walked outward from it both ways, so
 * only those taken are looked at.
 */
export function nearestFirst<P extends { t: number }>(
  photos: P[],
  focus: number,
  from: number,
  to: number,
  keep: (p: P) => boolean,
  budget: number,
): P[] {
  const out: P[] = [];
  let after = firstAtOrAfter(photos, focus);
  let before = after - 1;
  while (out.length < budget) {
    const a = after < photos.length && photos[after].t <= to ? photos[after] : null;
    const b = before >= 0 && photos[before].t >= from ? photos[before] : null;
    if (!a && !b) break;
    const p = a && (!b || a.t - focus <= focus - b.t) ? a : (b as P);
    if (p === a) after++;
    else before--;
    if (keep(p)) out.push(p);
  }
  return out;
}

/** A blurred photo's face before its blurred copy exists. */
const PLAIN_TILE = 0x2a2f45;

/** A leaving photo's opacity now. */
function leavingAlpha(gone: LeavingPhoto, now: number): number {
  return gone.from * (1 - smooth01((now - gone.at) / LEAVE_MS));
}
