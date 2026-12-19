/**
 * Profile › My Future: forecasts of the user's next week / month / 3 months.
 *
 *   GET    /status          { llm_configured, has_calendars, running_id, lookback_running_id }
 *   GET    /                saved forecasts, newest first (summaries)
 *   GET    /:id             one forecast with its result and look-back
 *   POST   /                { horizon, tone, note?, timezone } -> 202 { id } (generates in the background)
 *   POST   /:id/regenerate  { tone?, note? } -> 202 { id }: a new version for the same period
 *   DELETE /:id
 *   POST   /:id/lookback    -> 202: "How did it go?" (once the period has started)
 *
 * One forecast and one look-back generate per user at a time (unique
 * indexes); a second request gets 409.
 */

import { Router, type Request, type Response } from 'express';
import { isValidTimeZone } from 'wwp-shared';
import { query } from '../db';
import { currentUserId, runAsUser } from '../auth/context';
import { isUuid } from '../services/batching';
import { getLlmSettings } from '../services/llmClient';
import { isHorizon, periodFor, todayIn } from '../services/future/periods';
import { hasPlannedSources } from '../services/future/patterns';
import { isTone, MAX_NOTE_CHARS } from '../services/future/prompt';
import { generateForecast } from '../services/future/generate';
import { computeLookback } from '../services/future/lookback';

const router = Router();

const SUMMARY_COLUMNS = `id, parent_id, horizon, tone, note, period_from::text AS period_from, period_to::text AS period_to,
  timezone, status, phase, error, result->>'headline' AS headline, model, lookback_status, lookback_error,
  (lookback->>'final')::boolean AS lookback_final, lookback_at, created_at, completed_at`;

function isUniqueViolation(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { code?: string }).code === '23505');
}

function cleanNote(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') return undefined;
  const note = value.trim().slice(0, MAX_NOTE_CHARS);
  return note || null;
}

function startInBackground(userId: string, fn: () => Promise<void>): void {
  setImmediate(() => {
    runAsUser(userId, fn).catch((err: unknown) => console.error('My Future background task failed:', err));
  });
}

async function readinessError(userId: string): Promise<string | null> {
  if (!(await getLlmSettings(userId))) return 'Set up the LLM integration in Settings › Integrations first.';
  if (!(await hasPlannedSources(userId, { forecast: true }))) {
    return 'Add a calendar (with "Use in forecast" on) in Settings › Calendar first.';
  }
  return null;
}

router.get('/status', async (_req: Request, res: Response) => {
  try {
    const userId = currentUserId();
    const [llm, calendars, running] = await Promise.all([
      getLlmSettings(userId),
      hasPlannedSources(userId, { forecast: true }),
      query(
        `SELECT
           (SELECT id FROM future_forecasts WHERE user_id = $1 AND status = 'generating' LIMIT 1) AS running_id,
           (SELECT id FROM future_forecasts WHERE user_id = $1 AND lookback_status = 'generating' LIMIT 1) AS lookback_running_id`,
        [userId],
      ),
    ]);
    res.json({
      llm_configured: Boolean(llm),
      has_calendars: calendars,
      running_id: running.rows[0]?.running_id ?? null,
      lookback_running_id: running.rows[0]?.lookback_running_id ?? null,
    });
  } catch (err) {
    console.error('Error reading My Future status:', err);
    res.status(500).json({ error: 'Failed to read status' });
  }
});

