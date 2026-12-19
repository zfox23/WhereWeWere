/** Tracks' contribution to the per-day summary: distance, time, and the paths. */

import type { PluginDaySummary, PluginDaySummaryHook } from 'wwp-shared';
import { query } from '../../server/src/db';
import { companionNamesSql } from '../../server/src/services/companions';
import {
  dateBounds,
  formatDistance,
  formatMinutes,
  getDistanceUnit,
  groupByDate,
  iso,
  localDateTextSql,
  plural,
  summaryFor,
} from '../../server/src/services/daySummaryHelpers';

/** Path simplification tolerance in degrees (~10 m): plenty for a day map. */
const SIMPLIFY_TOLERANCE = 0.0001;

export const daySummary: PluginDaySummaryHook = {
  summarize: async (userId, dates, detail) => {
    const [result, unit] = await Promise.all([
      query(
        `SELECT id, name, activity_type, started_at, ended_at, timezone,
                distance_m::float AS distance_m, moving_time_s::float AS moving_time_s,
                elevation_gain_m::float AS elevation_gain_m,
                ${detail ? `(${companionNamesSql('tracks', 'tracks.id')})` : `'[]'::json`} AS companions,
                ${detail ? `ST_AsGeoJSON(ST_Simplify(path, ${SIMPLIFY_TOLERANCE}))` : 'NULL'} AS geojson,
                ${localDateTextSql('started_at', 'timezone')} AS date
           FROM tracks
          WHERE user_id = $1
            AND started_at >= $3::date AND started_at < $4::date
            AND ${localDateTextSql('started_at', 'timezone')} = ANY($2::text[])
          ORDER BY started_at ASC`,
        [userId, dates, ...dateBounds(dates)],
      ),
      getDistanceUnit(userId),
    ]);
    const out: Record<string, PluginDaySummary> = {};
    for (const [date, rows] of groupByDate(result.rows)) {
      const s = summaryFor(out, date);
      const distance = rows.reduce((sum, r) => sum + Number(r.distance_m), 0);
      const moving = rows.reduce((sum, r) => sum + Number(r.moving_time_s), 0) / 60;
      const climb = rows.reduce((sum, r) => sum + Number(r.elevation_gain_m), 0);
      s.stats.push(
        { key: 'distance_m', label: 'distance tracked', value: distance, display: formatDistance(distance, unit), baseline: 'sum', strip: true },
        { key: 'moving_minutes', label: 'time moving', value: moving, display: formatMinutes(moving), baseline: 'sum' },
        { key: 'tracks', label: 'tracks', value: rows.length, display: plural(rows.length, 'track') },
      );
      if (climb >= 1) {
        s.stats.push({
          key: 'elevation_gain_m',
          label: 'elevation gain',
          value: climb,
          display: unit === 'imperial' ? `${Math.round(climb * 3.28084)} ft` : `${Math.round(climb)} m`,
          baseline: 'sum',
        });
      }
      if (!detail) continue;
      s.events = rows.map((r) => ({ at: iso(r.started_at), end: iso(r.ended_at), timezone: r.timezone, label: r.name }));
      s.highlights = rows.map((r) => ({
        title: r.name,
        subtitle: [r.activity_type, formatDistance(Number(r.distance_m), unit), formatMinutes(Number(r.moving_time_s) / 60)]
          .filter(Boolean)
          .join(' · '),
        href: `/tracks/${r.id}`,
        at: iso(r.started_at),
      }));
      s.companions = [...new Set(rows.flatMap((r) => r.companions as string[]))];
      s.geo = {
        paths: rows
          .filter((r) => r.geojson)
          .map((r) => {
            const geometry = JSON.parse(r.geojson) as { coordinates: [number, number][] };
            return { label: r.name, coords: geometry.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]) };
          })
          .filter((p) => p.coords.length > 1),
      };
    }
    return out;
  },
};
