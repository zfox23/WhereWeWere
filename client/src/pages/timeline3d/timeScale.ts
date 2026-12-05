/**
 * Time ↔ distance on the 3D timeline.
 *
 * Time maps linearly to distance along the track: `unitsPerHour` world units
 * per hour. Distances are measured from an origin moment (the page load), so
 * numbers stay small enough for the GPU's 32-bit floats near the camera.
 */

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

/** Length of the "near" stretch of track in front of the camera, in world units. */
export const NEAR_UNITS = 48;

/** Default zoom: about one day fills the near stretch. */
export const DEFAULT_UNITS_PER_HOUR = NEAR_UNITS / 24;
/** Zoomed all the way out: about two weeks near the camera. */
export const MIN_UNITS_PER_HOUR = NEAR_UNITS / (24 * 14);
/** Zoomed all the way in: about two hours near the camera. */
export const MAX_UNITS_PER_HOUR = NEAR_UNITS / 2;

export function clampZoom(unitsPerHour: number): number {
  if (!Number.isFinite(unitsPerHour)) return DEFAULT_UNITS_PER_HOUR;
  return Math.min(MAX_UNITS_PER_HOUR, Math.max(MIN_UNITS_PER_HOUR, unitsPerHour));
}

/** Distance along the track of moment `ms`, relative to `originMs`. */
export function distanceAt(ms: number, originMs: number, unitsPerHour: number): number {
  return ((ms - originMs) / HOUR_MS) * unitsPerHour;
}

/** Moment at distance `s` along the track (inverse of distanceAt). */
export function timeAt(s: number, originMs: number, unitsPerHour: number): number {
  return originMs + (s / unitsPerHour) * HOUR_MS;
}

/** Hours of time that fit in the near stretch at this zoom. */
export function nearHours(unitsPerHour: number): number {
  return NEAR_UNITS / unitsPerHour;
}

/** Local midnight (browser timezone) at or before `ms`. */
export function startOfLocalDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** The local midnight after `dayStart`. */
export function nextLocalDay(dayStart: number): number {
  const d = new Date(dayStart);
  d.setDate(d.getDate() + 1);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
