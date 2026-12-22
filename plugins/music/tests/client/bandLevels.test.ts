import { describe, expect, it } from 'vitest';
import { analyseLevels, levelsAt, packLevels, unpackLevels } from '../../ui/band/levels';

const RATE = 22050;
/** `seconds` of sound from f(t). */
const sound = (seconds: number, f: (t: number) => number) => Float32Array.from({ length: seconds * RATE }, (_, i) => f(i / RATE));
const tone = (hz: number) => (t: number) => 0.5 * Math.sin(2 * Math.PI * hz * t);

describe('band class levels', () => {
  it('tells bass, middle and high apart', () => {
    // A low, a middle and a high tone, one after another.
    const l = analyseLevels(sound(9, (t) => tone(t < 3 ? 60 : t < 6 ? 900 : 8000)(t)), RATE);
    const [low, mid, high] = [1.5, 4.5, 7.5].map((t) => levelsAt(l, t));
    expect(low[0]).toBeGreaterThan(0.8);
    expect(low[1]).toBeLessThan(0.3);
    expect(mid[1]).toBeGreaterThan(0.8);
    expect(mid[0]).toBeLessThan(0.2);
    expect(high[2]).toBeGreaterThan(0.8);
    expect(high[1]).toBeLessThan(0.3);
  });

  it('gives a quiet verse less energy than the chorus after it, and keeps a loud song up throughout', () => {
    const song = analyseLevels(sound(20, (t) => (t < 10 ? 0.15 : 1) * tone(220)(t)), RATE);
    expect(levelsAt(song, 4)[3]).toBeLessThan(0.35);
    expect(levelsAt(song, 16)[3]).toBeGreaterThan(0.8);
    const steady = analyseLevels(sound(10, tone(220)), RATE);
    expect(levelsAt(steady, 5)[3]).toBeGreaterThan(0.6);
  });

  it('is silent for silence, and survives being stored', () => {
    expect([...analyseLevels(new Float32Array(RATE), RATE).data].every((v) => v === 0)).toBe(true);
    const l = analyseLevels(sound(3, tone(100)), RATE);
    const back = unpackLevels(packLevels(l))!;
    expect(back.data.length).toBe(l.data.length);
    back.data.forEach((v, i) => expect(Math.abs(v - l.data[i])).toBeLessThan(0.01));
    expect(unpackLevels('abc')).toBeNull();
    expect(unpackLevels(null)).toBeNull();
  });
});
