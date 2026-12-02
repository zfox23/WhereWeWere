/**
 * Health plugin — the payload queue.
 *
 * The phone waits at most 10 seconds for an answer, and a backfill payload
 * can take longer than that to write. So the webhook only stores the body
 * (durably, in `health_payloads`) and answers; the queue then processes each
 * user's stored payloads in arrival order. A payload that fails keeps its body
 * and its error, so nothing is lost and the settings page can show it.
 */

import crypto from 'crypto';
import { pool, query } from '../../../server/src/db';
import { dispatchHealthRecords } from '../../../server/src/plugins/healthBus';
import { parsePayload, payloadCounts } from './ingest';
import { applyPayload } from './store';
import { sha256Hex } from './signature';
import { zoneResolver } from './zones';
import { loadTimezoneAnchors } from '../../../server/src/services/timezoneAnchors';
import type { ZoneResolver } from './ingest';

export { sha256Hex, signatureMatches } from './signature';

/**
 * Processed payloads older than this are forgotten (resends arrive within a
 * week), failed ones with their kept body included: raw health data is not
 * held indefinitely.
 */
const KEEP_DAYS = 30;

/** The user's signing secret, or null when none is set (unsigned payloads are then accepted). */
export async function getSecret(userId: string): Promise<string | null> {
  const result = await query('SELECT hmac_secret FROM health_accounts WHERE user_id = $1', [userId]);
  return result.rows[0]?.hmac_secret ?? null;
}

/** Create (or replace) the user's signing secret: 32 random bytes as hex. */
export async function regenerateSecret(userId: string): Promise<string> {
  const secret = crypto.randomBytes(32).toString('hex');
  await query(
    `INSERT INTO health_accounts (user_id, hmac_secret) VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET hmac_secret = EXCLUDED.hmac_secret, updated_at = NOW()`,
    [userId, secret],
  );
  return secret;
}

export async function clearSecret(userId: string): Promise<void> {
  await query('UPDATE health_accounts SET hmac_secret = NULL, updated_at = NOW() WHERE user_id = $1', [userId]);
}

/**
 * Store a received body. Returns false for a body already received (the app
 * resends after a timeout): the caller answers 2xx and does nothing else.
 */
export async function storePayload(userId: string, rawBody: Buffer, body: unknown): Promise<boolean> {
  const obj = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const sequence = typeof obj.sequence === 'number' && Number.isFinite(obj.sequence) ? Math.round(obj.sequence) : null;
  const result = await query(
    `INSERT INTO health_payloads (user_id, body_sha256, sequence, is_test, body)
     VALUES ($1, $2, $3, $4, $5::jsonb)
     ON CONFLICT (user_id, body_sha256) DO NOTHING
     RETURNING id`,
    [userId, sha256Hex(rawBody), sequence, obj.test === true, JSON.stringify(body ?? {})],
  );
  return (result.rowCount ?? 0) > 0;
}

async function fallbackTimezone(userId: string): Promise<string> {
  const result = await query(
    `SELECT value FROM plugin_settings WHERE user_id = $1 AND plugin_id = 'health' AND key = 'timezone'`,
    [userId],
  );
  const value = result.rows[0]?.value;
  return typeof value === 'string' && value ? value : 'UTC';
}

/**
 * Process one pending payload of the user. Returns false when none is left.
 * Runs under a per-user advisory lock, so two server processes (or two
 * drains) never apply the same user's payloads concurrently.
 */
