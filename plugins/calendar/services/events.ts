/**
 * Calendar plugin — reading and writing calendars and their events.
 *
 * Calendars are returned with their URL masked; only the sync reads it.
 * Dates are selected as text (`start_date::text`) so no timezone can move an
 * all-day event to the previous day on the way out.
 */

import type { PlannedEvent } from 'wwp-shared';
import { query } from '../../../server/src/db';
import { maskUrl } from './ics';

export interface CalendarSourceView {
  id: string;
  name: string;
  /** Null after a restore: backups leave the address out. */
  url_masked: string | null;
  color: string;
  show_on_timeline: boolean;
  use_in_forecast: boolean;
  self_emails: string[];
  calendar_timezone: string | null;
  last_synced_at: string | null;
  last_attempt_at: string | null;
  last_error: string | null;
  event_count: number;
  created_at: string;
}

export interface MatchedRef {
  type: string;
  id: string;
  label: string | null;
  at: string | null;
}

export interface CalendarEventView {
  id: string;
  source_id: string;
  calendar: string;
  color: string;
  title: string;
  description: string | null;
  location: string | null;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  start_date: string | null;
  end_date: string | null;
  timezone: string | null;
  recurring: boolean;
  status: string | null;
  attendance: 'attended' | 'missed' | 'unknown' | null;
  attendance_source: 'auto' | 'user' | null;
  matched_refs: MatchedRef[];
}

export const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

