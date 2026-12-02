/**
 * Health plugin — writes a parsed payload into the health tables.
 *
 * Everything is an idempotent upsert, because the phone resends: records come
 * again after a timeout, an edit or a backfill (keyed on Health Connect's
 * record ids), and bucket windows come again when late data arrives (merged by
 * the rules in ./ingest `combineBuckets`, mirrored in SQL here).
 */

import type { BucketRow, DailyTotalRow, DeletedRecord, MeasurementRow, ParsedPayload, WorkoutRow } from './ingest';
import { WORKOUT_KEY } from './ingest';

export interface Executor {
  query: (sql: string, values?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }>;
}

/** Rows per statement (keeps parameter arrays and statement time modest). */
const CHUNK = 5000;

function chunks<T>(rows: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += CHUNK) out.push(rows.slice(i, i + CHUNK));
  return out;
}

const BUCKET_INSERT = `
  INSERT INTO health_buckets AS h
    (user_id, metric, bucket_start, bucket_end, avg, min, max, total, sample_count, sources, timezone)
  SELECT $1, t.metric, t.bucket_start, t.bucket_end, t.avg, t.min, t.max, t.total, t.sample_count,
         ARRAY(SELECT jsonb_array_elements_text(t.sources::jsonb)), t.timezone
    FROM unnest($2::text[], $3::timestamptz[], $4::timestamptz[], $5::float8[], $6::float8[],
                $7::float8[], $8::float8[], $9::int[], $10::text[], $11::text[])
      AS t(metric, bucket_start, bucket_end, avg, min, max, total, sample_count, sources, timezone)`;

/** A complete bucket holds the whole window: it replaces what is stored. */
const BUCKET_REPLACE = `${BUCKET_INSERT}
  ON CONFLICT (user_id, metric, bucket_start) DO UPDATE SET
    bucket_end = EXCLUDED.bucket_end,
    avg = EXCLUDED.avg,
    min = EXCLUDED.min,
    max = EXCLUDED.max,
    total = EXCLUDED.total,
    sample_count = EXCLUDED.sample_count,
    sources = EXCLUDED.sources,
    timezone = EXCLUDED.timezone`;

/** A partial bucket holds only the samples that changed: combine. */
const BUCKET_COMBINE = `${BUCKET_INSERT}
  ON CONFLICT (user_id, metric, bucket_start) DO UPDATE SET
    bucket_end = GREATEST(h.bucket_end, EXCLUDED.bucket_end),
    avg = CASE
      WHEN h.avg IS NULL THEN EXCLUDED.avg
      WHEN EXCLUDED.avg IS NULL THEN h.avg
      WHEN h.sample_count + EXCLUDED.sample_count > 0 THEN
        (h.avg * h.sample_count + EXCLUDED.avg * EXCLUDED.sample_count)
          / (h.sample_count + EXCLUDED.sample_count)
      ELSE EXCLUDED.avg
    END,
    min = LEAST(h.min, EXCLUDED.min),
    max = GREATEST(h.max, EXCLUDED.max),
    total = CASE
      WHEN h.total IS NULL AND EXCLUDED.total IS NULL THEN NULL
      ELSE COALESCE(h.total, 0) + COALESCE(EXCLUDED.total, 0)
    END,
    sample_count = h.sample_count + EXCLUDED.sample_count,
    sources = ARRAY(SELECT DISTINCT unnest(h.sources || EXCLUDED.sources)),
    timezone = EXCLUDED.timezone`;

async function upsertBuckets(db: Executor, userId: string, rows: BucketRow[]): Promise<void> {
  for (const [sql, subset] of [
    [BUCKET_REPLACE, rows.filter((r) => r.complete)],
    [BUCKET_COMBINE, rows.filter((r) => !r.complete)],
  ] as const) {
    for (const part of chunks(subset)) {
      await db.query(sql, [
        userId,
        part.map((r) => r.metric),
        part.map((r) => r.bucket_start),
        part.map((r) => r.bucket_end),
        part.map((r) => r.avg),
        part.map((r) => r.min),
        part.map((r) => r.max),
        part.map((r) => r.total),
        part.map((r) => r.sample_count),
        part.map((r) => JSON.stringify(r.sources)),
        part.map((r) => r.timezone),
      ]);
    }
  }
}

async function upsertMeasurements(db: Executor, userId: string, rows: MeasurementRow[]): Promise<void> {
  for (const part of chunks(rows)) {
    await db.query(
      `INSERT INTO health_measurements AS m
         (user_id, type, record_uuid, start_at, end_at, value, data, source, timezone, last_modified)
       SELECT $1, t.type, t.record_uuid, t.start_at, t.end_at, t.value, t.data::jsonb, t.source, t.timezone, t.last_modified
         FROM unnest($2::text[], $3::text[], $4::timestamptz[], $5::timestamptz[], $6::float8[],
                     $7::text[], $8::text[], $9::text[], $10::timestamptz[])
           AS t(type, record_uuid, start_at, end_at, value, data, source, timezone, last_modified)
       ON CONFLICT (user_id, type, record_uuid) DO UPDATE SET
         start_at = EXCLUDED.start_at,
         end_at = EXCLUDED.end_at,
         value = EXCLUDED.value,
         data = EXCLUDED.data,
         source = EXCLUDED.source,
         timezone = EXCLUDED.timezone,
         last_modified = EXCLUDED.last_modified
       WHERE m.last_modified IS NULL OR EXCLUDED.last_modified IS NULL
          OR EXCLUDED.last_modified >= m.last_modified`,
      [
        userId,
        part.map((r) => r.type),
        part.map((r) => r.record_uuid),
        part.map((r) => r.start_at),
        part.map((r) => r.end_at),
        part.map((r) => r.value),
        part.map((r) => JSON.stringify(r.data)),
        part.map((r) => r.source),
        part.map((r) => r.timezone),
        part.map((r) => r.last_modified),
      ],
    );
  }
}

