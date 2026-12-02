import { describe, expect, it } from 'vitest';
import crypto from 'crypto';
import { combineBuckets, parsePayload, payloadCounts, type BucketRow } from '../services/ingest';
import { fixedOffsetZone, parseZoneOffset, zoneOffsetMinutes, zoneResolver } from '../services/zones';
import { signatureMatches, sha256Hex } from '../services/signature';
import { heartRateScale, humanizeExercise, workoutLabel } from '../services/format';

const utc = () => 'UTC';

function bucket(overrides: Partial<BucketRow> = {}): BucketRow {
  return {
    metric: 'heart_rate',
    bucket_start: '2026-10-04T08:00:00.000Z',
    bucket_end: '2026-10-04T08:01:00.000Z',
    avg: 70,
    min: 60,
    max: 80,
    total: null,
    sample_count: 10,
    sources: ['a'],
    complete: false,
    timezone: 'UTC',
    ...overrides,
  };
}

describe('parsePayload', () => {
  it('reads the documented example payload', () => {
    const parsed = parsePayload(
      {
        timestamp: '2026-10-04T07:15:02.481Z',
        app_version: '1.31.0',
        source: 'health_connect',
        sequence: 1842,
        daily_totals: [{ date: '2026-10-04', steps: 1204, distance_meters: 911.6, active_calories: 58.2, total_calories: 702.9 }],
        steps: [{ count: 412, start_time: '2026-10-04T06:00:00Z', end_time: '2026-10-04T07:00:00Z', uuid: 'eb52', source: 'com.sec.android.app.shealth' }],
        heart_rate: [{ bpm: 61, time: '2026-10-04T06:58:00Z', uuid: '708a#1791097080000', source: 'com.sec.android.app.shealth' }],
        _diagnostics: { steps: { permission_granted: true } },
      },
      utc,
    );
    expect(parsed.isTest).toBe(false);
    expect(parsed.sequence).toBe(1842);
    expect(parsed.payloadAt).toBe('2026-10-04T07:15:02.481Z');
    expect(parsed.dailyTotals).toEqual([
      { date: '2026-10-04', steps: 1204, distance_m: 911.6, active_kcal: 58.2, total_kcal: 702.9, floors: null, elevation_m: null },
    ]);
    expect(parsed.measurements).toHaveLength(2);
    const hr = parsed.measurements.find((m) => m.type === 'heart_rate')!;
    expect(hr).toMatchObject({ record_uuid: '708a#1791097080000', start_at: '2026-10-04T06:58:00.000Z', value: 61, end_at: null });
    const steps = parsed.measurements.find((m) => m.type === 'steps')!;
    expect(steps).toMatchObject({ value: 412, end_at: '2026-10-04T07:00:00.000Z', data: { count: 412 } });
    expect(Object.keys(parsed.records).sort()).toEqual(['heart_rate', 'steps']);
    expect(parsed.skipped).toEqual({});
  });

  it('marks test pings and reads nothing else', () => {
    const parsed = parsePayload({ test: true, sequence: 3, steps: [{ count: 1, start_time: '2026-10-04T06:00:00Z', uuid: 'x' }] }, utc);
    expect(parsed.isTest).toBe(true);
    expect(parsed.measurements).toEqual([]);
  });

  it('reads bucketed series, merging duplicate windows within a payload', () => {
    const parsed = parsePayload(
      {
        heart_rate: [
          { bucket_start: '2026-10-04T08:00:00Z', bucket_end: '2026-10-04T08:01:00Z', sample_count: 2, avg: 60.0, min: 58.0, max: 62.0, sources: ['a'] },
          { bucket_start: '2026-10-04T08:00:00Z', bucket_end: '2026-10-04T08:01:00Z', sample_count: 2, avg: 80.0, min: 79.0, max: 90.0, sources: ['b'] },
        ],
        steps: [{ bucket_start: '2026-10-04T08:00:00Z', bucket_end: '2026-10-04T09:00:00Z', sample_count: 12, total: 1840.0, complete: true }],
        _resolutions: { heart_rate: '1m', steps: '1h' },
      },
      utc,
    );
    expect(parsed.buckets).toHaveLength(2);
    const hr = parsed.buckets.find((b) => b.metric === 'heart_rate')!;
    expect(hr).toMatchObject({ sample_count: 4, avg: 70, min: 58, max: 90, complete: false });
    expect(hr.sources.sort()).toEqual(['a', 'b']);
    const steps = parsed.buckets.find((b) => b.metric === 'steps')!;
    expect(steps).toMatchObject({ total: 1840, complete: true, avg: null });
    // Bucketed keys are not raw records for the bus.
    expect(parsed.records).toEqual({});
  });

  it('reads workouts with their timezone from the record offset', () => {
    const parsed = parsePayload(
      {
        exercise: [{
          type: '56', name: 'running', title: 'Morning run',
          start_time: '2026-10-04T07:00:00Z', end_time: '2026-10-04T08:00:00Z', duration_seconds: 3600,
          kcal: 612.4, meters: 10240.0, uuid: 'w1', source: 'com.sec.android.app.shealth',
          metadata: { last_modified: '2026-10-04T08:05:00Z', start_zone_offset: '+02:00', device: { type: 'watch' } },
        }],
      },
      zoneResolver([], 'UTC'),
    );
    expect(parsed.workouts).toEqual([expect.objectContaining({
      record_uuid: 'w1', exercise_type: '56', name: 'running', title: 'Morning run',
      duration_s: 3600, kcal: 612.4, meters: 10240, timezone: 'Etc/GMT-2',
      last_modified: '2026-10-04T08:05:00.000Z', data: { device: { type: 'watch' } },
    })]);
    expect(parsed.records.exercise).toHaveLength(1);
  });

  it('keeps the newest copy of a record sent twice', () => {
    const parsed = parsePayload(
      {
        weight: [
          { kilograms: 80.0, time: '2026-10-04T07:00:00Z', uuid: 'w', metadata: { last_modified: '2026-10-04T09:00:00Z' } },
          { kilograms: 79.0, time: '2026-10-04T07:00:00Z', uuid: 'w', metadata: { last_modified: '2026-10-04T08:00:00Z' } },
        ],
      },
      utc,
    );
    expect(parsed.measurements).toHaveLength(1);
    expect(parsed.measurements[0].value).toBe(80);
  });

  it('counts unreadable entries instead of failing', () => {
    const parsed = parsePayload(
      {
        daily_totals: [{ date: 'yesterday' }, { date: '2026-10-04', steps: 10 }],
        heart_rate: [{ bpm: 70 }, 'nope', { bpm: 71, time: '2026-10-04T06:58:00Z', uuid: 'ok' }],
        exercise: [{ uuid: 'x', start_time: '2026-10-04T08:00:00Z', end_time: '2026-10-04T07:00:00Z' }],
        deleted_records: [{ type: 'weight' }, { type: 'weight', uuid: 'gone' }],
      },
      utc,
    );
    expect(parsed.dailyTotals).toHaveLength(1);
    expect(parsed.measurements).toHaveLength(1);
    expect(parsed.workouts).toHaveLength(0);
    expect(parsed.deleted).toEqual([{ type: 'weight', uuid: 'gone' }]);
    expect(parsed.skipped).toEqual({ daily_totals: 1, heart_rate: 2, exercise: 1, deleted_records: 1 });
  });

  it('ignores types it does not store but still passes them to the bus', () => {
    const sleep = { session_end_time: '2026-10-04T06:30:00Z', duration_seconds: 28800, stages: [], uuid: 's', source: 'com.urbandroid.sleep' };
    const parsed = parsePayload({ sleep: [sleep], nutrition: [{ calories: 500, start_time: '2026-10-04T12:00:00Z', uuid: 'n' }] }, utc);
    expect(parsed.measurements).toEqual([]);
    expect(parsed.records.sleep).toEqual([sleep]);
    expect(payloadCounts(parsed)).toEqual({ sleep: 1, nutrition: 1 });
  });

  it('returns an empty result for a non-object body', () => {
    expect(parsePayload(null, utc).measurements).toEqual([]);
    expect(parsePayload([1, 2], utc).dailyTotals).toEqual([]);
  });
});

