/**
 * Sleep stages from Health Connect (pure helpers).
 *
 * Sleep as Android, tracking with a watch, writes each night to Health
 * Connect with its stages; the health plugin forwards those sessions here
 * (as Life Dashboard sends them: `session_end_time`, `duration_seconds` and
 * `stages` of `{ stage, start_time, end_time }`).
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
 * The Health Connect session matching a sleep entry, as a LATERAL join on
 * `sleep_entries se`: the session overlapping the entry the longest.
 */
export const MATCHING_HC_SESSION_SQL = `
  LEFT JOIN LATERAL (
    SELECT h.record_uuid AS hc_record_uuid, h.source AS hc_source, h.started_at AS hc_started_at,
           h.ended_at AS hc_ended_at, h.stages AS hc_stages
      FROM sleep_hc_sessions h
     WHERE h.user_id = se.user_id
       AND h.started_at < se.ended_at AND h.ended_at > se.started_at
     ORDER BY LEAST(h.ended_at, se.ended_at) - GREATEST(h.started_at, se.started_at) DESC
     LIMIT 1
  ) hc ON NOT se.is_pending`;