async function upsertWorkouts(db: Executor, userId: string, rows: WorkoutRow[]): Promise<void> {
  for (const part of chunks(rows)) {
    await db.query(
      `INSERT INTO health_workouts AS w
         (user_id, record_uuid, exercise_type, name, title, started_at, ended_at, timezone,
          duration_s, kcal, meters, source, data, last_modified)
       SELECT $1, t.record_uuid, t.exercise_type, t.name, t.title, t.started_at, t.ended_at, t.timezone,
              t.duration_s, t.kcal, t.meters, t.source, t.data::jsonb, t.last_modified
         FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::timestamptz[], $7::timestamptz[],
                     $8::text[], $9::int[], $10::float8[], $11::float8[], $12::text[], $13::text[], $14::timestamptz[])
           AS t(record_uuid, exercise_type, name, title, started_at, ended_at, timezone,
                duration_s, kcal, meters, source, data, last_modified)
       ON CONFLICT (user_id, record_uuid) DO UPDATE SET
         exercise_type = EXCLUDED.exercise_type,
         name = EXCLUDED.name,
         title = EXCLUDED.title,
         started_at = EXCLUDED.started_at,
         ended_at = EXCLUDED.ended_at,
         timezone = EXCLUDED.timezone,
         duration_s = EXCLUDED.duration_s,
         kcal = EXCLUDED.kcal,
         meters = EXCLUDED.meters,
         source = EXCLUDED.source,
         data = EXCLUDED.data,
         last_modified = EXCLUDED.last_modified
       WHERE w.last_modified IS NULL OR EXCLUDED.last_modified IS NULL
          OR EXCLUDED.last_modified >= w.last_modified`,
      [
        userId,
        part.map((r) => r.record_uuid),
        part.map((r) => r.exercise_type),
        part.map((r) => r.name),
        part.map((r) => r.title),
        part.map((r) => r.started_at),
        part.map((r) => r.ended_at),
        part.map((r) => r.timezone),
        part.map((r) => r.duration_s),
        part.map((r) => r.kcal),
        part.map((r) => r.meters),
        part.map((r) => r.source),
        part.map((r) => JSON.stringify(r.data)),
        part.map((r) => r.last_modified),
      ],
    );
  }
}

async function upsertDailyTotals(
  db: Executor,
  userId: string,
  rows: DailyTotalRow[],
  payloadAt: string | null,
): Promise<void> {
  if (rows.length === 0) return;
  // Today's total is a running figure: a payload built later replaces it,
  // one built earlier (arriving late from the outbox) does not.
  await db.query(
    `INSERT INTO health_daily_totals AS d
       (user_id, date, steps, distance_m, active_kcal, total_kcal, floors, elevation_m, payload_at, updated_at)
     SELECT $1, t.date, t.steps, t.distance_m, t.active_kcal, t.total_kcal, t.floors, t.elevation_m, $9, NOW()
       FROM unnest($2::date[], $3::int[], $4::float8[], $5::float8[], $6::float8[], $7::float8[], $8::float8[])
         AS t(date, steps, distance_m, active_kcal, total_kcal, floors, elevation_m)
     ON CONFLICT (user_id, date) DO UPDATE SET
       steps = EXCLUDED.steps,
       distance_m = EXCLUDED.distance_m,
       active_kcal = EXCLUDED.active_kcal,
       total_kcal = EXCLUDED.total_kcal,
       floors = EXCLUDED.floors,
       elevation_m = EXCLUDED.elevation_m,
       payload_at = EXCLUDED.payload_at,
       updated_at = NOW()
     WHERE d.payload_at IS NULL OR EXCLUDED.payload_at IS NULL OR EXCLUDED.payload_at >= d.payload_at`,
    [
      userId,
      rows.map((r) => r.date),
      rows.map((r) => r.steps),
      rows.map((r) => r.distance_m),
      rows.map((r) => r.active_kcal),
      rows.map((r) => r.total_kcal),
      rows.map((r) => r.floors),
      rows.map((r) => r.elevation_m),
      payloadAt,
    ],
  );
}

async function applyDeletions(db: Executor, userId: string, deleted: DeletedRecord[]): Promise<void> {
  if (deleted.length === 0) return;
  // A multi-sample record's samples are stored as `<uuid>#<epoch ms>`.
  await db.query(
    `DELETE FROM health_measurements m
      USING unnest($2::text[], $3::text[]) AS d(type, uuid)
      WHERE m.user_id = $1 AND m.type = d.type
        AND (m.record_uuid = d.uuid OR starts_with(m.record_uuid, d.uuid || '#'))`,
    [userId, deleted.map((d) => d.type), deleted.map((d) => d.uuid)],
  );
  const workouts = deleted.filter((d) => d.type === WORKOUT_KEY).map((d) => d.uuid);
  if (workouts.length > 0) {
    await db.query(
      `DELETE FROM health_workouts WHERE user_id = $1 AND record_uuid = ANY($2::text[])`,
      [userId, workouts],
    );
  }
}

/** Write one parsed payload (inside the caller's transaction). */
export async function applyPayload(db: Executor, userId: string, parsed: ParsedPayload): Promise<void> {
  await applyDeletions(db, userId, parsed.deleted);
  await upsertDailyTotals(db, userId, parsed.dailyTotals, parsed.payloadAt);
  await upsertBuckets(db, userId, parsed.buckets);
  await upsertMeasurements(db, userId, parsed.measurements);
  await upsertWorkouts(db, userId, parsed.workouts);
}
