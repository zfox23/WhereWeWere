/** Notes' contribution to the per-day summary: how much was written. */

import type { PluginDaySummary, PluginDaySummaryHook } from 'wwp-shared';
import { query } from '../../server/src/db';
import { companionNamesSql } from '../../server/src/services/companions';
import {
  dateBounds,
  groupByDate,
  iso,
  localDateTextSql,
  plural,
  summaryFor,
} from '../../server/src/services/daySummaryHelpers';

/** Characters of a note body shown when the note has no title. */
const EXCERPT_LENGTH = 80;

export const daySummary: PluginDaySummaryHook = {
  summarize: async (userId, dates, detail) => {
    const dateSql = localDateTextSql('n.checked_in_at', 'n.checkin_timezone');
    const result = await query(
      `SELECT n.id, n.title, ${detail ? `LEFT(n.body, ${EXCERPT_LENGTH * 2})` : 'NULL'} AS body, n.word_count,
              n.checked_in_at, n.checkin_timezone AS timezone,
              ${detail ? `(${companionNamesSql('notes', 'n.id')})` : `'[]'::json`} AS companions,
              ${dateSql} AS date
         FROM note_checkins n
        WHERE n.user_id = $1
          AND n.checked_in_at >= $3::date AND n.checked_in_at < $4::date
          AND ${dateSql} = ANY($2::text[])
        ORDER BY n.checked_in_at ASC`,
      [userId, dates, ...dateBounds(dates)],
    );
    const out: Record<string, PluginDaySummary> = {};
    for (const [date, rows] of groupByDate(result.rows)) {
      const s = summaryFor(out, date);
      const words = rows.reduce((sum, r) => sum + Number(r.word_count), 0);
      s.stats.push(
        { key: 'notes', label: 'notes', value: rows.length, display: plural(rows.length, 'note'), baseline: 'sum', strip: true },
        { key: 'words', label: 'words written', value: words, display: plural(words, 'word'), baseline: 'sum' },
      );
      if (!detail) continue;
      const titleOf = (r: { title: string | null; body: string | null }) => {
        if (r.title?.trim()) return r.title.trim();
        const text = (r.body ?? '').replace(/\s+/g, ' ').trim();
        return text.length > EXCERPT_LENGTH ? `${text.slice(0, EXCERPT_LENGTH)}…` : text || 'Note';
      };
      s.events = rows.map((r) => ({ at: iso(r.checked_in_at), timezone: r.timezone, label: titleOf(r) }));
      s.highlights = rows.map((r) => ({
        title: titleOf(r),
        subtitle: plural(Number(r.word_count), 'word'),
        href: `/notes/${r.id}`,
        at: iso(r.checked_in_at),
        personal: true,
      }));
      s.companions = [...new Set(rows.flatMap((r) => r.companions as string[]))];
    }
    return out;
  },
};
