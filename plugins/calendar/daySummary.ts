/**
 * Calendar's contribution to the per-day summary: the day's planned events
 * that are over, from calendars shown on the timeline, with whether the user
 * went. A timed event belongs to its start's local date; an all-day event to
 * every date it covers. Nothing here has a baseline or goes on the compact
 * strip, and day energy doesn't count it (planning isn't doing).
 */

import type { PluginDaySummary, PluginDaySummaryHook } from 'wwp-shared';
import { query } from '../../server/src/db';
import { addDays, iso, summaryFor } from '../../server/src/services/daySummaryHelpers';

function clock(at: unknown, timezone: string | null): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      ...(timezone ? { timeZone: timezone } : {}),
    }).format(new Date(iso(at)));
  } catch {
    return new Date(iso(at)).toISOString().slice(11, 16);
  }
}

const ATTENDANCE_LABEL: Record<string, string> = {
  attended: 'Attended',
  missed: 'Missed',
  unknown: 'Not sure',
};

export const daySummary: PluginDaySummaryHook = {
  summarize: async (userId, dates, detail) => {
    if (dates.length === 0) return {};
    const sorted = [...dates].sort();
    const result = await query(
      `SELECT d.date, e.id, e.title, e.location, e.starts_at, e.ends_at, e.all_day, e.timezone, e.attendance
         FROM unnest($2::text[]) AS d(date)
         JOIN calendar_events e ON e.user_id = $1 AND (
              (e.all_day AND e.start_date <= d.date::date AND e.end_date > d.date::date)
           OR (NOT e.all_day AND TO_CHAR((e.starts_at AT TIME ZONE COALESCE(e.timezone, 'UTC'))::date, 'YYYY-MM-DD') = d.date))
         JOIN calendar_sources s ON s.id = e.source_id AND s.show_on_timeline
        WHERE e.ends_at < NOW()
          AND e.starts_at >= $3::date AND e.starts_at < $4::date
        ORDER BY d.date, e.all_day DESC, e.starts_at`,
      [userId, dates, addDays(sorted[0], -45), addDays(sorted[sorted.length - 1], 2)],
    );
    const out: Record<string, PluginDaySummary> = {};
    const byDate = new Map<string, typeof result.rows>();
    for (const row of result.rows) {
      if (!byDate.has(row.date)) byDate.set(row.date, []);
      byDate.get(row.date)!.push(row);
    }
    for (const [date, rows] of byDate) {
      const s = summaryFor(out, date);
      const attended = rows.filter((r) => r.attendance === 'attended').length;
      s.stats.push({ key: 'planned', label: 'planned events', value: rows.length, display: String(rows.length), personal: true });
      s.stats.push({
        key: 'attended',
        label: 'plans kept',
        value: attended,
        display: `${attended} of ${rows.length}`,
        personal: true,
      });
      if (!detail) continue;
      s.highlights = rows.map((r) => {
        const when = r.all_day ? 'All day' : `${clock(r.starts_at, r.timezone)}–${clock(r.ends_at, r.timezone)}`;
        const status = r.attendance ? ATTENDANCE_LABEL[r.attendance] : null;
        return {
          title: r.title || '(untitled event)',
          subtitle: [status, when, r.location].filter(Boolean).join(' · '),
          href: `/calendar/events/${r.id}`,
          at: iso(r.starts_at),
          personal: true,
          place: Boolean(r.location),
        };
      });
      s.events = rows
        .filter((r) => !r.all_day)
        .map((r) => ({ at: iso(r.starts_at), end: iso(r.ends_at), timezone: r.timezone, label: r.title || 'Event' }));
    }
    return out;
  },
};
