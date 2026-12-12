/**
 * Tracks plugin — turning the user's Strava activities into tracks.
 *
 * A sync has two steps:
 *   1. List: page through the activities that started since the last
 *      complete listing (less a lookback, for late uploads), remembering each
 *      new one as `pending`. Activities without GPS (manual, indoor) are
 *      settled right away from the listing alone.
 *   2. Read: for each pending activity, newest first, read its streams
 *      (position, time, altitude, heart rate) and store it as a track, with
 *      a generated GPX as its original file. An activity an uploaded track
 *      already covers is skipped as a duplicate.
 *
 * Strava's rate limit stops a sync partway; the rest stays pending and the
 * automatic sync continues once the limit resets. That is how a first sync
 * backfills years of activities. Syncs run from "Sync now" (the
 * `strava-sync` job) and automatically: hourly, and every 15 minutes while a
 * backfill is pending.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { pool, query } from '../../../server/src/db';
import { runAsUser } from '../../../server/src/auth/context';
import { getVenueTimezone } from '../../location/services/geoTimezone';
import { computeTrackStats, type GpxPoint } from './gpx';
import { buildGpx, gpsTracksDir } from './trackFiles';
import { getAccount, stravaGet, StravaError, StravaRateLimited, userAccessToken, NOT_CONNECTED } from './stravaApi';

export const STRAVA_SYNC_JOB = 'strava-sync';

const PAGE = 200;
/** How far before the last listing the next one starts, for activities uploaded late. */
const LOOKBACK_MS = 30 * 24 * 3600 * 1000;
/** Most pages one listing reads (60,000 activities). */
const MAX_PAGES = 300;

// ---------------------------------------------------------------------------
// Reading Strava's answers
// ---------------------------------------------------------------------------

export interface ActivitySummary {
  id: string;
  name: string;
  sportType: string | null;
  startDate: Date;
  hasGps: boolean;
}

/** One entry of `GET /athlete/activities`, or null when it isn't usable. */
export function parseActivity(raw: unknown): ActivitySummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as Record<string, any>;
  const id = typeof a.id === 'number' || (typeof a.id === 'string' && /^\d+$/.test(a.id)) ? String(a.id) : null;
  const startDate = typeof a.start_date === 'string' ? new Date(a.start_date) : null;
  if (!id || !startDate || Number.isNaN(startDate.getTime())) return null;
  const latlng = Array.isArray(a.start_latlng) && a.start_latlng.length === 2;
  const polyline = typeof a.map?.summary_polyline === 'string' && a.map.summary_polyline.length > 0;
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  return {
    id,
    name: text(a.name) ?? 'Strava activity',
    sportType: text(a.sport_type) ?? text(a.type),
    startDate,
    hasGps: a.manual !== true && a.trainer !== true && (latlng || polyline),
  };
}

/** Strava sport types named the way uploaded tracks name theirs. */
const SPORT_NAMES: Record<string, string> = {
  Walk: 'Walking',
  Run: 'Running',
  TrailRun: 'Trail Running',
  VirtualRun: 'Running',
  Hike: 'Hiking',
  Ride: 'Cycling',
  VirtualRide: 'Cycling',
  GravelRide: 'Gravel Cycling',
  MountainBikeRide: 'Mountain Biking',
  EBikeRide: 'E-Bike',
  EMountainBikeRide: 'E-Mountain Biking',
  Velomobile: 'Cycling',
  Handcycle: 'Cycling',
  Swim: 'Swimming',
  AlpineSki: 'Skiing',
  BackcountrySki: 'Backcountry Skiing',
  NordicSki: 'Cross-Country Skiing',
  Snowboard: 'Snowboarding',
  Snowshoe: 'Snowshoeing',
  IceSkate: 'Skating',
  InlineSkate: 'Inline Skating',
  RollerSki: 'Roller Skiing',
  Kayaking: 'Kayaking',
  Canoeing: 'Canoeing',
  Rowing: 'Rowing',
  StandUpPaddling: 'Stand Up Paddling',
  Surfing: 'Surfing',
  Kitesurf: 'Kitesurfing',
  Windsurf: 'Windsurfing',
  Sail: 'Sailing',
  Golf: 'Golf',
  Skateboard: 'Skateboarding',
  Wheelchair: 'Wheelchair',
};

export function activityTypeName(sportType: string | null): string | null {
  if (!sportType) return null;
  if (SPORT_NAMES[sportType]) return SPORT_NAMES[sportType];
  // Anything newer: split CamelCase ("PickleBall" → "Pickle Ball").
  return sportType.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
}

interface Stream {
  data?: unknown;
}

