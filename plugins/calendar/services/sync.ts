/**
 * Calendar plugin — keeping calendars in sync.
 *
 * A sync fetches a calendar's secret ICS address (through `fetchPublic`, which
 * refuses private hosts), expands it into instances (services/ics.ts) and
 * stores them:
 *   - Instances are upserted on (source_id, uid, instance_key). Attendance set
 *     by hand is never touched; worked-out attendance is cleared when the
 *     event's time or place changed, so it's worked out again.
 *   - Instances the feed no longer has are deleted, but only from the feed's
 *     earliest instance on: feeds that publish little history (Outlook) don't
 *     erase the history (and attendance) already stored.
 *   - When the expansion is identical to the last one (a hash of the
 *     instances, since feeds like Google's restamp every download), nothing
 *     is written.
 *
 * Syncs run from "Sync now" (the `calendar-sync` job), right after a
 * calendar is added, and automatically: every ~45 minutes per calendar.
 *
 * The URL is a secret: it never appears in errors or logs.
 */

import crypto from 'crypto';
import { pool, query } from '../../../server/src/db';
import { runAsUser } from '../../../server/src/auth/context';
import { fetchPublic } from '../../../server/src/services/publicFetch';
import { loadTimezoneAnchors, timezoneAt } from '../../../server/src/services/timezoneAnchors';
import { looksLikeIcs, parseCalendar, type ParsedCalendar, type ParsedInstance } from './ics';

export const CALENDAR_SYNC_JOB = 'calendar-sync';

const MAX_BYTES = 25 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 60_000;
const WINDOW_PAST_DAYS = 3 * 365;
const WINDOW_FUTURE_DAYS = 400;
const DAY_MS = 86_400_000;
const UPSERT_BATCH = 500;

/** A problem the user can act on; its message is safe to show (never holds the URL). */
export class CalendarError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export interface CalendarSourceRow {
  id: string;
  user_id: string;
  name: string;
  /** Null after a restore, until it's entered again. */
  url: string | null;
  color: string;
  show_on_timeline: boolean;
  use_in_forecast: boolean;
  self_emails: string[];
  calendar_timezone: string | null;
  content_hash: string | null;
  expanded_at: Date | null;
  last_synced_at: Date | null;
  last_attempt_at: Date | null;
  last_error: string | null;
  event_count: number;
}

/** Turn a fetch failure into a message for the user, without the URL. */
export function describeFetchError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  const name = err instanceof Error ? err.name : '';
  const code = (err as { code?: string; cause?: { code?: string } })?.cause?.code ?? (err as { code?: string })?.code;
  const http = /^HTTP (\d{3})$/.exec(message);
  if (http) {
    const status = Number(http[1]);
    if (status === 401 || status === 403 || status === 404) {
      return `The calendar address was refused (HTTP ${status}). Check that it's the secret iCal address and that it hasn't been reset.`;
    }
    return `The calendar server answered with an error (HTTP ${status}).`;
  }
  if (message === 'Host is not public') return "That address isn't on the public internet.";
  if (message === 'Only http(s) URLs') return 'Use an https:// or webcal:// address.';
  if (message === 'Too large') return 'The calendar is too large (over 25 MB).';
  if (message === 'Too many redirects') return 'The calendar address redirects too many times.';
  if (name === 'TimeoutError' || name === 'AbortError') return 'The calendar took too long to answer.';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return "That calendar's host can't be found.";
  if (err instanceof TypeError && /Invalid URL/i.test(message)) return "That isn't a valid address.";
  return "Couldn't download the calendar.";
}

/** Download a calendar's ICS text. Throws CalendarError. */
export async function fetchIcs(url: string): Promise<string> {
  let body: Buffer;
  try {
    ({ body } = await fetchPublic(url, { typePrefix: '', maxBytes: MAX_BYTES, timeoutMs: FETCH_TIMEOUT_MS }));
  } catch (err) {
    throw new CalendarError(describeFetchError(err));
  }
  const text = body.toString('utf8');
  if (!looksLikeIcs(text)) {
    throw new CalendarError("That address didn't return a calendar. Use the calendar's secret address in iCal (.ics) format.");
  }
  return text;
}

