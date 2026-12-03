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
