import { describe, expect, it } from 'vitest';
import { hasRealStages, parseHealthConnectSleep, summarizeStages } from '../services/stages';

describe('parseHealthConnectSleep', () => {
  it('derives the start from the end and duration, and sorts stages', () => {
    const session = parseHealthConnectSleep({
      session_end_time: '2026-10-04T06:30:00Z',
      duration_seconds: 28800,
      uuid: 'night-1',
      source: 'com.urbandroid.sleep',
      stages: [
        { stage: 'rem', start_time: '2026-10-04T05:00:00Z', end_time: '2026-10-04T05:30:00Z' },
        { stage: 'deep', start_time: '2026-10-03T23:00:00Z', end_time: '2026-10-04T01:00:00Z' },
        { stage: 'bogus', start_time: '2026-10-04T02:00:00Z', end_time: '2026-10-04T02:10:00Z' },
        { stage: 'light', start_time: '2026-10-04T03:00:00Z', end_time: '2026-10-04T02:00:00Z' },
      ],
      metadata: { last_modified: '2026-10-04T07:00:00Z' },
    });
    expect(session).toMatchObject({
      record_uuid: 'night-1',
      source: 'com.urbandroid.sleep',
      started_at: '2026-10-03T22:30:00.000Z',
      ended_at: '2026-10-04T06:30:00.000Z',
      last_modified: '2026-10-04T07:00:00.000Z',
    });
    expect(session!.stages.map((s) => s.stage)).toEqual(['deep', 'unknown', 'rem']);
  });

  it('rejects sessions without a usable time span', () => {
    expect(parseHealthConnectSleep({ session_end_time: '2026-10-04T06:30:00Z' })).toBeNull();
    expect(parseHealthConnectSleep({ duration_seconds: 100 })).toBeNull();
  });
});

describe('summarizeStages', () => {
  it('sums minutes per stage group', () => {
    const at = (h: number, m = 0) => `2026-10-04T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00.000Z`;
    const stages = [
      { stage: 'deep' as const, start_time: at(0), end_time: at(1, 30) },
      { stage: 'light' as const, start_time: at(1, 30), end_time: at(3) },
      { stage: 'rem' as const, start_time: at(3), end_time: at(3, 45) },
      { stage: 'awake_in_bed' as const, start_time: at(3, 45), end_time: at(4) },
      { stage: 'out_of_bed' as const, start_time: at(4), end_time: at(4, 5) },
      { stage: 'sleeping' as const, start_time: at(4, 5), end_time: at(5) },
    ];
    expect(summarizeStages(stages)).toEqual({ deep: 90, light: 90, rem: 45, awake: 20, other: 55 });
    expect(hasRealStages(stages)).toBe(true);
    expect(hasRealStages([{ stage: 'sleeping', start_time: at(0), end_time: at(1) }])).toBe(false);
  });
});
