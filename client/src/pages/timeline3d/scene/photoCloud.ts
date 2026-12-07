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
 * - Zoomed out: photos settle flat beside the track as small tiles facing
 *   up at the camera, in rows either side, never overlapping (one that
 *   can't find room fades out), from the whole stretch on screen.
 */

import * as THREE from 'three';
import { trackFrame, type Vec3 } from '../track';
import type { CurveFrame } from '../curve';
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
const SPREAD_SIDEWAYS = 9;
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
export function pickVisible(
  photos: CloudPhoto[],
  from: number,
  to: number,
  focus: number,
  budget = PHOTO_BUDGET,
  slot = slotLength(to - from, budget),
): CloudPhoto[] {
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

/**
 * Where the track is: how a track-space point (relative to the camera's
 * moment) lands in the cloud's space, the curve's frame at a moment, and
 * how far photos have gone from floating to lying flat (0..1) at what size.
 */
export interface PhotoView {
  bend: (p: Vec3, out: Vec3) => Vec3;
  frameAt: (ms: number) => CurveFrame;
  flatness: number;
  /** A flat tile's longer side (world units). */
  tileLong: number;
  /** Which way is up on screen (a heading, see headingAt): flat tiles are squared to it. */
  yaw: number;
  /** How much wider than built the track is drawn (see CurveTable.widthScale). */
  widthScale: number;
  /** Changes whenever the curve's shape does (the mosaic is kept until then). */
  curveVersion?: number;
  /** How far from the track the mosaic may reach (world units). */
  mosaicReach?: number;
  /** A fixed mosaic level (see zoom.ts MOSAIC_LEVELS): when given, the mosaic comes from it. */
  level?: MosaicLevelView;
}

/**
 * A mosaic level as the scene gives it: its tile size and reach, the
 * track's width and shape it's laid out for (the most zoomed-out of the
 * level, so it fits throughout), and the stretch of time it covers.
 */
export interface MosaicLevelView {
  /** Changes when any of the rest does (a new level, a resize, new energy). */
  key: string;
  /**
   * Most photos a day shows by its distance from the camera's moment, as
   * a share of the stretch on screen (0 at the camera, 1 at the edge of
   * view): the layout places up to `perDay`, and days far from the camera
   * show only their best few. Defaults to every placed photo.
   */
  shownPerDay?: (share: number) => number;
  tileLong: number;
  reach: number;
  widthScale: number;
  frameAt: (ms: number) => CurveFrame;
  from: number;
  to: number;
  perDay: number;
}

/**
 * The photos a mosaic level lays out, in the order it lays them: each
 * day's photos ranked by a fixed seeded score (at most `perDay`), and
 * days taking turns, best first, so a busy day can't take all the room.
 * Depends only on the photos, never on the camera.
 */
export function levelOrder(
  photos: CloudPhoto[],
  from: number,
  to: number,
  perDay: number,
  ranks?: Map<string, number>,
): CloudPhoto[] {
  const days = new Map<number, CloudPhoto[]>();
  for (const p of photos) {
    if (p.t < from || p.t > to) continue;
    const day = new Date(p.t).setHours(0, 0, 0, 0);
    const list = days.get(day);
    if (list) list.push(p);
    else days.set(day, [p]);
  }
  const ranked = [...days.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, list]) => list.sort((a, b) => hash01(`rank:${a.id}`) - hash01(`rank:${b.id}`)).slice(0, perDay));
  const out: CloudPhoto[] = [];
  for (let rank = 0; rank < perDay; rank++) {
    for (const list of ranked) {
      if (!list[rank]) continue;
      out.push(list[rank]);
      ranks?.set(list[rank].id, rank);
    }
  }
  return out;
}

/** Straight track (no curve): for tests and before the curve is ready. */
const STRAIGHT_VIEW: PhotoView = {
  bend: (p, out) => Object.assign(out, p),
  frameAt: () => ({ pos: { x: 0, y: 0, z: 0 }, heading: 0, tangent: { x: 0, y: 0, z: -1 }, right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 } }),
  flatness: 0,
  tileLong: 1,
  yaw: 0,
  widthScale: 1,
};