/** The window instances are expanded in. */
export function syncWindow(now = new Date()): { windowStart: Date; windowEnd: Date } {
  return {
    windowStart: new Date(now.getTime() - WINDOW_PAST_DAYS * DAY_MS),
    windowEnd: new Date(now.getTime() + WINDOW_FUTURE_DAYS * DAY_MS),
  };
}

/** The user's current zone (latest check-in anchor), for times a feed leaves without one. */
export async function userFallbackZone(userId: string): Promise<string> {
  try {
    const anchors = await loadTimezoneAnchors(userId);
    return timezoneAt(anchors, Date.now(), 'UTC');
  } catch {
    return 'UTC';
  }
}

/** Parse a downloaded calendar for a source. Throws CalendarError on unreadable text. */
export function parseForSource(
  text: string,
  selfEmails: string[],
  fallbackTz: string,
  now = new Date(),
): ParsedCalendar {
  try {
    return parseCalendar(text, { ...syncWindow(now), selfEmails, fallbackTz });
  } catch {
    throw new CalendarError("The calendar couldn't be read (it isn't valid iCalendar).");
  }
}

/** A hash of what the expansion would store, to skip writing identical syncs. */
export function instancesHash(instances: ParsedInstance[]): string {
  const hash = crypto.createHash('sha256');
  for (const i of instances) {
    hash.update(
      JSON.stringify([
        i.uid, i.instance_key, i.title, i.description, i.location, i.starts_at.getTime(), i.ends_at.getTime(),
        i.all_day, i.start_date, i.end_date, i.timezone, i.recurring, i.status,
      ]),
    );
    hash.update('\n');
  }
  return hash.digest('hex');
}

const COLUMNS = [
  'user_id', 'source_id', 'uid', 'instance_key', 'title', 'description', 'location', 'starts_at', 'ends_at',
  'all_day', 'start_date', 'end_date', 'timezone', 'recurring', 'status',
] as const;

/** The event moved or changed place: worked-out attendance no longer holds. */
const CHANGED = `(calendar_events.attendance_source IS DISTINCT FROM 'user' AND (
  calendar_events.starts_at IS DISTINCT FROM EXCLUDED.starts_at
  OR calendar_events.ends_at IS DISTINCT FROM EXCLUDED.ends_at
  OR calendar_events.location IS DISTINCT FROM EXCLUDED.location))`;

async function upsertInstances(
  client: { query: (sql: string, values?: unknown[]) => Promise<unknown> },
  userId: string,
  sourceId: string,
  instances: ParsedInstance[],
): Promise<void> {
  for (let start = 0; start < instances.length; start += UPSERT_BATCH) {
    const batch = instances.slice(start, start + UPSERT_BATCH);
    const values: unknown[] = [];
    const rows = batch.map((i) => {
      const row = [
        userId, sourceId, i.uid, i.instance_key, i.title, i.description, i.location, i.starts_at, i.ends_at,
        i.all_day, i.start_date, i.end_date, i.timezone, i.recurring, i.status,
      ];
      const placeholders = row.map((v) => {
        values.push(v);
        return `$${values.length}`;
      });
      return `(${placeholders.join(', ')})`;
    });
    await client.query(
      `INSERT INTO calendar_events (${COLUMNS.join(', ')}, seen_at)
       SELECT v.user_id::uuid, v.source_id::uuid, v.uid, v.instance_key, v.title, v.description, v.location,
              v.starts_at::timestamptz, v.ends_at::timestamptz, v.all_day::boolean, v.start_date::date,
              v.end_date::date, v.timezone, v.recurring::boolean, v.status, NOW()
       FROM (VALUES ${rows.join(',\n')}) AS v(${COLUMNS.join(', ')})
       ON CONFLICT (source_id, uid, instance_key) DO UPDATE SET
         attendance = CASE WHEN ${CHANGED} THEN NULL ELSE calendar_events.attendance END,
         attendance_source = CASE WHEN ${CHANGED} THEN NULL ELSE calendar_events.attendance_source END,
         matched_refs = CASE WHEN ${CHANGED} THEN '[]'::jsonb ELSE calendar_events.matched_refs END,
         match_detail = CASE WHEN ${CHANGED} THEN NULL ELSE calendar_events.match_detail END,
         matched_at = CASE WHEN ${CHANGED} THEN NULL ELSE calendar_events.matched_at END,
         title = EXCLUDED.title,
         description = EXCLUDED.description,
         location = EXCLUDED.location,
         starts_at = EXCLUDED.starts_at,
         ends_at = EXCLUDED.ends_at,
         all_day = EXCLUDED.all_day,
         start_date = EXCLUDED.start_date,
         end_date = EXCLUDED.end_date,
         timezone = EXCLUDED.timezone,
         recurring = EXCLUDED.recurring,
         status = EXCLUDED.status,
         seen_at = NOW(),
         updated_at = NOW()`,
      values,
    );
  }
}

