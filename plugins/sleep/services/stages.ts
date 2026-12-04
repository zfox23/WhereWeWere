/**
 * Sleep stages from Health Connect (pure helpers).
 *
 * Several apps write sleep sessions to Health Connect for the same night:
 * Samsung Health (the Galaxy Watch's own sleep tracking, with its
 * deep / light / REM / awake hypnogram) and Sleep as Android (whose session
 * matches the sleep entry its webhook created, with stages only when it
 * tracked with a watch). The health plugin forwards every session here (as
 * Life Dashboard sends them: `session_end_time`, `duration_seconds` and
 * `stages` of `{ stage, start_time, end_time }`); {@link pickNight} chooses
 * which of them describes a sleep entry.
 */

/** Health Connect stage names. */
export type SleepStageName =
  | 'unknown'
  | 'awake'
  | 'sleeping'
  | 'out_of_bed'
  | 'light'
  | 'deep'
  | 'rem'
  | 'awake_in_bed';

export interface SleepStage {
  stage: SleepStageName;
  start_time: string;
  end_time: string;
}

export interface SleepStageSummary {
  deep: number;
  light: number;
  rem: number;
  /** Awake, awake in bed and out of bed. */
  awake: number;
  /** Asleep without a stage ('sleeping' / 'unknown'). */
  other: number;
}

/** The package Sleep as Android writes to Health Connect under. */
export const SLEEP_AS_ANDROID_PACKAGE = 'com.urbandroid.sleep';

/** The package Samsung Health writes to Health Connect under. */
export const SAMSUNG_HEALTH_PACKAGE = 'com.sec.android.app.shealth';

/**
 * Sources whose stages win when several have them for the same night, best
 * first: Samsung Health's hypnogram is the watch's own staging (and what the
 * Samsung Health app shows).
 */
const PREFERRED_SOURCES = [SAMSUNG_HEALTH_PACKAGE, SLEEP_AS_ANDROID_PACKAGE];

const STAGES = new Set<SleepStageName>(['unknown', 'awake', 'sleeping', 'out_of_bed', 'light', 'deep', 'rem', 'awake_in_bed']);

