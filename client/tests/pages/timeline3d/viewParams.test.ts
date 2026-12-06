import { describe, expect, it } from 'vitest';
import { atParam, dayParam, parseAt, parseZoom, viewParams, withoutViewParams } from '../../../src/pages/timeline3d/viewParams';
import { DEFAULT_UNITS_PER_HOUR } from '../../../src/pages/timeline3d/timeScale';

describe('3D timeline view params', () => {
  it('round-trips a moment to the minute, in local time', () => {
    const t = new Date(2026, 11, 3, 14, 5, 42).getTime();
    expect(atParam(t)).toBe('2026-12-03T14:05');
    expect(parseAt(atParam(t))).toBe(new Date(2026, 11, 3, 14, 5).getTime());
    expect(dayParam(t)).toBe('2026-12-03');
  });

  it('opens a bare date at midday', () => {
    expect(parseAt('2026-12-03')).toBe(new Date(2026, 11, 3, 12, 0).getTime());
  });

  it('ignores nonsense', () => {
    expect(parseAt('yesterday')).toBeNull();
    expect(parseAt(null)).toBeNull();
    expect(parseZoom('abc')).toBeNull();
    expect(parseZoom('-2')).toBeNull();
    expect(parseZoom('4')).toBe(4);
  });

  it('leaves zoom out of the URL at the default', () => {
    const t = new Date(2026, 0, 1, 9, 0).getTime();
    expect(viewParams(t, DEFAULT_UNITS_PER_HOUR)).toEqual({ at: '2026-01-01T09:00', zoom: null });
    expect(viewParams(t, 4.123456).zoom).toBe('4.123');
  });

  it('drops the view params for the list timeline, keeping filters', () => {
    expect(withoutViewParams('?q=tacos&at=2026-12-03T14:05&zoom=4')).toBe('?q=tacos');
    expect(withoutViewParams('?at=2026-12-03')).toBe('');
  });
});