async function processNext(userId: string, zoneFor: ZoneResolver): Promise<boolean> {
  const client = await pool.connect();
  let row: { id: string; body: unknown } | undefined;
  let parsed: ReturnType<typeof parsePayload> | null = null;
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`health-payloads:${userId}`]);
    const next = await client.query(
      `SELECT id, body FROM health_payloads
        WHERE user_id = $1 AND processed_at IS NULL
        ORDER BY id ASC
        LIMIT 1
        FOR UPDATE`,
      [userId],
    );
    row = next.rows[0];
    if (!row) {
      await client.query('COMMIT');
      return false;
    }
    parsed = parsePayload(row.body, zoneFor);
    await applyPayload(client, userId, parsed);
    const counts = payloadCounts(parsed);
    if (Object.keys(parsed.skipped).length > 0) counts.skipped = Object.values(parsed.skipped).reduce((a, b) => a + b, 0);
    await client.query(
      `UPDATE health_payloads SET processed_at = NOW(), counts = $2::jsonb, body = NULL, error = NULL WHERE id = $1`,
      [row.id, JSON.stringify(counts)],
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (!row) throw err;
    console.error(`Health: payload ${row.id} failed:`, err);
    // Keep the body for a later retry; mark it so the queue moves on.
    await query(
      `UPDATE health_payloads SET processed_at = NOW(), error = $2 WHERE id = $1`,
      [row.id, err instanceof Error ? err.message : String(err)],
    );
    return true;
  } finally {
    client.release();
  }

  // Hand records other plugins consume (e.g. sleep stages) to the bus, after
  // the commit: a consumer failing never undoes the health data.
  if (parsed && (Object.keys(parsed.records).length > 0 || parsed.deleted.length > 0)) {
    await dispatchHealthRecords(userId, { records: parsed.records, deleted: parsed.deleted });
  }
  return true;
}

const draining = new Map<string, Promise<void>>();

/**
 * Process every pending payload of a user, oldest first. Concurrent calls for
 * the same user share one run (a call during a run schedules one more pass,
 * so a payload stored mid-run is never left behind).
 */
export function drainUser(userId: string): Promise<void> {
  const previous = draining.get(userId) ?? Promise.resolve();
  const run = previous
    .catch(() => {})
    .then(async () => {
      const zoneFor = zoneResolver(await loadTimezoneAnchors(userId), await fallbackTimezone(userId));
      while (await processNext(userId, zoneFor)) {
        // keep going until the user's queue is empty
      }
      await query(
        `DELETE FROM health_payloads
          WHERE user_id = $1 AND processed_at IS NOT NULL
            AND received_at < NOW() - make_interval(days => $2)`,
        [userId, KEEP_DAYS],
      );
    })
    .catch((err) => {
      console.error('Health: draining payloads failed:', err);
    })
    .finally(() => {
      if (draining.get(userId) === run) draining.delete(userId);
    });
  draining.set(userId, run);
  return run;
}

/** Retry the user's failed payloads (those that kept their body). */
export async function retryFailed(userId: string): Promise<number> {
  const result = await query(
    `UPDATE health_payloads SET processed_at = NULL, error = NULL
      WHERE user_id = $1 AND error IS NOT NULL AND body IS NOT NULL`,
    [userId],
  );
  await drainUser(userId);
  return result.rowCount ?? 0;
}

/** Process payloads a restart interrupted (every user with pending ones). */
export async function drainAllPending(): Promise<void> {
  const result = await query(
    `SELECT DISTINCT user_id FROM health_payloads WHERE processed_at IS NULL`,
  );
  for (const row of result.rows) {
    await drainUser(row.user_id);
  }
}

/** Receiving status for the settings page. */
export async function payloadStatus(userId: string) {
  const [last, totals, failed] = await Promise.all([
    query(
      `SELECT received_at, processed_at, is_test, counts, error, sequence
         FROM health_payloads WHERE user_id = $1 ORDER BY id DESC LIMIT 1`,
      [userId],
    ),
    query(
      `SELECT COUNT(*)::int AS payloads,
              COUNT(*) FILTER (WHERE processed_at IS NULL)::int AS pending
         FROM health_payloads WHERE user_id = $1`,
      [userId],
    ),
    query(
      `SELECT COUNT(*)::int AS failed, MAX(error) AS last_error
         FROM health_payloads WHERE user_id = $1 AND error IS NOT NULL`,
      [userId],
    ),
  ]);
  return {
    last: last.rows[0] ?? null,
    payloads: totals.rows[0]?.payloads ?? 0,
    pending: totals.rows[0]?.pending ?? 0,
    failed: failed.rows[0]?.failed ?? 0,
    last_error: failed.rows[0]?.last_error ?? null,
  };
}
