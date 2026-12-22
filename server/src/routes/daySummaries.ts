/**
 * /day-summaries — what each day held, across every plugin.
 *
 *   GET  /?dates=YYYY-MM-DD,...   stats for the timeline strips
 *   GET  /:date                   the full day for /summary/:date
 *   POST /:date/narrative         write (or rewrite) the day's AI one-liner
 *
 * Everything is built from the signed-in user's own data.
 */

import { Router, Request, Response } from 'express';
import type { PluginLlmHook, PluginLlmRow } from 'wwp-shared';
import { query } from '../db';
import { currentUserId } from '../auth/context';
import { allPlugins } from '../plugins/registry';
import { callLlm, getLlmSettings } from '../services/llmClient';
import { buildChronologicalEntries } from '../services/llmCompaction';
import { compareWithBaseline, gatherDaySummaries, type DaySummaries } from '../services/daySummary';
import { addDays, BASELINE_DAYS, datesBefore, isValidDate, parseDateList } from '../services/daySummaryHelpers';
import { dayEnergies, ENERGY_BASELINE_DAYS } from '../services/dayEnergy';

const router = Router();

/** The saved one-liners for the given dates. */
async function narrativesFor(userId: string, dates: string[]): Promise<Record<string, { text: string; generated_at: string }>> {
  if (dates.length === 0) return {};
  const result = await query(
    `SELECT TO_CHAR(local_date, 'YYYY-MM-DD') AS date, text, generated_at
       FROM day_narratives WHERE user_id = $1 AND local_date = ANY($2::date[])`,
    [userId, dates],
  );
  return Object.fromEntries(result.rows.map((r) => [r.date, { text: r.text, generated_at: r.generated_at }]));
}

router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = currentUserId();
    const dates = parseDateList(req.query.dates);
    const [summaries, narratives] = await Promise.all([
      gatherDaySummaries(userId, dates, false),
      narrativesFor(userId, dates),
    ]);
    const days: Record<string, { plugins: DaySummaries[string]; narrative: string | null }> = {};
    for (const date of dates) {
      days[date] = { plugins: summaries[date] ?? {}, narrative: narratives[date]?.text ?? null };
    }
    res.json({ days });
  } catch (err) {
    console.error('Error getting day summaries:', err);
    res.status(500).json({ error: 'Failed to get day summaries' });
  }
});

/** Most days one energy request may cover. */
const MAX_ENERGY_DAYS = 120;

/**
 * GET /energy?from=YYYY-MM-DD&to=YYYY-MM-DD — each day's energy (0..1)
 * against the user's previous 90 days; shapes the 3D timeline's turns.
 */
router.get('/energy', async (req: Request, res: Response) => {
  try {
    const from = String(req.query.from ?? '');
    const to = String(req.query.to ?? '');
    if (!isValidDate(from) || !isValidDate(to) || to < from) {
      return res.status(400).json({ error: 'from and to must be YYYY-MM-DD, from <= to' });
    }
    const dates: string[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) {
      dates.push(d);
      if (dates.length > MAX_ENERGY_DAYS) return res.status(400).json({ error: 'Range too long' });
    }
    const userId = currentUserId();
    const summaries = await gatherDaySummaries(userId, [...datesBefore(from, ENERGY_BASELINE_DAYS), ...dates], false);
    res.json({ days: dayEnergies(summaries, dates) });
  } catch (err) {
    console.error('Error getting day energy:', err);
    res.status(500).json({ error: 'Failed to get day energy' });
  }
});

router.get('/:date', async (req: Request, res: Response) => {
  try {
    const date = String(req.params.date);
    if (!isValidDate(date)) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
    const userId = currentUserId();
    const window = datesBefore(date, BASELINE_DAYS);
    const [day, baseline, narratives, llm] = await Promise.all([
      gatherDaySummaries(userId, [date], true),
      gatherDaySummaries(userId, window, false),
      narrativesFor(userId, [date]),
      getLlmSettings(userId, 'day_summaries'),
    ]);
    const plugins = day[date] ?? {};
    res.json({
      date,
      plugins,
      comparisons: compareWithBaseline(plugins, baseline, BASELINE_DAYS),
      baseline_days: BASELINE_DAYS,
      narrative: narratives[date] ?? null,
      llm_configured: llm !== null,
    });
  } catch (err) {
    console.error('Error getting day summary:', err);
    res.status(500).json({ error: 'Failed to get day summary' });
  }
});