/** The points of `GET /activities/{id}/streams?key_by_type=true`; only those with a position. */
export function streamsToPoints(streams: unknown, startDate: Date): GpxPoint[] {
  if (!streams || typeof streams !== 'object') return [];
  const s = streams as Record<string, Stream>;
  const list = (key: string): unknown[] => (Array.isArray(s[key]?.data) ? (s[key].data as unknown[]) : []);
  const latlng = list('latlng');
  const time = list('time');
  const altitude = list('altitude');
  const heartrate = list('heartrate');
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const start = startDate.getTime();
  const points: GpxPoint[] = [];
  for (let i = 0; i < latlng.length; i++) {
    const ll = latlng[i];
    if (!Array.isArray(ll) || ll.length < 2) continue;
    const lat = num(ll[0]);
    const lon = num(ll[1]);
    if (lat == null || lon == null || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    const t = num(time[i]);
    const hr = num(heartrate[i]);
    points.push({
      lat,
      lon,
      ele: num(altitude[i]),
      time: t == null ? null : new Date(start + t * 1000),
      hr: hr == null || hr <= 0 ? null : Math.round(hr),
    });
  }
  return points;
}

// ---------------------------------------------------------------------------
// Sync
// ---------------------------------------------------------------------------

export interface StravaSyncSummary {
  /** New activities found by the listing. */
  listed: number;
  imported: number;
  no_gps: number;
  duplicate: number;
  failed: number;
  /** Activities still to read (a rate limit stopped the sync). */
  pending: number;
  /** When the sync may continue, if a rate limit stopped it. */
  rate_limited_until: string | null;
}

export interface StravaSyncOptions {
  isCancelled?: () => boolean;
  onProgress?: (message: string) => void | Promise<void>;
}

const running = new Set<string>();

/** List new activities; settle the ones without GPS. Returns how many were new. */
async function listActivities(userId: string, token: string, opts: StravaSyncOptions): Promise<number> {
  const acc = await query(`SELECT listed_through FROM tracks_strava_accounts WHERE user_id = $1`, [userId]);
  const through: Date | null = acc.rows[0]?.listed_through ? new Date(acc.rows[0].listed_through) : null;
  const after = through ? Math.floor((through.getTime() - LOOKBACK_MS) / 1000) : 0;
  let newest = through;
  let added = 0;
  for (let page = 1; page <= MAX_PAGES; page++) {
    if (opts.isCancelled?.()) throw new Error('cancelled');
    await opts.onProgress?.(`Listing your Strava activities${page > 1 ? ` (page ${page})` : ''}…`);
    const items = await stravaGet<unknown[]>(userId, token, `/athlete/activities?after=${after}&per_page=${PAGE}&page=${page}`);
    if (!Array.isArray(items) || items.length === 0) break;
    const parsed = items.map(parseActivity).filter((a): a is ActivitySummary => a !== null);
    if (parsed.length) {
      const r = await query(
        `INSERT INTO tracks_strava_activities (user_id, activity_id, start_date, summary, status, processed_at)
         SELECT $1, a.id::bigint, a.start_date::timestamptz, a.summary,
                CASE WHEN a.has_gps THEN 'pending' ELSE 'no_gps' END,
                CASE WHEN a.has_gps THEN NULL ELSE NOW() END
         FROM jsonb_to_recordset($2::jsonb) AS a(id text, start_date text, summary jsonb, has_gps boolean)
         ON CONFLICT (user_id, activity_id) DO NOTHING`,
        [
          userId,
          JSON.stringify(
            parsed.map((p) => ({
              id: p.id,
              start_date: p.startDate.toISOString(),
              summary: { name: p.name, sport_type: p.sportType },
              has_gps: p.hasGps,
            })),
          ),
        ],
      );
      added += r.rowCount ?? 0;
      for (const p of parsed) if (!newest || p.startDate > newest) newest = p.startDate;
    }
    if (items.length < PAGE) break;
  }
  // Only a complete listing moves the cursor (a rate limit throws above).
  if (newest) {
    await query(`UPDATE tracks_strava_accounts SET listed_through = $2 WHERE user_id = $1`, [userId, newest.toISOString()]);
  }
  return added;
}

/** An existing track covering at least half of the shorter of the two, or null. */
async function coveringTrack(userId: string, startedAt: Date, endedAt: Date): Promise<string | null> {
  const r = await query(
    `SELECT id FROM tracks
     WHERE user_id = $1 AND started_at < $3::timestamptz AND ended_at > $2::timestamptz
       AND LEAST(ended_at, $3::timestamptz) - GREATEST(started_at, $2::timestamptz)
           >= LEAST(ended_at - started_at, $3::timestamptz - $2::timestamptz) / 2
     ORDER BY started_at LIMIT 1`,
    [userId, startedAt.toISOString(), endedAt.toISOString()],
  );
  return r.rows[0]?.id ?? null;
}

type Outcome = { status: 'imported' | 'no_gps' | 'duplicate'; trackId: string | null };

/** Read one activity's streams and store it as a track. */
async function importActivity(userId: string, token: string, activityId: string, startDate: Date, summary: any): Promise<Outcome> {
  const streams = await stravaGet(
    userId,
    token,
    `/activities/${activityId}/streams?keys=latlng,time,altitude,heartrate&key_by_type=true`,
  );
  const points = streamsToPoints(streams, startDate);
  if (points.length < 2) return { status: 'no_gps', trackId: null };

  const name = typeof summary?.name === 'string' && summary.name.trim() ? summary.name.trim().slice(0, 200) : 'Strava activity';
  const stats = computeTrackStats(points, name, activityTypeName(summary?.sport_type ?? null));

  const existing = await coveringTrack(userId, stats.startedAt, stats.endedAt);
  if (existing) return { status: 'duplicate', trackId: existing };

  const [lon, lat] = stats.coordinates[0];
  const timezone = getVenueTimezone(lat, lon) ?? 'UTC';
  const id = crypto.randomUUID();
  const gpx = buildGpx({ id, name: stats.name, activityType: stats.activityType, coordinates: stats.coordinates, points: stats.points });
  const fileHash = crypto.createHash('sha256').update(gpx).digest('hex');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO tracks (
         id, user_id, name, activity_type, timezone, started_at, ended_at,
         distance_m, elapsed_time_s, moving_time_s,
         elevation_gain_m, avg_speed_mps, max_speed_mps,
         avg_hr, max_hr, point_count, file_hash, source_filename, path, points
       )
       VALUES (
         $1, $2, $3, $4, $5, $6::timestamptz, $7::timestamptz,
         $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18,
         ST_SetSRID(ST_GeomFromText($19), 4326), $20::jsonb
       )`,
      [
        id,
        userId,
        stats.name,
        stats.activityType,
        timezone,
        stats.startedAt.toISOString(),
        stats.endedAt.toISOString(),
        stats.distanceM,
        stats.elapsedTimeS,
        stats.movingTimeS,
        stats.elevationGainM,
        stats.avgSpeedMps,
        stats.maxSpeedMps,
        stats.avgHr,
        stats.maxHr,
        stats.pointCount,
        fileHash,
        `strava-${activityId}.gpx`,
        stats.wktLineString,
        JSON.stringify(stats.points),
      ],
    );
    // The original file: the generated GPX, so backups and downloads treat
    // it like an upload.
    const dir = gpsTracksDir(userId);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${id}.gpx`), gpx);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  return { status: 'imported', trackId: id };
}

