import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { albumStretches, RECORD_WINDOW, RESTING_ANGLE, recordAngle, recordQuaternion } from '../../../src/pages/timeline3d/records';
import { trackFrame } from '../../../src/pages/timeline3d/track';

const T = Date.parse('2026-12-05T20:00:00Z');
const at = (min: number) => new Date(T + min * 60_000).toISOString();

describe('albumStretches', () => {
  it('groups consecutive plays from one album, in play order', () => {
    const runs = albumStretches([
      { played_at: at(8), track_length: 240, listened_for: null, album_ref: 'b', art_id: 'B' },
      { played_at: at(0), track_length: 240, listened_for: null, album_ref: 'a', art_id: 'A' },
      { played_at: at(4), track_length: 240, listened_for: null, album_ref: 'a', art_id: 'A' },
      { played_at: at(12), track_length: 240, listened_for: null, album_ref: 'a', art_id: 'A' },
    ]);
    // Back to album a later is a new run.
    expect(runs.map((r) => r.artId)).toEqual(['A', 'B', 'A']);
    expect(runs[0]).toEqual({ start: T, end: T + 8 * 60_000, artId: 'A' });
    expect(runs[2].end).toBe(T + 16 * 60_000);
  });

  it('ends a play at the next one, at its listened length, or a typical song length', () => {
    const runs = albumStretches([
      { played_at: at(0), track_length: 600, listened_for: null, album_ref: 'a', art_id: null },
      { played_at: at(2), track_length: 600, listened_for: 90, album_ref: 'b', art_id: 'B' },
      { played_at: at(10), track_length: null, listened_for: null, album_ref: 'c', art_id: null },
    ]);
    expect(runs[0].end).toBe(T + 2 * 60_000); // cut off by the next play
    expect(runs[1].end).toBe(T + 2 * 60_000 + 90_000); // listened for 90 s
    expect(runs[2].end).toBe(T + 10 * 60_000 + 210_000); // no length: a typical song
    expect(runs[0].artId).toBeNull();
  });

  it('never merges plays with no album', () => {
    const runs = albumStretches([
      { played_at: at(0), track_length: 200, listened_for: null, album_ref: null },
      { played_at: at(4), track_length: 200, listened_for: null, album_ref: null },
    ]);
    expect(runs).toHaveLength(2);
  });
});

describe('record pose', () => {
  it('lies flat ahead of the reading spot, eases up to its resting lean, and stays there', () => {
    // Still to come: flat.
    expect(recordAngle(5 + RECORD_WINDOW, 5)).toBeCloseTo(0);
    expect(recordAngle(5 + RECORD_WINDOW * 3, 5)).toBe(0);
    // At and past the spot: resting.
    expect(recordAngle(5, 5)).toBeCloseTo(RESTING_ANGLE);
    expect(recordAngle(-20, 5)).toBe(RESTING_ANGLE);
    // Rising never overshoots, and eases in: most of the rise happens early,
    // the last part slowly.
    let prev = 0;
    for (let d = RECORD_WINDOW; d >= 0; d -= 0.05) {
      const a = recordAngle(5 + d, 5);
      expect(a).toBeGreaterThanOrEqual(prev - 1e-9);
      expect(a).toBeLessThanOrEqual(RESTING_ANGLE + 1e-9);
      prev = a;
    }
    expect(recordAngle(5 + RECORD_WINDOW / 2, 5)).toBeGreaterThan(RESTING_ANGLE * 0.8);
    expect(RESTING_ANGLE).toBeGreaterThan(Math.PI / 3);
    expect(RESTING_ANGLE).toBeLessThan(Math.PI / 2);
  });

  it('faces up when flat and back toward the camera when upright', () => {
    const t = Date.UTC(2026, 0, 1);
    const frame = trackFrame(t, t, 2);
    const normal = (angle: number) => new THREE.Vector3(0, 0, 1).applyQuaternion(recordQuaternion(frame, angle));
    const along = (angle: number) => new THREE.Vector3(0, 1, 0).applyQuaternion(recordQuaternion(frame, angle));
    expect(normal(0).y).toBeGreaterThan(0.9); // cover up
    expect(along(0).z).toBeLessThan(-0.9); // lies forward along the track
    expect(normal(Math.PI / 2).z).toBeGreaterThan(0.9); // faces the camera (at +z)
    expect(along(Math.PI / 2).y).toBeGreaterThan(0.9); // stands up
  });
});
