/**
 * My Future — "How did it go?"
 *
 * Compares a forecast with what happened so far (or in all, once the period
 * is over): which planned events were kept, which likely routines turned up,
 * and predicted vs actual mood and energy. Adds a short reflection in the
 * forecast's tone when the LLM is set up. Never fed back into new forecasts.
 */

import { query } from '../../db';
import { textMatches } from '../textMatch';
import { callLlm, getLlmSettings } from '../llmClient';
import { addDays, bucketOf, datesBetween, isHorizon, localDateTime, periodFrom, todayIn } from './periods';
import { dayMetrics, listPlanned, plannedProviders, timelineLabel, timelineRows } from './patterns';
import { isTone, TONE_STYLES } from './prompt';
import type { AgendaLikelyItem, ForecastResult, SnapshotEvent } from './parse';

export type EventOutcome = 'attended' | 'missed' | 'unknown' | 'pending' | 'removed';

export interface Lookback {
  through: string;
  final: boolean;
  computed_at: string;
  events: {
    counts: Record<EventOutcome, number>;
    items: { event_id: string; title: string; date: string; outcome: EventOutcome }[];
  };
  likely: {
    hit: number;
    miss: number;
    items: { date: string; title: string; hit: boolean; matched: string | null }[];
  };
  curve: { key: string; mood: number | null; energy: number | null; days: number }[];
  accuracy: { mood_error: number | null; energy_error: number | null; buckets: number };
  reflection: string | null;
  reflection_error: string | null;
}

