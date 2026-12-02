/**
 * Health plugin — reading series back.
 *
 * Heart rate (and other measured series) may be stored two ways: as buckets
 * (the app's per-minute averages, the recommended setting) or as raw samples
 * in health_measurements. Readers combine both, weighting averages by sample
 * count, so either app setting works.
 */

import type { HealthSeriesPoint } from 'wwp-shared';
import { query } from '../../../server/src/db';

/** Points of a measured series (buckets + raw samples) between two moments. */
function measuredPointsSql(metricParam: string, fromParam: string, toParam: string): string {
  return `
    SELECT bucket_start AS at, timezone, avg, min, max, GREATEST(sample_count, 1) AS n
      FROM health_buckets
     WHERE user_id = $1 AND metric = ${metricParam} AND avg IS NOT NULL
       AND bucket_start >= ${fromParam} AND bucket_start < ${toParam}
    UNION ALL
    SELECT start_at AS at, timezone, value AS avg, value AS min, value AS max, 1 AS n
      FROM health_measurements
     WHERE user_id = $1 AND type = ${metricParam} AND value IS NOT NULL
       AND start_at >= ${fromParam} AND start_at < ${toParam}`;
}

export interface SeriesPoint extends HealthSeriesPoint {
  timezone: string;
}

/** A measured series averaged into `stepMinutes` windows. */
export async function measuredSeries(
  userId: string,
  metric: string,
  from: Date,
  to: Date,
  stepMinutes: number,
): Promise<SeriesPoint[]> {
  const step = Math.max(1, Math.min(24 * 60, Math.round(stepMinutes)));
  const result = await query(
    `SELECT date_bin(make_interval(mins => $5), p.at, TIMESTAMPTZ '2000-01-01 00:00:00+00') AS at,
            (array_agg(p.timezone ORDER BY p.at DESC))[1] AS timezone,
            SUM(p.avg * p.n) / SUM(p.n) AS avg,
            MIN(p.min) AS min,
            MAX(p.max) AS max
       FROM (${measuredPointsSql('$2', '$3', '$4')}) p
      GROUP BY 1
      ORDER BY 1`,
    [userId, metric, from.toISOString(), to.toISOString(), step],
  );
  return result.rows.map((r) => ({
    at: new Date(r.at).toISOString(),
    timezone: r.timezone,
    avg: Number(r.avg),
    min: Number(r.min),
    max: Number(r.max),
  }));
}

/** Accumulated series (steps, distance...) summed into `stepMinutes` windows. */
export async function accumulatedSeries(
  userId: string,
  metric: string,
  from: Date,
  to: Date,
  stepMinutes: number,
): Promise<{ at: string; timezone: string; total: number }[]> {
  const step = Math.max(1, Math.min(24 * 60, Math.round(stepMinutes)));
  // Buckets when the app sends them; raw interval records otherwise (never
  // both for the same window, or a day would count twice).
  const result = await query(
    `WITH b AS (
       SELECT bucket_start AS at, timezone, total
         FROM health_buckets
        WHERE user_id = $1 AND metric = $2 AND total IS NOT NULL
          AND bucket_start >= $3 AND bucket_start < $4
     ), r AS (
       SELECT start_at AS at, timezone, value AS total
         FROM health_measurements
        WHERE user_id = $1 AND type = $2 AND value IS NOT NULL
          AND start_at >= $3 AND start_at < $4
          AND NOT EXISTS (SELECT 1 FROM b)
     )
     SELECT date_bin(make_interval(mins => $5), p.at, TIMESTAMPTZ '2000-01-01 00:00:00+00') AS at,
            (array_agg(p.timezone ORDER BY p.at DESC))[1] AS timezone,
            SUM(p.total) AS total
       FROM (SELECT * FROM b UNION ALL SELECT * FROM r) p
      GROUP BY 1
      ORDER BY 1`,
    [userId, metric, from.toISOString(), to.toISOString(), step],
  );
  return result.rows.map((r) => ({ at: new Date(r.at).toISOString(), timezone: r.timezone, total: Number(r.total) }));
}

export interface DayHealth {
  date: string;
  steps: number | null;
  distance_m: number | null;
  active_kcal: number | null;
  total_kcal: number | null;
  floors: number | null;
  hr_avg: number | null;
  hr_low: number | null;
  hr_high: number | null;
  spo2: number | null;
  weight_kg: number | null;
  body_fat: number | null;
  workouts: number;
  workout_minutes: number;
}

function emptyDay(date: string): DayHealth {
  return {
    date,
    steps: null,
    distance_m: null,
    active_kcal: null,
    total_kcal: null,
    floors: null,
    hr_avg: null,
    hr_low: null,
    hr_high: null,
    spo2: null,
    weight_kg: null,
    body_fat: null,
    workouts: 0,
    workout_minutes: 0,
  };
}

function n(value: unknown): number | null {
  if (value == null) return null;
  const x = Number(value);
  return Number.isFinite(x) ? x : null;
}

