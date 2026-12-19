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
import { MATCHING_HC_SESSION_SQL, pickNight, stagesForStats, summarizeStages } from './services/stages';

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
      `SELECT se.id, se.started_at, se.ended_at, se.sleep_timezone AS timezone, se.rating::float AS rating, se.comment,
              EXTRACT(EPOCH FROM (se.ended_at - se.started_at))::float / 60 AS minutes,
              ${localDateTextSql('se.ended_at', 'se.sleep_timezone')} AS date,
              hc.hc_sessions
         FROM sleep_entries se
         ${MATCHING_HC_SESSION_SQL}
        WHERE se.user_id = $1
          AND se.ended_at >= $3::date AND se.ended_at < $4::date
          AND ${localDateTextSql('se.ended_at', 'se.sleep_timezone')} = ANY($2::text[])
        ORDER BY se.started_at ASC`,
      [userId, dates, ...dateBounds(dates)],
    );
    const out: Record<string, PluginDaySummary> = {};
    for (const [date, rows] of groupByDate(result.rows)) {
      const s = summaryFor(out, date);
      const minutes = rows.reduce((sum, r) => sum + Number(r.minutes), 0);
      // Averaged over nights that were logged: a night without a record is
      // missing data, not a night without sleep.
      s.stats.push({ key: 'minutes', label: 'asleep', value: minutes, display: formatMinutes(minutes), baseline: 'mean', strip: true });
      const rated = rows.filter((r) => Number(r.rating) > 0);
      if (rated.length > 0) {
        const rating = rated.reduce((sum, r) => sum + Number(r.rating), 0) / rated.length;
        s.stats.push({ key: 'rating', label: 'sleep rating', value: rating, display: `${rating.toFixed(1)} / 5`, baseline: 'mean' });
      }
      // Stages from Health Connect (Samsung Health's or Sleep as Android's),
      // when plausible: these feed the personal baseline.
      const staged = rows
        .map((r) => stagesForStats(pickNight(r.hc_sessions, r.started_at, r.ended_at), r.started_at, r.ended_at).stages)
        .filter((stages): stages is NonNullable<typeof stages> => stages != null);
      if (staged.length > 0) {
        const totals = staged
          .map((stages) => summarizeStages(stages))
          .reduce((a, b) => ({ ...a, deep: a.deep + b.deep, rem: a.rem + b.rem }));
        s.stats.push({ key: 'deep_minutes', label: 'deep sleep', value: totals.deep, display: formatMinutes(totals.deep), baseline: 'mean', personal: true });
        s.stats.push({ key: 'rem_minutes', label: 'REM sleep', value: totals.rem, display: formatMinutes(totals.rem), baseline: 'mean', personal: true });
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
