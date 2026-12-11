import { describe, expect, it } from 'vitest';
import { haversineMeters, pairFixes, staySamples, toStays, togetherSpans, CHECKIN_STAY_MS, HISTORY_STAY_MS, TOGETHER_METERS, type Fix } from '../../src/services/proximity';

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
    // Photos 50 minutes apart: their stays (45 minutes) don't overlap.
    const samples = pairFixes([at(0), at(600)], [at(50, 0.01)]);
    // 600 minutes is too far from anything of theirs.
    expect(samples).toHaveLength(1);
    expect(samples[0].dt).toBe(50 * MIN);
    expect(samples[0].d).toBeGreaterThan(1000);
    expect(samples[0].t).toBe(T0 + 25 * MIN);
  });

  it('finds together spans: close in place and time, merged when near, named after a venue', () => {
    // I leave the café at 60 (seen far away), so my check-in's stay ends there.
    const mine = [at(0, 0, 'Cafe'), at(20), at(60, 0.05), at(300)];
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

  it('a check-in stands for a stay until you are seen elsewhere, up to eight hours', () => {
    const stays = toStays([at(0, 0, 'Home'), at(30), at(120, 0.05, 'Gym'), at(130, 0.05)]);
    expect(stays[0].until).toBe(T0 + 120 * MIN);
    expect(stays[2].until).toBe(T0 + 120 * MIN + CHECKIN_STAY_MS);
    // A photo stands for 45 minutes.
    expect(stays[1].until).toBe(T0 + 75 * MIN);
  });

  it('counts the whole time both of you were staying at the same place as together', () => {
    // I check in at home at noon; they take a photo there two and a half hours later.
    const mine = [at(0, 0, 'Home')];
    const theirs = [at(150, 0.0003)];
    const spans = togetherSpans(mine, theirs, pairFixes(mine, theirs));
    expect(spans).toHaveLength(1);
    expect(spans[0].start).toBeLessThanOrEqual(T0 + 150 * MIN);
    expect(spans[0].end).toBeGreaterThanOrEqual(T0 + 195 * MIN);
    expect(spans[0].place).toBe('Home');
    // Both checked in at home: together the whole evening, until one leaves.
    const evening = togetherSpans([at(0, 0, 'Home'), at(300, 0.05)], [at(10, 0, 'Home')]);
    expect(evening).toHaveLength(1);
    expect(evening[0].end - evening[0].start).toBeGreaterThan(4 * 60 * MIN);
    expect(evening[0].end).toBeLessThan(T0 + 330 * MIN);
  });

  it('takes a location-history visit as its whole span, and a history point for half an hour', () => {
    const visit: Fix = { ...at(0), kind: 'history', until: T0 + 14 * 60 * MIN };
    const point: Fix = { ...at(30, 0.05), kind: 'history' };
    const stays = toStays([visit, point]);
    // The visit holds its own end even though a point elsewhere came in meanwhile.
    expect(stays[0].until).toBe(T0 + 14 * 60 * MIN);
    expect(stays[1].until).toBe(T0 + 30 * MIN + HISTORY_STAY_MS);
  });

  it('pairs an overnight visit (longer than a check-in stay) with sightings late in it', () => {
    // My history: home from noon for 14 hours. Their photo at home 12 hours in.
    const mine: Fix[] = [{ ...at(0), kind: 'history', until: T0 + 14 * 60 * MIN }];
    const theirs: Fix[] = [at(12 * 60, 0.0003)];
    const samples = staySamples(theirs, mine);
    expect(samples.length).toBeGreaterThan(0);
    expect(Math.max(...samples.map((s) => s.d))).toBeLessThan(TOGETHER_METERS);
    const spans = togetherSpans(mine, theirs);
    expect(spans).toHaveLength(1);
    expect(spans[0].start).toBeLessThanOrEqual(T0 + 12 * 60 * MIN);
  });

  it('a photo of you together is a together moment, even with no location at all', () => {
    // Far apart by check-ins, but a photo of both at 120 minutes.
    const met = [{ t: T0 + 120 * MIN }];
    const samples = pairFixes([at(0)], [at(0, 0.5)], met);
    expect(samples.some((s) => s.t === T0 + 120 * MIN && s.d === 0 && s.dt === 0)).toBe(true);
    const spans = togetherSpans([at(0)], [at(0, 0.5)], samples);
    expect(spans).toHaveLength(1);
    expect(spans[0].start).toBeLessThan(T0 + 120 * MIN);
    expect(spans[0].end).toBeGreaterThan(T0 + 120 * MIN);
    // With no sightings at all either side, the photo alone still counts.
    expect(togetherSpans([], [], pairFixes([], [], met))).toHaveLength(1);
  });
});