function round(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

function mean(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

export interface LookbackInputs {
  forecast: ForecastResult;
  events: SnapshotEvent[];
  through: string;
  /** Current state of the planned events (attendance), by id. */
  current: Map<string, { attendance: 'attended' | 'missed' | 'unknown' | null }>;
  /** Timeline rows over the period so far. */
  rows: any[];
  metrics: Record<string, { mood: number | null; energy: number | null }>;
  bucketOf: (date: string) => string | null;
}

/** The deterministic part of a look-back (pure, for tests). */
export function scoreLookback(input: LookbackInputs): Omit<Lookback, 'through' | 'final' | 'computed_at' | 'reflection' | 'reflection_error'> {
  const counts: Record<EventOutcome, number> = { attended: 0, missed: 0, unknown: 0, pending: 0, removed: 0 };
  const eventItems: Lookback['events']['items'] = [];
  for (const e of input.events) {
    if (e.date > input.through) continue;
    const now = input.current.get(e.id);
    const outcome: EventOutcome = !now ? 'removed' : now.attendance ?? 'pending';
    counts[outcome]++;
    eventItems.push({ event_id: e.id, title: e.title, date: e.date, outcome });
  }

  // Rows by local date, for matching likely items.
  const rowsByDate = new Map<string, { type: string; label: string }[]>();
  for (const row of input.rows) {
    const label = timelineLabel(row);
    if (!label) continue;
    const date: string = row.local_date;
    const list = rowsByDate.get(date) ?? [];
    list.push({ type: row.type, label });
    rowsByDate.set(date, list);
  }
  const likelyItems: Lookback['likely']['items'] = [];
  for (const bucket of input.forecast.agenda) {
    for (const item of bucket.items) {
      if (item.kind !== 'likely') continue;
      const l = item as AgendaLikelyItem;
      if (l.date > input.through) continue;
      // A routine counts if it happened that day, or the day either side (plans slide).
      const candidates = [addDays(l.date, -1), l.date, addDays(l.date, 1)].flatMap((d) => rowsByDate.get(d) ?? []);
      const hit = candidates.find(
        (r) => (!l.match || r.type === l.match.type) && (textMatches(l.match?.keyword ?? l.title, r.label) || textMatches(l.title, r.label)),
      );
      likelyItems.push({ date: l.date, title: l.title, hit: Boolean(hit), matched: hit?.label ?? null });
    }
  }

  // Actual curve per bucket.
  const perBucket = new Map<string, { mood: number[]; energy: number[]; days: number }>();
  for (const [date, m] of Object.entries(input.metrics)) {
    if (date > input.through) continue;
    const key = input.bucketOf(date);
    if (!key) continue;
    const b = perBucket.get(key) ?? { mood: [], energy: [], days: 0 };
    b.days++;
    if (m.mood !== null) b.mood.push(m.mood);
    if (m.energy !== null) b.energy.push(m.energy);
    perBucket.set(key, b);
  }
  const curve: Lookback['curve'] = [];
  const moodErr: number[] = [];
  const energyErr: number[] = [];
  for (const point of input.forecast.feelings.curve) {
    const b = perBucket.get(point.key);
    if (!b) continue;
    const mood = mean(b.mood);
    const energy = mean(b.energy);
    curve.push({ key: point.key, mood: mood === null ? null : round(mood, 2), energy: energy === null ? null : round(energy, 2), days: b.days });
    if (mood !== null && point.mood !== null) moodErr.push(Math.abs(mood - point.mood));
    if (energy !== null && point.energy !== null) energyErr.push(Math.abs(energy - point.energy));
  }
  const me = mean(moodErr);
  const ee = mean(energyErr);
  return {
    events: { counts, items: eventItems },
    likely: { hit: likelyItems.filter((x) => x.hit).length, miss: likelyItems.filter((x) => !x.hit).length, items: likelyItems },
    curve,
    accuracy: { mood_error: me === null ? null : round(me, 2), energy_error: ee === null ? null : round(ee, 2), buckets: curve.length },
  };
}

function reflectionPrompt(tone: string, final: boolean): string {
  const style = isTone(tone) ? TONE_STYLES[tone] : TONE_STYLES.coach;
  return `You look back at a forecast you made of a person's ${final ? 'past period' : 'period, which is still under way'}, and compare it with what actually happened.

Style: ${style}

Write two short paragraphs, addressed to the user as "you": what the forecast got right and wrong (be specific: name events, routines, and how mood and energy compared), and what that says about how the period ${final ? 'went' : 'is going'}. Base everything on the data given; don't invent. No medical advice. Plain text only: no headings, lists or markdown.`;
}

function reflectionInput(forecast: ForecastResult, score: ReturnType<typeof scoreLookback>, through: string, final: boolean): string {
  const lines: string[] = [];
  lines.push(`Compared through ${through}${final ? ' (the period is over)' : ' (so far)'}.`);
  lines.push(`Forecast headline: ${forecast.headline}`);
  if (forecast.feelings.summary) lines.push(`Predicted feelings: ${forecast.feelings.summary}`);
  lines.push('');
  lines.push('Planned events — outcome:');
  for (const e of score.events.items.slice(0, 60)) lines.push(`- ${e.date} ${e.title}: ${e.outcome}`);
  if (score.events.items.length === 0) lines.push('(none yet)');
  lines.push('');
  lines.push('Likely routines predicted — did they happen:');
  for (const l of score.likely.items.slice(0, 60)) lines.push(`- ${l.date} ${l.title}: ${l.hit ? `yes (${l.matched})` : 'no'}`);
  if (score.likely.items.length === 0) lines.push('(none)');
  lines.push('');
  lines.push('Mood (1–5) and energy (0–1), predicted → actual:');
  const actual = new Map(score.curve.map((c) => [c.key, c]));
  for (const p of forecast.feelings.curve) {
    const a = actual.get(p.key);
    if (!a) continue;
    lines.push(`- ${p.label}: mood ${p.mood ?? '—'} → ${a.mood ?? '—'}, energy ${p.energy ?? '—'} → ${a.energy ?? '—'}`);
  }
  if (forecast.mindful.length) {
    lines.push('');
    lines.push(`Things the forecast said to be mindful of: ${forecast.mindful.map((m) => m.title).join('; ')}`);
  }
  return lines.join('\n');
}

export async function computeLookback(id: string): Promise<void> {
  try {
    const { rows } = await query(
      `SELECT id, user_id, horizon, tone, period_from::text AS period_from, timezone, result, inputs
       FROM future_forecasts WHERE id = $1 AND lookback_status = 'generating' AND status = 'done'`,
      [id],
    );
    const row = rows[0];
    if (!row) return;
    if (!isHorizon(row.horizon)) throw new Error('Unknown horizon.');
    const userId: string = row.user_id;
    const forecast = row.result as ForecastResult;
    const events = ((row.inputs?.events ?? []) as SnapshotEvent[]);
    const period = periodFrom(row.horizon, row.timezone, row.period_from);
    const today = todayIn(period.timezone);
    if (today < period.from) throw new Error('The forecast period has not started yet.');
    const through = today < period.to ? today : period.to;
    const final = today > period.to;
    const untilIso = final ? period.toIso : new Date(Math.min(Date.now(), Date.parse(period.toIso))).toISOString();

    for (const { id: pluginId, hook } of plannedProviders()) {
      try {
        await hook.refreshAttendance?.(userId, period.fromIso, untilIso);
      } catch (err) {
        console.error(`Plugin "${pluginId}" planned.refreshAttendance failed:`, err);
      }
    }
    const planned = await listPlanned(userId, period.fromIso, period.toIso, { forecast: false });
    const current = new Map(planned.map((e) => [e.id, { attendance: e.attendance }]));

    const timeline = (await timelineRows(userId, addDays(period.from, -1), addDays(through, 1))).map((r) => ({
      ...r,
      local_date: localDateOf(r, period.timezone),
    }));
    const metrics = await dayMetrics(userId, datesBetween(period.from, through));
    const score = scoreLookback({
      forecast,
      events,
      through,
      current,
      rows: timeline,
      metrics,
      bucketOf: (date) => bucketOf(period, date)?.key ?? null,
    });

    let reflection: string | null = null;
    let reflectionError: string | null = null;
    const llm = await getLlmSettings(userId, 'future');
    if (llm) {
      try {
        const text = await callLlm(llm, reflectionPrompt(row.tone, final), reflectionInput(forecast, score, through, final), 1200);
        reflection = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim().slice(0, 4000) || null;
      } catch (err) {
        reflectionError = err instanceof Error ? err.message.slice(0, 500) : 'The reflection failed.';
      }
    }

    const lookback: Lookback = {
      through,
      final,
      computed_at: new Date().toISOString(),
      ...score,
      reflection,
      reflection_error: reflectionError,
    };
    await query(
      `UPDATE future_forecasts SET lookback = $2::jsonb, lookback_status = 'done', lookback_error = NULL, lookback_at = NOW()
       WHERE id = $1 AND lookback_status = 'generating'`,
      [id, JSON.stringify(lookback)],
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Look-back for forecast ${id} failed:`, message);
    await query(
      `UPDATE future_forecasts SET lookback_status = 'failed', lookback_error = $2 WHERE id = $1 AND lookback_status = 'generating'`,
      [id, message.slice(0, 1000)],
    ).catch(() => undefined);
  }
}

function localDateOf(row: any, fallbackZone: string): string {
  // The row's own zone decides its day, like everywhere else on the timeline.
  return localDateTime(row.checked_in_at, row.timezone || fallbackZone).date;
}
