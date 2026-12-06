/**
 * Film and TV runtimes from TMDB, so the 3D timeline can draw a watch as a
 * bar (see media_items.runtime_minutes, migration 089).
 *
 * Runtimes aren't part of the metadata sync (which only proposes changes
 * for the user to review). Instead a slow background pass fills them: a
 * minute after start-up and every half hour, a small batch per user who has
 * a TMDB key, one request at a time. A new item triggers a pass for its
 * user a few seconds later. A failed lookup is retried after a week.
 */

import { query } from '../../../server/src/db';
import { tmdb } from './tmdb';

const BATCH = 40;
const REQUEST_GAP_MS = 300;
const FIRST_RUN_MS = 60_000;
const EVERY_MS = 30 * 60_000;
const SOON_MS = 5_000;
const RETRY_AFTER = '7 days';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function tmdbKey(userId: string): Promise<string | null> {
  const r = await query(
    `SELECT value FROM plugin_settings WHERE user_id = $1 AND plugin_id = 'media' AND key = 'tmdb_api_key'`,
    [userId],
  );
  const v = r.rows[0]?.value;
  return typeof v === 'string' && v.length > 0 ? v : null;
}

/** Look up runtimes for up to `limit` of the user's films and shows that lack one. Returns how many were filled. */
export async function fillRuntimes(userId: string, limit = BATCH, gapMs = REQUEST_GAP_MS): Promise<number> {
  const apiKey = await tmdbKey(userId);
  if (!apiKey) return 0;
  const rows = await query(
    `SELECT id, media_type, external_id FROM media_items
      WHERE user_id = $1 AND runtime_minutes IS NULL
        AND external_source = 'tmdb' AND external_id IS NOT NULL
        AND media_type IN ('movie', 'tv_show')
        AND (runtime_checked_at IS NULL OR runtime_checked_at < NOW() - INTERVAL '${RETRY_AFTER}')
      ORDER BY created_at DESC
      LIMIT $2`,
    [userId, limit],
  );
  let filled = 0;
  for (const [i, row] of rows.rows.entries()) {
    if (i > 0 && gapMs > 0) await sleep(gapMs);
    const details =
      row.media_type === 'movie'
        ? await tmdb.getMovieDetails(apiKey, String(row.external_id))
        : await tmdb.getTvShowDetails(apiKey, String(row.external_id));
    if (details) {
      // 0 = TMDB has no runtime for it: don't ask again.
      await query(
        `UPDATE media_items SET runtime_minutes = $2, runtime_checked_at = NOW() WHERE id = $1 AND user_id = $3`,
        [row.id, details.runtimeMinutes ?? 0, userId],
      );
      if (details.runtimeMinutes) filled++;
    } else {
      // Lookup failed (network, rate limit, unknown id): try again later.
      await query(`UPDATE media_items SET runtime_checked_at = NOW() WHERE id = $1 AND user_id = $2`, [row.id, userId]);
    }
  }
  return filled;
}

async function fillForEveryone() {
  const users = await query(
    `SELECT user_id FROM plugin_settings WHERE plugin_id = 'media' AND key = 'tmdb_api_key'`,
  );
  for (const { user_id } of users.rows) {
    try {
      await fillRuntimes(String(user_id));
    } catch (err) {
      console.warn(`[media] runtime lookup failed for user ${user_id}:`, err instanceof Error ? err.message : err);
    }
  }
}

let running = false;
async function run(task: () => Promise<unknown>) {
  if (running) return;
  running = true;
  try {
    await task();
  } catch (err) {
    console.error('[media] runtime lookup failed:', err);
  } finally {
    running = false;
  }
}

/** Start the background runtime pass (from the Media plugin's onServerStart). */
export function startRuntimeFill(): void {
  setTimeout(() => void run(fillForEveryone), FIRST_RUN_MS).unref();
  setInterval(() => void run(fillForEveryone), EVERY_MS).unref();
}

/** Look up the user's new items' runtimes shortly (after adding an item). */
export function fillRuntimesSoon(userId: string): void {
  setTimeout(() => void run(() => fillRuntimes(userId)), SOON_MS).unref();
}