async function countPending(userId: string): Promise<number> {
  const r = await query(`SELECT COUNT(*)::int AS n FROM tracks_strava_activities WHERE user_id = $1 AND status = 'pending'`, [userId]);
  return r.rows[0].n;
}

/** One sync for one user (see the file comment). Exported for tests. */
export async function runStravaSync(userId: string, opts: StravaSyncOptions = {}): Promise<StravaSyncSummary> {
  if (running.has(userId)) throw new StravaError('A Strava sync is already running.', 409);
  running.add(userId);
  const summary: StravaSyncSummary = { listed: 0, imported: 0, no_gps: 0, duplicate: 0, failed: 0, pending: 0, rate_limited_until: null };
  try {
    await query(`UPDATE tracks_strava_accounts SET last_attempt_at = NOW() WHERE user_id = $1`, [userId]);
    const token = await userAccessToken(userId);
    try {
      summary.listed = await listActivities(userId, token, opts);

      const pending = await query(
        `SELECT activity_id::text AS id, start_date, summary FROM tracks_strava_activities
         WHERE user_id = $1 AND status = 'pending' ORDER BY start_date DESC`,
        [userId],
      );
      let done = 0;
      for (const row of pending.rows) {
        if (opts.isCancelled?.()) throw new Error('cancelled');
        await opts.onProgress?.(`Reading activity ${++done} of ${pending.rows.length}…`);
        let outcome: Outcome | null = null;
        let error: string | null = null;
        try {
          outcome = await importActivity(userId, token, row.id, new Date(row.start_date), row.summary);
        } catch (err) {
          // Stop on rate limits, sign-in problems and outages; the activity stays pending.
          if (err instanceof StravaRateLimited) throw err;
          if (err instanceof StravaError && (err.status === 409 || err.status === 502)) throw err;
          // Anything else is about this activity (gone, private to another app, unreadable).
          error = err instanceof Error ? err.message : 'Could not read the activity';
        }
        await query(
          `UPDATE tracks_strava_activities SET status = $3, track_id = $4, error = $5, processed_at = NOW()
           WHERE user_id = $1 AND activity_id = $2::bigint`,
          [userId, row.id, outcome?.status ?? 'failed', outcome?.trackId ?? null, error],
        );
        if (outcome) summary[outcome.status]++;
        else summary.failed++;
      }
    } catch (err) {
      if (!(err instanceof StravaRateLimited)) throw err;
      summary.rate_limited_until = err.until.toISOString();
    }
    summary.pending = await countPending(userId);
    await query(
      `UPDATE tracks_strava_accounts SET last_synced_at = NOW(), last_error = NULL, last_summary = $2 WHERE user_id = $1`,
      [userId, JSON.stringify(summary)],
    );
    return summary;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Sync failed';
    if (message !== 'cancelled') {
      await query(`UPDATE tracks_strava_accounts SET last_error = $2 WHERE user_id = $1`, [userId, message]);
    }
    throw err;
  } finally {
    running.delete(userId);
  }
}