router.get('/', async (_req: Request, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT ${SUMMARY_COLUMNS} FROM future_forecasts WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200`,
      [currentUserId()],
    );
    res.json(rows);
  } catch (err) {
    console.error('Error listing forecasts:', err);
    res.status(500).json({ error: 'Failed to list forecasts' });
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!isUuid(id)) return res.status(404).json({ error: 'Forecast not found' });
    const { rows } = await query(
      `SELECT ${SUMMARY_COLUMNS}, result, lookback,
              jsonb_build_object(
                'events_total', inputs->'events_total',
                'history', inputs->'history',
                'prior', inputs->'prior',
                'routines', jsonb_array_length(COALESCE(inputs->'patterns'->'routines', '[]'::jsonb))
              ) AS meta
       FROM future_forecasts WHERE id = $1 AND user_id = $2`,
      [id, currentUserId()],
    );
    if (!rows[0]) return res.status(404).json({ error: 'Forecast not found' });
    res.json(rows[0]);
  } catch (err) {
    console.error('Error reading forecast:', err);
    res.status(500).json({ error: 'Failed to read forecast' });
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const userId = currentUserId();
    const { horizon, tone = 'coach', timezone } = req.body ?? {};
    if (!isHorizon(horizon)) return res.status(400).json({ error: 'horizon must be week, month or quarter' });
    if (!isTone(tone)) return res.status(400).json({ error: 'tone must be coach, fortune, analytical or blunt' });
    if (typeof timezone !== 'string' || !isValidTimeZone(timezone)) return res.status(400).json({ error: 'A valid timezone is required' });
    const note = cleanNote(req.body?.note) ?? null;
    const notReady = await readinessError(userId);
    if (notReady) return res.status(400).json({ error: notReady });

    const period = periodFor(horizon, timezone);
    let id: string;
    try {
      const { rows } = await query(
        `INSERT INTO future_forecasts (user_id, horizon, tone, note, period_from, period_to, timezone, phase)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'queued') RETURNING id`,
        [userId, horizon, tone, note, period.from, period.to, timezone],
      );
      id = rows[0].id;
    } catch (err) {
      if (isUniqueViolation(err)) return res.status(409).json({ error: 'A forecast is already being written. Try again when it finishes.' });
      throw err;
    }
    startInBackground(userId, () => generateForecast(id));
    res.status(202).json({ id });
  } catch (err) {
    console.error('Error starting forecast:', err);
    res.status(500).json({ error: 'Failed to start the forecast' });
  }
});

router.post('/:id/regenerate', async (req: Request, res: Response) => {
  try {
    const userId = currentUserId();
    const id = String(req.params.id);
    if (!isUuid(id)) return res.status(404).json({ error: 'Forecast not found' });
    const { rows } = await query(
      `SELECT id, parent_id, horizon, tone, note, period_from::text AS period_from, period_to::text AS period_to, timezone
       FROM future_forecasts WHERE id = $1 AND user_id = $2`,
      [id, userId],
    );
    const original = rows[0];
    if (!original) return res.status(404).json({ error: 'Forecast not found' });
    const tone = req.body?.tone ?? original.tone;
    if (!isTone(tone)) return res.status(400).json({ error: 'tone must be coach, fortune, analytical or blunt' });
    const noteIn = cleanNote(req.body?.note);
    const note = noteIn === undefined ? original.note : noteIn;
    const notReady = await readinessError(userId);
    if (notReady) return res.status(400).json({ error: notReady });

    let newId: string;
    try {
      const inserted = await query(
        `INSERT INTO future_forecasts (user_id, parent_id, horizon, tone, note, period_from, period_to, timezone, phase)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'queued') RETURNING id`,
        [userId, original.parent_id ?? original.id, original.horizon, tone, note, original.period_from, original.period_to, original.timezone],
      );
      newId = inserted.rows[0].id;
    } catch (err) {
      if (isUniqueViolation(err)) return res.status(409).json({ error: 'A forecast is already being written. Try again when it finishes.' });
      throw err;
    }
    startInBackground(userId, () => generateForecast(newId));
    res.status(202).json({ id: newId });
  } catch (err) {
    console.error('Error regenerating forecast:', err);
    res.status(500).json({ error: 'Failed to regenerate the forecast' });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!isUuid(id)) return res.status(404).json({ error: 'Forecast not found' });
    const userId = currentUserId();
    const { rows } = await query(`SELECT parent_id FROM future_forecasts WHERE id = $1 AND user_id = $2`, [id, userId]);
    if (!rows[0]) return res.status(404).json({ error: 'Forecast not found' });
    // Deleting a family's first forecast: the next oldest version becomes the head.
    const children = await query(
      `SELECT id FROM future_forecasts WHERE parent_id = $1 AND user_id = $2 ORDER BY created_at`,
      [id, userId],
    );
    if (children.rows.length > 0) {
      const head = children.rows[0].id;
      await query(`UPDATE future_forecasts SET parent_id = NULL WHERE id = $1`, [head]);
      await query(`UPDATE future_forecasts SET parent_id = $1 WHERE parent_id = $2 AND id <> $1 AND user_id = $3`, [head, id, userId]);
    }
    await query(`DELETE FROM future_forecasts WHERE id = $1 AND user_id = $2`, [id, userId]);
    res.status(204).end();
  } catch (err) {
    console.error('Error deleting forecast:', err);
    res.status(500).json({ error: 'Failed to delete the forecast' });
  }
});

router.post('/:id/lookback', async (req: Request, res: Response) => {
  try {
    const userId = currentUserId();
    const id = String(req.params.id);
    if (!isUuid(id)) return res.status(404).json({ error: 'Forecast not found' });
    const { rows } = await query(
      `SELECT status, period_from::text AS period_from, timezone FROM future_forecasts WHERE id = $1 AND user_id = $2`,
      [id, userId],
    );
    const row = rows[0];
    if (!row) return res.status(404).json({ error: 'Forecast not found' });
    if (row.status !== 'done') return res.status(409).json({ error: 'The forecast is not finished.' });
    if (todayIn(row.timezone) < row.period_from) {
      return res.status(409).json({ error: 'The forecast period has not started yet.' });
    }
    try {
      const updated = await query(
        `UPDATE future_forecasts SET lookback_status = 'generating', lookback_error = NULL
         WHERE id = $1 AND user_id = $2 AND lookback_status IS DISTINCT FROM 'generating'`,
        [id, userId],
      );
      if (updated.rowCount === 0) return res.status(409).json({ error: 'A look-back is already running.' });
    } catch (err) {
      if (isUniqueViolation(err)) return res.status(409).json({ error: 'A look-back is already running.' });
      throw err;
    }
    startInBackground(userId, () => computeLookback(id));
    res.status(202).json({ id });
  } catch (err) {
    console.error('Error starting look-back:', err);
    res.status(500).json({ error: 'Failed to start the look-back' });
  }
});

export const futureRouter = router;
