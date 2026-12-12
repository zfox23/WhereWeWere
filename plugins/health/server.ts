/**
 * Health plugin — server half.
 *
 * Data arrives from the Life Dashboard companion app, which reads Android
 * Health Connect on the phone (where Samsung Health puts the Galaxy Watch's
 * data) and POSTs it here every 15 minutes or more:
 *
 *   POST /api/v1/webhook/health/:token   (X-Signature: sha256=<hmac>)
 *
 * The token is the user's personal webhook token; the optional HMAC secret
 * is the plugin's own (Settings > Health). Bodies are stored first and
 * processed by a queue (./services/payloads), because the app gives up after
 * 10 seconds. Sleep sessions are handed to the sleep plugin through the core
 * health bus; heart rate is offered to other plugins as a health series.
 *
 * Storage is CUSTOM: health_daily_totals, health_buckets,
 * health_measurements and health_workouts (migration 087). Workouts are the
 * timeline items.
 */

import { Router, Request, Response } from 'express';
import type { CheckinTypeServerPlugin, PluginTimelineContext } from 'wwp-shared';
import { isValidTimeZone } from 'wwp-shared';
import { pool, query } from '../../server/src/db';
import { timelineColumnList } from '../../server/src/plugins/timeline';
import { timelineWhereConditions } from '../../server/src/plugins/sql';
import { currentUserId } from '../../server/src/auth/context';
import { webhookUser } from '../../server/src/auth/middleware';
import { daySummary } from './daySummary';
import {
  clearSecret,
  drainAllPending,
  drainUser,
  getSecret,
  payloadStatus,
  regenerateSecret,
  retryFailed,
  signatureMatches,
  storePayload,
} from './services/payloads';
import { accumulatedSeries, dailyHealth, datesBetween, earliestHealthDate, measuredSeries } from './services/series';
import { MEASUREMENT_FIELDS } from './services/ingest';
import { workoutLabel } from './services/format';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Accumulated series (summed per window); everything else is measured (averaged). */
const ACCUMULATED = new Set(['steps', 'distance', 'active_calories', 'total_calories', 'floors_climbed', 'elevation_gained']);

// ---------------------------------------------------------------------------
// Public webhook: /api/v1/webhook/health/:token
// ---------------------------------------------------------------------------

const webhookRouter = Router();

webhookRouter.post('/:token', webhookUser, async (req: Request, res: Response) => {
  try {
    const userId = currentUserId();
    const body = req.body;
    if (!req.rawBody || !body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ error: 'Expected a JSON object' });
    }
    const secret = await getSecret(userId);
    // 401 makes the app keep the payload (and those after it) until the
    // secret is fixed, then deliver them all in order.
    if (secret && !signatureMatches(secret, req.rawBody, req.get('X-Signature'))) {
      return res.status(401).json({ error: 'Bad signature' });
    }
    const isNew = await storePayload(userId, req.rawBody, body);
    // Answer before processing: the app waits at most 10 seconds.
    res.status(204).end();
    if (isNew) void drainUser(userId);
  } catch (err) {
    console.error('Health webhook error:', err);
    if (!res.headersSent) res.status(500).json({ error: 'Webhook processing failed' });
  }
});

// Anything else is a plain 404: this router sits outside the login guard.
webhookRouter.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Not found' });
});

// ---------------------------------------------------------------------------
// Signed-in API: /api/v1/health
// ---------------------------------------------------------------------------

const healthRouter = Router();

function parseInstant(value: unknown): Date | null {
  if (typeof value !== 'string' || !value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms) : null;
}

/** Receiving status for Settings > Health. */
healthRouter.get('/status', async (_req: Request, res: Response) => {
  try {
    const userId = currentUserId();
    const [secret, status] = await Promise.all([getSecret(userId), payloadStatus(userId)]);
    res.json({ has_secret: secret != null, ...status });
  } catch (err) {
    console.error('Health status error:', err);
    res.status(500).json({ error: 'Failed to load health status' });
  }
});

/** The signing secret (shown in Settings so it can be typed into the app). */
healthRouter.get('/secret', async (_req: Request, res: Response) => {
  try {
    res.json({ secret: await getSecret(currentUserId()) });
  } catch (err) {
    console.error('Health secret error:', err);
    res.status(500).json({ error: 'Failed to load the secret' });
  }
});

healthRouter.post('/secret', async (_req: Request, res: Response) => {
  try {
    res.json({ secret: await regenerateSecret(currentUserId()) });
  } catch (err) {
    console.error('Health secret error:', err);
    res.status(500).json({ error: 'Failed to create a secret' });
  }
});

