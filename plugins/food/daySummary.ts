/** Food's contribution to the per-day summary: the day's meals. */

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
import { MEAL_TYPE_LABELS, isMealType } from './manifest';

export const daySummary: PluginDaySummaryHook = {
  summarize: async (userId, dates, detail) => {
    const dateSql = localDateTextSql('fc.checked_in_at', 'fc.checkin_timezone');
    const result = await query(
      `SELECT fc.id, fc.meal_type, fc.recipe_name, fc.rating, fc.notes,
              fc.checked_in_at, fc.checkin_timezone AS timezone,
              ${detail ? `(${companionNamesSql('food', 'fc.id')})` : `'[]'::json`} AS companions,
              ${dateSql} AS date
         FROM food_checkins fc
        WHERE fc.user_id = $1
          AND fc.checked_in_at >= $3::date AND fc.checked_in_at < $4::date
          AND ${dateSql} = ANY($2::text[])
        ORDER BY fc.checked_in_at ASC`,
      [userId, dates, ...dateBounds(dates)],
    );
    const out: Record<string, PluginDaySummary> = {};
    for (const [date, rows] of groupByDate(result.rows)) {
      const s = summaryFor(out, date);
      s.stats.push({ key: 'meals', label: 'meals', value: rows.length, display: plural(rows.length, 'meal'), baseline: 'sum', strip: true });
      if (!detail) continue;
      const mealLabel = (t: string) => (isMealType(t) ? MEAL_TYPE_LABELS[t] : t);
      s.events = rows.map((r) => ({ at: iso(r.checked_in_at), timezone: r.timezone, label: r.recipe_name }));
      s.highlights = rows.map((r) => ({
        title: r.recipe_name,
        subtitle: mealLabel(r.meal_type),
        href: `/food-checkins/${r.id}`,
        at: iso(r.checked_in_at),
      }));
      s.companions = [...new Set(rows.flatMap((r) => r.companions as string[]))];
    }
    return out;
  },
};