/** Most photos lying flat at once (zoomed out there's room for more). */
export const FLAT_PHOTO_BUDGET = 200;
/** Gap between flat tiles, and between the track's edge and the nearest tile (world units). */
const TILE_GAP = 0.35;
/** How many tiles deep a day's mosaic may grow away from the track, each side. */
const MOSAIC_DEPTH = 12;

/** A stretch of track the mosaic keeps clear of: a centreline point and the clearance around it. */
export interface TrackClearance {
  x: number;
  z: number;
  r: number;
  /** The moment there; without one, it counts as another stretch of track. */
  t?: number;
}

export interface MosaicTile {
  x: number;
  z: number;
  /** Which spot it took (size, row, side, slide), to try first next time. */
  spot: string;
  /** Its size as a share of a full tile (tight spots get smaller tiles). */
  scale: number;
}

/** Tile sizes tried, as shares of a full tile: a photo with no room at full size tries smaller. */
const TILE_SIZES = [1, 0.5];
/** How far a tile may slide along the track from its moment, in tiles. */
const SLIDES = [0, 1, -1, 2, -2];

/**
 * Zoomed out, photos fill the open space beside their day as a mosaic of
 * flat tiles squared to the screen (up on screen is `yaw`): each photo, in
 * the order given (the caller puts those already showing first, so they
 * keep their places and newcomers fill the gaps), goes back to its spot
 * from last time if that's still free, else takes the nearest free spot beside the track at its moment,
 * working outward row by row on its own side, then the other. A spot is
 * free when the tile clears every stretch of track (`clearances`) and
 * every tile already placed; a side stops at the first track it meets, so
 * a photo never hops over to another stretch. A photo with no free spot is
 * left out.
 * Returns each placed tile's centre (x, z in the cloud's space).
 */
/**
 * Where a mosaic spot is: `row` tiles out from the track's edge (half
 * width `half`) on `side` (1 right, -1 left), slid `slide` tiles along the
 * track, for a tile `size` across at `scale`.
 */
export function spotPosition(
  f: CurveFrame,
  half: number,
  size: number,
  scale: number,
  row: number,
  side: number,
  slide: number,
): { x: number; z: number } {
  const tile = size * scale;
  const step = tile + TILE_GAP;
  const d = side * (half + TILE_GAP + tile / 2 + row * step);
  return { x: f.pos.x + f.right.x * d + f.tangent.x * slide * step, z: f.pos.z + f.right.z * d + f.tangent.z * slide * step };
}

/** A spot's parts (see MosaicTile.spot), or null if it doesn't read as one. */
function parseSpot(spot: string): [number, number, number, number] | null {
  const parts = spot.split(':').map(Number);
  return parts.length === 4 && parts.every(Number.isFinite) ? (parts as [number, number, number, number]) : null;
}

