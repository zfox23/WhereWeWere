/**
 * Zoom on the 3D timeline moves the camera, never the time scale (one hour
 * is always the same length of track). `zoom` is a magnification: 1 is the
 * default chase view about a day long; below 1 the camera pulls back and
 * up, tilting toward looking down on the track, and the track's curves
 * swell into switchbacks so a month or more fills the view (see track.ts);
 * above 1 it comes down close over the track.
 *
 * Zoomed out, detail gives way to overview: names and hour labels fade,
 * gems become dots, album records go, and photos lie flat beside the track.
 */

/** The default chase view. */
export const DEFAULT_ZOOM = 1;
/** Zoomed all the way out: the camera fifty times as far back, over a month or more of track. */
export const MIN_ZOOM = 1 / 50;
/** Zoomed all the way in: a couple of hours of track. */
export const MAX_ZOOM = 3.3;

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom) || zoom <= 0) return DEFAULT_ZOOM;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

function smooth(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

/** How far out (0 at the default or closer, 1 at `pullBack` times as far), on a log scale. */
function outness(zoom: number, pullBack: number): number {
  return zoom >= 1 ? 0 : smooth(Math.log(1 / zoom) / Math.log(pullBack));
}

/** How far the track's curves swell toward switchbacks (0..1): fully by about a week in view. */
export function exaggerationFor(zoom: number): number {
  return outness(zoom, 12);
}

/**
 * How far the camera has settled from facing along the track to its fixed
 * direction (0..1): fully by the time photos lie flat, so their mosaic is
 * square to the screen.
 */
export function fixedHeadingFor(zoom: number): number {
  return outness(zoom, 3);
}

/** How far the camera has tilted from the chase view toward looking down (0..1). */
export function overheadFor(zoom: number): number {
  return outness(zoom, 10);
}

/** Camera tilt below level (degrees): the default view (about 15% of the screen sky), fully zoomed in (near eye level), and overhead. */
export const DEFAULT_PITCH_DEG = 20;
export const CLOSE_PITCH_DEG = 3.5;
export const OVERHEAD_PITCH_DEG = 74;

/**
 * How far the camera looks down (radians): tilting up toward eye level as
 * it comes in from the default, and down smoothly all the way to
 * overhead as it pulls back.
 */
export function pitchFor(zoom: number): number {
  const deg =
    zoom >= 1
      ? DEFAULT_PITCH_DEG + (CLOSE_PITCH_DEG - DEFAULT_PITCH_DEG) * smooth(Math.log(zoom) / Math.log(MAX_ZOOM))
      : DEFAULT_PITCH_DEG + (OVERHEAD_PITCH_DEG - DEFAULT_PITCH_DEG) * overheadFor(zoom);
  return (deg * Math.PI) / 180;
}

/** Widest the track is drawn, as a multiple of its built width, when fully zoomed out (room permitting). */
export const MAX_WIDEN = 3;

/**
 * How much wider the track is drawn at this zoom: 1 until the overview,
 * growing to `most` fully zoomed out.
 */
export function widenFor(zoom: number, most = MAX_WIDEN): number {
  const t = zoom >= OVERVIEW_FROM_ZOOM ? 0 : smooth(Math.log(OVERVIEW_FROM_ZOOM / zoom) / Math.log(OVERVIEW_FROM_ZOOM / MIN_ZOOM));
  return 1 + (Math.max(1, most) - 1) * t;
}

/** Item names and hour labels fade out as the camera pulls back past this. */
export const LABELS_UNTIL_ZOOM = 1 / 2.5;
/** Beyond this, gems become dots, records go and photos lie flat. */
export const OVERVIEW_FROM_ZOOM = 1 / 4;

/**
 * How far photos have gone from floating round the track to lying flat
 * beside it (0..1): between halfway to the overview and the overview.
 */
export function photoFlatness(zoom: number): number {
  const a = Math.log(1 / 2);
  const b = Math.log(OVERVIEW_FROM_ZOOM);
  return smooth((Math.log(zoom) - a) / (b - a));
}

/**
 * Zoomed-out photo mosaic levels: about a week, about two and a half
 * weeks, and a month or more on screen. Within a level the mosaic's tile
 * size and layout are fixed, so photos stay put while you zoom and scroll;
 * they're laid out again only when the zoom crosses into another level.
 * `zoom` is the level's typical zoom (it sets the tile size), `until` the
 * zoom where the next level takes over, `perDay` the most photos a day
 * may offer (all shown near the camera, falling to `farPerDay` at the
 * edge of view), and `tile` a tile's long side as a share of the view's
 * distance.
 */
export const MOSAIC_LEVELS = [
  { zoom: 1 / 4, until: 1 / 6.5, perDay: 16, farPerDay: 4, tile: 0.13 },
  { zoom: 1 / 11, until: 1 / 20, perDay: 6, farPerDay: 6, tile: 0.08 },
  { zoom: 1 / 32, until: 0, perDay: 4, farPerDay: 4, tile: 0.08 },
] as const;

/** How far past a boundary the zoom must go before the level changes (so a pinch there doesn't flip it). */
const LEVEL_HYSTERESIS = 1.1;

/** The mosaic level (index into MOSAIC_LEVELS) for a zoom, staying at `current` near a boundary. */
export function mosaicLevel(zoom: number, current = -1): number {
  const plain = MOSAIC_LEVELS.findIndex((level) => zoom > level.until);
  if (current < 0 || current >= MOSAIC_LEVELS.length) return plain;
  const outer = MOSAIC_LEVELS[current].until;
  const inner = current > 0 ? MOSAIC_LEVELS[current - 1].until : Infinity;
  return zoom > outer / LEVEL_HYSTERESIS && zoom < inner * LEVEL_HYSTERESIS ? current : plain;
}
