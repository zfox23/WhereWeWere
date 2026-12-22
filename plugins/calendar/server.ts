/**
 * Calendar — server half.
 *
 * Custom storage outside the unified timeline (manifest `timeline: false`),
 * so no timeline hooks. Deliberately no timezoneAnchors / resolveTimestamps /
 * earliestDate either: a planned event is never evidence of where the user
 * was.
 *
 *   - api: /api/v1/calendar (routes.ts)
 *   - jobs + onServerStart: "Sync now" and the automatic sync (services/sync.ts)
 *   - daySummary: the day's planned events that are over, with attendance
 *   - llm: past planned events (from "use in forecast" calendars) for the life
 *     summary and day narrative
 *   - planned: events for core features (My Future)
 *   - backup / start-over
 */

import type { CheckinTypeServerPlugin, PluginHookContext } from 'wwp-shared';
import { isValidTimeZone } from 'wwp-shared';
import { pool, query } from '../../server/src/db';
import { isUuid } from '../../server/src/services/batching';
import { router } from './routes';
import { daySummary } from './daySummary';
import { calendarSyncJob } from './services/job';
import { setAfterSync, startCalendarAutoSync } from './services/sync';
import { runCalendarMatching } from './services/matching';
import { COLOR_PATTERN, hasSources, plannedList } from './services/events';

setAfterSync((userId) => runCalendarMatching(userId));

type Executor = { query: (sql: string, values?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }> };

function executorFor(ctx: PluginHookContext): Executor {
  return ctx.client ?? { query };
}

function asRecords(value: unknown): Record<string, any>[] {
  return Array.isArray(value) ? value.filter((v) => v && typeof v === 'object') : [];
}

function formatAt(at: unknown, timezone: string | null, withDate: boolean): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      ...(withDate ? { weekday: 'short', month: 'short', day: 'numeric' } : {}),
      hour: 'numeric',
      minute: '2-digit',
      ...(timezone ? { timeZone: timezone } : {}),
    }).format(new Date(at as string));
  } catch {
    return String(at);
  }
}

const ATTENDANCE_TEXT: Record<string, string> = {
  attended: 'went',
  missed: 'did not go',
  unknown: 'unclear whether they went',
};

