/**
 * Which stretches of time to load around the camera.
 *
 * Check-ins load in fixed 7-day windows (aligned to a fixed epoch, so a
 * window's key never changes). The timeline API filters by each item's local
 * date, so a window's request asks for one extra day on each side and the
 * results are de-duplicated by type and id.
 */

import { DAY_MS } from './timeScale';

export const WINDOW_DAYS = 7;
export const WINDOW_MS = WINDOW_DAYS * DAY_MS;

/** Key of the window holding moment `ms`. */
export function windowKey(ms: number): number {
  return Math.floor(ms / WINDOW_MS);
}

/** Start and end (exclusive) of window `key`. */
export function windowRange(key: number): { start: number; end: number } {
  return { start: key * WINDOW_MS, end: (key + 1) * WINDOW_MS };
}

function isoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** `from`/`to` date params for window `key`, padded by a day each side. */
export function windowDateParams(key: number): { from: string; to: string } {
  const { start, end } = windowRange(key);
  return { from: isoDate(start - DAY_MS), to: isoDate(end) };
}

/**
 * Windows to have loaded with the camera at `cameraMs`, looking `aheadMs`
 * toward the present and `behindMs` into the past. One extra window on each
 * side is prefetched; nothing after `nowMs`'s window is requested.
 */
export function windowsToLoad(cameraMs: number, aheadMs: number, behindMs: number, nowMs: number): number[] {
  const first = windowKey(cameraMs - behindMs) - 1;
  const last = Math.min(windowKey(cameraMs + aheadMs) + 1, windowKey(nowMs));
  const keys: number[] = [];
  for (let k = last; k >= first; k--) keys.push(k);
  return keys;
}

/** Loaded windows far enough from the camera to drop. */
export function windowsToEvict(loaded: Iterable<number>, wanted: number[], keepMargin = 2): number[] {
  if (wanted.length === 0) return [];
  const min = Math.min(...wanted) - keepMargin;
  const max = Math.max(...wanted) + keepMargin;
  return [...loaded].filter((k) => k < min || k > max);
}
