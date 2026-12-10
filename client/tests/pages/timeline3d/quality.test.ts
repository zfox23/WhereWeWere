import { describe, expect, it } from 'vitest';
import { PHONE_START_LEVEL, pixelRatioFor, QUALITY_LEVELS, QualityGovernor } from '../../../src/pages/timeline3d/scene/quality';

/** Feed one full decision (warmup or a window) of frames at `dt` seconds. */
function frames(g: QualityGovernor, dt: number, n = 90) {
  for (let i = 0; i < n; i++) g.sample(dt);
}

describe('quality levels', () => {
  it('supersamples a plain desktop screen at the top, never past twice the CSS resolution', () => {
    expect(pixelRatioFor(QUALITY_LEVELS[0], 1)).toBe(1.5);
    expect(pixelRatioFor(QUALITY_LEVELS[0], 2)).toBe(2);
    expect(pixelRatioFor(QUALITY_LEVELS[1], 1)).toBe(1);
    expect(QUALITY_LEVELS[0].samples).toBeGreaterThan(0);
    expect(QUALITY_LEVELS[PHONE_START_LEVEL]).toMatchObject({ samples: 0, supersample: 1, bloom: true, hdr: false, smaa: false });
    // The HDR look and extra smoothing only where multisampling is.
    for (const level of QUALITY_LEVELS) expect(level.hdr).toBe(level.samples > 0);
    for (const level of QUALITY_LEVELS) expect(level.smaa).toBe(level.samples > 0);
  });
});

describe('QualityGovernor', () => {
  it('steps down when slow and back up when fast for a while', () => {
    const changes: number[] = [];
    const g = new QualityGovernor((level) => changes.push(QUALITY_LEVELS.indexOf(level)));
    frames(g, 1 / 60, 45); // warmup
    frames(g, 1 / 20); // slow
    expect(g.levelIndex).toBe(1);
    frames(g, 1 / 60, 45);
    frames(g, 1 / 60, 90 * 2);
    expect(g.levelIndex).toBe(1);
    frames(g, 1 / 60);
    expect(g.levelIndex).toBe(0);
    expect(changes).toEqual([1, 0]);
  });

  it('stops trying a level that proved too slow twice', () => {
    const g = new QualityGovernor(() => {});
    for (let attempt = 0; attempt < 2; attempt++) {
      frames(g, 1 / 60, 45);
      frames(g, 1 / 20);
      expect(g.levelIndex).toBe(1);
      frames(g, 1 / 60, 45);
      frames(g, 1 / 60, 90 * 3);
    }
    // Back at 0 after the first failure, slow again, now kept at 1 for good.
    expect(g.levelIndex).toBe(1);
    frames(g, 1 / 60, 90 * 10);
    expect(g.levelIndex).toBe(1);
  });

  it('never climbs above where it started (phones)', () => {
    const g = new QualityGovernor(() => {}, PHONE_START_LEVEL);
    frames(g, 1 / 60, 45 + 90 * 10);
    expect(g.levelIndex).toBe(PHONE_START_LEVEL);
  });
});
