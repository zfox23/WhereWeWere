import { describe, expect, it } from 'vitest';
import { analyseBeats, beatPhase } from '../../ui/band/beat';
import { hopOf } from '../../ui/band/sprite';

const SR = 22050;

/** Seeded noise in -1..1. */
function noise(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
}

/**
 * A house-style loop: a kick on every beat and, loud and bright, an open hat
 * on every off-beat (hiss above a few kHz: far more of the spectrum than the kick).
 */
function loop(bpm: number, offset: number, seconds = 30): Float32Array {
  const out = new Float32Array(seconds * SR);
  const rnd = noise(7);
  for (let i = 0; i < out.length; i++) out[i] = 0.02 * rnd();
  const period = 60 / bpm;
  for (let t = offset; t < seconds; t += period) {
    const k = Math.round(t * SR);
    for (let j = 0; j < SR * 0.12 && k + j < out.length; j++) out[k + j] += 0.8 * Math.exp(-j / (SR * 0.03)) * Math.sin((2 * Math.PI * 60 * j) / SR);
    const h = Math.round((t + period / 2) * SR);
    let a = 0;
    let b = 0;
    for (let j = 0; j < SR * 0.08 && h + j < out.length; j++) {
      // Noise, differenced twice: a high-pass.
      const x = rnd();
      out[h + j] += 0.3 * Math.exp(-j / (SR * 0.02)) * (x - 2 * a + b) * 0.25;
      b = a;
      a = x;
    }
  }
  return out;
}

describe('band class beats', () => {
  // (Slower than ~100 BPM with hats this loud, the hats' rate can win: a
  // known limit, as on a few real songs.)
  for (const [bpm, offset] of [
    [128, 0.21],
    [110, 0.5],
    [140, 0.05],
    [174, 0.3],
    [100, 0.4],
  ]) {
    it(`hears ${bpm} BPM and puts the beats on the kicks, not the off-beat hats`, () => {
      const g = analyseBeats(loop(bpm, offset), SR)!;
      expect(g.bpm).toBeGreaterThan(bpm * 0.98);
      expect(g.bpm).toBeLessThan(bpm * 1.02);
      const period = 60 / bpm;
      for (const b of g.beats) {
        const k = Math.round((b - offset) / period);
        // On a kick (a sharp one from silence reads a little late, as heard kicks don't).
        expect(Math.abs(b - (offset + k * period))).toBeLessThan(0.045);
      }
      expect(g.beats.length).toBeGreaterThan(((30 - 2) * bpm) / 60 - 4);
    });
  }

  it('finds no beat in silence, steady noise, or a too-short clip', () => {
    expect(analyseBeats(new Float32Array(SR * 10), SR)).toBeNull();
    const rnd = noise(3);
    expect(analyseBeats(Float32Array.from({ length: SR * 20 }, () => 0.3 * rnd()), SR)).toBeNull();
    expect(analyseBeats(loop(120, 0, 2), SR)).toBeNull();
  });

  it('counts beats through the grid, following a drifting band', () => {
    const grid = { bpm: 120, beats: [1, 1.5, 2.1, 2.6] };
    expect(beatPhase(grid, 1)).toBe(0);
    expect(beatPhase(grid, 1.25)).toBeCloseTo(0.5);
    expect(beatPhase(grid, 1.8)).toBeCloseTo(1.5); // a longer beat
    expect(beatPhase(grid, 2.85)).toBeCloseTo(3.5); // on past the last, at the tempo
    expect(beatPhase(grid, 0.75)).toBeCloseTo(-0.5); // and before the first
  });
});

describe('band class dancing', () => {
  it('lands on the beat and hops highest between, higher when louder', () => {
    expect(hopOf({ phase: 3, amount: 1 })).toBe(0);
    expect(hopOf({ phase: 3.5, amount: 1 })).toBe(2);
    expect(hopOf({ phase: 3.5, amount: 0.2 })).toBe(1);
    expect(hopOf({ phase: 3.5, amount: 0 })).toBe(0);
    expect(hopOf(null)).toBe(0);
  });
});
