/**
 * My Future — generating a forecast in the background.
 *
 * Phases: gathering (events, patterns, life data) -> condensing (fit the
 * life data into the context window) -> writing (the forecast call) ->
 * checking (parse, one repair call if needed, validate). The row ends as
 * done or failed; a restart fails rows left generating.
 */

import { query } from '../../db';
import { timelinePlugins } from '../../plugins/registry';
import { gatherLifeData } from '../lifeData';
import { callLlm, condenseLifeData, finalCharBudget, getLlmSettings, type LlmSettings } from '../llmClient';
import type { LifeEntry } from '../llmCompaction';
import { addDays, isHorizon, localDateTime, periodFrom, todayIn, type Period } from './periods';
import { bucketBaseline, computePatterns, listPlanned } from './patterns';
import { aliasEvents, factsSection, forecastMaxTokens, isTone, REPAIR_SYSTEM_PROMPT, systemPrompt, userMessage, type AliasedEvent } from './prompt';
import { extractJson, looksUsable, validateForecast, type SnapshotEvent } from './parse';

/** The forecast's share of the life-data budget that goes to recent history (the rest: past years). */
const HISTORY_SHARE = 0.75;
/** Upcoming events shown to the model at most (a busy quarter can have hundreds). */
const MAX_EVENTS = 400;

async function setPhase(id: string, phase: string): Promise<void> {
  await query(`UPDATE future_forecasts SET phase = $2 WHERE id = $1 AND status = 'generating'`, [id, phase]);
}

function snapshot(a: AliasedEvent, period: Period): SnapshotEvent {
  const e = a.event;
  let lastDate: string | null = null;
  if (e.all_day && e.end_date) {
    const last = addDays(e.end_date, -1);
    if (last > a.date) lastDate = last;
  }
  return {
    id: e.id,
    plugin: e.plugin,
    alias: a.alias,
    title: e.title || '(untitled)',
    date: a.date,
    time: a.time,
    end_time: e.all_day ? null : localDateTime(e.ends_at, period.timezone).time,
    all_day: e.all_day,
    last_date: lastDate,
    location: e.location,
    calendar: e.calendar,
    series_key: e.series_key,
    recurring: e.recurring,
  };
}

/** Life data for a span, condensed to `budget` characters. */
async function condensed(llm: LlmSettings, entries: LifeEntry[], budget: number) {
  if (entries.length === 0) return { text: '', mode: 'single' as const, chunks: 0, digest_levels: 0 };
  return condenseLifeData(llm, entries, Math.max(2000, budget));
}

/** Run the model and get a JSON object out of it, with one repair attempt. */
export async function askForJson(llm: LlmSettings, system: string, user: string, maxTokens: number): Promise<unknown> {
  const reply = await callLlm(llm, system, user, maxTokens);
  const parsed = extractJson(reply);
  if (parsed && looksUsable(parsed)) return parsed;
  const repaired = extractJson(await callLlm(llm, REPAIR_SYSTEM_PROMPT, reply.slice(0, 60_000), maxTokens));
  if (repaired && looksUsable(repaired)) return repaired;
  throw new Error('The model did not reply with a forecast in the expected format. Try again, or try another model.');
}

