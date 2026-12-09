/**
 * The zoomed-out photo mosaic: photos lying flat in the open space beside
 * their day, laid out once per mosaic level (see zoom.ts MOSAIC_LEVELS).
 *
 * - Which photos: each day's photos ranked by a fixed seeded score (at most
 *   `perDay`), days taking turns best first, so a busy day can't take all
 *   the room (levelOrder). Depends only on the photos, never the camera.
 * - Where: each photo takes the nearest free spot beside the track at its
 *   moment, row by row outward on its own side, then the other, sliding
 *   along the track if needed, at half size if nothing fits at full size
 *   (packMosaic). A spot is free when the tile clears the track and every
 *   tile already placed. Its own stretch of track is worked round; any
 *   other stretch ends the search on that side, so a photo never hops over
 *   to another stretch. Every tile reserves a square of its long side, so
 *   a thumbnail loading (and showing its shape) never changes the layout.
 * - Stability: a spot is kept as where it sits relative to the track
 *   (MosaicSpot), so tiles follow the track as it reshapes while zooming;
 *   laid out again (when the level or its photos change), photos placed
 *   before go back to their spots first, so newcomers only fill gaps.
 *
 * Positions are in the curve's space (x, z); "screen axes" are squared to
 * a heading (`yaw`), the way the camera faces when photos lie flat.
 */

import { HOUR_MS } from '../timeScale';
import type { CurveFrame } from '../curve';
import type { LaneLayout } from '../laneLayout';
import { hash01 } from '../seeded';

export interface MosaicPhoto {
  id: string;
  /** When it was taken (ms). */
  t: number;
}

/**
 * A mosaic level as the scene gives it: its tile size and reach, the
 * track's width and shape it's laid out for (the level's most zoomed-out,
 * so it fits throughout), and the stretch of time it covers.
 */
export interface MosaicLevel {
  /** Changes when any of the rest does (a new level, a resize, new energy). */
  key: string;
  /** A tile's long side (world units). */
  tileLong: number;
  /** How far from the track's edge tiles may sit (world units). */
  reach: number;
  /** How much wider than built the track is drawn at this level (see CurveTable.widthScale). */
  widthScale: number;
  frameAt: (ms: number) => CurveFrame;
  from: number;
  to: number;
  /** Most photos a day lays out. */
  perDay: number;
  /**
   * Most of its photos a day shows, by its distance from the camera's
   * moment as a share of the stretch on screen (0 at the camera, 1 at the
   * edge of view). Defaults to all it laid out.
   */
  shownPerDay?: (share: number) => number;
}

/** Where a tile sits relative to the track at its photo's moment. */
export interface MosaicSpot {
  /** Its size as a share of a full tile (tight spots get smaller tiles). */
  scale: number;
  /** Tiles out from the track's edge. */
  row: number;
  /** 1 right of the track, -1 left. */
  side: number;
  /** Tiles along the track from its moment. */
  slide: number;
}

export interface MosaicTile extends MosaicSpot {
  x: number;
  z: number;
}

/** Gap between tiles, and between the track's edge and the nearest tile (world units). */
const TILE_GAP = 0.35;
/** Tile sizes tried, as shares of a full tile: a photo with no room at full size tries smaller. */
const TILE_SIZES = [1, 0.5];
/** How far a tile may slide along the track from its moment, in tiles, in the order tried. */
const SLIDES = [0, 1, -1, 2, -2];

/** A spot as text, to tell whether a tile's spot changed. */
export function spotKey(spot: MosaicSpot): string {
  return `${spot.scale}:${spot.row}:${spot.side}:${spot.slide}`;
}

/** Where a spot is, for a track `half` wide either side at frame `f`, with full tiles `size` across. */
export function spotPosition(f: CurveFrame, half: number, size: number, spot: MosaicSpot): { x: number; z: number } {
  const tile = size * spot.scale;
  const step = tile + TILE_GAP;
  const out = spot.side * (half + TILE_GAP + tile / 2 + spot.row * step);
  const along = spot.slide * step;
  return {
    x: f.pos.x + f.right.x * out + f.tangent.x * along,
    z: f.pos.z + f.right.z * out + f.tangent.z * along,
  };
}

const rankScores = new Map<string, number>();

/** A photo's fixed score for its rank in its day (lowest first), remembered. */
function rankScore(id: string): number {
  let score = rankScores.get(id);
  if (score === undefined) {
    score = hash01(`rank:${id}`);
    rankScores.set(id, score);
  }
  return score;
}

