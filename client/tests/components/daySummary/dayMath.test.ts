import { describe, expect, it } from 'vitest';
import {
  describeComparison,
  formatLongDate,
  hourLabel,
  isDateParam,
  minutesIntoDay,
  shiftDate,
} from '../../../src/components/daySummary/dayMath';

describe('dayMath', () => {
  it('places instants on the local day clock', () => {
    // 13:00Z is 9:00 in New York (EDT on March 14, 2026).
    expect(minutesIntoDay('2026-03-14T13:00:00Z', 'America/New_York', '2026-03-14')).toBe(540);
    // 03:30Z on the 14th is 23:30 on the 13th in New York: before the day starts.
    expect(minutesIntoDay('2026-03-14T03:30:00Z', 'America/New_York', '2026-03-14')).toBe(-30);
    // 03:00Z on the 15th is 23:00 on the 14th.
    expect(minutesIntoDay('2026-03-15T03:00:00Z', 'America/New_York', '2026-03-14')).toBe(1380);
    expect(minutesIntoDay('2026-03-14T00:30:00Z', 'UTC', '2026-03-14')).toBe(30);
  });

  it('falls back when a timezone is unknown', () => {
    expect(() => minutesIntoDay('2026-03-14T13:00:00Z', 'Not/AZone', '2026-03-14')).not.toThrow();
  });

  it('describes comparisons with the usual day', () => {
    expect(describeComparison({ value: 30, baseline: 10 })).toEqual({ text: '3.0× usual', tone: 'up' });
    expect(describeComparison({ value: 130, baseline: 100 })).toEqual({ text: '+30% vs usual', tone: 'up' });
    expect(describeComparison({ value: 60, baseline: 100 })).toEqual({ text: '−40% vs usual', tone: 'down' });
    expect(describeComparison({ value: 105, baseline: 100 })).toEqual({ text: 'about usual', tone: 'same' });
    expect(describeComparison({ value: 5, baseline: 0 })).toBeNull();
  });

  it('steps and validates dates', () => {
    expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDate('2025-12-31', 1)).toBe('2026-01-01');
    expect(isDateParam('2026-02-29')).toBe(false);
    expect(isDateParam('2028-02-29')).toBe(true);
    expect(isDateParam(undefined)).toBe(false);
    expect(formatLongDate('2026-03-14')).toBe('Saturday, March 14, 2026');
    expect(hourLabel(0)).toBe('12a');
    expect(hourLabel(15)).toBe('3p');
  });
});