describe('combineBuckets', () => {
  it('replaces the stored window with a complete bucket', () => {
    const next = bucket({ complete: true, total: 5, sample_count: 3 });
    expect(combineBuckets(bucket({ total: 100 }), next)).toBe(next);
  });

  it('adds counts and totals, widens min/max and weights the average for a partial bucket', () => {
    const merged = combineBuckets(
      bucket({ avg: 60, min: 55, max: 70, sample_count: 3, total: 10, sources: ['a'] }),
      bucket({ avg: 80, min: 75, max: 95, sample_count: 1, total: 5, sources: ['b', 'a'] }),
    );
    expect(merged).toMatchObject({ avg: 65, min: 55, max: 95, sample_count: 4, total: 15 });
    expect(merged.sources.sort()).toEqual(['a', 'b']);
  });

  it('keeps a complete bucket complete when partial data is added to it', () => {
    const merged = combineBuckets(bucket({ complete: true, total: 10 }), bucket({ total: 2 }));
    expect(merged.complete).toBe(true);
    expect(merged.total).toBe(12);
  });

  it('keeps nulls where neither side has a value', () => {
    const merged = combineBuckets(bucket({ total: null, avg: null, min: null }), bucket({ total: null, avg: 50, min: null }));
    expect(merged.total).toBeNull();
    expect(merged.min).toBeNull();
    expect(merged.avg).toBe(50);
  });
});

