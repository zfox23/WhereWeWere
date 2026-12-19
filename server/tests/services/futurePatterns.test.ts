import { describe, it, expect } from 'vitest';
import type { PlannedEvent } from 'wwp-shared';
import { bucketLoad, findRoutines, seriesAttendance, weekdayBaselines } from '../../src/services/future/patterns';
import { periodFrom } from '../../src/services/future/periods';

const planned = (over: Partial<PlannedEvent>): PlannedEvent => ({
  id: 'x', title: 'Yoga', starts_at: '2026-12-21T18:00:00Z', ends_at: '2026-12-21T19:00:00Z', all_day: false,
  start_date: null, end_date: null, timezone: 'UTC', location: null, calendar: null, recurring: true,
  series_key: 'uid:yoga', attendance: null, ...over,
});

describe('My Future patterns', () => {
  it('finds weekly routines and ignores one-offs and excluded types', () => {
    const rows = [];
    for (const day of ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23']) {
      rows.push({ type: 'location', venue_name: 'Planet Fitness', checked_in_at: `${day}T07:30:00Z`, timezone: 'UTC' });
    }
    rows.push({ type: 'location', venue_name: 'Airport', checked_in_at: '2026-11-05T10:00:00Z', timezone: 'UTC' });
    for (let i = 0; i < 5; i++) rows.push({ type: 'music', track_name: 'Song', checked_in_at: `2026-11-0${i + 1}T10:00:00Z`, timezone: 'UTC' });
    const routines = findRoutines(rows, '2026-10-01', '2026-11-29');
    expect(routines).toHaveLength(1);
    expect(routines[0]).toMatchObject({ type: 'location', label: 'Planet Fitness', count: 4, weekdays: ['Monday'], time_of_day: 'morning', last_seen: '2026-11-23' });
    expect(routines[0].weekly_share).toBe(0.44);
  });

  it('averages mood, energy and sleep by weekday', () => {
    const { weekdays, overall } = weekdayBaselines({
      '2026-12-14': { mood: 4, energy: 0.6, sleep_minutes: 420 },
      '2026-12-07': { mood: 2, energy: 0.4, sleep_minutes: null },
      '2026-12-08': { mood: null, energy: null, sleep_minutes: null },
    });
    expect(weekdays[0]).toEqual({ weekday: 'Monday', mood: 3, energy: 0.5, sleep_minutes: 420, days: 2 });
    expect(weekdays[1].days).toBe(0);
    expect(overall).toEqual({ mood: 3, energy: 0.5, sleep_minutes: 420, days: 2 });
  });

  it('counts kept plans per series', () => {
    const result = seriesAttendance([
      planned({ attendance: 'attended' }),
      planned({ attendance: 'missed' }),
      planned({ attendance: null }),
      planned({ series_key: 'title:once', title: 'Once', attendance: 'attended' }),
    ]);
    expect(result).toEqual([{ series_key: 'uid:yoga', title: 'Yoga', attended: 1, missed: 1, unknown: 0 }]);
  });

  it('measures how busy each bucket is', () => {
    const period = periodFrom('week', 'UTC', '2026-12-19');
    const load = bucketLoad(
      [planned({}), planned({ all_day: true, start_date: '2026-12-21', end_date: '2026-12-22' }), planned({ starts_at: '2026-12-18T10:00:00Z', ends_at: '2026-12-19T11:00:00Z' })],
      period,
    );
    expect(load.find((l) => l.key === '2026-12-21')).toEqual({ key: '2026-12-21', events: 2, busy_minutes: 60 });
    // Already under way when the period starts: counted on its first day.
    expect(load.find((l) => l.key === '2026-12-19')?.events).toBe(1);
  });
});
