/** Scuba's contribution to the per-day summary: dives, depth and bottom time. */

import type { PluginDaySummary, PluginDaySummaryHook } from 'wwp-shared';
import { query } from '../../server/src/db';
import {
  dateBounds,
  formatMinutes,
  groupByDate,
  iso,
  localDateTextSql,
  plural,
  summaryFor,
} from '../../server/src/services/daySummaryHelpers';

const PLUGIN_ID = 'scuba';

function num(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  return value != null && value !== '' && Number.isFinite(n) ? n : null;
}

export const daySummary: PluginDaySummaryHook = {
  summarize: async (userId, dates, detail) => {
    const dateSql = localDateTextSql('pc.checked_in_at', 'pc.checkin_timezone');
    const result = await query(
      `SELECT pc.id, pc.checked_in_at, pc.checkin_timezone AS timezone, pc.data, ${dateSql} AS date
         FROM plugin_checkins pc
        WHERE pc.plugin_id = $5 AND pc.user_id = $1
          AND pc.checked_in_at >= $3::date AND pc.checked_in_at < $4::date
          AND ${dateSql} = ANY($2::text[])
        ORDER BY pc.checked_in_at ASC`,
      [userId, dates, ...dateBounds(dates), PLUGIN_ID],
    );
    const out: Record<string, PluginDaySummary> = {};
    for (const [date, rows] of groupByDate(result.rows)) {
      const s = summaryFor(out, date);
      const data = rows.map((r) => (r.data ?? {}) as Record<string, unknown>);
      const depths = data.map((d) => num(d.depth)).filter((n): n is number => n != null);
      const bottom = data.reduce((sum, d) => sum + (num(d.bottom_time) ?? 0), 0);
      s.stats.push({ key: 'dives', label: 'dives', value: rows.length, display: plural(rows.length, 'dive'), baseline: 'sum', strip: true });
      if (depths.length > 0) {
        const max = Math.max(...depths);
        s.stats.push({ key: 'max_depth', label: 'max depth', value: max, display: `${Math.round(max)} m` });
      }
      if (bottom > 0) s.stats.push({ key: 'bottom_minutes', label: 'time underwater', value: bottom, display: formatMinutes(bottom), baseline: 'sum' });
      if (!detail) continue;
      const placeOf = (d: Record<string, unknown>) => [d.place, d.city].filter(Boolean).join(', ') || 'Dive';
      s.events = rows.map((r, i) => {
        const minutes = num(data[i].bottom_time);
        const at = iso(r.checked_in_at);
        return {
          at,
          end: minutes ? new Date(new Date(at).getTime() + minutes * 60_000).toISOString() : null,
          timezone: r.timezone,
          label: placeOf(data[i]),
        };
      });
      s.highlights = rows.map((r, i) => ({
        title: placeOf(data[i]),
        subtitle: [num(data[i].depth) != null ? `${num(data[i].depth)} m` : null, num(data[i].bottom_time) != null ? `${num(data[i].bottom_time)} min` : null]
          .filter(Boolean)
          .join(' · ') || null,
        href: `/checkins/${PLUGIN_ID}/${r.id}`,
        at: iso(r.checked_in_at),
        place: true,
      }));
      const points = rows
        .map((r, i) => ({ lat: num(data[i].latitude), lng: num(data[i].longitude), label: placeOf(data[i]), at: iso(r.checked_in_at) }))
        .filter((p): p is { lat: number; lng: number; label: string; at: string } => p.lat != null && p.lng != null);
      if (points.length > 0) s.geo = { points };
      const buddies = data.map((d) => d.buddy).filter((b): b is string => typeof b === 'string' && b.trim() !== '');
      if (buddies.length > 0) s.companions = [...new Set(buddies.map((b) => b.trim()))];
    }
    return out;
  },
};
