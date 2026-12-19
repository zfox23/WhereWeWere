import { describe, it, expect } from 'vitest';
import { scoreLookback } from '../../src/services/future/lookback';
import type { ForecastResult, SnapshotEvent } from '../../src/services/future/parse';

const ev = (id: string, date: string): SnapshotEvent => ({
  id, plugin: 'calendar', alias: id, title: `Event ${id}`, date, time: '10:00', end_time: '11:00', all_day: false,
  last_date: null, location: null, calendar: null, series_key: id, recurring: false,
});

const forecast: ForecastResult = {
  headline: 'h',
  agenda: [
    { key: '2026-12-19', label: 'Sat Dec 19', items: [{ kind: 'likely', date: '2026-12-19', time: null, title: 'Gym session', reason: '', match: { type: 'location', keyword: 'Planet Fitness' } }] },
    { key: '2026-12-20', label: 'Sun Dec 20', items: [{ kind: 'likely', date: '2026-12-20', time: null, title: 'Farmers market', reason: '', match: { type: 'location', keyword: 'Farmers Market' } }] },
    { key: '2026-12-21', label: 'Mon Dec 21', items: [{ kind: 'likely', date: '2026-12-21', time: null, title: 'Future thing', reason: '', match: null }] },
  ],
  possibilities: [],
  feelings: {
    summary: '',
    curve: [
      { key: '2026-12-19', label: 'Sat', mood: 4, energy: 0.5, note: null, estimated: false },
      { key: '2026-12-20', label: 'Sun', mood: 3, energy: 0.5, note: null, estimated: false },
      { key: '2026-12-21', label: 'Mon', mood: 3, energy: 0.5, note: null, estimated: false },
    ],
  },
  mindful: [],
};

describe('scoreLookback', () => {
  it('scores events, likely routines and the mood/energy curve up to the through date', () => {
    const result = scoreLookback({
      forecast,
      events: [ev('a', '2026-12-19'), ev('b', '2026-12-19'), ev('c', '2026-12-20'), ev('d', '2026-12-20'), ev('e', '2026-12-21')],
      through: '2026-12-20',
      current: new Map([
        ['a', { attendance: 'attended' }],
        ['b', { attendance: 'missed' }],
        ['c', { attendance: null }],
        ['e', { attendance: null }],
      ]),
      rows: [{ type: 'location', venue_name: 'Planet Fitness', local_date: '2026-12-19' }],
      metrics: {
        '2026-12-19': { mood: 3, energy: 0.7 },
        '2026-12-20': { mood: null, energy: 0.5 },
      },
      bucketOf: (d) => d,
    });
    expect(result.events.counts).toEqual({ attended: 1, missed: 1, unknown: 0, pending: 1, removed: 1 });
    expect(result.likely).toMatchObject({ hit: 1, miss: 1 });
    expect(result.likely.items[0]).toMatchObject({ title: 'Gym session', hit: true, matched: 'Planet Fitness' });
    expect(result.curve).toEqual([
      { key: '2026-12-19', mood: 3, energy: 0.7, days: 1 },
      { key: '2026-12-20', mood: null, energy: 0.5, days: 1 },
    ]);
    expect(result.accuracy).toEqual({ mood_error: 1, energy_error: 0.1, buckets: 2 });
  });
});