export const server: CheckinTypeServerPlugin = {
  storage: 'custom',

  api: [{ mount: '/calendar', router }],

  jobs: [calendarSyncJob],

  onServerStart: () => startCalendarAutoSync(),

  daySummary,

  llm: {
    label: 'calendar events (planned, with whether the user went)',
    gather: async (user_id, from, to) => {
      const result = await query(
        `SELECT e.starts_at AS checked_in_at, e.timezone,
                jsonb_build_object(
                  'title', e.title, 'location', e.location, 'all_day', e.all_day,
                  'ends_at', e.ends_at, 'attendance', e.attendance, 'calendar', s.name,
                  'start_date', e.start_date::text, 'end_date', e.end_date::text
                ) AS data
           FROM calendar_events e JOIN calendar_sources s ON s.id = e.source_id AND s.use_in_forecast
          WHERE e.user_id = $1 AND e.ends_at < NOW()
            AND (e.starts_at AT TIME ZONE COALESCE(e.timezone, 'UTC'))::date >= $2::date
            AND (e.starts_at AT TIME ZONE COALESCE(e.timezone, 'UTC'))::date <= $3::date
          ORDER BY e.starts_at ASC
          LIMIT 5000`,
        [user_id, from, to],
      );
      return result.rows;
    },
    toLines: (row) => {
      const d = row.data as {
        title: string; location: string | null; all_day: boolean; ends_at: string;
        attendance: string | null; calendar: string | null; start_date: string | null; end_date: string | null;
      };
      const when = d.all_day
        ? `all day${d.start_date && d.end_date ? ` ${d.start_date} to ${d.end_date} (exclusive)` : ''}`
        : `${formatAt(row.checked_in_at, row.timezone, true)}–${formatAt(d.ends_at, row.timezone, false)}`;
      const where = d.location ? ` at ${d.location.split('\n')[0].slice(0, 120)}` : '';
      const went = d.attendance ? ` — ${ATTENDANCE_TEXT[d.attendance] ?? d.attendance}` : '';
      return [`- planned: "${d.title || 'untitled'}" ${when}${where}${went}`];
    },
  },

  planned: {
    list: (user_id, fromIso, toIso, opts) => plannedList(user_id, fromIso, toIso, Boolean(opts?.forecast)),
    hasSources: (user_id, opts) => hasSources(user_id, Boolean(opts?.forecast)),
    refreshAttendance: async (user_id, fromIso, toIso) => {
      await runCalendarMatching(user_id, { from: new Date(fromIso), to: new Date(toIso), maxEvents: 1000 });
    },
  },

  // ------------------------------------------------------------------
  // Backup / start-over
  // ------------------------------------------------------------------

  backupExport: async (ctx) => {
    const run = executorFor(ctx);
    const [sources, events, geocodes] = await Promise.all([
      run.query(
        // Not the secret address: it's the key to the calendar.
        `SELECT id, name, color, show_on_timeline, use_in_forecast, self_emails, calendar_timezone, created_at
         FROM calendar_sources WHERE user_id = $1 ORDER BY created_at`,
        [ctx.user_id],
      ),
      run.query(
        `SELECT id, source_id, uid, instance_key, title, description, location, starts_at, ends_at, all_day,
                start_date::text AS start_date, end_date::text AS end_date, timezone, recurring, status,
                attendance, attendance_source, matched_refs, match_detail, matched_at
         FROM calendar_events WHERE user_id = $1 ORDER BY starts_at`,
        [ctx.user_id],
      ),
      run.query(
        `SELECT query, latitude, longitude, name, looked_up_at FROM calendar_geocodes WHERE user_id = $1`,
        [ctx.user_id],
      ),
    ]);
    return { sources: sources.rows, events: events.rows, geocodes: geocodes.rows };
  },

  backupImport: async (ctx, payload) => {
    const data = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
    const ownsClient = ctx.client == null;
    const client = ctx.client ?? (await pool.connect());
    let restored = 0;
    try {
      // Calendars first; an event is only restored onto a calendar this user owns.
      for (const s of asRecords(data.sources)) {
        if (!isUuid(s.id) || typeof s.name !== 'string') {
          ctx.errors?.push(`Skipped a calendar with missing fields (${String(s.id ?? 'no id')}).`);
          continue;
        }
        const r = await client.query(
          `INSERT INTO calendar_sources (id, user_id, name, url, color, show_on_timeline, use_in_forecast, self_emails,
                                         calendar_timezone, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10::timestamptz, NOW()))
           ON CONFLICT DO NOTHING`,
          [
            s.id, ctx.user_id, s.name.slice(0, 100),
            // Only in backups from before the address was left out.
            typeof s.url === 'string' ? s.url : null,
            typeof s.color === 'string' && COLOR_PATTERN.test(s.color) ? s.color : '#0ea5e9',
            s.show_on_timeline !== false, s.use_in_forecast !== false,
            Array.isArray(s.self_emails) ? s.self_emails.filter((e: unknown) => typeof e === 'string') : [],
            typeof s.calendar_timezone === 'string' && isValidTimeZone(s.calendar_timezone) ? s.calendar_timezone : null,
            s.created_at ?? null,
          ],
        );
        restored += r.rowCount ?? 0;
      }
      const owned = new Set(
        (await client.query(`SELECT id FROM calendar_sources WHERE user_id = $1`, [ctx.user_id])).rows.map((r: any) =>
          String(r.id),
        ),
      );
      for (const e of asRecords(data.events)) {
        if (!isUuid(e.id) || !owned.has(String(e.source_id)) || typeof e.uid !== 'string' || !e.starts_at || !e.ends_at) {
          continue;
        }
        const attendance = ['attended', 'missed', 'unknown'].includes(e.attendance) ? e.attendance : null;
        const r = await client.query(
          `INSERT INTO calendar_events (id, user_id, source_id, uid, instance_key, title, description, location,
                                        starts_at, ends_at, all_day, start_date, end_date, timezone, recurring, status,
                                        attendance, attendance_source, matched_refs, match_detail, matched_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::date, $13::date, $14, $15, $16,
                   $17, $18, $19::jsonb, $20::jsonb, $21)
           ON CONFLICT DO NOTHING`,
          [
            e.id, ctx.user_id, e.source_id, e.uid, typeof e.instance_key === 'string' ? e.instance_key : '',
            String(e.title ?? ''), e.description ?? null, e.location ?? null, e.starts_at, e.ends_at,
            Boolean(e.all_day), e.start_date ?? null, e.end_date ?? null,
            typeof e.timezone === 'string' && isValidTimeZone(e.timezone) ? e.timezone : null,
            Boolean(e.recurring), e.status ?? null,
            attendance, attendance && ['auto', 'user'].includes(e.attendance_source) ? e.attendance_source : null,
            JSON.stringify(Array.isArray(e.matched_refs) ? e.matched_refs : []),
            e.match_detail ? JSON.stringify(e.match_detail) : null,
            e.matched_at ?? null,
          ],
        );
        restored += r.rowCount ?? 0;
      }
      for (const g of asRecords(data.geocodes)) {
        if (typeof g.query !== 'string' || !g.query) continue;
        await client.query(
          `INSERT INTO calendar_geocodes (user_id, query, latitude, longitude, name, looked_up_at)
           VALUES ($1, $2, $3, $4, $5, COALESCE($6::timestamptz, NOW()))
           ON CONFLICT DO NOTHING`,
          [ctx.user_id, g.query.slice(0, 300), g.latitude ?? null, g.longitude ?? null, g.name ?? null, g.looked_up_at ?? null],
        );
      }
      // Recount and let the next sync rewrite the expansion.
      await client.query(
        `UPDATE calendar_sources s SET content_hash = NULL,
           event_count = (SELECT COUNT(*) FROM calendar_events e WHERE e.source_id = s.id)
         WHERE s.user_id = $1`,
        [ctx.user_id],
      );
    } finally {
      if (ownsClient) client.release();
    }
    return restored;
  },

  // Start-over: events only (calendars stay and the next sync brings them back).
  deleteUserData: async (ctx) => {
    const run = executorFor(ctx);
    const r = await run.query(`DELETE FROM calendar_events WHERE user_id = $1`, [ctx.user_id]);
    await run.query(`UPDATE calendar_sources SET content_hash = NULL, event_count = 0 WHERE user_id = $1`, [ctx.user_id]);
    return r.rowCount ?? 0;
  },

  deleteAllData: async (ctx) => {
    const run = executorFor(ctx);
    const geocodes = await run.query(`DELETE FROM calendar_geocodes WHERE user_id = $1`, [ctx.user_id]);
    const sources = await run.query(`DELETE FROM calendar_sources WHERE user_id = $1`, [ctx.user_id]);
    return (geocodes.rowCount ?? 0) + (sources.rowCount ?? 0);
  },
};
