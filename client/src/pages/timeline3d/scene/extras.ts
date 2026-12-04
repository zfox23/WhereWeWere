/**
 * Things drawn on the track besides check-ins: the heart rate lane, the
 * photo lane, sleep stage colors. The page supplies them from its own data;
 * the scene asks for them a day at a time.
 */

import type * as THREE from 'three';
import type { TrackItem } from '../items';

export interface ExtrasContext {
  /** Index of a lane (by id) among the shown lanes, or -1 when hidden. */
  laneIndex: (id: string) => number;
  laneCount: number;
  unitsPerHour: number;
  laneColor: (id: string) => THREE.Color | undefined;
}

export interface SceneExtras {
  /**
   * Add a day's extra objects to `group` (positions relative to `dayStart`,
   * see trackFrame). Objects that can be clicked carry `userData.keys`.
   * Returns what to dispose when the day is rebuilt or dropped.
   */
  buildDay?: (group: THREE.Group, dayStart: number, dayEnd: number, ctx: ExtrasContext) => { dispose: () => void };
  /** Per-moment color for a span's bar (e.g. sleep stages), or null for the lane color. */
  spanColor?: (item: TrackItem) => ((t: number) => THREE.Color) | null;
}