const NARRATIVE_SYSTEM_PROMPT = `You write a one-line caption for one day of someone's personal life log (places, moods, music, sleep, workouts, meals, notes, media).

Write ONE sentence of at most 30 words, in the second person ("you"), that captures what made the day distinctive. Be specific: name the places, songs, shows or activities that stand out. Warm, plain, never gushing. No hashtags, no emoji, no quotation marks, no preamble — reply with the sentence only.`;

/** Largest prompt (characters) the one-liner is built from; a day rarely comes close. */
const MAX_NARRATIVE_PROMPT_CHARS = 40_000;

router.post('/:date/narrative', async (req: Request, res: Response) => {
  try {
    const date = String(req.params.date);
    if (!isValidDate(date)) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });
    const userId = currentUserId();
    const llm = await getLlmSettings(userId, 'day_summaries');
    if (!llm) return res.status(400).json({ error: 'Set up the LLM in Data › LLM first.' });

    const llmPlugins = allPlugins()
      .map((plugin) => ({ plugin, hook: plugin.server.llm }))
      .filter((e): e is { plugin: (typeof e)['plugin']; hook: PluginLlmHook } => e.hook != null);
    const [rowsList, summaries] = await Promise.all([
      Promise.all(
        llmPlugins.map(({ plugin, hook }) =>
          hook.gather(userId, date, date).catch((err: unknown) => {
            console.error(`Plugin "${plugin.id}" llm.gather failed:`, err);
            return [] as PluginLlmRow[];
          }),
        ),
      ),
      gatherDaySummaries(userId, [date], true),
    ]);
    const { entries } = await buildChronologicalEntries(
      llmPlugins.map(({ hook }, i) => ({ label: hook.label, rows: rowsList[i], hook })),
    );
    const plugins = summaries[date] ?? {};
    const statLines = Object.entries(plugins).flatMap(([pluginId, s]) => [
      ...s.stats.map((stat) => `- ${pluginId}: ${stat.display}`),
      // Plugins without an llm hook (e.g. music) still contribute their highlights.
      ...(llmPlugins.some((e) => e.plugin.id === pluginId)
        ? []
        : (s.highlights ?? []).map((h) => `- ${pluginId}: ${h.title}${h.subtitle ? ` (${h.subtitle})` : ''}`)),
    ]);
    if (entries.length === 0 && statLines.length === 0) {
      return res.status(400).json({ error: 'Nothing was logged on this day.' });
    }
    const prompt = [
      `The day: ${date}`,
      '',
      'Totals:',
      ...statLines,
      '',
      'Entries in order:',
      ...entries.flatMap((e) => e.lines),
    ].join('\n').slice(0, MAX_NARRATIVE_PROMPT_CHARS);

    const raw = await callLlm(llm, NARRATIVE_SYSTEM_PROMPT, prompt, 400);
    const text = cleanNarrative(raw);
    if (!text) return res.status(502).json({ error: 'The LLM returned an empty summary.' });
    const saved = await query(
      `INSERT INTO day_narratives (user_id, local_date, text) VALUES ($1, $2::date, $3)
       ON CONFLICT (user_id, local_date) DO UPDATE SET text = EXCLUDED.text, generated_at = NOW()
       RETURNING text, generated_at`,
      [userId, date, text],
    );
    res.json(saved.rows[0]);
  } catch (err) {
    console.error('Error writing day narrative:', err);
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to write the summary' });
  }
});

/** Strip reasoning tags, quotes and extra lines a model may add around the sentence. */
export function cleanNarrative(raw: string): string {
  const withoutThinking = raw.replace(/<think>[\s\S]*?<\/think>/gi, '');
  const line = withoutThinking
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.length > 0) ?? '';
  return line.replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim().slice(0, 500);
}

export const daySummariesRouter = router;