healthRouter.delete('/secret', async (_req: Request, res: Response) => {
  try {
    await clearSecret(currentUserId());
    res.json({ secret: null });
  } catch (err) {
    console.error('Health secret error:', err);
    res.status(500).json({ error: 'Failed to remove the secret' });
  }
});

/** Process failed payloads again (after a fix). */
healthRouter.post('/retry', async (_req: Request, res: Response) => {
  try {
    res.json({ retried: await retryFailed(currentUserId()) });
  } catch (err) {
    console.error('Health retry error:', err);
    res.status(500).json({ error: 'Failed to retry payloads' });
  }
});

/** A series between two moments: ?metric=heart_rate&from=<iso>&to=<iso>&step=<minutes>. */
healthRouter.get('/series', async (req: Request, res: Response) => {
  try {
    const metric = String(req.query.metric ?? '');
    const from = parseInstant(req.query.from);
    const to = parseInstant(req.query.to);
    const step = Number(req.query.step ?? 5);
    if (!(metric in MEASUREMENT_FIELDS) || !from || !to || to <= from || !Number.isFinite(step)) {
      return res.status(400).json({ error: 'metric, from and to are required' });
    }
    if (to.getTime() - from.getTime() > 400 * 86_400_000) {
      return res.status(400).json({ error: 'Range too long' });
    }
    const userId = currentUserId();
    if (ACCUMULATED.has(metric)) {
      res.json({ metric, kind: 'accumulated', points: await accumulatedSeries(userId, metric, from, to, step) });
    } else {
      res.json({ metric, kind: 'measured', points: await measuredSeries(userId, metric, from, to, step) });
    }
  } catch (err) {
    console.error('Health series error:', err);
    res.status(500).json({ error: 'Failed to load the series' });
  }
});

/** Per-day figures for the Health profile tab: ?from=YYYY-MM-DD&to=YYYY-MM-DD. */
healthRouter.get('/trends', async (req: Request, res: Response) => {
  try {
    const userId = currentUserId();
    let from = typeof req.query.from === 'string' && DATE_RE.test(req.query.from) ? req.query.from : null;
    const to = typeof req.query.to === 'string' && DATE_RE.test(req.query.to)
      ? req.query.to
      : new Date().toISOString().slice(0, 10);
    if (!from) from = (await earliestHealthDate(userId)) ?? to;
    if (from > to) return res.status(400).json({ error: 'from must not be after to' });
    res.json({ from, to, days: await dailyHealth(userId, datesBetween(from, to)) });
  } catch (err) {
    console.error('Health trends error:', err);
    res.status(500).json({ error: 'Failed to load health trends' });
  }
});

healthRouter.get('/stats/earliest', async (_req: Request, res: Response) => {
  try {
    res.json({ date: await earliestHealthDate(currentUserId()) });
  } catch (err) {
    console.error('Health earliest error:', err);
    res.status(500).json({ error: 'Failed to load the earliest date' });
  }
});

function workoutToApi(row: any) {
  return {
    id: row.id,
    record_uuid: row.record_uuid,
    exercise_type: row.exercise_type,
    name: row.name,
    title: row.title,
    label: workoutLabel(row),
    started_at: row.started_at,
    ended_at: row.ended_at,
    timezone: row.timezone,
    duration_s: row.duration_s,
    kcal: row.kcal == null ? null : Number(row.kcal),
    meters: row.meters == null ? null : Number(row.meters),
    source: row.source,
    data: row.data ?? {},
  };
}

healthRouter.get('/workouts/:id', async (req: Request, res: Response) => {
  try {
    const userId = currentUserId();
    const result = await query(
      `SELECT * FROM health_workouts WHERE id::text = $1 AND user_id = $2`,
      [String(req.params.id), userId],
    );
    const row = result.rows[0];
    if (!row) return res.status(404).json({ error: 'Workout not found' });
    const start = new Date(row.started_at);
    const end = new Date(row.ended_at);
    const minutes = (end.getTime() - start.getTime()) / 60000;
    const step = minutes <= 90 ? 1 : minutes <= 360 ? 2 : 5;
    const heartRate = await measuredSeries(userId, 'heart_rate', start, new Date(end.getTime() + 60_000), step);
    res.json({ ...workoutToApi(row), heart_rate: heartRate });
  } catch (err) {
    console.error('Health workout error:', err);
    res.status(500).json({ error: 'Failed to load the workout' });
  }
});

