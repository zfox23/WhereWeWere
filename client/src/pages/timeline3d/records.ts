/**
 * Album covers on a music session's bar, like flicking through records in a
 * crate. Each run of consecutive plays from one album is a record standing
 * at the time the run started, as wide as the bar and hinged on its near
 * edge. Ahead of the reading spot (a third of the way up the screen) it
 * lies flat on the bar, cover up; as it nears the spot it tilts up until it
 * stands facing the camera, and once past it stays propped up at a resting
 * lean, like flicked-through sleeves in a crate. The angle follows the
 * scroll exactly.
 */

import * as THREE from 'three';
import type { TrackFrame } from './track';

/** A play, as the session tracks route returns it. */
export interface SessionPlay {
  played_at: string;
  track_length: number | null;
  listened_for: number | null;
  album_ref?: string | null;
  art_id?: string | null;
}

export interface AlbumStretch {
  start: number;
  end: number;
  /** Cover id (music_albums), or null when the album has no cover. */
  artId: string | null;
}

/** A play's length when it has none on file (a typical song). */
const DEFAULT_PLAY_S = 210;

/**
 * Runs of consecutive plays from the same album, in play order. A play runs
 * until the next one starts or for its length, whichever comes first.
 */
export function albumStretches(plays: SessionPlay[]): AlbumStretch[] {
  const sorted = plays
    .map((p) => ({ ...p, t: Date.parse(p.played_at) }))
    .filter((p) => Number.isFinite(p.t))
    .sort((a, b) => a.t - b.t);
  const out: (AlbumStretch & { ref: string | null })[] = [];
  sorted.forEach((p, i) => {
    const seconds = p.listened_for ?? p.track_length ?? DEFAULT_PLAY_S;
    const next = sorted[i + 1]?.t ?? Infinity;
    const end = Math.max(p.t, Math.min(next, p.t + Math.max(0, seconds) * 1000));
    const ref = p.album_ref ?? null;
    const last = out[out.length - 1];
    if (last && last.ref === ref && ref !== null) {
      last.end = Math.max(last.end, end);
      last.artId = last.artId ?? p.art_id ?? null;
    } else {
      out.push({ start: p.t, end, artId: p.art_id ?? null, ref });
    }
  });
  return out.map(({ start, end, artId }) => ({ start, end, artId }));
}

/** World units ahead of the reading spot over which a record rises. */
export const RECORD_WINDOW = 1.6;
/** World units past the spot over which it settles back to its resting lean. */
const SETTLE_WINDOW = 0.5;
/**
 * The angle a record rests at once it has passed the reading spot: mostly
 * propped up, leaning about 20° forward like a sleeve in a crate, so records
 * you've flicked past stand as a stack instead of piling up flat.
 */
export const RESTING_ANGLE = (70 * Math.PI) / 180;

function smoothstep(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

/**
 * How far a record is raised (0 = flat, π/2 = upright), from how far ahead of
 * the camera it is and where the reading spot is (both in world units).
 * Ahead of the spot (still to come as you scroll toward the present) it lies
 * flat and rises as it nears the spot; past the spot it settles back to the
 * resting lean and stays propped up.
 */
export function recordAngle(ahead: number, spotAhead: number): number {
  const d = ahead - spotAhead;
  if (d >= 0) return (Math.PI / 2) * (1 - smoothstep(d / RECORD_WINDOW));
  return Math.PI / 2 - (Math.PI / 2 - RESTING_ANGLE) * smoothstep(-d / SETTLE_WINDOW);
}

const basis = new THREE.Matrix4();
const xAxis = new THREE.Vector3();
const yAxis = new THREE.Vector3();
const zAxis = new THREE.Vector3();

/**
 * The record's orientation raised by `angle` on the track at `frame`. Its
 * plane's local y runs from the hinge along the cover: forward along the
 * track when flat, straight up when upright; its face points up when flat
 * and back toward the camera when upright.
 */
export function recordQuaternion(frame: TrackFrame, angle: number, out = new THREE.Quaternion()): THREE.Quaternion {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const { tangent: t, up: u, right: r } = frame;
  xAxis.set(r.x, r.y, r.z);
  yAxis.set(t.x * c + u.x * s, t.y * c + u.y * s, t.z * c + u.z * s);
  zAxis.crossVectors(xAxis, yAxis);
  basis.makeBasis(xAxis, yAxis, zAxis);
  return out.setFromRotationMatrix(basis);
}
