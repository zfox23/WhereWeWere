/** Media's contribution to the per-day summary: what was watched, played and read. */

import type { PluginDaySummary, PluginDaySummaryHook } from 'wwp-shared';
import { query } from '../../server/src/db';
import { companionNamesSql } from '../../server/src/services/companions';
import {
  dateBounds,
  formatMinutes,
  groupByDate,
  iso,
  localDateTextSql,
  plural,
  summaryFor,
} from '../../server/src/services/daySummaryHelpers';

const TYPES: Record<string, { key: string; one: string; many: string; path: string }> = {
  movie: { key: 'movies', one: 'movie', many: 'movies', path: 'movie' },
  tv_show: { key: 'episodes', one: 'episode', many: 'episodes', path: 'tv' },
  game: { key: 'games', one: 'game', many: 'games', path: 'game' },
  book: { key: 'books', one: 'book', many: 'books', path: 'book' },
  board_game: { key: 'board_games', one: 'board game', many: 'board games', path: 'board-game' },
};

/** Same rules as the client's slugify (media detail URLs end in a slug). */
export function slugify(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const daySummary: PluginDaySummaryHook = {
  summarize: async (userId, dates, detail) => {
    const dateSql = localDateTextSql('mc.checked_in_at', 'mc.checkin_timezone');
    const result = await query(
      `SELECT mc.id, mc.checked_in_at, mc.checkin_timezone AS timezone, mc.checkin_type,
              mc.season_number, mc.episode_number, mc.episode_title, mc.rating, mc.time_played_minutes,
              mi.id AS item_id, mi.media_type, mi.title, mi.image_url,
              ${detail ? `(${companionNamesSql('media', 'mc.id')})` : `'[]'::json`} AS companions,
              ${dateSql} AS date
         FROM media_checkins mc
         JOIN media_items mi ON mi.id = mc.media_item_id AND mi.user_id = mc.user_id
        WHERE mc.user_id = $1
          AND mc.checked_in_at >= $3::date AND mc.checked_in_at < $4::date
          AND ${dateSql} = ANY($2::text[])
        ORDER BY mc.checked_in_at ASC`,
      [userId, dates, ...dateBounds(dates)],
    );
    const out: Record<string, PluginDaySummary> = {};
    for (const [date, rows] of groupByDate(result.rows)) {
      const s = summaryFor(out, date);
      for (const [mediaType, t] of Object.entries(TYPES)) {
        const n = rows.filter((r) => r.media_type === mediaType).length;
        if (n > 0) s.stats.push({ key: t.key, label: n === 1 ? t.one : t.many, value: n, display: plural(n, t.one, t.many), baseline: 'sum', strip: true });
      }
      const played = rows.reduce((sum, r) => sum + (Number(r.time_played_minutes) || 0), 0);
      if (played > 0) s.stats.push({ key: 'played_minutes', label: 'play time', value: played, display: formatMinutes(played), baseline: 'sum' });
      if (!detail) continue;
      s.events = rows.map((r) => ({ at: iso(r.checked_in_at), timezone: r.timezone, label: r.title }));
      s.highlights = rows.map((r) => {
        const t = TYPES[r.media_type];
        const episode = r.season_number != null && r.episode_number != null
          ? `S${r.season_number}E${r.episode_number}${r.episode_title ? ` ${r.episode_title}` : ''}`
          : null;
        return {
          title: r.title,
          subtitle: [episode ?? t?.one, r.checkin_type === 'completed' ? null : r.checkin_type.replace('_', ' ')]
            .filter(Boolean)
            .join(' · ') || null,
          href: t ? `/media/${t.path}/${r.item_id}/${slugify(r.title)}` : null,
          image: r.image_url ?? null,
          at: iso(r.checked_in_at),
        };
      });
      s.companions = [...new Set(rows.flatMap((r) => r.companions as string[]))];
    }
    return out;
  },
};
