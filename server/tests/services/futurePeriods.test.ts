import { describe, it, expect } from 'vitest';
import { addDays, bucketOf, isoWeekday, localDateTime, periodFor, periodFrom, shiftYears } from '../../src/services/future/periods';

describe('My Future periods', () => {
  it('a week is today plus six days, one bucket per day', () => {
    const p = periodFrom('week', 'America/New_York', '2026-12-19');
    expect(p.from).toBe('2026-12-19');
    expect(p.to).toBe('2026-12-25');
    expect(p.buckets.map((b) => b.key)).toEqual(['2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25']);
    expect(p.buckets[0].label).toBe('Sat Dec 19');
    expect(p.historyFrom).toBe('2026-10-20');
    expect(p.historyTo).toBe('2026-12-18');
    // Local midnight in New York (EST, UTC-5).
    expect(p.fromIso).toBe('2026-12-19T05:00:00.000Z');
    expect(p.toIso).toBe('2026-12-26T05:00:00.000Z');
    expect(p.priorYears).toEqual([
      { years: 1, from: '2025-12-19', to: '2025-12-25' },
      { years: 2, from: '2024-12-19', to: '2024-12-25' },
    ]);
  });

  it('a month is 30 days', () => {
    const p = periodFrom('month', 'UTC', '2026-12-19');
    expect(p.to).toBe('2027-01-17');
    expect(p.buckets).toHaveLength(30);
    expect(p.historyDays).toBe(120);
  });

  it('a quarter has week buckets starting Mondays, clipped to the period', () => {
    const p = periodFrom('quarter', 'UTC', '2026-12-19'); // a Saturday
    expect(p.bucketKind).toBe('week');
    expect(p.buckets[0]).toMatchObject({ key: '2026-12-19', from: '2026-12-19', to: '2026-12-20' });
    expect(p.buckets[1]).toMatchObject({ key: '2026-12-21', from: '2026-12-21', to: '2026-12-27', label: 'Week of Dec 21' });
    const last = p.buckets[p.buckets.length - 1];
    expect(last.to).toBe(p.to);
    expect(p.to).toBe(addDays('2026-12-19', 90));
    for (const b of p.buckets.slice(1)) expect(isoWeekday(b.from)).toBe(0);
    expect(bucketOf(p, '2026-12-24')?.key).toBe('2026-12-21');
    expect(bucketOf(p, '2026-12-18')).toBeNull();
  });

  it('starts today in the given zone', () => {
    // 03:00 UTC on Dec 20 is still Dec 19 in Los Angeles.
    const now = Date.parse('2026-12-20T03:00:00Z');
    expect(periodFor('week', 'America/Los_Angeles', now).from).toBe('2026-12-19');
    expect(periodFor('week', 'Europe/Berlin', now).from).toBe('2026-12-20');
  });

  it('shifts leap days to Feb 28', () => {
    expect(shiftYears('2028-02-29', 1)).toBe('2027-02-28');
    expect(shiftYears('2028-02-29', 4)).toBe('2024-02-29');
  });

  it('reads local date and time', () => {
    expect(localDateTime('2026-12-20T03:30:00Z', 'America/Los_Angeles')).toEqual({ date: '2026-12-19', time: '19:30', hour: 19 });
    expect(localDateTime('2026-12-20T03:30:00Z', 'Not/AZone').date).toBe('2026-12-20');
  });
});