/** The job behind "Sync now". */
export async function stravaSyncJob(userId: string, opts: StravaSyncOptions): Promise<StravaSyncSummary> {
  if (!(await getAccount(userId))?.refreshToken) throw new Error(NOT_CONNECTED);
  return runStravaSync(userId, opts);
}

/** A one-line account of a sync, for the job's final progress. */
export function describeSync(s: StravaSyncSummary): string {
  const parts: string[] = [];
  parts.push(s.imported ? `Imported ${s.imported} track${s.imported === 1 ? '' : 's'}` : 'No new tracks');
  if (s.duplicate) parts.push(`${s.duplicate} already uploaded`);
  if (s.no_gps) parts.push(`${s.no_gps} without GPS`);
  if (s.failed) parts.push(`${s.failed} unreadable`);
  let text = parts.join(', ') + '.';
  if (s.pending) text += ` ${s.pending} more to read once Strava's rate limit resets; that happens automatically.`;
  return text;
}

// ---------------------------------------------------------------------------
// Automatic sync
// ---------------------------------------------------------------------------

const AUTO_SYNC_CHECK_MS = 15 * 60 * 1000;
const AUTO_SYNC_EVERY = '55 minutes';
const AUTO_SYNC_LOCK_ID = 97_000_001;

/** Connected users due a sync: an hour since the last, or a backfill pending; never while rate limited. */
async function dueUserIds(): Promise<string[]> {
  const r = await query(
    `SELECT a.user_id FROM tracks_strava_accounts a
     JOIN users u ON u.id = a.user_id AND u.disabled_at IS NULL
     WHERE a.refresh_token IS NOT NULL
       AND (a.rate_limited_until IS NULL OR a.rate_limited_until <= NOW())
       AND (a.last_attempt_at IS NULL OR a.last_attempt_at < NOW() - INTERVAL '${AUTO_SYNC_EVERY}'
            OR EXISTS (SELECT 1 FROM tracks_strava_activities s WHERE s.user_id = a.user_id AND s.status = 'pending'))
       AND NOT EXISTS (SELECT 1 FROM jobs j WHERE j.user_id = a.user_id AND j.type = $1 AND j.status IN ('pending', 'running'))`,
    [STRAVA_SYNC_JOB],
  );
  return r.rows.map((row) => row.user_id as string);
}

/** One pass of the automatic sync. Exported for tests. */
export async function runStravaAutoSync(): Promise<{ synced: number; failed: number }> {
  const totals = { synced: 0, failed: 0 };
  const lockClient = await pool.connect();
  try {
    const lock = await lockClient.query('SELECT pg_try_advisory_lock($1) AS ok', [AUTO_SYNC_LOCK_ID]);
    if (!lock.rows[0]?.ok) return totals;
    try {
      for (const userId of await dueUserIds()) {
        try {
          await runAsUser(userId, () => runStravaSync(userId));
          totals.synced++;
        } catch (err) {
          totals.failed++;
          console.warn(`[strava] sync failed for user ${userId}:`, err instanceof Error ? err.message : err);
        }
      }
    } finally {
      await lockClient.query('SELECT pg_advisory_unlock($1)', [AUTO_SYNC_LOCK_ID]);
    }
  } finally {
    lockClient.release();
  }
  return totals;
}

export function startStravaAutoSync(): void {
  if (process.env.NODE_ENV === 'test') return;
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await runStravaAutoSync();
    } catch (err) {
      console.error('[strava] automatic sync failed:', err);
    } finally {
      busy = false;
    }
  };
  setInterval(tick, AUTO_SYNC_CHECK_MS).unref();
  setTimeout(tick, 2 * 60 * 1000).unref();
}