function iso(value: unknown): string | null {
  if (value == null) return null;
  const d = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function sourceView(row: Record<string, unknown>): CalendarSourceView {
  return {
    id: String(row.id),
    name: String(row.name),
    url_masked: row.url ? maskUrl(String(row.url)) : null,
    color: String(row.color),
    show_on_timeline: Boolean(row.show_on_timeline),
    use_in_forecast: Boolean(row.use_in_forecast),
    self_emails: (row.self_emails as string[] | null) ?? [],
    calendar_timezone: (row.calendar_timezone as string | null) ?? null,
    last_synced_at: iso(row.last_synced_at),
    last_attempt_at: iso(row.last_attempt_at),
    last_error: (row.last_error as string | null) ?? null,
    event_count: Number(row.event_count ?? 0),
    created_at: iso(row.created_at) ?? new Date(0).toISOString(),
  };
}

const EVENT_COLUMNS = `
  e.id, e.source_id, s.name AS calendar, s.color, e.title, e.description, e.location,
  e.starts_at, e.ends_at, e.all_day, e.start_date::text AS start_date, e.end_date::text AS end_date,
  e.timezone, e.recurring, e.status, e.attendance, e.attendance_source, e.matched_refs, e.uid`;

export function eventView(row: Record<string, unknown>): CalendarEventView {
  return {
    id: String(row.id),
    source_id: String(row.source_id),
    calendar: String(row.calendar ?? ''),
    color: String(row.color ?? '#0ea5e9'),
    title: String(row.title ?? ''),
    description: (row.description as string | null) ?? null,
    location: (row.location as string | null) ?? null,
    starts_at: iso(row.starts_at) ?? '',
    ends_at: iso(row.ends_at) ?? '',
    all_day: Boolean(row.all_day),
    start_date: (row.start_date as string | null) ?? null,
    end_date: (row.end_date as string | null) ?? null,
    timezone: (row.timezone as string | null) ?? null,
    recurring: Boolean(row.recurring),
    status: (row.status as string | null) ?? null,
    attendance: (row.attendance as CalendarEventView['attendance']) ?? null,
    attendance_source: (row.attendance_source as CalendarEventView['attendance_source']) ?? null,
    matched_refs: Array.isArray(row.matched_refs) ? (row.matched_refs as MatchedRef[]) : [],
  };
}

/** What a person the calendar is shared with may see: no matched check-ins. */
export function sharedEventView(event: CalendarEventView): Omit<CalendarEventView, 'matched_refs' | 'attendance_source'> {
  const { matched_refs: _refs, attendance_source: _src, ...rest } = event;
  return rest;
}

export async function listSources(userId: string): Promise<CalendarSourceView[]> {
  const r = await query(`SELECT * FROM calendar_sources WHERE user_id = $1 ORDER BY created_at, name`, [userId]);
  return r.rows.map(sourceView);
}

export async function getSource(userId: string, id: string): Promise<CalendarSourceView | null> {
  const r = await query(`SELECT * FROM calendar_sources WHERE id = $1 AND user_id = $2`, [id, userId]);
  return r.rows[0] ? sourceView(r.rows[0]) : null;
}

/** Events overlapping [from, to), ordered by start. */
export async function listEvents(
  userId: string,
  from: Date,
  to: Date,
  opts: { timelineOnly?: boolean; forecastOnly?: boolean; limit?: number } = {},
): Promise<CalendarEventView[]> {
  const conditions = ['e.user_id = $1', 'e.ends_at > $2', 'e.starts_at < $3'];
  if (opts.timelineOnly) conditions.push('s.show_on_timeline');
  if (opts.forecastOnly) conditions.push('s.use_in_forecast');
  const r = await query(
    `SELECT ${EVENT_COLUMNS}
     FROM calendar_events e JOIN calendar_sources s ON s.id = e.source_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY e.starts_at, e.all_day DESC, e.title
     LIMIT $4`,
    [userId, from, to, Math.min(opts.limit ?? 2000, 20000)],
  );
  return r.rows.map(eventView);
}

export async function getEvent(
  userId: string,
  id: string,
  opts: { timelineOnly?: boolean } = {},
): Promise<CalendarEventView | null> {
  const r = await query(
    `SELECT ${EVENT_COLUMNS}
     FROM calendar_events e JOIN calendar_sources s ON s.id = e.source_id
     WHERE e.id = $1 AND e.user_id = $2 ${opts.timelineOnly ? 'AND s.show_on_timeline' : ''}`,
    [id, userId],
  );
  return r.rows[0] ? eventView(r.rows[0]) : null;
}

export async function setAttendance(
  userId: string,
  id: string,
  attendance: 'attended' | 'missed' | null,
): Promise<boolean> {
  const r = await query(
    attendance
      ? `UPDATE calendar_events SET attendance = $3, attendance_source = 'user', matched_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND user_id = $2`
      : `UPDATE calendar_events SET attendance = NULL, attendance_source = NULL, matched_refs = '[]'::jsonb,
           match_detail = NULL, matched_at = NULL, updated_at = NOW()
         WHERE id = $1 AND user_id = $2`,
    attendance ? [id, userId, attendance] : [id, userId],
  );
  return (r.rowCount ?? 0) > 0;
}

/** Groups instances of one repeating event; one-offs group by title. */
export function seriesKey(event: { recurring: boolean; title: string } & { uid?: string }): string {
  if (event.recurring && event.uid) return `uid:${event.uid}`;
  return `title:${event.title.trim().toLowerCase()}`;
}

export async function plannedList(
  userId: string,
  fromIso: string,
  toIso: string,
  forecast: boolean,
): Promise<PlannedEvent[]> {
  const conditions = ['e.user_id = $1', 'e.ends_at > $2', 'e.starts_at < $3'];
  if (forecast) conditions.push('s.use_in_forecast');
  const r = await query(
    `SELECT ${EVENT_COLUMNS}
     FROM calendar_events e JOIN calendar_sources s ON s.id = e.source_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY e.starts_at
     LIMIT 20000`,
    [userId, fromIso, toIso],
  );
  return r.rows.map((row) => {
    const e = eventView(row);
    return {
      id: e.id,
      title: e.title,
      starts_at: e.starts_at,
      ends_at: e.ends_at,
      all_day: e.all_day,
      start_date: e.start_date,
      end_date: e.end_date,
      timezone: e.timezone,
      location: e.location,
      calendar: e.calendar,
      recurring: e.recurring,
      series_key: seriesKey({ recurring: e.recurring, title: e.title, uid: String(row.uid) }),
      attendance: e.attendance,
    };
  });
}

export async function hasSources(userId: string, forecast: boolean): Promise<boolean> {
  const r = await query(
    `SELECT 1 FROM calendar_sources WHERE user_id = $1 ${forecast ? 'AND use_in_forecast' : ''} LIMIT 1`,
    [userId],
  );
  return (r.rowCount ?? 0) > 0;
}

export interface CalendarStats {
  calendars: number;
  upcoming_week: number;
  past_90: { planned: number; attended: number; missed: number };
  top_series: { title: string; planned: number; attended: number }[];
}

export async function calendarStats(userId: string): Promise<CalendarStats> {
  const [sources, upcoming, past, series] = await Promise.all([
    query(`SELECT COUNT(*)::int AS n FROM calendar_sources WHERE user_id = $1`, [userId]),
    query(
      `SELECT COUNT(*)::int AS n FROM calendar_events e JOIN calendar_sources s ON s.id = e.source_id
       WHERE e.user_id = $1 AND s.show_on_timeline AND e.ends_at > NOW() AND e.starts_at < NOW() + INTERVAL '7 days'`,
      [userId],
    ),
    query(
      `SELECT COUNT(*)::int AS planned,
              COUNT(*) FILTER (WHERE attendance = 'attended')::int AS attended,
              COUNT(*) FILTER (WHERE attendance = 'missed')::int AS missed
       FROM calendar_events WHERE user_id = $1 AND ends_at < NOW() AND starts_at > NOW() - INTERVAL '90 days'`,
      [userId],
    ),
    query(
      `SELECT MIN(title) AS title, COUNT(*)::int AS planned,
              COUNT(*) FILTER (WHERE attendance = 'attended')::int AS attended
       FROM calendar_events
       WHERE user_id = $1 AND recurring AND ends_at < NOW() AND starts_at > NOW() - INTERVAL '180 days'
       GROUP BY source_id, uid
       HAVING COUNT(*) >= 3
       ORDER BY COUNT(*) DESC
       LIMIT 8`,
      [userId],
    ),
  ]);
  return {
    calendars: sources.rows[0].n,
    upcoming_week: upcoming.rows[0].n,
    past_90: past.rows[0],
    top_series: series.rows,
  };
}
