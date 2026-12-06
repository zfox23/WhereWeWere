/**
 * The 3D timeline's place in the URL: `at` (the camera's moment, local time,
 * to the minute; a bare date opens at that day's midday) and `zoom` (units
 * per hour, when not the default). The page keeps them current as you move,
 * so the back button returns to the same spot and the address is a
 * permalink.
 */

import { DEFAULT_UNITS_PER_HOUR } from './timeScale';

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar date, YYYY-MM-DD. */
export function dayParam(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local time to the minute, YYYY-MM-DDTHH:MM. */
export function atParam(ms: number): string {
  const d = new Date(ms);
  return `${dayParam(ms)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The moment an `at` value names, in local time, or null. */
export function parseAt(value: string | null): number | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi] = m;
  // A bare date opens at midday, so the whole day is on the near track.
  const t = new Date(+y, +mo - 1, +d, h === undefined ? 12 : +h, mi === undefined ? 0 : +mi).getTime();
  return Number.isFinite(t) ? t : null;
}

export function parseZoom(value: string | null): number | null {
  const n = Number(value);
  return value && Number.isFinite(n) && n > 0 ? n : null;
}

/** The URL's view params for a camera moment and zoom (zoom omitted at the default). */
export function viewParams(cameraMs: number, unitsPerHour: number): { at: string; zoom: string | null } {
  const zoom = Math.abs(unitsPerHour - DEFAULT_UNITS_PER_HOUR) < 1e-3 ? null : String(Math.round(unitsPerHour * 1000) / 1000);
  return { at: atParam(cameraMs), zoom };
}

/** A search string without the view params (e.g. for the list timeline). */
export function withoutViewParams(search: string): string {
  const params = new URLSearchParams(search);
  params.delete('at');
  params.delete('zoom');
  const s = params.toString();
  return s ? `?${s}` : '';
}
