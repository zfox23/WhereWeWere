import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db', () => ({ query: vi.fn() }));

import { compareWithBaseline } from '../../src/services/daySummary';
import {
  addDays,
  dateBounds,
  datesBefore,
  formatDistance,
  formatMinutes,
  isValidDate,
  parseDateList,
} from '../../src/services/daySummaryHelpers';
import { cleanNarrative } from '../../src/routes/daySummaries';

describe('day summary helpers', () => {
  it('validates and parses dates', () => {
    expect(isValidDate('2026-02-28')).toBe(true);
    expect(isValidDate('2026-02-30')).toBe(false);
    expect(isValidDate('26-02-01')).toBe(false);
    expect(parseDateList('2026-01-01,nope,2026-01-01, 2026-01-02')).toEqual(['2026-01-01', '2026-01-02']);
    expect(parseDateList(undefined)).toEqual([]);
  });

  it('does date arithmetic across months and years', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(datesBefore('2026-01-02', 3)).toEqual(['2025-12-30', '2025-12-31', '2026-01-01']);
    expect(dateBounds(['2026-05-10', '2026-05-01'])).toEqual(['2026-04-30', '2026-05-12']);
  });

  it('formats minutes and distances', () => {
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(120)).toBe('2h');
    expect(formatMinutes(130.4)).toBe('2h 10m');
    expect(formatDistance(12_345, 'metric')).toBe('12.3 km');
    expect(formatDistance(800, 'metric')).toBe('800 m');
    expect(formatDistance(16_093.44, 'imperial')).toBe('10.0 mi');
  });
});

describe('compareWithBaseline', () => {
  const day = {
    music: { stats: [{ key: 'plays', label: 'songs', value: 30, display: '30 songs', baseline: 'sum' as const }] },
    mood: { stats: [{ key: 'avg', label: 'mood', value: 4, display: 'Good', baseline: 'mean' as const }] },
    notes: { stats: [{ key: 'notes', label: 'notes', value: 1, display: '1 note' }] },
  };
  const window = {
    '2026-01-01': {
      music: { stats: [{ key: 'plays', label: 'songs', value: 10, display: '' }] },
      mood: { stats: [{ key: 'avg', label: 'mood', value: 2, display: '' }] },
    },
    '2026-01-02': { music: { stats: [{ key: 'plays', label: 'songs', value: 20, display: '' }] } },
    '2026-01-03': {},
  };

  it('averages sums over every day and means over days with data', () => {
    const result = compareWithBaseline(day, window, 3);
    expect(result).toEqual([
      expect.objectContaining({ plugin_id: 'music', key: 'plays', baseline: 10, baseline_days: 2 }),
      expect.objectContaining({ plugin_id: 'mood', key: 'avg', baseline: 2, baseline_days: 1 }),
    ]);
  });

  it('skips stats with no history', () => {
    expect(compareWithBaseline(day, { '2026-01-01': {} }, 1)).toEqual([]);
  });
});

describe('cleanNarrative', () => {
  it('keeps just the sentence', () => {
    expect(cleanNarrative('<think>hmm</think>\n\n"A quiet day at home."\nExtra')).toBe('A quiet day at home.');
    expect(cleanNarrative('   ')).toBe('');
  });
});
