import { describe, expect, it } from 'vitest';
import { hasRealStages, implausibleReasons, nightMetrics, parseHealthConnectSleep, pickNight, stagesForStats, summarizeStages, typicalNight, type SleepStage, type StoredSleepSession } from '../services/stages';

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

describe('pickNight', () => {
  const SAMSUNG = 'com.sec.android.app.shealth';
  const SAA = 'com.urbandroid.sleep';
  const t = (h: number, m = 0) => new Date(Date.UTC(2026, 9, 4, h, m)).toISOString();
  const session = (source: string | null, from: string, to: string, stages: StoredSleepSession['stages'] = []): StoredSleepSession =>
    ({ source, started_at: from, ended_at: to, stages });

  it('is null without sessions overlapping the entry', () => {
    expect(pickNight(null, t(0), t(8))).toBeNull();
    expect(pickNight([session(SAMSUNG, t(9), t(10))], t(0), t(8))).toBeNull();
  });

  it("prefers Samsung Health's hypnogram and merges its split sessions", () => {
    const night = pickNight([
      // Sleep as Android, phone only: the entry's span, no real stages.
      session(SAA, t(0), t(8), [{ stage: 'sleeping', start_time: t(0), end_time: t(8) }]),
      // Samsung Health split the night around a wake-up.
      session(SAMSUNG, t(4), t(7, 45), [{ stage: 'rem', start_time: t(4), end_time: t(7, 45) }]),
      session(SAMSUNG, t(0, 20), t(3, 30), [{ stage: 'deep', start_time: t(0, 20), end_time: t(3, 30) }]),
    ], t(0), t(8));
    expect(night).toMatchObject({ source: SAMSUNG, started_at: t(0, 20), ended_at: t(7, 45) });
    expect(night!.stages.map((s) => s.stage)).toEqual(['deep', 'rem']);
  });

  it('prefers Samsung Health over Sleep as Android when both have stages', () => {
    const stages = (from: string, to: string) => [{ stage: 'light' as const, start_time: from, end_time: to }];
    const night = pickNight([
      session(SAA, t(0), t(8), stages(t(0), t(8))),
      session(SAMSUNG, t(1), t(6), stages(t(1), t(6))),
    ], t(0), t(8));
    expect(night!.source).toBe(SAMSUNG);
  });

  it('falls back to a staged source, then to the most overlap', () => {
    const staged = pickNight([
      session(SAMSUNG, t(0), t(8)),
      session(SAA, t(1), t(2), [{ stage: 'deep', start_time: t(1), end_time: t(2) }]),
    ], t(0), t(8));
    expect(staged!.source).toBe(SAA);
    const unstaged = pickNight([session('a', t(0), t(1)), session('b', t(1), t(8))], t(0), t(8));
    expect(unstaged!.source).toBe('b');
  });
});

describe('nightMetrics', () => {
  const t = (h: number, m = 0) => new Date(Date.UTC(2026, 9, 4, h, m)).toISOString();
  const st = (stage: SleepStage['stage'], from: string, to: string): SleepStage => ({ stage, start_time: from, end_time: to });

  it('measures efficiency, time to fall asleep and awakenings against the entry', () => {
    // In bed 00:00-08:00; asleep from 00:20.
    const stages = [
      st('awake', t(0), t(0, 20)),
      st('light', t(0, 20), t(2)),
      st('awake', t(2), t(2, 3)), // a blip: not an awakening, but awake time
      st('deep', t(2, 3), t(4)),
      st('awake', t(4), t(4, 10)), // an awakening
      st('rem', t(4, 10), t(5)),
      // Samsung Health split the night: nothing 05:00-05:30, an awakening.
      st('light', t(5, 30), t(7, 30)),
      st('awake', t(7, 30), t(8)),
    ];
    const m = nightMetrics(stages, t(0), t(8));
    expect(m.in_bed_minutes).toBe(480);
    expect(m.latency_minutes).toBe(20);
    expect(m.asleep_minutes).toBe(480 - 20 - 3 - 10 - 30 - 30);
    expect(m.efficiency).toBeCloseTo(387 / 480);
    expect(m.awakenings).toBe(2);
    expect(m.waso_minutes).toBe(3 + 10 + 30);
    expect(m.onset).toBe(t(0, 20));
    expect(m.stages).toMatchObject({ deep: 117, rem: 50, light: 220 });
  });

  it('clips to the entry: sleep before going to bed means no wait to fall asleep', () => {
    const m = nightMetrics([st('light', t(0), t(6))], t(1), t(5));
    expect(m.latency_minutes).toBe(0);
    expect(m.asleep_minutes).toBe(240);
    expect(m.efficiency).toBe(1);
  });
});