// ---------------------------------------------------------------------------
// Backup (all health tables travel in the primary payload, bulk-inserted)
// ---------------------------------------------------------------------------

interface HealthBackup {
  workouts?: Record<string, unknown>[];
  daily_totals?: Record<string, unknown>[];
  buckets?: Record<string, unknown>[];
  measurements?: Record<string, unknown>[];
}

const RESTORE_CHUNK = 5000;

async function restoreRows(
  run: (sql: string, values: unknown[]) => Promise<{ rowCount: number | null }>,
  rows: Record<string, unknown>[] | undefined,
  sql: string,
  userId: string,
): Promise<number> {
  let inserted = 0;
  const list = Array.isArray(rows) ? rows : [];
  for (let i = 0; i < list.length; i += RESTORE_CHUNK) {
    const result = await run(sql, [userId, JSON.stringify(list.slice(i, i + RESTORE_CHUNK))]);
    inserted += result.rowCount ?? 0;
  }
  return inserted;
}

const RESTORE_WORKOUTS = `
  INSERT INTO health_workouts (id, user_id, record_uuid, exercise_type, name, title, started_at, ended_at,
                               timezone, duration_s, kcal, meters, source, data, last_modified, created_at, updated_at)
  SELECT t.id, $1, t.record_uuid, t.exercise_type, t.name, t.title, t.started_at, t.ended_at,
         COALESCE(t.timezone, 'UTC'), t.duration_s, t.kcal, t.meters, t.source, COALESCE(t.data, '{}'::jsonb),
         t.last_modified, COALESCE(t.created_at, NOW()), COALESCE(t.updated_at, NOW())
    FROM jsonb_to_recordset($2::jsonb) AS t(
      id uuid, record_uuid text, exercise_type text, name text, title text, started_at timestamptz,
      ended_at timestamptz, timezone text, duration_s int, kcal float8, meters float8, source text,
      data jsonb, last_modified timestamptz, created_at timestamptz, updated_at timestamptz)
   WHERE t.id IS NOT NULL AND t.record_uuid IS NOT NULL AND t.started_at IS NOT NULL
     AND t.ended_at IS NOT NULL AND t.ended_at >= t.started_at
  ON CONFLICT DO NOTHING`;

const RESTORE_DAILY_TOTALS = `
  INSERT INTO health_daily_totals (user_id, date, steps, distance_m, active_kcal, total_kcal, floors, elevation_m, payload_at)
  SELECT $1, t.date, t.steps, t.distance_m, t.active_kcal, t.total_kcal, t.floors, t.elevation_m, t.payload_at
    FROM jsonb_to_recordset($2::jsonb) AS t(
      date date, steps int, distance_m float8, active_kcal float8, total_kcal float8,
      floors float8, elevation_m float8, payload_at timestamptz)
   WHERE t.date IS NOT NULL
  ON CONFLICT DO NOTHING`;

const RESTORE_BUCKETS = `
  INSERT INTO health_buckets (user_id, metric, bucket_start, bucket_end, avg, min, max, total, sample_count, sources, timezone)
  SELECT $1, t.metric, t.bucket_start, t.bucket_end, t.avg, t.min, t.max, t.total, COALESCE(t.sample_count, 0),
         COALESCE(t.sources, '{}'), COALESCE(t.timezone, 'UTC')
    FROM jsonb_to_recordset($2::jsonb) AS t(
      metric text, bucket_start timestamptz, bucket_end timestamptz, avg float8, min float8, max float8,
      total float8, sample_count int, sources text[], timezone text)
   WHERE t.metric IS NOT NULL AND t.bucket_start IS NOT NULL AND t.bucket_end IS NOT NULL
  ON CONFLICT DO NOTHING`;

const RESTORE_MEASUREMENTS = `
  INSERT INTO health_measurements (user_id, type, record_uuid, start_at, end_at, value, data, source, timezone, last_modified)
  SELECT $1, t.type, t.record_uuid, t.start_at, t.end_at, t.value, COALESCE(t.data, '{}'::jsonb), t.source,
         COALESCE(t.timezone, 'UTC'), t.last_modified
    FROM jsonb_to_recordset($2::jsonb) AS t(
      type text, record_uuid text, start_at timestamptz, end_at timestamptz, value float8, data jsonb,
      source text, timezone text, last_modified timestamptz)
   WHERE t.type IS NOT NULL AND t.record_uuid IS NOT NULL AND t.start_at IS NOT NULL
  ON CONFLICT DO NOTHING`;

// ---------------------------------------------------------------------------
// Plugin server half
// ---------------------------------------------------------------------------

