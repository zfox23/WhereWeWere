/**
 * The user's location history (migration 094): points and visits imported
 * from Google Timeline, used for proximity and timezone anchors only.
 *
 * Backups ship it as a gzipped NDJSON file (it can run to hundreds of
 * thousands of rows): one `[kind, recorded_at, until, lat, lng, accuracy,
 * timezone, source]` array per line.
 */

import fs from 'fs';
import path from 'path';
import readline from 'readline';
import zlib from 'zlib';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';
import { query } from '../../../server/src/db';
import { POINT_SOURCES, type ThinnedPoints, type TimelineVisit } from './googleTimeline';

interface Queryable {
  query: (text: string, params?: any[]) => Promise<any>;
}

export const HISTORY_BACKUP_FILE = 'location_history.ndjson.gz';
const BATCH = 5000;

export interface HistoryRow {
  kind: 'point' | 'visit';
  recorded_at: string;
  until: string | null;
  latitude: number;
  longitude: number;
  accuracy_m: number | null;
  timezone: string | null;
  source: string;
}

/** Insert rows, skipping ones already there (same kind and instant). Returns how many were new. */
export async function insertHistoryRows(client: Queryable, userId: string, rows: HistoryRow[]): Promise<number> {
  let inserted = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    const result = await client.query(
      `INSERT INTO location_history (user_id, kind, recorded_at, until, latitude, longitude, accuracy_m, timezone, source)
       SELECT $1, k, r, u, la, lo, a, tz, s
       FROM unnest($2::text[], $3::timestamptz[], $4::timestamptz[], $5::float8[], $6::float8[], $7::real[], $8::text[], $9::text[])
         AS x(k, r, u, la, lo, a, tz, s)
       ON CONFLICT (user_id, kind, recorded_at) DO NOTHING`,
      [
        userId,
        batch.map((r) => r.kind),
        batch.map((r) => r.recorded_at),
        batch.map((r) => r.until),
        batch.map((r) => r.latitude),
        batch.map((r) => r.longitude),
        batch.map((r) => r.accuracy_m),
        batch.map((r) => r.timezone),
        batch.map((r) => r.source),
      ],
    );
    inserted += result.rowCount ?? 0;
  }
  return inserted;
}

/** History rows for thinned points (zones from zoneChanges) and visits (each with its zone). */
export function* historyRows(
  points: ThinnedPoints,
  zones: (string | null)[],
  visits: TimelineVisit[],
  zoneOf: (lat: number, lng: number) => string | null,
): Generator<HistoryRow> {
  for (let i = 0; i < points.length; i++) {
    const acc = points.acc[i];
    yield {
      kind: 'point',
      recorded_at: new Date(points.t[i]).toISOString(),
      until: null,
      latitude: points.lat[i],
      longitude: points.lng[i],
      accuracy_m: Number.isFinite(acc) ? acc : null,
      timezone: zones[i] ?? null,
      source: POINT_SOURCES[points.src[i]] ?? 'google-records',
    };
  }
  for (const v of visits) {
    yield {
      kind: 'visit',
      recorded_at: new Date(v.start).toISOString(),
      until: new Date(v.end).toISOString(),
      latitude: v.lat,
      longitude: v.lng,
      accuracy_m: null,
      timezone: zoneOf(v.lat, v.lng),
      source: v.source,
    };
  }
}

export interface SourceSummary {
  source: string;
  points: number;
  visits: number;
  first: string | null;
  last: string | null;
}

export interface HistorySummary {
  points: number;
  visits: number;
  first: string | null;
  last: string | null;
  /** The same, per source (e.g. 'google-records'), largest first. */
  sources: SourceSummary[];
}

function iso(v: unknown): string | null {
  return v ? new Date(v as string).toISOString() : null;
}

export async function historySummary(userId: string, client: Queryable = { query }): Promise<HistorySummary> {
  const result = await client.query(
    `SELECT source,
            COUNT(*) FILTER (WHERE kind = 'point')::int AS points,
            COUNT(*) FILTER (WHERE kind = 'visit')::int AS visits,
            MIN(recorded_at) AS first, MAX(COALESCE(until, recorded_at)) AS last
     FROM location_history WHERE user_id = $1
     GROUP BY source
     ORDER BY COUNT(*) DESC, source`,
    [userId],
  );
  const sources: SourceSummary[] = result.rows.map((r: any) => ({
    source: r.source,
    points: r.points ?? 0,
    visits: r.visits ?? 0,
    first: iso(r.first),
    last: iso(r.last),
  }));
  const firsts = sources.map((s) => s.first).filter((x): x is string => !!x).sort();
  const lasts = sources.map((s) => s.last).filter((x): x is string => !!x).sort();
  return {
    points: sources.reduce((n, s) => n + s.points, 0),
    visits: sources.reduce((n, s) => n + s.visits, 0),
    first: firsts[0] ?? null,
    last: lasts[lasts.length - 1] ?? null,
    sources,
  };
}

