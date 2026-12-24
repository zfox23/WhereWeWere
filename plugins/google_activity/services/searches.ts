/**
 * Google Activity — Google Search history, for the one thing that uses it:
 * Band Class's Search Constellation (plugins/music/services/bandHost.ts).
 * Always the signed-in user's own; nothing here may feed a timeline, a share
 * or another LLM feature (see server.ts).
 */

import { pool, query } from '../../../server/src/db';
import { isUuid } from '../../../server/src/services/batching';

const MINE = `user_id = $1 AND product = 'search'`;
const MS = `(EXTRACT(EPOCH FROM occurred_at) * 1000)::float8`;

export async function hasSearches(userId: string): Promise<boolean> {
  return (await query(`SELECT 1 FROM google_activity_entries WHERE ${MINE} AND kind = 'search' LIMIT 1`, [userId])).rows.length > 0;
}

/** Every search, oldest first. */
export async function allSearches(userId: string): Promise<{ id: string; text: string; at: number }[]> {
  const { rows } = await query(
    `SELECT id, details->>'query' AS text, ${MS} AS at FROM google_activity_entries
      WHERE ${MINE} AND kind = 'search' AND details->>'query' <> '' ORDER BY occurred_at, id`,
    [userId],
  );
  return rows;
}

/** When these were, where the user was, and the places Google showed with them. */
export async function aboutSearches(userId: string, ids: string[]): Promise<{ id: string; day: string; time: string; places: string[] }[]> {
  const { rows } = await query(
    `SELECT id, to_char(occurred_at AT TIME ZONE timezone, 'YYYY-MM-DD') AS day,
            to_char(occurred_at AT TIME ZONE timezone, 'FMHH12:MI AM') AS time, details->'places' AS places
       FROM google_activity_entries WHERE ${MINE} AND id = ANY($2::uuid[])`,
    [userId, ids.filter(isUuid)],
  );
  return rows.map((r) => ({ ...r, places: Array.isArray(r.places) ? r.places.filter((p: unknown) => typeof p === 'string') : [] }));
}

/** Pages opened from `from` until before `to` (ms). */
export async function pagesOpened(userId: string, from: number, to: number) {
  const { rows } = await query(
    `SELECT id, details->>'page_title' AS title, url, ${MS} AS at, COALESCE((details->>'ad')::boolean, false) AS ad
       FROM google_activity_entries
      WHERE ${MINE} AND kind = 'visit' AND occurred_at >= to_timestamp($2::float8 / 1000) AND occurred_at < to_timestamp($3::float8 / 1000)
      ORDER BY occurred_at, id LIMIT 50`,
    [userId, from, to],
  );
  return rows as { id: string; title: string | null; url: string | null; at: number; ad: boolean }[];
}

/** Delete searches and pages for good: a later import of the same history leaves them out. */
export async function deleteSearches(userId: string, ids: string[]): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `WITH gone AS (DELETE FROM google_activity_entries WHERE ${MINE} AND id = ANY($2::uuid[]) RETURNING source_ref)
       INSERT INTO google_activity_deleted (user_id, source_ref) SELECT $1, source_ref FROM gone ON CONFLICT DO NOTHING`,
      [userId, ids.filter(isUuid)],
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
