/**
 * Band Class's needs, live (see the toy's `needs` in ../toys.tsx): plays are
 * required (an era is at least MIN_ERA_MONTHS of listening); the LLM writes
 * the students; places, moods, notes, calendars, media, tracks and workouts
 * are what it writes from.
 * Genres, album art and previews are looked up automatically.
 */

import type { ToyNeedStatus } from 'wwp-shared';
import { query } from '../../../server/src/db';
import {
  allStatuses, calendarStatus, checkinsStatus, countOf, fmtCount, llmStatus, moodsStatus,
  notesStatus, plural, rowsStatus, spanText,
} from '../../../server/src/services/toyNeeds';
import { MIN_ERA_MONTHS } from 'band-class/core';
import { playGenres } from './genreSql';

/** Months of listening for a full class (8–20 students of a couple of months or more). */
export const BAND_IDEAL_MONTHS = 24;

export async function bandNeeds(userId: string): Promise<Record<string, ToyNeedStatus>> {
  const plays = (await query(
    `SELECT COUNT(*)::int AS n, COUNT(DISTINCT date_trunc('month', played_at))::int AS months,
            MIN(played_at) AS first, MAX(played_at) AS last
       FROM music_scrobbles WHERE user_id = $1`,
    [userId],
  )).rows[0] ?? { n: 0, months: 0, first: null, last: null };
  const pg = playGenres('m');

  return allStatuses({
    plays: async () => ({
      met: plays.months >= MIN_ERA_MONTHS,
      summary: plays.n > 0
        ? `${plural(plays.n, 'play')} over ${plural(plays.months, 'month')}${spanText(plays.first, plays.last)}`
        : 'None yet',
      level: { value: plays.months, min: MIN_ERA_MONTHS, ideal: BAND_IDEAL_MONTHS, unit: 'months' },
    }),
    llm: () => llmStatus(userId, 'band_class'),
    places: () => checkinsStatus(userId),
    moods: () => moodsStatus(userId),
    notes: () => notesStatus(userId),
    calendar: () => calendarStatus(userId),
    media: () => rowsStatus('media_checkins', 'checked_in_at', userId, ['check-in']),
    movement: async () => {
      const tracks = await countOf(`SELECT COUNT(*) FROM tracks WHERE user_id = $1`, [userId]);
      const workouts = await countOf(`SELECT COUNT(*) FROM health_workouts WHERE user_id = $1`, [userId]);
      return tracks + workouts > 0
        ? { met: true, summary: `${plural(tracks, 'track')}, ${plural(workouts, 'workout')}` }
        : { met: false, summary: 'None yet' };
    },
    searches: () => rowsStatus('google_activity_entries', 'occurred_at', userId, ['search', 'searches'], `AND product = 'search' AND kind = 'search'`),
    genres: async () => {
      if (plays.n === 0) return { met: false, summary: 'No plays to look up yet' };
      const withGenres = await countOf(
        `SELECT COUNT(*) FILTER (WHERE cardinality(${pg.genres}) > 0) FROM music_scrobbles m ${pg.join} WHERE m.user_id = $1`,
        [userId],
      );
      const pct = Math.round((withGenres / plays.n) * 100);
      return { met: withGenres > 0, summary: `${pct}% of plays have genres` };
    },
    art: async () => {
      const r = (await query(
        `SELECT (SELECT COUNT(DISTINCT album_key) FROM music_scrobbles WHERE user_id = $1 AND album_key IS NOT NULL)::int AS albums,
                (SELECT COUNT(*) FROM music_albums WHERE user_id = $1 AND status = 'matched' AND thumb_file IS NOT NULL)::int AS art`,
        [userId],
      )).rows[0];
      if (!r?.albums) return { met: false, summary: 'No albums to look up yet' };
      return { met: r.art > 0, summary: `${fmtCount(Math.min(r.art, r.albums))} of ${plural(r.albums, 'album')} have art` };
    },
    previews: async () => {
      const n = await countOf(`SELECT COUNT(*) FROM music_previews WHERE user_id = $1 AND preview_url IS NOT NULL`, [userId]);
      return n > 0
        ? { met: true, summary: `${plural(n, 'song')} with a preview so far (more are found as you listen)` }
        : { met: false, summary: plays.n > 0 ? 'Found as you listen' : 'No songs yet' };
    },
  });
}
