/**
 * Files handed to the Data page from elsewhere (a toy's drop zone, for
 * files the toy doesn't use). Data takes them once, on its next mount, and
 * routes them as if they'd been dropped there.
 */

import type { DroppedEntry } from './collectDropped';

let pending: DroppedEntry[] | null = null;

export function handOffToData(entries: DroppedEntry[]): void {
  pending = entries.length ? entries : null;
}

export function takePendingDrop(): DroppedEntry[] | null {
  const out = pending;
  pending = null;
  return out;
}
