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

/** How far the camera has tilted from the chase view toward looking down (0..1). */
export function overheadFor(zoom: number): number {
  return outness(zoom, 10);
}

/** Widest the track is drawn, as a multiple of its built width, when fully zoomed out (room permitting). */
export const MAX_WIDEN = 2.5;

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
