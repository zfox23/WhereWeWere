import { describe, it, expect } from 'vitest';
import { extractJson, validateForecast, type SnapshotEvent } from '../../src/services/future/parse';
import { periodFrom } from '../../src/services/future/periods';

const event = (over: Partial<SnapshotEvent>): SnapshotEvent => ({
  id: 'id1', plugin: 'calendar', alias: 'e1', title: 'Dentist', date: '2026-12-21', time: '14:00', end_time: '15:00',
  all_day: false, last_date: null, location: null, calendar: 'Personal', series_key: 'title:dentist', recurring: false,
  ...over,
});

describe('extractJson', () => {
  it('finds the object past reasoning and code fences', () => {
    expect(extractJson('<think>{"no": 1}</think>Here:\n```json\n{"headline": "Hi {there}"}\n```')).toEqual({ headline: 'Hi {there}' });
  });
  it('skips an unbalanced brace and returns null for no JSON', () => {
    expect(extractJson('a { b {"x": 1}')).toEqual({ x: 1 });
    expect(extractJson('no json here')).toBeNull();
  });
});

describe('validateForecast', () => {
  const period = periodFrom('week', 'UTC', '2026-12-19');
  const baselines = Object.fromEntries(period.buckets.map((b) => [b.key, { mood: 3.5, energy: 0.4 }]));

  it('builds the agenda from real events and keeps only valid notes and likely items', () => {
    const result = validateForecast(
      {
        headline: 'A calm week',
        agenda_notes: [{ event: 'e1', note: 'Bring the form' }, { event: 'e9', note: 'invented' }],
        likely: [
          { date: '2026-12-20', time: '9:00', title: 'Gym', type: 'location', keyword: 'Planet Fitness', reason: 'Every Sunday' },
          { date: '2027-03-01', title: 'Out of range', type: 'location' },
          { date: '2026-12-22', title: 'Unknown type', type: 'teleport' },
        ],
        possibilities: [{ title: 'Snow', detail: 'Maybe', likelihood: 'WILDCARD' }, { title: '' }],
        feelings: { summary: 'Fine', curve: [{ key: '2026-12-19', mood: 9, energy: -1 }, { key: 'bogus', mood: 2 }] },
        mindful: [{ title: 'Sleep', detail: 'Early nights' }],
      },
      { period, events: [event({}), event({ id: 'id2', alias: 'e2', title: 'Party', date: '2026-12-24', time: null, end_time: null, all_day: true })], baselines, types: new Set(['location']) },
    );
    expect(result.headline).toBe('A calm week');
    const monday = result.agenda.find((b) => b.key === '2026-12-21')!;
    expect(monday.items).toEqual([expect.objectContaining({ kind: 'event', event_id: 'id1', note: 'Bring the form' })]);
    const sunday = result.agenda.find((b) => b.key === '2026-12-20')!;
    expect(sunday.items).toEqual([expect.objectContaining({ kind: 'likely', time: '09:00', match: { type: 'location', keyword: 'Planet Fitness' } })]);
    const tuesday = result.agenda.find((b) => b.key === '2026-12-22')!;
    expect(tuesday.items[0]).toMatchObject({ kind: 'likely', match: null });
    expect(result.agenda.flatMap((b) => b.items)).toHaveLength(4);
    expect(result.possibilities).toEqual([{ title: 'Snow', detail: 'Maybe', likelihood: 'wildcard' }]);
    expect(result.feelings.curve).toHaveLength(7);
    expect(result.feelings.curve[0]).toMatchObject({ mood: 5, energy: 0, estimated: false });
    expect(result.feelings.curve[1]).toMatchObject({ mood: 3.5, energy: 0.4, estimated: true });
  });

  it('folds a repeating event within a week for quarter forecasts', () => {
    const q = periodFrom('quarter', 'UTC', '2026-12-21');
    const events = [
      event({ id: 'a', alias: 'e1', title: 'Standup', date: '2026-12-21', recurring: true, series_key: 'uid:s' }),
      event({ id: 'b', alias: 'e2', title: 'Standup', date: '2026-12-22', recurring: true, series_key: 'uid:s' }),
      event({ id: 'c', alias: 'e3', title: 'Standup', date: '2026-12-29', recurring: true, series_key: 'uid:s' }),
    ];
    const result = validateForecast({ headline: 'x' }, { period: q, events, baselines: {}, types: new Set() });
    expect(result.agenda[0].items).toEqual([expect.objectContaining({ event_id: 'a', count: 2, dates: ['2026-12-21', '2026-12-22'] })]);
    expect(result.agenda[1].items).toEqual([expect.objectContaining({ event_id: 'c', count: 1 })]);
  });
});