/** How many of the user's rows fall in [from, to] (ms). */
export async function historyCountBetween(userId: string, from: number, to: number): Promise<number> {
  const result = await query(
    `SELECT COUNT(*)::int AS n FROM location_history WHERE user_id = $1 AND recorded_at BETWEEN $2 AND $3`,
    [userId, new Date(from).toISOString(), new Date(to).toISOString()],
  );
  return result.rows[0]?.n ?? 0;
}

/** Delete the user's history: all of it, or only what came from `source`. */
export async function deleteHistory(userId: string, source?: string, client: Queryable = { query }): Promise<number> {
  const result =
    source === undefined
      ? await client.query('DELETE FROM location_history WHERE user_id = $1', [userId])
      : await client.query('DELETE FROM location_history WHERE user_id = $1 AND source = $2', [userId, source]);
  return result.rowCount ?? 0;
}

// --- Backup -------------------------------------------------------------------

/** Write the user's history to `dir`/HISTORY_BACKUP_FILE; returns the row count (0: no file written). */
export async function writeHistoryBackup(userId: string, dir: string): Promise<number> {
  const first = await query('SELECT 1 FROM location_history WHERE user_id = $1 LIMIT 1', [userId]);
  if (first.rows.length === 0) return 0;
  let count = 0;
  async function* lines() {
    // Keyset pages, so memory stays flat however long the history is.
    let after: { kind: string; at: string } | null = null;
    for (;;) {
      const page: { rows: any[] } = await query(
        `SELECT kind, recorded_at, until, latitude, longitude, accuracy_m, timezone, source,
                to_char(recorded_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at_key
         FROM location_history
         WHERE user_id = $1 AND ($2::timestamptz IS NULL OR (recorded_at, kind) > ($2::timestamptz, $3::text))
         ORDER BY recorded_at, kind
         LIMIT 10000`,
        [userId, after?.at ?? null, after?.kind ?? ''],
      );
      if (page.rows.length === 0) return;
      let chunk = '';
      for (const r of page.rows) {
        chunk +=
          JSON.stringify([
            r.kind,
            new Date(r.recorded_at).toISOString(),
            r.until ? new Date(r.until).toISOString() : null,
            Number(r.latitude),
            Number(r.longitude),
            r.accuracy_m === null ? null : Number(r.accuracy_m),
            r.timezone,
            r.source,
          ]) + '\n';
        count++;
      }
      yield chunk;
      const last = page.rows[page.rows.length - 1];
      after = { kind: last.kind, at: last.at_key };
    }
  }
  await pipeline(Readable.from(lines()), zlib.createGzip(), fs.createWriteStream(path.join(dir, HISTORY_BACKUP_FILE)));
  return count;
}

/** Restore rows from a backup file into the user's history (existing rows kept). Returns rows inserted. */
export async function restoreHistoryBackup(client: Queryable, userId: string, file: string, warnings?: string[]): Promise<number> {
  const rl = readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()), crlfDelay: Infinity });
  let batch: HistoryRow[] = [];
  let inserted = 0;
  let bad = 0;
  for await (const line of rl) {
    if (!line.trim()) continue;
    const row = parseBackupLine(line);
    if (!row) {
      bad++;
      continue;
    }
    batch.push(row);
    if (batch.length >= BATCH) {
      inserted += await insertHistoryRows(client, userId, batch);
      batch = [];
    }
  }
  if (batch.length) inserted += await insertHistoryRows(client, userId, batch);
  if (bad > 0) warnings?.push(`Location history: skipped ${bad} unreadable row${bad === 1 ? '' : 's'}`);
  return inserted;
}

export function parseBackupLine(line: string): HistoryRow | null {
  let a: unknown;
  try {
    a = JSON.parse(line);
  } catch {
    return null;
  }
  if (!Array.isArray(a)) return null;
  const [kind, at, until, lat, lng, acc, tz, source] = a;
  if (kind !== 'point' && kind !== 'visit') return null;
  if (typeof at !== 'string' || !Number.isFinite(Date.parse(at))) return null;
  if (kind === 'visit' && (typeof until !== 'string' || !(Date.parse(until) >= Date.parse(at)))) return null;
  if (typeof lat !== 'number' || typeof lng !== 'number' || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return {
    kind,
    recorded_at: at,
    until: kind === 'visit' ? (until as string) : null,
    latitude: lat,
    longitude: lng,
    accuracy_m: typeof acc === 'number' && Number.isFinite(acc) ? acc : null,
    timezone: typeof tz === 'string' && tz ? tz.slice(0, 64) : null,
    source: typeof source === 'string' && source ? source.slice(0, 40) : 'google-records',
  };
}