function isoTime(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export interface HealthConnectSleepSession {
  record_uuid: string;
  source: string | null;
  started_at: string;
  ended_at: string;
  stages: SleepStage[];
  last_modified: string | null;
}

/** Read one Health Connect sleep record; null when it is unusable. */
export function parseHealthConnectSleep(record: Record<string, unknown>): HealthConnectSleepSession | null {
  const end = isoTime(record.session_end_time) ?? isoTime(record.end_time);
  const duration = Number(record.duration_seconds);
  let start = isoTime(record.start_time);
  if (!start && end && Number.isFinite(duration) && duration > 0) {
    start = new Date(Date.parse(end) - duration * 1000).toISOString();
  }
  if (!start || !end || Date.parse(end) <= Date.parse(start)) return null;
  const source = typeof record.source === 'string' && record.source ? record.source : null;
  const uuid = typeof record.uuid === 'string' && record.uuid ? record.uuid : `${source ?? 'unknown'}:${start}`;
  const stages: SleepStage[] = [];
  if (Array.isArray(record.stages)) {
    for (const raw of record.stages) {
      if (!raw || typeof raw !== 'object') continue;
      const s = raw as Record<string, unknown>;
      const stage = typeof s.stage === 'string' && STAGES.has(s.stage as SleepStageName) ? (s.stage as SleepStageName) : 'unknown';
      const from = isoTime(s.start_time);
      const to = isoTime(s.end_time);
      if (!from || !to || Date.parse(to) <= Date.parse(from)) continue;
      stages.push({ stage, start_time: from, end_time: to });
    }
  }
  stages.sort((a, b) => a.start_time.localeCompare(b.start_time));
  const meta = record.metadata && typeof record.metadata === 'object' ? (record.metadata as Record<string, unknown>) : null;
  return { record_uuid: uuid, source, started_at: start, ended_at: end, stages, last_modified: meta ? isoTime(meta.last_modified) : null };
}

/** Minutes per stage group. */
export function summarizeStages(stages: SleepStage[]): SleepStageSummary {
  const out: SleepStageSummary = { deep: 0, light: 0, rem: 0, awake: 0, other: 0 };
  for (const s of stages) {
    const minutes = Math.max(0, (Date.parse(s.end_time) - Date.parse(s.start_time)) / 60000);
    switch (s.stage) {
      case 'deep': out.deep += minutes; break;
      case 'light': out.light += minutes; break;
      case 'rem': out.rem += minutes; break;
      case 'awake':
      case 'awake_in_bed':
      case 'out_of_bed': out.awake += minutes; break;
      default: out.other += minutes;
    }
  }
  return out;
}

/** True when the stages say more than "asleep" (deep, light or REM present). */
export function hasRealStages(stages: SleepStage[]): boolean {
  return stages.some((s) => s.stage === 'deep' || s.stage === 'light' || s.stage === 'rem');
}

/**
 * Every Health Connect session overlapping a sleep entry, as a LATERAL join
 * on `sleep_entries se`: `hc_sessions` is a JSON array of
 * {@link StoredSleepSession} (null when there is none); {@link pickNight}
 * turns it into the night.
 */
export const MATCHING_HC_SESSION_SQL = `
  LEFT JOIN LATERAL (
    SELECT jsonb_agg(jsonb_build_object(
             'source', h.source, 'started_at', h.started_at, 'ended_at', h.ended_at, 'stages', h.stages
           ) ORDER BY h.started_at) AS hc_sessions
      FROM sleep_hc_sessions h
     WHERE h.user_id = se.user_id
       AND h.started_at < se.ended_at AND h.ended_at > se.started_at
  ) hc ON NOT se.is_pending`;

/** A stored session as {@link MATCHING_HC_SESSION_SQL} returns it. */
export interface StoredSleepSession {
  source: string | null;
  started_at: string;
  ended_at: string;
  stages: SleepStage[];
}

/** The night of a sleep entry: one source's sessions, merged. */
export interface SleepNightSession {
  source: string | null;
  started_at: string;
  ended_at: string;
  stages: SleepStage[];
}

function overlapMs(s: StoredSleepSession, from: number, to: number): number {
  return Math.max(0, Math.min(Date.parse(s.ended_at), to) - Math.max(Date.parse(s.started_at), from));
}

function sourceRank(source: string | null): number {
  const i = source ? PREFERRED_SOURCES.indexOf(source) : -1;
  return i === -1 ? PREFERRED_SOURCES.length : i;
}

/**
 * Choose the source describing a sleep entry and merge its sessions.
 *
 * The apps disagree on the night: Sleep as Android's session spans the sleep
 * entry (it created it), while Samsung Health detects sleep on its own and
 * splits a night into several sessions when you wake up. So sessions are
 * grouped by source, and the chosen source is the one that has real stages,
 * then the preferred one (Samsung Health), then the one covering most of the
 * entry. All of that source's sessions overlapping the entry make the night.
 */
export function pickNight(
  sessions: StoredSleepSession[] | null | undefined,
  entryStart: string | Date,
  entryEnd: string | Date,
): SleepNightSession | null {
  if (!Array.isArray(sessions) || sessions.length === 0) return null;
  const from = new Date(entryStart).getTime();
  const to = new Date(entryEnd).getTime();
  const bySource = new Map<string | null, StoredSleepSession[]>();
  for (const s of sessions) {
    if (overlapMs(s, from, to) <= 0) continue;
    const list = bySource.get(s.source) ?? [];
    list.push(s);
    bySource.set(s.source, list);
  }
  const groups = [...bySource.entries()].map(([source, list]) => ({
    source,
    list,
    staged: list.some((s) => Array.isArray(s.stages) && hasRealStages(s.stages)),
    overlap: list.reduce((sum, s) => sum + overlapMs(s, from, to), 0),
  }));
  if (groups.length === 0) return null;
  groups.sort((a, b) =>
    Number(b.staged) - Number(a.staged)
    || sourceRank(a.source) - sourceRank(b.source)
    || b.overlap - a.overlap);
  const best = groups[0];
  const iso = (v: string) => new Date(v).toISOString();
  const stages = best.list
    .flatMap((s) => (Array.isArray(s.stages) ? s.stages : []))
    .map((st) => ({ stage: st.stage, start_time: iso(st.start_time), end_time: iso(st.end_time) }))
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
  return {
    source: best.source,
    started_at: iso(best.list.reduce((m, s) => (Date.parse(s.started_at) < Date.parse(m) ? s.started_at : m), best.list[0].started_at)),
    ended_at: iso(best.list.reduce((m, s) => (Date.parse(s.ended_at) > Date.parse(m) ? s.ended_at : m), best.list[0].ended_at)),
    stages,
  };
}

// ---------------------------------------------------------------------------
// Per-night metrics and the typical night (Profile → Sleep)
// ---------------------------------------------------------------------------

const AWAKE_STAGES = new Set<SleepStageName>(['awake', 'awake_in_bed', 'out_of_bed']);

/** Awake stretches shorter than this are blips, not awakenings. */
export const AWAKENING_MIN_MINUTES = 5;

export interface NightMetrics {
  /** Minutes per stage group (the whole staged night, as on the entry page). */
  stages: SleepStageSummary;
  /** The sleep entry's span: Sleep as Android's start to end. */
  in_bed_minutes: number;
  /** Staged non-awake minutes inside the entry. */
  asleep_minutes: number;
  /** asleep / in bed, 0..1. */
  efficiency: number;
  /** Entry start to the first non-awake stage (0 when the stages start asleep before it). */
  latency_minutes: number;
  /** Awake stretches of at least {@link AWAKENING_MIN_MINUTES} between first falling asleep and the final wake-up. */
  awakenings: number;
  /** All awake time between first falling asleep and the final wake-up ("wake after sleep onset"). */
  waso_minutes: number;
  /** When sleep began (first non-awake stage), for the typical night. */
  onset: string | null;
}

/**
 * The numbers for one staged night. "In bed" is the sleep entry; asleep is
 * any non-awake stage inside it. Awake time after falling asleep is every
 * gap between asleep stretches: awake stages, and gaps between Samsung
 * Health's split sessions (it splits where you woke).
 */
export function nightMetrics(stages: SleepStage[], entryStart: string | Date, entryEnd: string | Date): NightMetrics {
  const from = new Date(entryStart).getTime();
  const to = new Date(entryEnd).getTime();
  const inBed = Math.max(0, (to - from) / 60000);
  // Asleep stretches inside the entry, merged where they touch.
  const asleep: [number, number][] = [];
  for (const s of [...stages].sort((a, b) => a.start_time.localeCompare(b.start_time))) {
    if (AWAKE_STAGES.has(s.stage)) continue;
    const a = Math.max(from, Date.parse(s.start_time));
    const b = Math.min(to, Date.parse(s.end_time));
    if (b <= a) continue;
    const last = asleep[asleep.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else asleep.push([a, b]);
  }
  const asleepMinutes = asleep.reduce((sum, [a, b]) => sum + (b - a) / 60000, 0);
  let awakenings = 0;
  let waso = 0;
  for (let i = 1; i < asleep.length; i++) {
    const gap = (asleep[i][0] - asleep[i - 1][1]) / 60000;
    waso += gap;
    if (gap >= AWAKENING_MIN_MINUTES) awakenings++;
  }
  return {
    stages: summarizeStages(stages),
    in_bed_minutes: inBed,
    asleep_minutes: asleepMinutes,
    efficiency: inBed > 0 ? Math.min(1, asleepMinutes / inBed) : 0,
    latency_minutes: asleep.length > 0 ? Math.max(0, (asleep[0][0] - from) / 60000) : 0,
    awakenings,
    waso_minutes: waso,
    onset: asleep.length > 0 ? new Date(asleep[0][0]).toISOString() : null,
  };
}

/** One slice of the typical night: minutes per stage group across nights, from sleep onset. */
export interface TypicalNightBin {
  /** Minutes after falling asleep. */
  offset_minutes: number;
  /** Nights still in bed (staged) during this slice. */
  nights: number;
  deep: number;
  light: number;
  rem: number;
  awake: number;
}

export const TYPICAL_BIN_MINUTES = 15;
const TYPICAL_MAX_HOURS = 12;

function stageGroup(stage: SleepStageName): 'deep' | 'light' | 'rem' | 'awake' {
  if (stage === 'deep' || stage === 'rem') return stage;
  return AWAKE_STAGES.has(stage) ? 'awake' : 'light';
}

/**
 * The typical night: for each {@link TYPICAL_BIN_MINUTES} slice after falling
 * asleep, the minutes spent in each stage group, summed over nights (the
 * client turns them into shares). Gaps between split sessions count as
 * awake, up to the night's last stage.
 */
export function typicalNight(nights: { stages: SleepStage[]; onset: string | null }[]): TypicalNightBin[] {
  const binMs = TYPICAL_BIN_MINUTES * 60000;
  const count = (TYPICAL_MAX_HOURS * 60) / TYPICAL_BIN_MINUTES;
  const bins: TypicalNightBin[] = Array.from({ length: count }, (_, i) => ({
    offset_minutes: i * TYPICAL_BIN_MINUTES, nights: 0, deep: 0, light: 0, rem: 0, awake: 0,
  }));
  for (const night of nights) {
    if (!night.onset || night.stages.length === 0) continue;
    const onset = Date.parse(night.onset);
    const sorted = [...night.stages].sort((a, b) => a.start_time.localeCompare(b.start_time));
    const end = Math.max(...sorted.map((s) => Date.parse(s.end_time)));
    const covered = new Set<number>();
    const add = (group: 'deep' | 'light' | 'rem' | 'awake', a: number, b: number) => {
      for (let t = Math.max(a, onset); t < b; ) {
        const i = Math.floor((t - onset) / binMs);
        if (i >= count) break;
        const binEnd = onset + (i + 1) * binMs;
        const until = Math.min(b, binEnd);
        bins[i][group] += (until - t) / 60000;
        covered.add(i);
        t = until;
      }
    };
    let cursor = onset;
    for (const s of sorted) {
      const a = Date.parse(s.start_time);
      const b = Date.parse(s.end_time);
      if (a > cursor) add('awake', cursor, a);
      add(stageGroup(s.stage), a, b);
      cursor = Math.max(cursor, b);
    }
    if (end > onset) for (const i of covered) bins[i].nights++;
  }
  // Drop the empty tail.
  let last = bins.length - 1;
  while (last >= 0 && bins[last].nights === 0) last--;
  return bins.slice(0, last + 1);
}

// ---------------------------------------------------------------------------
// Plausibility: is a night's hypnogram fit for stage statistics?
// ---------------------------------------------------------------------------

/**
 * Stages that are kept for display but left out of stage statistics when
 * they fail any of these checks. Phone-based tracking (Sleep as Android with
 * the phone off the bed) produces hypnograms no real night has: hours of
 * unbroken "deep" sleep, half the night in REM, REM right after falling
 * asleep, or almost no stage changes. The checks look at the stages
 * themselves, whatever their source.
 */
export const PLAUSIBILITY = {
  /** Share checks and the stage-change check need a full night: naps can be all deep. */
  minAsleepMinutes: 180,
  /** Shares of staged sleep (deep + light + REM). Adults: deep ~13-23%, REM ~20-25%, light ~50%. */
  maxDeepShare: 0.4,
  maxRemShare: 0.4,
  minLightShare: 0.25,
  /** Longest unbroken deep or REM stretch, minutes. Real cycles run ~90 minutes in all. */
  maxDeepRunMinutes: 90,
  maxRemRunMinutes: 90,
  /** REM this soon after falling asleep (minutes)... */
  earlyRemWindowMinutes: 30,
  /** ...for at least this long counts as sleep-onset REM, which healthy nights rarely have. */
  earlyRemMinMinutes: 10,
  /** Stage changes per hour asleep. Watches record several per hour. */
  minChangesPerHour: 2,
} as const;

export type ImplausibleCode =
  | 'deep_share'
  | 'rem_share'
  | 'light_share'
  | 'long_deep'
  | 'long_rem'
  | 'early_rem'
  | 'few_changes';

export interface ImplausibleReason {
  code: ImplausibleCode;
  /** Plain words for the UI, e.g. "Deep sleep is 55% of the night (over 40%)". */
  message: string;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Longest stretch of one stage, merging back-to-back segments (minutes). */
function longestRun(sorted: SleepStage[], stage: SleepStageName): number {
  let best = 0;
  let runStart = -1;
  let runEnd = -1;
  for (const s of sorted) {
    const a = Date.parse(s.start_time);
    const b = Date.parse(s.end_time);
    if (s.stage !== stage) { runStart = -1; continue; }
    if (runStart >= 0 && a <= runEnd + 60_000) runEnd = Math.max(runEnd, b);
    else { runStart = a; runEnd = b; }
    best = Math.max(best, (runEnd - runStart) / 60000);
  }
  return best;
}

/**
 * Why a night's stages are implausible (empty when they look like a real
 * night). `metrics` is {@link nightMetrics} for the same stages.
 */
export function implausibleReasons(stages: SleepStage[], metrics: NightMetrics): ImplausibleReason[] {
  const P = PLAUSIBILITY;
  const out: ImplausibleReason[] = [];
  const sorted = [...stages].sort((a, b) => a.start_time.localeCompare(b.start_time));
  const { deep, light, rem } = metrics.stages;
  const total = deep + light + rem;
  const fullNight = metrics.asleep_minutes >= P.minAsleepMinutes;

  if (fullNight && total > 0) {
    if (deep / total > P.maxDeepShare) {
      out.push({ code: 'deep_share', message: `Deep sleep is ${pct(deep / total)} of the night (over ${pct(P.maxDeepShare)})` });
    }
    if (rem / total > P.maxRemShare) {
      out.push({ code: 'rem_share', message: `REM is ${pct(rem / total)} of the night (over ${pct(P.maxRemShare)})` });
    }
    if (light / total < P.minLightShare) {
      out.push({ code: 'light_share', message: `Light sleep is only ${pct(light / total)} of the night (under ${pct(P.minLightShare)})` });
    }
  }

  const deepRun = longestRun(sorted, 'deep');
  if (deepRun > P.maxDeepRunMinutes) {
    out.push({ code: 'long_deep', message: `${Math.round(deepRun)} minutes of unbroken deep sleep (over ${P.maxDeepRunMinutes})` });
  }
  const remRun = longestRun(sorted, 'rem');
  if (remRun > P.maxRemRunMinutes) {
    out.push({ code: 'long_rem', message: `${Math.round(remRun)} minutes of unbroken REM (over ${P.maxRemRunMinutes})` });
  }

  if (metrics.onset) {
    const onset = Date.parse(metrics.onset);
    const windowEnd = onset + P.earlyRemWindowMinutes * 60000;
    const earlyRem = sorted
      .filter((s) => s.stage === 'rem')
      .reduce((sum, s) => sum + Math.max(0, Math.min(Date.parse(s.end_time), windowEnd) - Math.max(Date.parse(s.start_time), onset)) / 60000, 0);
    if (earlyRem >= P.earlyRemMinMinutes) {
      out.push({ code: 'early_rem', message: `${Math.round(earlyRem)} minutes of REM in the first ${P.earlyRemWindowMinutes} minutes asleep` });
    }
  }

  if (fullNight) {
    let changes = 0;
    for (let i = 1; i < sorted.length; i++) if (sorted[i].stage !== sorted[i - 1].stage) changes++;
    const perHour = changes / (metrics.asleep_minutes / 60);
    if (perHour < P.minChangesPerHour) {
      out.push({ code: 'few_changes', message: `${changes} stage change${changes === 1 ? '' : 's'} in ${formatHours(metrics.asleep_minutes)} asleep (under ${P.minChangesPerHour} an hour)` });
    }
  }
  return out;
}

function formatHours(minutes: number): string {
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/**
 * A night's stages for statistics: its metrics when it has real stages that
 * pass {@link implausibleReasons}, else why not.
 */
export function stagesForStats(
  night: SleepNightSession | null,
  entryStart: string | Date,
  entryEnd: string | Date,
): { stages: SleepStage[]; metrics: NightMetrics } | { stages: null; reasons: ImplausibleReason[] | null } {
  if (!night || !hasRealStages(night.stages)) return { stages: null, reasons: null };
  const metrics = nightMetrics(night.stages, entryStart, entryEnd);
  const reasons = implausibleReasons(night.stages, metrics);
  return reasons.length > 0 ? { stages: null, reasons } : { stages: night.stages, metrics };
}