describe('typicalNight', () => {
  const t = (h: number, m = 0) => new Date(Date.UTC(2026, 9, 4, h, m)).toISOString();

  it('sums stage minutes per 15-minute slice from falling asleep, gaps as awake', () => {
    const bins = typicalNight([
      { onset: t(0), stages: [
        { stage: 'deep', start_time: t(0), end_time: t(0, 15) },
        { stage: 'rem', start_time: t(0, 20), end_time: t(0, 30) },
      ] },
      { onset: t(1), stages: [{ stage: 'deep', start_time: t(1), end_time: t(1, 30) }] },
    ]);
    expect(bins).toHaveLength(2);
    expect(bins[0]).toMatchObject({ offset_minutes: 0, nights: 2, deep: 30, light: 0, rem: 0, awake: 0 });
    expect(bins[1]).toMatchObject({ offset_minutes: 15, nights: 2, deep: 15, rem: 10, awake: 5 });
  });
});

describe('implausibleReasons', () => {
  const base = Date.UTC(2026, 9, 4, 0, 0);
  const at = (min: number) => new Date(base + min * 60000).toISOString();
  /** Back-to-back stages from 00:00, as [stage, minutes]. */
  const seq = (...parts: [SleepStage['stage'], number][]) => {
    let t = 0;
    return parts.map(([stage, minutes]) => {
      const s = { stage, start_time: at(t), end_time: at(t + minutes) };
      t += minutes;
      return s;
    });
  };
  const codes = (stages: SleepStage[]) =>
    implausibleReasons(stages, nightMetrics(stages, at(0), at(stages.length ? (Date.parse(stages[stages.length - 1].end_time) - base) / 60000 : 0))).map((r) => r.code);
  // A watch-like night: five 90-minute cycles (light, deep, light, REM, light).
  const cycle: [SleepStage['stage'], number][] = [['light', 30], ['deep', 20], ['light', 15], ['rem', 20], ['light', 5]];
  const realNight = seq(...cycle, ...cycle, ...cycle, ...cycle, ...cycle);

  it('passes a night that looks real', () => {
    expect(codes(realNight)).toEqual([]);
  });

  it('flags a phone on the nightstand: hours of unbroken deep sleep, few changes', () => {
    const night = seq(['light', 20], ['deep', 200], ['light', 60], ['rem', 30], ['light', 40], ['deep', 100]);
    expect(codes(night)).toEqual(expect.arrayContaining(['deep_share', 'long_deep', 'few_changes']));
  });

  it('flags too much REM, too little light, and REM straight after falling asleep', () => {
    const c: [SleepStage['stage'], number][] = [['rem', 25], ['light', 5], ['deep', 20], ['light', 5], ['rem', 25], ['deep', 10]];
    const night = seq(...c, ...c, ...c, ...c);
    expect(codes(night)).toEqual(['rem_share', 'light_share', 'early_rem']);
  });

  it('flags a long unbroken REM stretch, merging back-to-back segments', () => {
    const night = seq(...cycle, ...cycle, ...cycle, ['rem', 50], ['rem', 50], ['light', 30]);
    expect(codes(night)).toContain('long_rem');
  });

  it('skips the share and change checks for a nap', () => {
    expect(codes(seq(['light', 10], ['deep', 60]))).toEqual([]);
  });

  it('stagesForStats keeps plausible nights and says why others are left out', () => {
    const night = (stages: SleepStage[]) => ({ source: 'com.urbandroid.sleep', started_at: stages[0].start_time, ended_at: stages[stages.length - 1].end_time, stages });
    const good = stagesForStats(night(realNight), realNight[0].start_time, realNight[realNight.length - 1].end_time);
    expect(good.stages).toHaveLength(realNight.length);
    const flat = seq(['deep', 400]);
    const bad = stagesForStats(night(flat), at(0), at(400));
    expect(bad.stages).toBeNull();
    expect(bad.stages === null && bad.reasons?.map((r) => r.message)).toContain('400 minutes of unbroken deep sleep (over 90)');
    expect(stagesForStats(null, at(0), at(400))).toEqual({ stages: null, reasons: null });
  });
});