/** Index of the first of `photos` (sorted by time) at or after `t`. */
export function firstAtOrAfter(photos: { t: number }[], t: number): number {
  let lo = 0;
  let hi = photos.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (photos[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Index of the first of `photos` (sorted by time) after `t`. */
export function firstAfter(photos: { t: number }[], t: number): number {
  let lo = 0;
  let hi = photos.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (photos[mid].t <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** The photos a level lays out, in the order it lays them (see the top of this file), with each one's rank in its day. */
export function levelOrder(
  photos: MosaicPhoto[],
  from: number,
  to: number,
  perDay: number,
  ranks?: Map<string, number>,
): MosaicPhoto[] {
  const days = new Map<number, MosaicPhoto[]>();
  for (const p of photos) {
    if (p.t < from || p.t > to) continue;
    const day = new Date(p.t).setHours(0, 0, 0, 0);
    const list = days.get(day);
    if (list) list.push(p);
    else days.set(day, [p]);
  }
  // Each photo's score worked out once (not once per comparison).
  const ranked = [...days.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, list]) =>
      list
        .map((p) => ({ p, score: rankScore(p.id) }))
        .sort((a, b) => a.score - b.score)
        .slice(0, perDay)
        .map((r) => r.p),
    );
  const out: MosaicPhoto[] = [];
  for (let rank = 0; rank < perDay; rank++) {
    for (const list of ranked) {
      if (!list[rank]) continue;
      out.push(list[rank]);
      ranks?.set(list[rank].id, rank);
    }
  }
  return out;
}

/** A stretch of track the mosaic keeps clear of: a centreline point and the clearance around it. */
export interface TrackClearance {
  x: number;
  z: number;
  r: number;
  /** The moment there; without one, it counts as another stretch of track. */
  t?: number;
}

/** Things bucketed on a square grid, for quick lookups near a point. */
class Grid<T> {
  private cells = new Map<number, T[]>();

  constructor(readonly cell: number) {}

  // Numeric keys: string keys made the lookups the slow part.
  private key(i: number, j: number): number {
    return i * 1_000_003 + j;
  }

  add(u: number, v: number, item: T) {
    const key = this.key(Math.floor(u / this.cell), Math.floor(v / this.cell));
    const list = this.cells.get(key);
    if (list) list.push(item);
    else this.cells.set(key, [item]);
  }

  /** Everything within `reach` (world units) of (u, v), and some a little further. */
  *near(u: number, v: number, reach: number): Generator<T> {
    const n = Math.ceil(reach / this.cell);
    const cu = Math.floor(u / this.cell);
    const cv = Math.floor(v / this.cell);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) yield* this.cells.get(this.key(cu + i, cv + j)) ?? [];
  }
}

/**
 * Lay out a mosaic (see the top of this file). Photos are placed in the
 * order given; `previous` spots are tried first. Returns each placed
 * photo's tile.
 */
export function packMosaic(
  photos: MosaicPhoto[],
  opts: {
    frameAt: (ms: number) => CurveFrame;
    /** Half the drawn track's width at a moment (world units). */
    half: (t: number) => number;
    /** A full tile's side (world units). */
    tile: number;
    /** Up on screen (a heading): tiles are squared to it. */
    yaw: number;
    clearances: TrackClearance[];
    /** How far from the track's edge a tile may sit (world units). */
    maxOut: number;
    /** Track within this long (ms) of a photo's moment is its own stretch, which its tiles work round. */
    ownMs: number;
    previous?: Map<string, MosaicSpot>;
  },
): Map<string, MosaicTile> {
  const cos = Math.cos(opts.yaw);
  const sin = Math.sin(opts.yaw);
  // Screen axes: u across (right), v up.
  const toU = (x: number, z: number) => x * cos + z * sin;
  const toV = (x: number, z: number) => x * sin - z * cos;
  const cell = Math.max(16, opts.tile);
  const track = new Grid<{ u: number; v: number; r: number; t: number }>(cell);
  let maxR = 0;
  for (const c of opts.clearances) {
    const u = toU(c.x, c.z);
    const v = toV(c.x, c.z);
    maxR = Math.max(maxR, c.r);
    track.add(u, v, { u, v, r: c.r, t: c.t ?? Number.NaN });
  }
  const tiles = new Grid<{ u: number; v: number; size: number }>(cell);

  /** Whether a square `size` across at (u, v) is free, on the photo's own track, on another stretch, or on a tile. */
  const check = (u: number, v: number, size: number, t: number): 'free' | 'tile' | 'own' | 'other' => {
    let own = false;
    for (const c of track.near(u, v, size / 2 + maxR)) {
      const du = Math.max(0, Math.abs(c.u - u) - size / 2);
      const dv = Math.max(0, Math.abs(c.v - v) - size / 2);
      if (du * du + dv * dv >= c.r * c.r - 1e-6) continue;
      if (!(Math.abs(c.t - t) <= opts.ownMs)) return 'other';
      own = true;
    }
    if (own) return 'own';
    for (const p of tiles.near(u, v, size / 2 + opts.tile / 2 + TILE_GAP)) {
      const clear = (p.size + size) / 2 + TILE_GAP;
      if (Math.abs(p.u - u) < clear && Math.abs(p.v - v) < clear) return 'tile';
    }
    return 'free';
  };

  const out = new Map<string, MosaicTile>();
  for (const photo of photos) {
    const f = opts.frameAt(photo.t);
    const half = opts.half(photo.t);
    /** Takes the spot if it's free; says what's there either way. */
    const tryAt = (spot: MosaicSpot) => {
      const { x, z } = spotPosition(f, half, opts.tile, spot);
      const u = toU(x, z);
      const v = toV(x, z);
      const size = opts.tile * spot.scale;
      const state = check(u, v, size, photo.t);
      if (state === 'free') {
        tiles.add(u, v, { u, v, size });
        out.set(photo.id, { ...spot, x, z });
      }
      return state;
    };
    const before = opts.previous?.get(photo.id);
    if (before && tryAt(before) === 'free') continue;
    const first = hash01(`side:${photo.id}`) < 0.5 ? 1 : -1;
    search: for (const scale of TILE_SIZES) {
      const rows = Math.max(1, Math.floor(opts.maxOut / (opts.tile * scale + TILE_GAP)));
      // A side is done once another stretch of track lies straight out.
      const blocked = new Set<number>();
      for (let row = 0; row < rows; row++) {
        for (const side of [first, -first]) {
          if (blocked.has(side)) continue;
          for (const slide of SLIDES) {
            const state = tryAt({ scale, row, side, slide });
            if (state === 'free') break search;
            if (state === 'other' && slide === 0) {
              blocked.add(side);
              break;
            }
          }
        }
      }
    }
  }
  return out;
}

/**
 * A level's layout, kept until the level or its photos change; laid out
 * again, photos placed before go back to their spots first.
 */
export class LevelMosaic {
  private key = '';
  private layout: LaneLayout | null = null;
  private ids = '';
  tiles = new Map<string, MosaicTile>();
  /** Each laid-out photo's rank in its day (0 = its best). */
  ranks = new Map<string, number>();
  /** The laid-out photos, in time order. */
  placed: MosaicPhoto[] = [];
  /** What the photo order was last worked out from (see update). */
  private orderOf: { photos: MosaicPhoto[]; from: number; to: number; perDay: number } | null = null;

  /**
   * `photos` must be sorted by time. Cheap when nothing changed: the order
   * is worked out again only when the photos in the level's stretch, or
   * its cap per day, change (its end follows the clock every frame, but
   * no photo is newer than now, so that changes nothing).
   */
  update(level: MosaicLevel, photos: MosaicPhoto[], layout: LaneLayout, unitsPerHour: number) {
    const lo = firstAtOrAfter(photos, level.from);
    const hi = firstAfter(photos, level.to);
    const was = this.orderOf;
    const sameOrder =
      was !== null &&
      was.photos === photos &&
      was.perDay === level.perDay &&
      firstAtOrAfter(photos, was.from) === lo &&
      firstAfter(photos, was.to) === hi;
    if (sameOrder && level.key === this.key && layout === this.layout) return;
    const ranks = new Map<string, number>();
    const order = levelOrder(photos, level.from, level.to, level.perDay, ranks);
    this.orderOf = { photos, from: level.from, to: level.to, perDay: level.perDay };
    const ids = order.map((p) => p.id).join(',');
    if (level.key === this.key && layout === this.layout && ids === this.ids) return;
    const previous = level.key === this.key ? new Map<string, MosaicSpot>(this.tiles) : new Map<string, MosaicSpot>();
    // Those placed before go first, so newly loaded photos only fill gaps.
    const ordered = [...order.filter((p) => previous.has(p.id)), ...order.filter((p) => !previous.has(p.id))];
    // The track to keep clear of: every hour, over all it covers and a reach beyond.
    const pad = ((level.reach + 2 * level.tileLong) / unitsPerHour) * HOUR_MS;
    const clearances: TrackClearance[] = [];
    for (let t = level.from - pad; t <= level.to + pad; t += HOUR_MS) {
      const p = level.frameAt(t).pos;
      clearances.push({ x: p.x, z: p.z, r: layout.half(t) * level.widthScale + TILE_GAP, t });
    }
    this.tiles = packMosaic(ordered, {
      previous,
      frameAt: level.frameAt,
      half: (t) => layout.half(t) * level.widthScale,
      tile: level.tileLong,
      maxOut: level.reach,
      ownMs: ((level.reach + 3 * level.tileLong) / unitsPerHour) * HOUR_MS,
      yaw: 0,
      clearances,
    });
    this.key = level.key;
    this.layout = layout;
    this.ids = ids;
    this.ranks = ranks;
    this.placed = order.filter((p) => this.tiles.has(p.id)).sort((a, b) => a.t - b.t);
  }
}
