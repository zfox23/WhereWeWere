/** Location's contribution to the per-day summary: places, cities and the map. */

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

export const daySummary: PluginDaySummaryHook = {
  summarize: async (userId, dates, detail) => {
    const result = await query(
      `SELECT c.id, c.checked_in_at, c.checkin_timezone AS timezone, c.venue_id,
              v.name AS venue_name, v.city, v.country, vc.name AS category,
              v.latitude::float AS lat, v.longitude::float AS lng,
              ${detail ? `(${companionNamesSql('location', 'c.id')})` : `'[]'::json`} AS companions,
              ${localDateTextSql('c.checked_in_at', 'c.checkin_timezone')} AS date
         FROM checkins c
         JOIN venues v ON v.id = c.venue_id
         LEFT JOIN venue_categories vc ON vc.id = v.category_id
        WHERE c.user_id = $1
          AND c.checked_in_at >= $3::date AND c.checked_in_at < $4::date
          AND ${localDateTextSql('c.checked_in_at', 'c.checkin_timezone')} = ANY($2::text[])
        ORDER BY c.checked_in_at ASC`,
      [userId, dates, ...dateBounds(dates)],
    );
    const out: Record<string, PluginDaySummary> = {};
    for (const [date, rows] of groupByDate(result.rows)) {
      const s = summaryFor(out, date);
      const places = new Set(rows.map((r) => r.venue_id)).size;
      const cities = [...new Set(rows.map((r) => r.city).filter(Boolean))] as string[];
      s.stats.push({ key: 'places', label: 'places', value: places, display: plural(places, 'place'), baseline: 'sum', strip: true });
      if (cities.length > 1) {
        s.stats.push({ key: 'cities', label: 'cities', value: cities.length, display: plural(cities.length, 'city', 'cities'), baseline: 'sum' });
      }
      if (!detail) continue;
      s.events = rows.map((r) => ({ at: iso(r.checked_in_at), timezone: r.timezone, label: r.venue_name }));
      s.highlights = rows.map((r) => ({
        title: r.venue_name,
        subtitle: [r.category, [r.city, r.country].filter(Boolean).join(', ')].filter(Boolean).join(' · ') || null,
        href: `/location-checkins/${r.id}`,
        at: iso(r.checked_in_at),
        place: true,
      }));
      s.geo = {
        points: rows
          .filter((r) => r.lat != null && r.lng != null)
          .map((r) => ({ lat: Number(r.lat), lng: Number(r.lng), label: r.venue_name, at: iso(r.checked_in_at) })),
      };
      s.companions = [...new Set(rows.flatMap((r) => r.companions as string[]))];
    }
    return out;
  },
};
