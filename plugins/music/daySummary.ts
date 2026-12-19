/** Music's contribution to the per-day summary: plays, listening time, top songs and artists. */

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

/** A pause longer than this splits the day's listening into separate spans. */
const SPAN_GAP_MS = 20 * 60 * 1000;
const TOP_SONGS = 5;
const TOP_ARTISTS = 8;

interface PlayRow {
  date: string;
  played_at: Date | string;
  timezone: string;
  title: string;
  artists: string[];
  song_key: string;
  seconds: number;
}

export const daySummary: PluginDaySummaryHook = {
  summarize: async (userId, dates, detail) => {
    const out: Record<string, PluginDaySummary> = {};
    const dateSql = localDateTextSql('played_at', 'timezone');
    if (!detail) {
      // Counts only: aggregate in SQL rather than shipping every play.
      const result = await query(
        `SELECT ${dateSql} AS date, COUNT(*)::int AS plays,
                COALESCE(SUM(COALESCE(listened_for, track_length, 0)), 0)::float AS seconds
           FROM music_scrobbles
          WHERE user_id = $1
            AND played_at >= $3::date AND played_at < $4::date
            AND ${dateSql} = ANY($2::text[])
          GROUP BY 1`,
        [userId, dates, ...dateBounds(dates)],
      );
      for (const row of result.rows) addTotals(summaryFor(out, row.date), Number(row.plays), Number(row.seconds));
      return out;
    }
    const result = await query(
      `SELECT ${dateSql} AS date, played_at, timezone, title, artists, song_key,
              COALESCE(listened_for, track_length, 0)::float AS seconds
         FROM music_scrobbles
        WHERE user_id = $1
          AND played_at >= $3::date AND played_at < $4::date
          AND ${dateSql} = ANY($2::text[])
        ORDER BY played_at ASC`,
      [userId, dates, ...dateBounds(dates)],
    );
    for (const [date, rows] of groupByDate(result.rows as PlayRow[])) {
      const s = summaryFor(out, date);
      addTotals(s, rows.length, rows.reduce((sum, r) => sum + Number(r.seconds), 0));

      const songs = new Map<string, { title: string; artists: string[]; plays: number }>();
      const artists = new Map<string, number>();
      for (const r of rows) {
        const song = songs.get(r.song_key) ?? { title: r.title, artists: r.artists, plays: 0 };
        song.plays++;
        songs.set(r.song_key, song);
        for (const a of r.artists) artists.set(a, (artists.get(a) ?? 0) + 1);
      }
      s.highlights = [...songs.entries()]
        .sort((a, b) => b[1].plays - a[1].plays)
        .slice(0, TOP_SONGS)
        .map(([key, song]) => ({
          title: song.title,
          subtitle: `${song.artists.join(', ')} · ${plural(song.plays, 'play')}`,
          href: `/music/song?${new URLSearchParams({ key })}`,
        }));
      const topArtists = [...artists.entries()].sort((a, b) => b[1] - a[1]).slice(0, TOP_ARTISTS);
      if (topArtists.length > 0) {
        s.charts = [{
          kind: 'bars',
          title: 'Top artists',
          bars: topArtists.map(([label, plays]) => ({ label, value: plays, display: plural(plays, 'play') })),
        }];
      }
      s.events = listeningSpans(rows);
    }
    return out;
  },
};

function addTotals(s: PluginDaySummary, plays: number, seconds: number): void {
  const minutes = seconds / 60;
  s.stats.push(
    { key: 'plays', label: 'songs played', value: plays, display: plural(plays, 'song'), baseline: 'sum', strip: true },
    { key: 'minutes', label: 'listening time', value: minutes, display: formatMinutes(minutes), baseline: 'sum', strip: true },
  );
}

/** Group the day's plays into listening spans separated by long pauses. */
function listeningSpans(rows: PlayRow[]) {
  const spans: { at: string; end: string; timezone: string | null; label: string }[] = [];
  let start: PlayRow | null = null;
  let endMs = 0;
  let count = 0;
  const flush = () => {
    if (start) spans.push({ at: iso(start.played_at), end: new Date(endMs).toISOString(), timezone: start.timezone, label: plural(count, 'song') });
  };
  for (const r of rows) {
    const t = new Date(iso(r.played_at)).getTime();
    if (start && t - endMs > SPAN_GAP_MS) {
      flush();
      start = null;
    }
    if (!start) {
      start = r;
      count = 0;
    }
    count++;
    endMs = Math.max(endMs, t + Number(r.seconds) * 1000);
  }
  flush();
  return spans;
}