const DAY_LINE_HOUR = 12;

/**
 * Workouts whose time a track covers: at least half of the shorter of the
 * two overlaps. Kept off the timeline (the workout page still has them).
 */
const COVERED_BY_TRACK_SQL = `NOT EXISTS (
  SELECT 1 FROM tracks t
  WHERE t.user_id = hw.user_id AND t.started_at < hw.ended_at AND t.ended_at > hw.started_at
    AND LEAST(t.ended_at, hw.ended_at) - GREATEST(t.started_at, hw.started_at)
        >= LEAST(t.ended_at - t.started_at, hw.ended_at - hw.started_at) / 2
)`;

export const server: CheckinTypeServerPlugin = {
  storage: 'custom',
  daySummary,

  api: [
    { mount: '/health', router: healthRouter },
    // Public: authenticated per request by the token in the URL (+ HMAC).
    { mount: '/webhook/health', router: webhookRouter, public: true },
  ],

  settingsKeys: [
    {
      name: 'timezone',
      type: 'string',
      label: 'Fallback timezone for health data before your first check-in',
      default: 'UTC',
      validate: (v) => (typeof v === 'string' && isValidTimeZone(v) ? null : 'Timezone must be a valid IANA timezone'),
    },
  ],

  // Payloads a restart interrupted.
  onServerStart: async () => {
    if (process.env.NODE_ENV === 'test') return;
    await drainAllPending();
  },

  healthSeries: {
    heartRate: async (userId, from, to, stepMinutes) =>
      (await measuredSeries(userId, 'heart_rate', from, to, stepMinutes)).map(({ at, avg, min, max }) => ({ at, avg, min, max })),
  },

  // Workouts are the timeline items.
  buildTimelineSelect: () => ({
    sql: `
      SELECT ${timelineColumnList({
        type: `'health'`,
        id: 'hw.id',
        user_id: 'hw.user_id',
        notes: 'NULL::text',
        checked_in_at: 'hw.started_at',
        created_at: 'hw.created_at',
        data: `jsonb_build_object(
          'name', hw.name,
          'title', hw.title,
          'exercise_type', hw.exercise_type,
          'started_at', hw.started_at,
          'ended_at', hw.ended_at,
          'duration_s', hw.duration_s,
          'kcal', hw.kcal,
          'meters', hw.meters,
          'source', hw.source
        )`,
        timezone: 'hw.timezone',
      })}
      FROM health_workouts hw
    `,
  }),

  buildTimelineWhere: (ctx: PluginTimelineContext) => {
    const conds = timelineWhereConditions(ctx, {
      alias: 'hw',
      timestampColumn: 'started_at',
      timezoneColumn: 'timezone',
      search: (c, q) => c.push(`(hw.name ILIKE '%' || ? || '%' OR hw.title ILIKE '%' || ? || '%')`, q, q),
    });
    // A workout recorded with GPS also arrives as a track (Strava sync, or an
    // upload); the track shows the route, so the workout leaves the timeline.
    conds.push(COVERED_BY_TRACK_SQL);
    return conds.build();
  },

  resolveTimestamps: () => ({
    sql: 'SELECT id, started_at AS checked_in_at FROM health_workouts WHERE id = ANY($1::uuid[])',
  }),

  earliestDate: () => ({
    sql: `SELECT MIN(DATE(started_at AT TIME ZONE COALESCE(timezone, 'UTC')))::text AS date
          FROM health_workouts WHERE user_id = $1`,
  }),

  backupExport: async ({ user_id }): Promise<HealthBackup> => {
    const [workouts, totals, buckets, measurements] = await Promise.all([
      query(
        `SELECT id, record_uuid, exercise_type, name, title, started_at, ended_at, timezone, duration_s,
                kcal, meters, source, data, last_modified, created_at, updated_at
           FROM health_workouts WHERE user_id = $1 ORDER BY started_at`,
        [user_id],
      ),
      query(
        `SELECT TO_CHAR(date, 'YYYY-MM-DD') AS date, steps, distance_m, active_kcal, total_kcal, floors,
                elevation_m, payload_at
           FROM health_daily_totals WHERE user_id = $1 ORDER BY date`,
        [user_id],
      ),
      query(
        `SELECT metric, bucket_start, bucket_end, avg, min, max, total, sample_count, sources, timezone
           FROM health_buckets WHERE user_id = $1 ORDER BY metric, bucket_start`,
        [user_id],
      ),
      query(
        `SELECT type, record_uuid, start_at, end_at, value, data, source, timezone, last_modified
           FROM health_measurements WHERE user_id = $1 ORDER BY type, start_at`,
        [user_id],
      ),
    ]);
    return {
      workouts: workouts.rows,
      daily_totals: totals.rows,
      buckets: buckets.rows,
      measurements: measurements.rows,
    };
  },

  backupImport: async ({ user_id, client: txClient }, payload) => {
    const data = (payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {}) as HealthBackup;
    const ownsClient = txClient == null;
    const client = txClient ?? (await pool.connect());
    const run = (sql: string, values: unknown[]) => client.query(sql, values);
    try {
      let inserted = 0;
      inserted += await restoreRows(run, data.workouts, RESTORE_WORKOUTS, user_id);
      inserted += await restoreRows(run, data.daily_totals, RESTORE_DAILY_TOTALS, user_id);
      inserted += await restoreRows(run, data.buckets, RESTORE_BUCKETS, user_id);
      inserted += await restoreRows(run, data.measurements, RESTORE_MEASUREMENTS, user_id);
      return inserted;
    } finally {
      if (ownsClient) client.release();
    }
  },

  deleteUserData: async ({ user_id, client: txClient }) => {
    const run = (sql: string, values: unknown[]) => (txClient ? txClient.query(sql, values) : query(sql, values));
    let deleted = 0;
    // health_payloads too: pending and failed payloads still hold raw health
    // data, and would otherwise re-apply what was just deleted.
    for (const table of ['health_workouts', 'health_daily_totals', 'health_buckets', 'health_measurements', 'health_payloads']) {
      const result = await run(`DELETE FROM ${table} WHERE user_id = $1`, [user_id]);
      deleted += result.rowCount ?? 0;
    }
    return deleted;
  },

  // Start-over: the payload log and the signing secret.
  resetSettings: async ({ user_id, client: txClient }) => {
    const run = (sql: string, values: unknown[]) => (txClient ? txClient.query(sql, values) : query(sql, values));
    const payloads = await run('DELETE FROM health_payloads WHERE user_id = $1', [user_id]);
    const accounts = await run('DELETE FROM health_accounts WHERE user_id = $1', [user_id]);
    return (payloads.rowCount ?? 0) + (accounts.rowCount ?? 0);
  },

  // LLM life summary: one line per day of activity (steps, distance), one per
  // workout. No heart rate, SpO2 or body measurements.
  llm: {
    label: 'activity (steps, workouts)',
    gather: async (user_id, from, to) => {
      const days = await dailyHealth(user_id, datesBetween(from, to));
      const workouts = await query(
        `SELECT started_at, ended_at, timezone, name, title, kcal, meters
           FROM health_workouts
          WHERE user_id = $1
            AND (started_at AT TIME ZONE timezone)::date BETWEEN $2::date AND $3::date
          ORDER BY started_at`,
        [user_id, from, to],
      );
      return [
        ...days
          .filter((d) => d.steps != null || d.distance_m != null)
          .map((d) => ({
            checked_in_at: `${d.date}T${String(DAY_LINE_HOUR).padStart(2, '0')}:00:00Z`,
            timezone: null,
            // Heart rate is deliberately left out: it is health data the
            // user has not opted into sending to an AI provider.
            data: { kind: 'day', date: d.date, steps: d.steps, distance_m: d.distance_m },
          })),
        ...workouts.rows.map((w) => ({
          checked_in_at: w.started_at,
          timezone: w.timezone,
          data: { kind: 'workout', label: workoutLabel(w), started_at: w.started_at, ended_at: w.ended_at, kcal: w.kcal, meters: w.meters },
        })),
      ];
    },
    toLines: (row) => {
      const d = row.data as Record<string, any>;
      if (d.kind === 'workout') {
        const minutes = Math.round((new Date(d.ended_at).getTime() - new Date(d.started_at).getTime()) / 60000);
        const parts = [`${minutes} min`];
        if (d.meters) parts.push(`${(Number(d.meters) / 1000).toFixed(1)} km`);
        if (d.kcal) parts.push(`${Math.round(Number(d.kcal))} kcal`);
        return [`- workout: ${d.label} (${parts.join(', ')})`];
      }
      const parts: string[] = [];
      if (d.steps != null) parts.push(`${Math.round(d.steps).toLocaleString('en-US')} steps`);
      if (d.distance_m) parts.push(`${(Number(d.distance_m) / 1000).toFixed(1)} km on foot`);
      return parts.length ? [`- ${d.date}: ${parts.join(', ')}`] : [];
    },
  },
};
