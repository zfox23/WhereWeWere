import { query } from '../db';
import type { PluginJobContext, PluginJobDefinition, PluginJobProgress } from 'wwp-shared';
import { allPlugins } from '../plugins/registry';
import { runAsUser } from '../auth/context';

// In-memory cancellation signals — checked between batches
const cancelledJobs = new Set<string>();

// Run at startup: any pending/running job in the DB was started by a previous
// process whose in-memory runner no longer exists — mark them failed so they
// don't show as stuck "running" and block new jobs of the same type. Covers
// every user's jobs (this is process housekeeping, not a user action).
export async function cleanupStaleJobs() {
  try {
    const result = await query(
      `SELECT id, type, status, started_at FROM jobs WHERE status IN ('pending', 'running')`
    );
    if (result.rows.length > 0) {
      console.warn(
        `[jobs] found ${result.rows.length} stale job(s) from a previous server run — marking them failed:`
      );
      for (const row of result.rows) {
        console.warn(
          `[jobs]   stale job ${row.id} type=${row.type} status=${row.status} started_at=${row.started_at}`
        );
        await query(
          `UPDATE jobs SET status = 'failed', completed_at = NOW(),
             error = 'Server restarted while this job was running; the job was interrupted.'
           WHERE id = $1`,
          [row.id]
        );
      }
    } else {
      console.log('[jobs] no stale pending/running jobs found at startup');
    }
  } catch (err) {
    console.warn('[jobs] failed to clean up stale jobs at startup:', err);
  }
}

// Job ids whose runner is alive in THIS process — used to detect stale DB rows
const localRunningJobs = new Set<string>();

export function isJobRunningLocally(jobId: string): boolean {
  return localRunningJobs.has(jobId);
}

export function requestJobCancellation(jobId: string) {
  cancelledJobs.add(jobId);
}

export function isJobCancelled(jobId: string): boolean {
  return cancelledJobs.has(jobId);
}

function cleanupCancellation(jobId: string) {
  cancelledJobs.delete(jobId);
}

export async function updateJobProgress(jobId: string, progress: PluginJobProgress) {
  await query(
    `UPDATE jobs SET progress = $1 WHERE id = $2`,
    [JSON.stringify(progress), jobId]
  );
}

/**
 * All plugin-contributed job definitions (jobType -> definition).
 * The core framework owns the jobs row lifecycle; plugins only provide the
 * work to do, so a job can touch any table without the core knowing its schema.
 */
export function pluginJobs(): PluginJobDefinition[] {
  return allPlugins().flatMap((plugin) => plugin.server.jobs ?? []);
}

export function findPluginJob(jobType: string): PluginJobDefinition | undefined {
  return pluginJobs().find((job) => job.jobType === jobType);
}

/** Job types accepted by POST /api/v1/jobs (plugin-contributed, not internal). */
export function supportedJobTypes(): string[] {
  return pluginJobs().filter((job) => !job.internal).map((job) => job.jobType);
}

export type StartJobResult =
  | { job: { id: string; type: string; status: string; created_at: string } }
  | { conflict: string | null };

/**
 * Queue a job of `definition`'s type for `userId` with `params`, and run it
 * in the background. A user has at most one pending/running job per type:
 * `conflict` carries the active one's id instead.
 */
export async function startJob(
  userId: string,
  definition: PluginJobDefinition,
  params: Record<string, unknown> = {},
): Promise<StartJobResult> {
  const activeId = async () => {
    const active = await query(
      `SELECT id FROM jobs WHERE user_id = $1 AND type = $2 AND status IN ('pending', 'running') LIMIT 1`,
      [userId, definition.jobType]
    );
    return (active.rows[0]?.id as string | undefined) ?? null;
  };
  const running = await activeId();
  if (running) return { conflict: running };

  // The partial unique index idx_jobs_one_active_per_user_type (one
  // pending/running job per user and type) makes this insert the real
  // guard; the check above is just the fast path.
  let job;
  try {
    const result = await query(
      `INSERT INTO jobs (user_id, type, status, params) VALUES ($1, $2, 'pending', $3::jsonb)
       RETURNING id, type, status, progress, created_at`,
      [userId, definition.jobType, JSON.stringify(params)]
    );
    job = result.rows[0];
  } catch (insertErr: any) {
    if (insertErr?.code === '23505') return { conflict: await activeId() };
    throw insertErr;
  }

  // Fire and forget: run in the background.
  runPluginJob(job.id, definition).catch((err: unknown) => {
    console.error(`Background job ${job.id} threw:`, err);
  });
  return { job };
}

/**
 * Generic plugin job runner: marks the job running, dispatches to the
 * plugin's handler with a cancellation/progress context, and writes the
 * final status row. Handlers resolve on success and throw on failure (an
 * error whose message is 'cancelled' maps to status 'cancelled').
 */
export async function runPluginJob(jobId: string, definition: PluginJobDefinition): Promise<void> {
  try {
    // Only a still-pending job may start: one cancelled while pending must
    // stay cancelled (an unconditional update used to resurrect it).
    const started = await query(
      `UPDATE jobs SET status = 'running', started_at = NOW() WHERE id = $1 AND status = 'pending'
       RETURNING user_id, params`,
      [jobId]
    );
    if ((started.rowCount ?? 0) === 0) {
      console.log(`[jobs] ${definition.jobType} ${jobId} is no longer pending (cancelled?); not starting`);
      return;
    }
    localRunningJobs.add(jobId);
    console.log(`[jobs] ${definition.jobType} ${jobId} started (local runner live)`);

    // The handler always acts as the job's owner (from the row, not from
    // whatever context the caller happens to be in), so a job started
    // outside a request still reads and writes only that user's data.
    const ownerId = started.rows[0].user_id as string;
    const ctx: PluginJobContext = {
      jobId,
      isCancelled: () => cancelledJobs.has(jobId),
      updateProgress: (progress) => updateJobProgress(jobId, progress),
      params: (started.rows[0].params ?? {}) as Record<string, unknown>,
    };
    const result = await runAsUser(ownerId, () => definition.handler(ctx));

    await query(
      `UPDATE jobs SET status = 'completed', completed_at = NOW(), result = $2::jsonb WHERE id = $1`,
      [jobId, result === undefined ? null : JSON.stringify(result)]
    );
    console.log(`[jobs] ${definition.jobType} ${jobId} completed`);
  } catch (err: any) {
    const isCancelled = err.message === 'cancelled';
    console.error(`Job ${jobId} ${isCancelled ? 'cancelled' : 'failed'}:`, isCancelled ? '' : err);
    await query(
      `UPDATE jobs SET status = $1, completed_at = NOW(), error = $2 WHERE id = $3`,
      [
        isCancelled ? 'cancelled' : 'failed',
        isCancelled ? 'Job was cancelled by user.' : (err.message || String(err)),
        jobId,
      ]
    );
  } finally {
    cleanupCancellation(jobId);
    localRunningJobs.delete(jobId);
  }
}