describe('zones', () => {
  it('parses offsets', () => {
    expect(parseZoneOffset('+02:00')).toBe(120);
    expect(parseZoneOffset('-05:30')).toBe(-330);
    expect(parseZoneOffset('Z')).toBe(0);
    expect(parseZoneOffset('nonsense')).toBeNull();
    expect(parseZoneOffset(null)).toBeNull();
  });

  it('builds fixed-offset zones for whole hours only', () => {
    expect(fixedOffsetZone(120)).toBe('Etc/GMT-2');
    expect(fixedOffsetZone(-300)).toBe('Etc/GMT+5');
    expect(fixedOffsetZone(0)).toBe('UTC');
    expect(fixedOffsetZone(330)).toBeNull();
  });

  it('reads a zone offset at a moment (with DST)', () => {
    expect(zoneOffsetMinutes('Europe/Amsterdam', Date.parse('2026-07-01T12:00:00Z'))).toBe(120);
    expect(zoneOffsetMinutes('Europe/Amsterdam', Date.parse('2026-01-01T12:00:00Z'))).toBe(60);
    expect(zoneOffsetMinutes('America/New_York', Date.parse('2026-01-01T12:00:00Z'))).toBe(-300);
  });

  it('uses the anchored zone when the offset agrees, a fixed zone when it does not', () => {
    const anchors = [{ at: Date.parse('2026-01-01T00:00:00Z'), timezone: 'Europe/Amsterdam' }];
    const resolve = zoneResolver(anchors, 'America/Chicago');
    const summer = Date.parse('2026-07-01T12:00:00Z');
    expect(resolve(summer, '+02:00')).toBe('Europe/Amsterdam');
    expect(resolve(summer, null)).toBe('Europe/Amsterdam');
    expect(resolve(summer, '-04:00')).toBe('Etc/GMT+4');
    // Before the first anchor: the fallback zone.
    expect(resolve(Date.parse('2025-06-01T12:00:00Z'), null)).toBe('America/Chicago');
    // Unusable fallback: UTC.
    expect(zoneResolver([], 'Not/AZone')(summer, null)).toBe('UTC');
  });
});

describe('signatureMatches', () => {
  const body = Buffer.from('{"source":"health_connect","sequence":1}');
  const secret = 'abc123';
  const good = `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;

  it('accepts the HMAC over the raw body', () => {
    expect(signatureMatches(secret, body, good)).toBe(true);
    expect(signatureMatches(secret, body, good.toUpperCase().replace('SHA256=', 'sha256='))).toBe(true);
  });

  it('rejects a wrong or missing signature', () => {
    expect(signatureMatches(secret, body, undefined)).toBe(false);
    expect(signatureMatches('other', body, good)).toBe(false);
    expect(signatureMatches(secret, Buffer.from('{}'), good)).toBe(false);
    expect(signatureMatches(secret, body, 'sha256=short')).toBe(false);
  });

  it('hashes bodies for deduplication', () => {
    expect(sha256Hex('x')).toBe(crypto.createHash('sha256').update('x').digest('hex'));
  });
});

describe('heartRateScale', () => {
  it('rounds to tens with a few gridlines', () => {
    expect(heartRateScale([52, 61, 118])).toEqual({ min: 50, max: 120, ticks: [60, 80, 100, 120] });
    expect(heartRateScale([55, 160])).toEqual({ min: 50, max: 160, ticks: [80, 120, 160] });
    expect(heartRateScale([70, 71])).toEqual({ min: 70, max: 90, ticks: [80] });
  });
});

describe('format', () => {
  it('humanizes exercise names', () => {
    expect(humanizeExercise('strength_training')).toBe('Strength training');
    expect(humanizeExercise(null)).toBe('Workout');
    expect(humanizeExercise('other_workout')).toBe('Workout');
    expect(workoutLabel({ title: ' Morning run ', name: 'running' })).toBe('Morning run');
    expect(workoutLabel({ title: null, name: 'running' })).toBe('Running');
  });
});