export async function generateForecast(id: string): Promise<void> {
  try {
    const { rows } = await query(
      `SELECT id, user_id, horizon, tone, note, period_from::text AS period_from, timezone
       FROM future_forecasts WHERE id = $1 AND status = 'generating'`,
      [id],
    );
    const row = rows[0];
    if (!row) return;
    if (!isHorizon(row.horizon) || !isTone(row.tone)) throw new Error('Unknown horizon or tone.');
    const userId: string = row.user_id;
    const llm = await getLlmSettings(userId);
    if (!llm) throw new Error('Set up the LLM integration in Settings › Integrations first.');

    const period = periodFrom(row.horizon, row.timezone, row.period_from);
    const today = todayIn(period.timezone);

    // --- gathering ---------------------------------------------------------
    await setPhase(id, 'gathering');
    const historyFromIso = new Date(Date.parse(period.fromIso) - period.historyDays * 86_400_000).toISOString();
    const [upcomingAll, pastPlanned] = await Promise.all([
      listPlanned(userId, period.fromIso, period.toIso, { forecast: true }),
      listPlanned(userId, historyFromIso, period.fromIso, { forecast: true }),
    ]);
    const upcoming = upcomingAll.slice(0, MAX_EVENTS);
    const aliased = aliasEvents(upcoming, period);
    const patterns = await computePatterns(userId, period, upcoming, pastPlanned);
    const baselines = Object.fromEntries(period.buckets.map((b) => [b.key, bucketBaseline(patterns, period, b.key)]));

    const history = await gatherLifeData(userId, period.historyFrom, period.historyTo, { stamp: true });
    const priorEntries: LifeEntry[] = [];
    for (const p of period.priorYears) {
      const data = await gatherLifeData(userId, p.from, p.to, { stamp: true });
      priorEntries.push(...data.entries);
    }

    // --- condensing --------------------------------------------------------
    await setPhase(id, 'condensing');
    const note = row.note ? String(row.note) : null;
    const facts = factsSection({ period, today, note, events: aliased, patterns, baselines });
    const system = systemPrompt(row.tone, period);
    const budget = Math.max(4000, finalCharBudget(llm, 0) - facts.length - system.length - 1500);
    const priorBudget = priorEntries.length ? Math.floor(budget * (1 - HISTORY_SHARE)) : 0;
    const historyText = await condensed(llm, history.entries, budget - priorBudget);
    const priorText = priorEntries.length ? await condensed(llm, priorEntries, priorBudget) : null;

    // --- writing -----------------------------------------------------------
    await setPhase(id, 'writing');
    const user = userMessage({
      period,
      today,
      note,
      events: aliased,
      patterns,
      baselines,
      history: historyText.text,
      prior: priorText?.text ?? '',
    });
    const raw = await askForJson(llm, system, user, forecastMaxTokens(period));

    // --- checking ----------------------------------------------------------
    await setPhase(id, 'checking');
    const events = aliased.map((a) => snapshot(a, period));
    const result = validateForecast(raw, {
      period,
      events,
      baselines,
      types: new Set(timelinePlugins().map((p) => p.id)),
    });
    const inputs = {
      events,
      events_total: upcomingAll.length,
      patterns,
      baselines,
      buckets: period.buckets,
      bucket_kind: period.bucketKind,
      history: { from: period.historyFrom, to: period.historyTo, entries: history.entries.length, mode: historyText.mode, chunks: historyText.chunks },
      prior: { ranges: period.priorYears, entries: priorEntries.length, mode: priorText?.mode ?? null },
    };
    await query(
      `UPDATE future_forecasts
       SET status = 'done', phase = NULL, error = NULL, result = $2::jsonb, inputs = $3::jsonb,
           model = $4, completed_at = NOW()
       WHERE id = $1 AND status = 'generating'`,
      [id, JSON.stringify(result), JSON.stringify(inputs), llm.model],
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Forecast ${id} failed:`, message);
    await query(
      `UPDATE future_forecasts SET status = 'failed', phase = NULL, error = $2, completed_at = NOW()
       WHERE id = $1 AND status = 'generating'`,
      [id, message.slice(0, 1000)],
    ).catch(() => undefined);
  }
}

/** Forecasts and look-backs a restart interrupted can never finish. */
export async function cleanupStaleForecasts(): Promise<void> {
  await query(
    `UPDATE future_forecasts SET status = 'failed', phase = NULL, error = 'Interrupted by a server restart.', completed_at = NOW()
     WHERE status = 'generating'`,
  );
  await query(
    `UPDATE future_forecasts SET lookback_status = 'failed', lookback_error = 'Interrupted by a server restart.'
     WHERE lookback_status = 'generating'`,
  );
}