export function packMosaic(
  photos: CloudPhoto[],
  opts: {
    frameAt: (ms: number) => CurveFrame;
    /** Half the drawn track's width at a moment (world units). */
    half: (t: number) => number;
    /** A tile's size on screen axes (w across, h up). */
    size: (id: string) => { w: number; h: number };
    yaw: number;
    clearances: TrackClearance[];
    /** Where each photo sat last time (MosaicTile.spot): tried first, so tiles stay put. */
    previous?: Map<string, string>;
    /** How far from the track's edge a tile may sit (world units); default MOSAIC_DEPTH tiles. */
    maxOut?: number;
    /**
     * Track within this long (ms) of a photo's moment is its own stretch:
     * its tiles work round it. Any other track ends the search on that side,
     * so a photo never hops over to another stretch.
     */
    ownMs?: number;
  },
): Map<string, MosaicTile> {
  const out = new Map<string, MosaicTile>();
  const cos = Math.cos(opts.yaw);
  const sin = Math.sin(opts.yaw);
  // Screen axes: u across (right), v up.
  const toU = (x: number, z: number) => x * cos + z * sin;
  const toV = (x: number, z: number) => x * sin - z * cos;
  // Clearances bucketed on a grid, for quick lookups (cells about a tile across).
  let biggest = 0;
  for (const photo of photos) {
    const size = opts.size(photo.id);
    biggest = Math.max(biggest, size.w, size.h);
  }
  const cell = Math.max(16, biggest);
  const grid = new Map<number, { u: number; v: number; r: number; t: number }[]>();
  // Numeric cell keys (strings made the lookups the slow part).
  const cellKey = (i: number, j: number) => i * 1_000_003 + j;
  let maxR = 0;
  for (const c of opts.clearances) {
    const u = toU(c.x, c.z);
    const v = toV(c.x, c.z);
    maxR = Math.max(maxR, c.r);
    const key = cellKey(Math.floor(u / cell), Math.floor(v / cell));
    const list = grid.get(key);
    const entry = { u, v, r: c.r, t: c.t ?? Number.NaN };
    if (list) list.push(entry);
    else grid.set(key, [entry]);
  }
  // Tiles placed so far, bucketed on the same kind of grid.
  const placed = new Map<number, { u: number; v: number; w: number; h: number }[]>();
  let maxTile = 0;
  /** Whether a spot is free, taken by a tile, or on (another stretch of) track. */
  const ownMs = opts.ownMs ?? 0;
  /** Whether a spot is free, taken by a tile, on the photo's own stretch of track, or on another. */
  const free = (u: number, v: number, w: number, h: number, t: number): 'free' | 'tile' | 'own' | 'other' => {
    let own = false;
    const reach = Math.ceil((Math.max(w, h) / 2 + maxR) / cell);
    const cu = Math.floor(u / cell);
    const cv = Math.floor(v / cell);
    for (let i = -reach; i <= reach; i++) {
      for (let j = -reach; j <= reach; j++) {
        for (const c of grid.get(cellKey(cu + i, cv + j)) ?? []) {
          const du = Math.max(0, Math.abs(c.u - u) - w / 2);
          const dv = Math.max(0, Math.abs(c.v - v) - h / 2);
          if (du * du + dv * dv < c.r * c.r - 1e-6) {
            if (!(Math.abs(c.t - t) <= ownMs)) return 'other';
            own = true;
          }
        }
      }
    }
    if (own) return 'own';
    const near = Math.ceil((Math.max(w, h) / 2 + maxTile / 2 + TILE_GAP) / cell);
    for (let i = -near; i <= near; i++) {
      for (let j = -near; j <= near; j++) {
        for (const p of placed.get(cellKey(cu + i, cv + j)) ?? []) {
          if (Math.abs(p.u - u) < (p.w + w) / 2 + TILE_GAP && Math.abs(p.v - v) < (p.h + h) / 2 + TILE_GAP) return 'tile';
        }
      }
    }
    return 'free';
  };
  for (const photo of photos) {
    const full = opts.size(photo.id);
    const f = opts.frameAt(photo.t);
    const first = hash01(`side:${photo.id}`) < 0.5 ? 1 : -1;
    const at = (scale: number, row: number, side: number, slide: number) => {
      const { x, z } = spotPosition(f, opts.half(photo.t), Math.max(full.w, full.h), scale, row, side, slide);
      return { x, z, u: toU(x, z), v: toV(x, z), w: full.w * scale, h: full.h * scale };
    };
    let spot: MosaicTile | null = null;
    const tryAt = (scale: number, row: number, side: number, slide: number) => {
      const c = at(scale, row, side, slide);
      const state = free(c.u, c.v, c.w, c.h, photo.t);
      if (state !== 'free') return state;
      const key = cellKey(Math.floor(c.u / cell), Math.floor(c.v / cell));
      const list = placed.get(key);
      if (list) list.push({ u: c.u, v: c.v, w: c.w, h: c.h });
      else placed.set(key, [{ u: c.u, v: c.v, w: c.w, h: c.h }]);
      maxTile = Math.max(maxTile, c.w, c.h);
      spot = { x: c.x, z: c.z, spot: `${scale}:${row}:${side}:${slide}`, scale };
      return state;
    };
    const before = opts.previous?.get(photo.id);
    const parts = before ? parseSpot(before) : null;
    if (parts) tryAt(...parts);
    for (const scale of TILE_SIZES) {
      if (spot) break;
      const step = Math.max(full.w, full.h) * scale + TILE_GAP;
      const rows = opts.maxOut === undefined ? MOSAIC_DEPTH : Math.max(1, Math.floor(opts.maxOut / step));
      // A side is done once it reaches another stretch of track straight out.
      const blocked = new Set<number>();
      for (let row = 0; row < rows && !spot; row++) {
        for (const side of [first, -first]) {
          if (blocked.has(side) || spot) continue;
          // Straight out from its moment, else slid along the track either way.
          for (const slide of SLIDES) {
            const state = tryAt(scale, row, side, slide);
            if (state === 'free') break;
            if (state === 'other' && slide === 0) {
              blocked.add(side);
              break;
            }
          }
        }
      }
    }
    if (spot) out.set(photo.id, spot as MosaicTile);
  }
  return out;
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
  /** Its opacity last frame (a leaving photo fades out from there). */
  alpha: number;
  /** Its mosaic spot, and a glide from where it was when the spot changed. */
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

/** How long a dropped photo takes to fade out, and a moved tile to glide to its new spot and size (ms). */
const LEAVE_MS = 450;
/** Fastest the mosaic is laid out again from scratch while things change (ms). */
const REPACK_MS = 250;
const GLIDE_MS = 700;

export class PhotoCloud {
  readonly group = new THREE.Group();
  private photos: CloudPhoto[] = [];
  private active = new Map<string, ActivePhoto>();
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
  private mosaicCache: { key: string; layout: LaneLayout; tiles: Map<string, MosaicTile>; at: number } | null = null;
  private leaving = new Map<string, LeavingPhoto>();
  private levelCache: { key: string; layout: LaneLayout; ids: string; tiles: Map<string, MosaicTile> } | null = null;
  /** Each laid-out photo's rank within its day (0 = its best). */
  private levelRanks = new Map<string, number>();
  /** The flat mosaic's sampling slot, changed only when well off (see update). */
  private slotMs = 0;
  /** The time scale, from the last update. */
  private unitsPerHour = 2;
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
    const entry: ActivePhoto = {
      group,
      face,
      border: borderMaterial,
      frame: border,
      thumb,
      aspect: 4 / 3,
      born: this.now(),
      alpha: 0,
      spot: null,
      glide: null,
      shown: null,
      room: 1,
      roomAt: this.now(),
    };
    this.applyAspect(entry);
    this.group.add(group);
    return entry;
  }

  private fitAspect(id: string, texture: THREE.Texture) {
    const entry = this.active.get(id) ?? this.leaving.get(id)?.entry;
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
   * them to face `camera`, and fading out those it comes close to. Zoomed
   * out (`view.flatness`), they settle flat beside the track instead.
   */
  update(
    camTime: number,
    unitsPerHour: number,
    aheadMs: number,
    behindMs: number,
    layout: LaneLayout,
    camera: THREE.Camera,
    view: PhotoView = STRAIGHT_VIEW,
  ) {
    // The camera's position in the cloud's own space (scaled around you in a headset).
    // (Read from the camera's world matrix: in a headset it's set directly.)
    this.eyeWorld.setFromMatrixPosition(camera.matrixWorld);
    this.group.updateWorldMatrix(true, false);
    this.eye.copy(this.eyeWorld);
    this.group.worldToLocal(this.eye);
    const flat = view.flatness;
    this.unitsPerHour = unitsPerHour;
    // Floating, they come from the next few days; lying flat, from all on screen.
    const ahead = flat > 0.5 ? aheadMs : Math.min(aheadMs, PHOTO_AHEAD_MS);
    const from = camTime - behindMs;
    const budget = flat > 0.5 ? FLAT_PHOTO_BUDGET : PHOTO_BUDGET;
    // The sampling slot follows the stretch shown, but only when it's well
    // off (twice too short, or four times too long), so more track coming
    // into view doesn't reshuffle which photos show.
    const ideal = slotLength(camTime + ahead - from, budget);
    if (!this.slotMs || ideal >= this.slotMs * 2 || ideal <= this.slotMs / 4) this.slotMs = ideal;
    const level = flat > 0 && this.visible ? view.level : undefined;
    const levelTiles = level ? this.levelMosaic(level, layout) : null;
    // Lying flat at a mosaic level, the photos are those the level placed
    // that are on screen (nearest first, within the budget).
    const candidates = !this.visible
      ? []
      : levelTiles && flat > 0.5
        ? this.photos
            .filter((p) => {
              if (p.t < from || p.t > camTime + ahead || !levelTiles.has(p.id)) return false;
              if (!level?.shownPerDay) return true;
              // Days near the camera show more of their photos.
              const span = p.t < camTime ? camTime - from : ahead;
              const share = span > 0 ? Math.abs(p.t - camTime) / span : 0;
              return (this.levelRanks.get(p.id) ?? 0) < level.shownPerDay(share);
            })
            .sort((a, b) => Math.abs(a.t - camTime) - Math.abs(b.t - camTime))
            .slice(0, budget)
        : pickVisible(this.photos, from, camTime + ahead, camTime, budget, this.slotMs);
    // Lying flat, photos are laid out before any is shown, and only those
    // with room show: none appears only to fade straight out again. Those
    // already showing go first, so they keep their places.
    const tileScale = (level?.tileLong ?? view.tileLong) / PHOTO_LONG;
    let tiles: Map<string, MosaicTile> | null = null;
    if (level && levelTiles) {
      // Fixed spots, following the track as it is now.
      tiles = new Map();
      for (const p of candidates) {
        const tile = levelTiles.get(p.id);
        const parts = tile ? parseSpot(tile.spot) : null;
        if (!tile || !parts) continue;
        const { x, z } = spotPosition(view.frameAt(p.t), layout.half(p.t) * level.widthScale, level.tileLong, ...parts);
        tiles.set(p.id, { x, z, scale: tile.scale, spot: `${level.key}|${tile.spot}` });
      }
    } else if (flat > 0) {
      const order = [...candidates].sort(
        (a, b) => (this.active.get(a.id)?.born ?? Infinity) - (this.active.get(b.id)?.born ?? Infinity) || a.t - b.t,
      );
      tiles = this.mosaic(order, from, camTime + ahead, layout, view);
    }
    const wanted = tiles && flat > 0.5 ? candidates.filter((p) => tiles.has(p.id)) : candidates;
    const keep = new Set(wanted.map((p) => p.id));
    const now = this.now();
    for (const [id, entry] of this.active) {
      if (!keep.has(id)) {
        // Fade out from where it was, rather than vanishing.
        this.active.delete(id);
        if (entry.alpha > 0.01) this.leaving.set(id, { entry, at: now, from: entry.alpha });
        else this.dispose(entry);
      }
    }
    for (const photo of wanted) {
      if (this.active.has(photo.id)) continue;
      const back = this.leaving.get(photo.id);
      if (back) {
        // Wanted again while fading out: carry on from its opacity now.
        this.leaving.delete(photo.id);
        const alpha = back.from * (1 - smooth01((now - back.at) / LEAVE_MS));
        back.entry.born = now - alpha * APPEAR_MS;
        this.active.set(photo.id, back.entry);
      } else this.active.set(photo.id, this.create(photo));
    }
    for (const [id, gone] of this.leaving) {
      const alpha = gone.from * (1 - smooth01((now - gone.at) / LEAVE_MS));
      if (alpha <= 0.01) {
        this.dispose(gone.entry);
        this.leaving.delete(id);
        continue;
      }
      gone.entry.face.opacity = alpha;
      gone.entry.border.opacity = alpha;
      gone.entry.face.depthWrite = false;
      gone.entry.border.depthWrite = false;
    }
    // Flat tiles lie face up, squared to the screen.
    const yc = Math.cos(view.yaw);
    const ys = Math.sin(view.yaw);
    this.basis.makeBasis(new THREE.Vector3(yc, 0, ys), new THREE.Vector3(ys, 0, -yc), new THREE.Vector3(0, 1, 0));
    this.lieFlat.setFromRotationMatrix(this.basis);
    for (const photo of wanted) {
      const entry = this.active.get(photo.id) as ActivePhoto;
      const frame = trackFrame(photo.t, camTime, unitsPerHour);
      // Floating: a fixed spot off the track, turned to face the camera.
      const { sideways, up } = photoOffset(photo.id, layout.half(photo.t), photoAngle(photo.id));
      this.trackPoint.x = sideways;
      this.trackPoint.y = up;
      this.trackPoint.z = frame.pos.z;
      view.bend(this.trackPoint, this.bent);
      this.photoPos.set(this.bent.x, this.bent.y, this.bent.z);
      entry.group.position.copy(this.photoPos);
      entry.group.up.set(0, 1, 0);
      entry.group.lookAt(this.eyeWorld);
      // Fade in when it appears, out as the camera comes close, and out
      // toward the far end of the window (rather than vanishing there).
      const appear = smooth01((this.now() - entry.born) / APPEAR_MS);
      let alpha = nearFade(this.photoPos.distanceTo(this.eye)) * farFade(photo.t, camTime, camTime + ahead);
      entry.group.scale.setScalar(1);
      if (tiles) {
        // Lying flat in the mosaic beside its day, gliding there when its spot changes.
        const tile = tiles.get(photo.id);
        let size = tileScale * (tile?.scale ?? 1);
        if (tile) {
          let x = tile.x;
          let z = tile.z;
          // A new spot (e.g. at another mosaic level): glide there, and to
          // the new size, from exactly where and how big it was drawn.
          if (entry.spot && tile.spot !== entry.spot && entry.shown && entry.group.visible) {
            entry.glide = { ...entry.shown, at: now };
          }
          entry.spot = tile.spot;
          if (entry.glide) {
            const k = smooth01((now - entry.glide.at) / GLIDE_MS);
            if (k >= 1) entry.glide = null;
            else {
              x = entry.glide.x + (x - entry.glide.x) * k;
              z = entry.glide.z + (z - entry.glide.z) * k;
              size = entry.glide.size + (size - entry.glide.size) * k;
            }
          }
          this.bent = { x, y: view.frameAt(photo.t).pos.y + 0.06, z };
          entry.shown = { x, z, size };
        } else {
          entry.spot = null;
          entry.glide = null;
          entry.shown = null;
        }
        this.faceCamera.copy(entry.group.quaternion);
        entry.group.quaternion.slerpQuaternions(this.faceCamera, this.lieFlat, flat);
        if (tile) entry.group.position.lerp(this.photoPos.set(this.bent.x, this.bent.y, this.bent.z), flat);
        entry.group.scale.setScalar(1 + (size - 1) * flat);
        // Flat tiles don't fade with distance; one with no room fades out (gently).
        const step = Math.min(1, (now - entry.roomAt) / LEAVE_MS);
        entry.room += ((tile ? 1 : 0) - entry.room) * step;
        entry.roomAt = now;
        alpha = alpha + (entry.room - alpha) * flat;
      }
      alpha *= appear;
      entry.alpha = alpha;
      entry.face.opacity = alpha;
      entry.border.opacity = alpha;
      // While fading, don't hide what's behind it (no pop when it vanishes).
      const solid = alpha > 0.99;
      entry.face.depthWrite = solid;
      entry.border.depthWrite = solid;
      entry.group.visible = alpha > 0.01;
    }
  }

  /**
   * A mosaic level's layout: every photo it covers (see levelOrder),
   * packed on the level's track shape. Laid out again only when the level
   * or its photos change; photos placed before go back to their spots.
   */
  private levelMosaic(level: MosaicLevelView, layout: LaneLayout): Map<string, MosaicTile> {
    const ranks = new Map<string, number>();
    const order = levelOrder(this.photos, level.from, level.to, level.perDay, ranks);
    const ids = order.map((p) => p.id).join(',');
    const cache = this.levelCache;
    if (cache && cache.key === level.key && cache.layout === layout && cache.ids === ids) return cache.tiles;
    this.levelRanks = ranks;
    const clearances: TrackClearance[] = [];
    const every = 3_600_000;
    const pad = (level.reach + 2 * level.tileLong) / this.unitsPerHour * every;
    for (let t = level.from - pad; t <= level.to + pad; t += every) {
      const p = level.frameAt(t).pos;
      clearances.push({ x: p.x, z: p.z, r: layout.half(t) * level.widthScale + TILE_GAP, t });
    }
    const previous = new Map<string, string>();
    if (cache && cache.key === level.key) for (const [id, tile] of cache.tiles) previous.set(id, tile.spot);
    // Those placed before go first, so newly loaded photos only fill gaps.
    const ordered = [...order.filter((p) => previous.has(p.id)), ...order.filter((p) => !previous.has(p.id))];
    const tiles = packMosaic(ordered, {
      previous,
      frameAt: level.frameAt,
      half: (t) => layout.half(t) * level.widthScale,
      size: () => ({ w: level.tileLong, h: level.tileLong }),
      maxOut: level.reach,
      ownMs: ((level.reach + 3 * level.tileLong) / this.unitsPerHour) * every,
      yaw: 0,
      clearances,
    });
    this.levelCache = { key: level.key, layout, ids, tiles };
    return tiles;
  }

  /** Lay out the zoomed-out mosaic (see packMosaic) for the photos shown. */
  private mosaic(photos: CloudPhoto[], from: number, to: number, layout: LaneLayout, view: PhotoView) {
    // Worked out again only when something it depends on changes.
    const key = [
      photos.map((p) => p.id).join(','),
      view.curveVersion ?? Math.random(),
      view.yaw.toFixed(3),
      view.widthScale.toFixed(3),
      view.tileLong.toFixed(2),
      (view.mosaicReach ?? 0).toFixed(1),
      layout === this.mosaicCache?.layout,
    ].join('|');
    if (this.mosaicCache?.key === key) return this.mosaicCache.tiles;
    const now = this.now();
    if (this.mosaicCache && now - this.mosaicCache.at < REPACK_MS) {
      // Laid out moments ago (e.g. mid-pinch): keep each tile's spot and
      // only move it with the track; newcomers wait for the next layout.
      const moved = new Map<string, MosaicTile>();
      for (const photo of photos) {
        const tile = this.mosaicCache.tiles.get(photo.id);
        const parts = tile ? parseSpot(tile.spot) : null;
        if (!tile || !parts) continue;
        const half = layout.half(photo.t) * view.widthScale;
        const { x, z } = spotPosition(view.frameAt(photo.t), half, view.tileLong, ...parts);
        moved.set(photo.id, { ...tile, x, z });
      }
      return moved;
    }
    const tiles = this.packMosaicFor(photos, from, to, layout, view);
    this.mosaicCache = { key, layout, tiles, at: now };
    return tiles;
  }

  private packMosaicFor(photos: CloudPhoto[], from: number, to: number, layout: LaneLayout, view: PhotoView) {
    // The track to keep clear of, every couple of units over the stretch shown.
    const clearances: TrackClearance[] = [];
    // An hour apart: two world units at the usual scale.
    const every = 3_600_000;
    for (let t = from - every * 4; t <= to + every * 4; t += every) {
      const p = view.frameAt(t).pos;
      clearances.push({ x: p.x, z: p.z, r: layout.half(t) * view.widthScale + TILE_GAP, t });
    }
    const previous = new Map<string, string>();
    for (const [id, entry] of this.active) if (entry.spot) previous.set(id, entry.spot);
    return packMosaic(photos, {
      previous,
      frameAt: view.frameAt,
      half: (t) => layout.half(t) * view.widthScale,
      // Every tile gets a square as big as its long side, so its shape
      // (known only once its thumbnail loads) never changes the layout.
      size: () => ({ w: view.tileLong, h: view.tileLong }),
      maxOut: view.mosaicReach,
      // Track within reach of a tile, measured along the track, is the photo's own.
      ownMs: (((view.mosaicReach ?? view.tileLong * MOSAIC_DEPTH) + 3 * view.tileLong) / this.unitsPerHour) * 3_600_000,
      yaw: view.yaw,
      clearances,
    });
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