/** Store a parsed calendar for a source (one transaction). Returns the source's event count. */
export async function storeParsed(
  userId: string,
  sourceId: string,
  parsed: ParsedCalendar,
  hash: string,
  now = new Date(),
): Promise<number> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await upsertInstances(client, userId, sourceId, parsed.instances);
    const from = parsed.earliest ?? syncWindow(now).windowStart;
    await client.query(
      `DELETE FROM calendar_events e
       WHERE e.source_id = $1 AND e.starts_at >= $2
         AND NOT EXISTS (
           SELECT 1 FROM unnest($3::text[], $4::text[]) AS k(uid, instance_key)
           WHERE k.uid = e.uid AND k.instance_key = e.instance_key
         )`,
      [sourceId, from, parsed.instances.map((i) => i.uid), parsed.instances.map((i) => i.instance_key)],
    );
    const count = await client.query(`SELECT COUNT(*)::int AS n FROM calendar_events WHERE source_id = $1`, [sourceId]);
    const eventCount = count.rows[0].n as number;
    await client.query(
      `UPDATE calendar_sources
       SET content_hash = $2, expanded_at = NOW(), last_synced_at = NOW(), last_error = NULL,
           calendar_timezone = $3, event_count = $4, updated_at = NOW()
       WHERE id = $1`,
      [sourceId, hash, parsed.timezone, eventCount],
    );
    await client.query('COMMIT');
    return eventCount;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export interface SourceSyncResult {
  source_id: string;
  name: string;
  ok: boolean;
  unchanged?: boolean;
  events?: number;
  error?: string;
}

async function loadSource(userId: string, sourceId: string): Promise<CalendarSourceRow | null> {
  const r = await query(`SELECT * FROM calendar_sources WHERE id = $1 AND user_id = $2`, [sourceId, userId]);
  return (r.rows[0] as CalendarSourceRow | undefined) ?? null;
}

/** Sync one calendar. Never throws for feed problems: they're recorded on the source. */
export async function syncSource(
  userId: string,
  sourceId: string,
  opts: { fallbackTz?: string; now?: Date } = {},
): Promise<SourceSyncResult> {
  const source = await loadSource(userId, sourceId);
  if (!source) throw new CalendarError('Calendar not found', 404);
  if (!source.url) {
    return { source_id: sourceId, name: source.name, ok: false, error: 'Paste its secret address again to sync it.' };
  }
  await query(`UPDATE calendar_sources SET last_attempt_at = NOW() WHERE id = $1`, [sourceId]);
  try {
    const text = await fetchIcs(source.url);
    const fallbackTz = opts.fallbackTz ?? (await userFallbackZone(userId));
    const parsed = parseForSource(text, source.self_emails ?? [], fallbackTz, opts.now);
    const hash = instancesHash(parsed.instances);
    if (hash === source.content_hash) {
      await query(
        `UPDATE calendar_sources SET last_synced_at = NOW(), last_error = NULL, updated_at = NOW() WHERE id = $1`,
        [sourceId],
      );
      return { source_id: sourceId, name: source.name, ok: true, unchanged: true, events: source.event_count };
    }
    const events = await storeParsed(userId, sourceId, parsed, hash, opts.now);
    return { source_id: sourceId, name: source.name, ok: true, events };
  } catch (err) {
    const message = err instanceof CalendarError ? err.message : 'The sync failed unexpectedly.';
    if (!(err instanceof CalendarError)) {
      console.warn(`[calendar] sync of source ${sourceId} failed:`, err instanceof Error ? err.message : err);
    }
    await query(`UPDATE calendar_sources SET last_error = $2, updated_at = NOW() WHERE id = $1`, [sourceId, message]);
    return { source_id: sourceId, name: source.name, ok: false, error: message };
  }
}

