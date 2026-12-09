import { describe, expect, it } from 'vitest';
import { haversineMeters, pairFixes, togetherSpans, TOGETHER_METERS, type Fix } from '../../src/services/proximity';

const MIN = 60_000;
const T0 = Date.UTC(2025, 2, 1, 12);
// About 111 m per 0.001° of latitude.
const at = (minutes: number, latOffset = 0, place?: string): Fix => ({ t: T0 + minutes * MIN, lat: 51.5 + latOffset, lng: -0.1, place });

describe('proximity', () => {
  it('measures distance on the globe', () => {
    expect(haversineMeters({ lat: 51.5, lng: -0.1 }, { lat: 51.501, lng: -0.1 })).toBeGreaterThan(105);
    expect(haversineMeters({ lat: 51.5, lng: -0.1 }, { lat: 51.501, lng: -0.1 })).toBeLessThan(115);
  });

  it('pairs each sighting with the nearest of the other person, within three hours', () => {
    const samples = pairFixes([at(0), at(600)], [at(10, 0.01)]);
    // 600 minutes is too far from anything of theirs.
    expect(samples).toHaveLength(1);
    expect(samples[0].dt).toBe(10 * MIN);
    expect(samples[0].d).toBeGreaterThan(1000);
    expect(samples[0].t).toBe(T0 + 5 * MIN);
  });

  it('finds together spans: close in place and time, merged when near, named after a venue', () => {
    const mine = [at(0, 0, 'Cafe'), at(20), at(300)];
    const theirs = [at(5, 0.0005), at(25, 0.0005), at(240, 0.0005)];
    const spans = togetherSpans(mine, theirs);
    // 0-25 is one span; 240 vs 300 is 60 minutes apart: not "the same time".
    expect(spans).toHaveLength(1);
    expect(spans[0].place).toBe('Cafe');
    expect(spans[0].start).toBeLessThanOrEqual(T0);
    expect(spans[0].end).toBeGreaterThanOrEqual(T0 + 25 * MIN);
    expect(spans[0].closest).toBeLessThan(TOGETHER_METERS);
  });

  it("doesn't count being far apart at the same time", () => {
    expect(togetherSpans([at(0)], [at(0, 0.01)])).toEqual([]);
  });
});
