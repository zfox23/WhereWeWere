import { describe, expect, it } from 'vitest';
import { hopOf } from '../../ui/band/sprite';
import { beatPhase, estimateBeat } from '../../ui/band/tempo';

/** A drum loop: kicks on the beat, hats on the off-beats, over a quiet noise bed. */
function loop(bpm: number, offset: number, seconds = 30, sr = 22050): Float32Array {
  const out = new Float32Array(seconds * sr);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < out.length; i++) out[i] = 0.02 * rnd();
  const period = 60 / bpm;
  for (let t = offset; t < seconds; t += period) {
    const k = Math.round(t * sr);
    for (let j = 0; j < sr * 0.12 && k + j < out.length; j++) out[k + j] += 0.8 * Math.exp(-j / (sr * 0.03)) * Math.sin((2 * Math.PI * 60 * j) / sr);
    const h = Math.round((t + period / 2) * sr);
    for (let j = 0; j < sr * 0.03 && h + j < out.length; j++) out[h + j] += 0.15 * Math.exp(-j / (sr * 0.005)) * rnd();
  }
  return out;
}

describe('band class tempo', () => {
  for (const [bpm, offset] of [
    [128, 0.21],
    [90, 0.5],
    [140, 0.05],
    [75, 0.4],
  ]) {
    it(`hears ${bpm} BPM and where its beats fall`, () => {
      const b = estimateBeat(loop(bpm, offset), 22050)!;
      expect(b.bpm).toBeGreaterThan(bpm * 0.98);
      expect(b.bpm).toBeLessThan(bpm * 1.02);
      // A beat lands within 30 ms of a real one.
      // A beat lands within 30 ms of a real one, at the start and the end.
      for (const t of [offset, offset + Math.floor((29 - offset) * (bpm / 60)) * (60 / bpm)]) {
        const ph = beatPhase(b, t);
        expect(Math.abs(ph - Math.round(ph)) * (60 / b.bpm)).toBeLessThan(0.03);
      }
    });
  }

  it('takes a fast song at half-time', () => {
    const b = estimateBeat(loop(174, 0.3), 22050)!;
    expect(Math.abs(b.bpm - 87)).toBeLessThan(1.5);
  });

  it('finds no beat in silence or a too-short clip', () => {
    expect(estimateBeat(new Float32Array(22050 * 10), 22050)).toBeNull();
    expect(estimateBeat(loop(120, 0, 2), 22050)).toBeNull();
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
