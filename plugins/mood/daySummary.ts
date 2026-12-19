/** Mood's contribution to the per-day summary: average mood and the mood curve. */

import type { PluginDaySummary, PluginDaySummaryHook } from 'wwp-shared';
import { query } from '../../server/src/db';
import { dateBounds, groupByDate, iso, localDateTextSql, plural, summaryFor } from '../../server/src/services/daySummaryHelpers';
import { manifest } from './manifest';

const MOOD_FIELD = manifest.fields.find((f) => f.name === 'mood');
const MOOD_OPTIONS = MOOD_FIELD?.options ?? [];

/** Label (with icon) for a 1-5 mood value, rounding averages. */
export function moodLabel(value: number): string {
  const option = MOOD_OPTIONS.find((o) => Number(o.value) === Math.round(value));
  if (!option) return value.toFixed(1);
  return `${option.icon ?? ''} ${option.label}`.trim();
}

/** A check-in's label: its mood's name (custom or renamed) with its level's icon. */
function checkinLabel(level: number, name: string | null): string {
  if (!name) return moodLabel(level);
  const option = MOOD_OPTIONS.find((o) => Number(o.value) === level);
  return `${option?.icon ?? ''} ${name}`.trim();
}

const VALUE_LABELS: Record<string, string> = Object.fromEntries(
  MOOD_OPTIONS.map((o) => [String(o.value), o.label]),
);

export const daySummary: PluginDaySummaryHook = {
  summarize: async (userId, dates, detail) => {
    const result = await query(
      `SELECT mc.id, mc.mood, mc.note,
              COALESCE(
                (SELECT mo.name FROM mood_options mo WHERE mo.id = mc.mood_option_id),
                (SELECT mo.name FROM mood_options mo WHERE mo.user_id = mc.user_id AND mo.default_level = mc.mood)
              ) AS mood_name, mc.checked_in_at, mc.mood_timezone AS timezone,
              ${localDateTextSql('mc.checked_in_at', 'mc.mood_timezone')} AS date,
              COALESCE((SELECT array_agg(ma.name ORDER BY ma.display_order)
                          FROM mood_checkin_activities mca
                          JOIN mood_activities ma ON ma.id = mca.activity_id
                         WHERE mca.mood_checkin_id = mc.id), '{}') AS activities
         FROM mood_checkins mc
        WHERE mc.user_id = $1
          AND mc.checked_in_at >= $3::date AND mc.checked_in_at < $4::date
          AND ${localDateTextSql('mc.checked_in_at', 'mc.mood_timezone')} = ANY($2::text[])
        ORDER BY mc.checked_in_at ASC`,
      [userId, dates, ...dateBounds(dates)],
    );
    const out: Record<string, PluginDaySummary> = {};
    for (const [date, rows] of groupByDate(result.rows)) {
      const s = summaryFor(out, date);
      const avg = rows.reduce((sum, r) => sum + Number(r.mood), 0) / rows.length;
      s.stats.push(
        { key: 'avg_mood', label: 'average mood', value: avg, display: moodLabel(avg), baseline: 'mean', strip: true, personal: true },
        { key: 'entries', label: 'mood check-ins', value: rows.length, display: plural(rows.length, 'mood check-in') },
      );
      if (!detail) continue;
      s.charts = [{
        kind: 'line',
        title: 'Mood through the day',
        min: 1,
        max: 5,
        valueLabels: VALUE_LABELS,
        points: rows.map((r) => ({ at: iso(r.checked_in_at), timezone: r.timezone, value: Number(r.mood) })),
      }];
      s.events = rows.map((r) => ({ at: iso(r.checked_in_at), timezone: r.timezone, label: checkinLabel(Number(r.mood), r.mood_name) }));
      s.highlights = rows.map((r) => ({
        title: checkinLabel(Number(r.mood), r.mood_name),
        subtitle: [(r.activities as string[]).join(', '), r.note].filter(Boolean).join(' — ') || null,
        href: `/mood-checkins/${r.id}`,
        at: iso(r.checked_in_at),
        personal: true,
      }));
    }
    return out;
  },
};
