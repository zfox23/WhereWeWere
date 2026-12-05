import { describe, expect, it } from 'vitest';
import { dayEnergies, ENERGY_BASELINE_DAYS, percentileRank } from '../../src/services/dayEnergy';
import { addDays } from '../../src/services/daySummaryHelpers';
import type { DaySummaries } from '../../src/services/daySummary';

function stat(key: string, value: number) {
  return { key, label: key, value, display: String(value) };
}

/** A baseline of identical ordinary days before `date`, plus the day itself. */
function history(date: string, ordinary: DaySummaries[string], day: DaySummaries[string]): DaySummaries {
  const out: DaySummaries = {};
  for (let i = 1; i <= ENERGY_BASELINE_DAYS; i++) out[addDays(date, -i)] = ordinary;
  out[date] = day;
  return out;
}

describe('percentileRank', () => {
  it('ranks against the baseline, ties counting half', () => {
    const base = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(percentileRank(11, base)).toBe(1);
    expect(percentileRank(5, base)).toBeCloseTo(0.45);
    expect(percentileRank(0, base)).toBe(0);
  });

  it('guesses the middle with too little history', () => {
    expect(percentileRank(3, [1, 2])).toBe(0.5);
  });
});

describe('dayEnergies', () => {
  const date = '2026-12-03';
  const ordinary = {
    health: { stats: [stat('steps', 6000), stat('active_kcal', 300), stat('workout_minutes', 0)] },
    location: { stats: [stat('places', 2)] },
    music: { stats: [stat('minutes', 60)] },
    mood: { stats: [stat('entries', 1)] },
  } as unknown as DaySummaries[string];

  it('a big day scores near 1, an ordinary day in the middle, an empty day 0', () => {
    const big = {
      health: { stats: [stat('steps', 25000), stat('active_kcal', 1200), stat('workout_minutes', 90)] },
      location: { stats: [stat('places', 7)] },
      music: { stats: [stat('minutes', 200)] },
      mood: { stats: [stat('entries', 3)] },
    } as unknown as DaySummaries[string];
    expect(dayEnergies(history(date, ordinary, big), [date])[date].score).toBe(1);
    expect(dayEnergies(history(date, ordinary, ordinary), [date])[date].score).toBeCloseTo(0.5);
    const empty = dayEnergies(history(date, ordinary, {}), [date])[date];
    expect(empty.score).toBe(0);
    // No watch data: movement is unknown, not zero.
    expect(empty.parts.movement).toBeUndefined();
    expect(empty.parts.places).toBe(0);
  });

  it('movement takes the strongest of its stats', () => {
    const walk = { ...ordinary, tracks: { stats: [stat('moving_minutes', 30)] } } as unknown as DaySummaries[string];
    const hike = { ...ordinary, tracks: { stats: [stat('moving_minutes', 240)] } } as unknown as DaySummaries[string];
    expect(dayEnergies(history(date, walk, hike), [date])[date].parts.movement).toBe(1);
  });
});