/** Every date from `from` to `to` inclusive (at most `limit`). */
export function datesBetween(from: string, to: string, limit = 3700): string[] {
  const out: string[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (d <= end && out.length < limit) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/**
 * Rows of `table` whose timestamp falls on one of the requested local dates,
 * as `(day, <alias>.*)`. Each date reads only its own neighbourhood (any
 * timezone's version of that day lies within a day either side), so sparse
 * dates years apart never scan everything between them.
 */
function onLocalDays(source: string, alias: string, timeCol: string): string {
  return `
    FROM unnest($2::date[]) AS d(day)
    JOIN LATERAL (${source}) ${alias}
      ON ${alias}.${timeCol} >= d.day - INTERVAL '1 day'
     AND ${alias}.${timeCol} < d.day + INTERVAL '2 days'
     AND (${alias}.${timeCol} AT TIME ZONE COALESCE(${alias}.timezone, 'UTC'))::date = d.day`;
}

/**
 * Per local day figures for the given dates, for the day summary and the
 * Health profile tab. Days without any data are absent.
 */
export async function dailyHealth(userId: string, dates: string[]): Promise<DayHealth[]> {
  const days = new Map<string, DayHealth>();
  if (dates.length === 0) return [];
  const day = (date: string) => {
    if (!days.has(date)) days.set(date, emptyDay(date));
    return days.get(date)!;
  };

  const bucketsOf = (metrics: string) => `
    SELECT * FROM health_buckets b0
     WHERE b0.user_id = $1 AND b0.metric IN (${metrics})
       AND b0.bucket_start >= d.day - INTERVAL '1 day' AND b0.bucket_start < d.day + INTERVAL '2 days'`;
  const measured = `
    SELECT p0.* FROM (${measuredPointsSql(`'heart_rate'`, `(d.day - INTERVAL '1 day')`, `(d.day + INTERVAL '2 days')`)}) p0`;

  const [totals, stepBuckets, hr, measures, workouts] = await Promise.all([
    query(
      `SELECT TO_CHAR(date, 'YYYY-MM-DD') AS date, steps, distance_m, active_kcal, total_kcal, floors
         FROM health_daily_totals
        WHERE user_id = $1 AND date = ANY($2::date[])`,
      [userId, dates],
    ),
    // Fallback when the app's daily totals are off: sum the buckets.
    query(
      `SELECT TO_CHAR(d.day, 'YYYY-MM-DD') AS date, b.metric, SUM(b.total) AS total
         ${onLocalDays(bucketsOf(`'steps', 'distance', 'active_calories'`), 'b', 'bucket_start')}
        GROUP BY 1, 2`,
      [userId, dates],
    ),
    query(
      `SELECT TO_CHAR(d.day, 'YYYY-MM-DD') AS date,
              SUM(p.avg * p.n) / SUM(p.n) AS avg,
              MIN(p.avg) AS low,
              MAX(p.avg) AS high
         ${onLocalDays(measured, 'p', 'at')}
        GROUP BY 1`,
      [userId, dates],
    ),
    query(
      `SELECT DISTINCT ON (date, type) date, type, value, avg_value FROM (
         SELECT TO_CHAR(d.day, 'YYYY-MM-DD') AS date, m.type, m.value, m.start_at,
                AVG(m.value) OVER (PARTITION BY d.day, m.type) AS avg_value
           ${onLocalDays(`
             SELECT * FROM health_measurements m0
              WHERE m0.user_id = $1 AND m0.type IN ('oxygen_saturation', 'weight', 'body_fat')
                AND m0.value IS NOT NULL
                AND m0.start_at >= d.day - INTERVAL '1 day' AND m0.start_at < d.day + INTERVAL '2 days'`, 'm', 'start_at')}
       ) x
       ORDER BY date, type, start_at DESC`,
      [userId, dates],
    ),
    query(
      `SELECT TO_CHAR(d.day, 'YYYY-MM-DD') AS date,
              COUNT(*)::int AS count,
              SUM(EXTRACT(EPOCH FROM (w.ended_at - w.started_at)))::float / 60 AS minutes
         ${onLocalDays(`
           SELECT * FROM health_workouts w0
            WHERE w0.user_id = $1
              AND w0.started_at >= d.day - INTERVAL '1 day' AND w0.started_at < d.day + INTERVAL '2 days'`, 'w', 'started_at')}
        GROUP BY 1`,
      [userId, dates],
    ),
  ]);

  for (const r of totals.rows) {
    const d = day(r.date);
    d.steps = n(r.steps);
    d.distance_m = n(r.distance_m);
    d.active_kcal = n(r.active_kcal);
    d.total_kcal = n(r.total_kcal);
    d.floors = n(r.floors);
  }
  for (const r of stepBuckets.rows) {
    const d = day(r.date);
    if (r.metric === 'steps' && d.steps == null) d.steps = Math.round(Number(r.total));
    if (r.metric === 'distance' && d.distance_m == null) d.distance_m = n(r.total);
    if (r.metric === 'active_calories' && d.active_kcal == null) d.active_kcal = n(r.total);
  }
  for (const r of hr.rows) {
    const d = day(r.date);
    d.hr_avg = n(r.avg);
    d.hr_low = n(r.low);
    d.hr_high = n(r.high);
  }
  for (const r of measures.rows) {
    const d = day(r.date);
    // SpO2 averages over the day; weight and body fat take the day's last reading.
    if (r.type === 'oxygen_saturation') d.spo2 = n(r.avg_value);
    if (r.type === 'weight') d.weight_kg = n(r.value);
    if (r.type === 'body_fat') d.body_fat = n(r.value);
  }
  for (const r of workouts.rows) {
    const d = day(r.date);
    d.workouts = Number(r.count);
    d.workout_minutes = Number(r.minutes) || 0;
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** The first day with any health data, or null. */
export async function earliestHealthDate(userId: string): Promise<string | null> {
  const result = await query(
    `SELECT MIN(d)::text AS date FROM (
       SELECT MIN(date) AS d FROM health_daily_totals WHERE user_id = $1
       UNION ALL
       SELECT MIN((bucket_start AT TIME ZONE timezone)::date) FROM health_buckets WHERE user_id = $1
       UNION ALL
       SELECT MIN((started_at AT TIME ZONE timezone)::date) FROM health_workouts WHERE user_id = $1
     ) x`,
    [userId],
  );
  return result.rows[0]?.date ?? null;
}
