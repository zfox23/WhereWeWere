/**
 * Sleep's contribution to the per-day summary. A night belongs to the day it
 * ended on (as on the timeline).
 */

import type { PluginDaySummary, PluginDaySummaryHook } from 'wwp-shared';
import { query } from '../../server/src/db';
import {
  dateBounds,
  formatMinutes,
  groupByDate,
  iso,
  localDateTextSql,
  summaryFor,
} from '../../server/src/services/daySummaryHelpers';

function clock(at: unknown, timezone: string | null): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    ...(timezone ? { timeZone: timezone } : {}),
  }).format(new Date(iso(at)));
}

export const daySummary: PluginDaySummaryHook = {
  summarize: async (userId, dates, detail) => {
    const result = await query(
      `SELECT id, started_at, ended_at, sleep_timezone AS timezone, rating::float AS rating, comment,
              EXTRACT(EPOCH FROM (ended_at - started_at))::float / 60 AS minutes,
              ${localDateTextSql('ended_at', 'sleep_timezone')} AS date
         FROM sleep_entries
        WHERE user_id = $1
          AND ended_at >= $3::date AND ended_at < $4::date
          AND ${localDateTextSql('ended_at', 'sleep_timezone')} = ANY($2::text[])
        ORDER BY started_at ASC`,
      [userId, dates, ...dateBounds(dates)],
    );
    const out: Record<string, PluginDaySummary> = {};
    for (const [date, rows] of groupByDate(result.rows)) {
      const s = summaryFor(out, date);
      const minutes = rows.reduce((sum, r) => sum + Number(r.minutes), 0);
      // Averaged over nights that were logged: a night without a record is
      // missing data, not a night without sleep.
      s.stats.push({ key: 'minutes', label: 'slept', value: minutes, display: formatMinutes(minutes), baseline: 'mean', strip: true });
      const rated = rows.filter((r) => Number(r.rating) > 0);
      if (rated.length > 0) {
        const rating = rated.reduce((sum, r) => sum + Number(r.rating), 0) / rated.length;
        s.stats.push({ key: 'rating', label: 'sleep rating', value: rating, display: `${rating.toFixed(1)} / 5`, baseline: 'mean' });
      }
      if (!detail) continue;
      s.events = rows.map((r) => ({ at: iso(r.started_at), end: iso(r.ended_at), timezone: r.timezone, label: `Slept ${formatMinutes(Number(r.minutes))}` }));
      s.highlights = rows.map((r) => ({
        title: `${formatMinutes(Number(r.minutes))} of sleep`,
        subtitle: [`${clock(r.started_at, r.timezone)} → ${clock(r.ended_at, r.timezone)}`, r.comment].filter(Boolean).join(' — '),
        href: `/sleep-entries/${r.id}`,
        at: iso(r.started_at),
      }));
    }
    return out;
  },
};
