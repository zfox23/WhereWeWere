/**
 * Things drawn on the track besides check-ins: the heart rate lane, sleep
 * stage colours, music sessions' album covers. The page supplies them from
 * its own data; the scene asks for them a day at a time.
 */

import type * as THREE from 'three';
import type { TrackItem } from '../items';
import type { Interval, LaneLayout } from '../laneLayout';
import type { TrackFrame } from '../track';

export interface ExtrasContext {
  /** Index of a lane (by id) among the shown lanes, or -1 when hidden. */
  laneIndex: (id: string) => number;
  /** Lane widths and centres along the track. */
  layout: LaneLayout;
  unitsPerHour: number;
  laneColor: (id: string) => THREE.Color | undefined;
  /**
   * Make a mesh a record (see records.ts): hinged at `at` on the track at
   * `frame`, it lies flat until the reading spot and then eases up to a
   * propped lean. Its geometry must be hinged on its bottom edge.
   */
  addRecord: (mesh: THREE.Mesh, at: number, frame: TrackFrame) => void;
}

export interface SceneExtras {
  /**
   * Add a day's extra objects to `group` (positions relative to `dayStart`,
   * in track space, see trackFrame). They're decoration: not tappable.
   * Returns what to dispose when the day is rebuilt or dropped.
   */
  buildDay?: (group: THREE.Group, dayStart: number, dayEnd: number, ctx: ExtrasContext) => { dispose: () => void };
  /** Busy stretches for an extra lane (e.g. when there is heart rate data), so it widens there. */
  laneIntervals?: (laneId: string) => Interval[];
  /**
   * Album covers along a music session's bar: one record per run of plays
   * from one album (see records.ts), with a same-origin image or null.
   */
  recordsFor?: (item: TrackItem) => { start: number; end: number; image: string | null }[] | null;
  /** Per-moment color for a span's bar (e.g. sleep stages), or null for the lane color. */
  spanColor?: (item: TrackItem) => ((t: number) => THREE.Color) | null;
}

/** One person's extras on the 3D view: theirs are on lanes named `${prefix}${laneId}` (see personLaneId). */
export interface PersonExtras {
  /** '' for the main track's person; `@<id>/` for someone beside it. */
  prefix: string;
  extras: SceneExtras | null | undefined;
}

/** Which person an item or lane belongs to, by its lane id's prefix. */
function owning(people: PersonExtras[], laneId: string): PersonExtras | undefined {
  return people.find((p) => (p.prefix ? laneId.startsWith(p.prefix) : !laneId.startsWith('@')));
}

/**
 * Everyone's extras as one: each person's are asked about their own lanes
 * and items, by their own lane ids (the prefix taken off).
 */
export function combineExtras(people: PersonExtras[]): SceneExtras {
  const strip = (p: PersonExtras, id: string) => id.slice(p.prefix.length);
  return {
    laneIntervals: (laneId) => {
      const p = owning(people, laneId);
      return p?.extras?.laneIntervals?.(strip(p, laneId)) ?? [];
    },
    recordsFor: (item) => {
      const p = owning(people, item.type);
      return p?.extras?.recordsFor?.({ ...item, type: strip(p, item.type) }) ?? null;
    },
    spanColor: (item) => {
      const p = owning(people, item.type);
      return p?.extras?.spanColor?.({ ...item, type: strip(p, item.type) }) ?? null;
    },
    buildDay: (group, dayStart, dayEnd, ctx) => {
      const parts = people.map((p) =>
        p.extras?.buildDay?.(group, dayStart, dayEnd, {
          ...ctx,
          laneIndex: (id) => ctx.laneIndex(p.prefix + id),
          laneColor: (id) => ctx.laneColor(p.prefix + id),
        }),
      );
      return { dispose: () => parts.forEach((d) => d?.dispose()) };
    },
  };
}