/** Runs after a sync stores events (the attendance matcher); set by the plugin's server half. */
let afterSync: ((userId: string) => Promise<unknown>) | null = null;
export function setAfterSync(fn: ((userId: string) => Promise<unknown>) | null): void {
  afterSync = fn;
}

/** Sync the user's calendars (one, all, or only those due). */
export async function syncUserSources(
  userId: string,
  opts: { sourceId?: string | null; dueOnly?: boolean; isCancelled?: () => boolean } = {},
): Promise<SourceSyncResult[]> {
  const ids = opts.sourceId
    ? [opts.sourceId]
    : (
        await query(
          `SELECT id FROM calendar_sources WHERE user_id = $1 AND url IS NOT NULL
             ${opts.dueOnly ? `AND (last_attempt_at IS NULL OR last_attempt_at < NOW() - INTERVAL '${AUTO_SYNC_EVERY}')` : ''}
           ORDER BY created_at`,
          [userId],
        )
      ).rows.map((r) => r.id as string);
  const results: SourceSyncResult[] = [];
  const fallbackTz = ids.length > 0 ? await userFallbackZone(userId) : 'UTC';
  for (const id of ids) {
    if (opts.isCancelled?.()) throw new Error('cancelled');
    results.push(await syncSource(userId, id, { fallbackTz }));
  }
  if (afterSync && results.some((r) => r.ok)) {
    try {
      await afterSync(userId);
    } catch (err) {
      console.warn('[calendar] matching after sync failed:', err instanceof Error ? err.message : err);
    }
  }
  return results;
}

/** One line for the job's progress: what the sync did. */
export function describeResults(results: SourceSyncResult[]): string {
  if (results.length === 0) return 'No calendars to sync.';
  return results
    .map((r) => (r.ok ? `${r.name}: ${r.events ?? 0} event${r.events === 1 ? '' : 's'}` : `${r.name}: ${r.error}`))
    .join(' · ');
}

// ---------------------------------------------------------------------------
// Automatic sync
// ---------------------------------------------------------------------------

const AUTO_SYNC_CHECK_MS = 10 * 60 * 1000;
const AUTO_SYNC_EVERY = '45 minutes';
const AUTO_SYNC_LOCK_ID = 99_000_001;

async function dueUserIds(): Promise<string[]> {
  const r = await query(
    `SELECT DISTINCT s.user_id FROM calendar_sources s
     JOIN users u ON u.id = s.user_id AND u.disabled_at IS NULL
     WHERE s.url IS NOT NULL AND (s.last_attempt_at IS NULL OR s.last_attempt_at < NOW() - INTERVAL '${AUTO_SYNC_EVERY}')
       AND NOT EXISTS (SELECT 1 FROM jobs j WHERE j.user_id = s.user_id AND j.type = $1 AND j.status IN ('pending', 'running'))`,
    [CALENDAR_SYNC_JOB],
  );
  return r.rows.map((row) => row.user_id as string);
}

/** One pass of the automatic sync. Exported for tests. */
export async function runCalendarAutoSync(): Promise<{ synced: number; failed: number }> {
  const totals = { synced: 0, failed: 0 };
  const lockClient = await pool.connect();
  try {
    const lock = await lockClient.query('SELECT pg_try_advisory_lock($1) AS ok', [AUTO_SYNC_LOCK_ID]);
    if (!lock.rows[0]?.ok) return totals;
    try {
      for (const userId of await dueUserIds()) {
        try {
          await runAsUser(userId, () => syncUserSources(userId, { dueOnly: true }));
          totals.synced++;
        } catch (err) {
          totals.failed++;
          console.warn(`[calendar] sync failed for user ${userId}:`, err instanceof Error ? err.message : err);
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

export function startCalendarAutoSync(): void {
  if (process.env.NODE_ENV === 'test') return;
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await runCalendarAutoSync();
    } catch (err) {
      console.error('[calendar] automatic sync failed:', err);
    } finally {
      busy = false;
    }
  };
  setInterval(tick, AUTO_SYNC_CHECK_MS).unref();
  setTimeout(tick, 90 * 1000).unref();
}
