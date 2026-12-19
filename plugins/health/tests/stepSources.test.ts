import { describe, expect, it } from 'vitest';
import { coverageNote, fromDetailedSource, type StepBucket } from '../services/stepSources';

const bucket = (at: string, total: number, sources: string[]): StepBucket => ({ at, timezone: 'UTC', total, sources });

describe('fromDetailedSource', () => {
  it('drops a day-long record from a second app that piles up at midnight', () => {
    const buckets = [
      bucket('2026-12-17T00:00:00Z', 8293, ['com.sec.android.app.shealth']),
      bucket('2026-12-17T06:45:00Z', 19, ['phone']),
      bucket('2026-12-17T07:45:00Z', 103, ['phone']),
    ];
    expect(fromDetailedSource(buckets).map((b) => b.total)).toEqual([19, 103]);
  });

  it('keeps buckets that mix the chosen app with another, and buckets with no app', () => {
    const buckets = [
      bucket('2026-12-17T00:00:00Z', 5000, ['watch']),
      bucket('2026-12-17T08:00:00Z', 40, ['phone', 'watch']),
      bucket('2026-12-17T09:00:00Z', 30, ['phone']),
      bucket('2026-12-17T10:00:00Z', 20, []),
    ];
    expect(fromDetailedSource(buckets).map((b) => b.total)).toEqual([40, 30, 20]);
  });

  it('leaves a single-app day alone', () => {
    const buckets = [bucket('2026-12-17T08:00:00Z', 40, ['phone']), bucket('2026-12-17T09:00:00Z', 30, ['phone'])];
    expect(fromDetailedSource(buckets)).toEqual(buckets);
  });
});

describe('coverageNote', () => {
  it('explains when the hours hold clearly less than the day', () => {
    expect(coverageNote(4677, 8293)).toBe(
      "These hours hold 4,677 of the day's 8,293 steps. The rest came in as a single daily count, with no times.",
    );
  });

  it('says nothing when the hours hold (nearly) the whole day or the day is unknown', () => {
    expect(coverageNote(8000, 8293)).toBeUndefined();
    expect(coverageNote(4677, null)).toBeUndefined();
  });
});
