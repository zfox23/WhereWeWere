/**
 * My Future — the forecast prompt.
 *
 * The model sees the period's buckets, the upcoming calendar events under
 * short aliases (e1, e2...), the deterministic patterns, the user's note,
 * and condensed life data (recent history, and the same dates in past
 * years). It answers in one JSON object (see FORECAST_JSON_SPEC); parse.ts
 * validates it against what we actually know.
 */

import type { PlannedEvent } from 'wwp-shared';
import { HORIZON_LABEL, localDateTime, shortDate, weekdayName, type Period } from './periods';
import { eventDate, type Patterns } from './patterns';

export type Tone = 'coach' | 'fortune' | 'analytical' | 'blunt';
export const TONES: Tone[] = ['coach', 'fortune', 'analytical', 'blunt'];

export function isTone(value: unknown): value is Tone {
  return typeof value === 'string' && (TONES as string[]).includes(value);
}

export const TONE_STYLES: Record<Tone, string> = {
  coach:
    'Write as a warm, encouraging coach: kind, specific and practical. Celebrate what is going well, and frame concerns as small, doable adjustments.',
  fortune:
    'Write as a playful fortune-teller reading the cards: evocative, a little mystical and theatrical, but every "omen" must still rest on the data. Never claim real supernatural knowledge.',
  analytical:
    'Write as a calm analyst: precise, neutral and evidence-led. Prefer numbers, frequencies and comparisons to adjectives. Short sentences.',
  blunt:
    'Write as a blunt, caring friend: direct, plain-spoken and a little wry. Name patterns honestly, no sugar-coating, never cruel.',
};

export const MAX_NOTE_CHARS = 1000;

/** An upcoming event as the model sees it. */
export interface AliasedEvent {
  alias: string;
  event: PlannedEvent & { plugin: string };
  date: string;
  /** "HH:MM" local, null for all-day. */
  time: string | null;
}

export function aliasEvents(events: (PlannedEvent & { plugin: string })[], period: Period): AliasedEvent[] {
  return events.map((event, i) => ({
    alias: `e${i + 1}`,
    event,
    date: eventDate(event, period),
    time: event.all_day ? null : localDateTime(event.starts_at, period.timezone).time,
  }));
}

export const FORECAST_JSON_SPEC = `Reply with ONE JSON object and nothing else (no markdown, no code fences, no commentary), shaped exactly like this:
{
  "headline": "one sentence that sums up the period ahead",
  "agenda_notes": [ { "event": "e3", "note": "a short note on this planned event: what to expect, prepare or keep in mind" } ],
  "likely": [ { "date": "YYYY-MM-DD", "time": "HH:MM or null", "title": "a routine that will probably happen", "type": "check-in type, e.g. location", "keyword": "the venue/track/title it would be logged as", "reason": "why you expect it, citing the pattern" } ],
  "possibilities": [ { "title": "something that might happen", "detail": "one or two sentences", "likelihood": "likely | possible | wildcard" } ],
  "feelings": {
    "summary": "a short paragraph on how the user may feel across the period and why",
    "curve": [ { "key": "bucket key", "mood": 3.4, "energy": 0.55, "note": "optional few words" } ]
  },
  "mindful": [ { "title": "something to be mindful of", "detail": "one or two sentences of grounded, practical advice" } ]
}

Field rules:
- agenda_notes: only for events listed under UPCOMING EVENTS, referenced by their alias (e1, e2...). Annotate the ones worth a note, not necessarily all. Never invent events.
- likely: routines from ROUTINES (or clear repeats in the history) that aren't already on the calendar. Each needs a date inside the period, a "type" from the routine list, and a "keyword" copied from the routine's label. Keep it realistic; quality over quantity.
- feelings.curve: exactly one entry per bucket key listed under BUCKETS, in order. mood is 1–5 (1 awful, 3 meh, 5 great), energy is 0–1 (how busy/active the day is compared with the user's usual days; 0.5 is typical). Start from the usual values given for each bucket and move them only where the plans or patterns justify it.
- possibilities: 3–6 items. mindful: 3–5 items.`;

export function systemPrompt(tone: Tone, period: Period): string {
  return `You forecast a person's near future from their own life journal and calendar, for ${HORIZON_LABEL[period.horizon]}.

Style: ${TONE_STYLES[tone]}

Ground rules:
- Base every claim on the data provided: calendar events, routines, stats and history. Where you extrapolate, say what it rests on. Don't invent people, places or events.
- Address the user as "you".
- No diagnoses, no medical, legal or financial advice. Talk about wellbeing in everyday terms (rest, energy, mood, routines).
- Be honest about uncertainty; it's a forecast, not a promise.
- If the user left a note, take it into account.

${FORECAST_JSON_SPEC}`;
}

function eventLine(a: AliasedEvent, period: Period, attendance: Map<string, { attended: number; missed: number }>): string {
  const e = a.event;
  let when: string;
  if (e.all_day) {
    const last = e.end_date ? new Date(Date.parse(`${e.end_date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10) : a.date;
    when = last > a.date ? `${weekdayName(a.date)} ${a.date} → ${last} (all day)` : `${weekdayName(a.date)} ${a.date} (all day)`;
  } else {
    const end = localDateTime(e.ends_at, period.timezone);
    when = `${weekdayName(a.date)} ${a.date} ${a.time}–${end.time}`;
  }
  const parts = [a.alias, when, e.title || '(untitled)'];
  if (e.location) parts.push(`at ${e.location.slice(0, 120)}`);
  if (e.calendar) parts.push(`calendar: ${e.calendar}`);
  const kept = attendance.get(e.series_key);
  if (kept && kept.attended + kept.missed > 0) parts.push(`past instances: went ${kept.attended}, missed ${kept.missed}`);
  else if (e.recurring) parts.push('repeating');
  return parts.join(' | ');
}

function fmtMood(v: number | null): string {
  return v === null ? '—' : v.toFixed(1);
}
function fmtEnergy(v: number | null): string {
  return v === null ? '—' : v.toFixed(2);
}
function fmtSleep(v: number | null): string {
  return v === null ? '—' : `${Math.floor(v / 60)}h${String(Math.round(v % 60)).padStart(2, '0')}`;
}

export interface PromptInput {
  period: Period;
  today: string;
  note: string | null;
  events: AliasedEvent[];
  patterns: Patterns;
  baselines: Record<string, { mood: number | null; energy: number | null }>;
  history: string;
  prior: string;
}

/** The fixed part of the user message (everything but the life data). */
export function factsSection(input: Omit<PromptInput, 'history' | 'prior'>): string {
  const { period, patterns } = input;
  const lines: string[] = [];
  lines.push(`TODAY: ${weekdayName(input.today)} ${input.today} (timezone ${period.timezone})`);
  lines.push(`PERIOD: ${period.from} to ${period.to} (${HORIZON_LABEL[period.horizon]})`);
  lines.push('');
  if (input.note) {
    lines.push('NOTE FROM THE USER (take it into account):');
    lines.push(input.note);
    lines.push('');
  }

  lines.push(`BUCKETS (${period.bucketKind === 'day' ? 'one per day' : 'one per week'}) — key: label | planned events | usual mood / energy:`);
  const load = new Map(patterns.load.map((l) => [l.key, l]));
  for (const b of period.buckets) {
    const l = load.get(b.key);
    const base = input.baselines[b.key] ?? { mood: null, energy: null };
    const busy = l && l.busy_minutes > 0 ? `, ${Math.round(l.busy_minutes / 6) / 10}h scheduled` : '';
    lines.push(`${b.key}: ${b.label}${period.bucketKind === 'week' ? ` (${shortDate(b.from)}–${shortDate(b.to)})` : ''} | ${l?.events ?? 0} events${busy} | mood ${fmtMood(base.mood)} / energy ${fmtEnergy(base.energy)}`);
  }
  lines.push('');

  const attendance = new Map(patterns.attendance.map((a) => [a.series_key, a]));
  lines.push(`UPCOMING EVENTS (${input.events.length}) — alias | when | title | details:`);
  if (input.events.length === 0) lines.push('(nothing on the calendar)');
  for (const a of input.events) lines.push(eventLine(a, period, attendance));
  lines.push('');

  lines.push(`ROUTINES (last ${period.historyDays} days) — type | label | how regular | usual days | time of day | last seen:`);
  if (patterns.routines.length === 0) lines.push('(no clear routines)');
  for (const r of patterns.routines) {
    lines.push(
      `${r.type} | ${r.label} | ${r.count}× (in ${Math.round(r.weekly_share * 100)}% of weeks) | ${r.weekdays.join(', ') || 'any day'} | ${r.time_of_day} | ${r.last_seen}`,
    );
  }
  lines.push('');

  lines.push('USUAL DAYS BY WEEKDAY — weekday: mood (1–5) / energy (0–1) / sleep (days with data):');
  for (const w of patterns.weekdays) {
    lines.push(`${w.weekday}: ${fmtMood(w.mood)} / ${fmtEnergy(w.energy)} / ${fmtSleep(w.sleep_minutes)} (${w.days})`);
  }
  const o = patterns.overall;
  lines.push(`Overall: ${fmtMood(o.mood)} / ${fmtEnergy(o.energy)} / ${fmtSleep(o.sleep_minutes)} (${o.days} days)`);
  lines.push('');

  if (patterns.attendance.length > 0) {
    lines.push('HOW OFTEN PLANS WERE KEPT (past calendar events) — title: went / missed / unclear:');
    for (const a of patterns.attendance.slice(0, 20)) lines.push(`${a.title}: ${a.attended} / ${a.missed} / ${a.unknown}`);
    lines.push('');
  }
  return lines.join('\n');
}

export function userMessage(input: PromptInput): string {
  const { period } = input;
  return [
    factsSection(input),
    `RECENT HISTORY (${period.historyFrom} to ${period.historyTo}; each entry starts with its local time):`,
    input.history || '(nothing logged)',
    '',
    `THE SAME DATES IN PAST YEARS (${period.priorYears.map((p) => `${p.from}–${p.to}`).join(', ')}):`,
    input.prior || '(nothing logged)',
    '',
    'Now write the forecast as the JSON object described.',
  ].join('\n');
}

/** Output budget for the forecast call. */
export function forecastMaxTokens(period: Period): number {
  return period.horizon === 'week' ? 4000 : 6000;
}

export const REPAIR_SYSTEM_PROMPT = `You repair malformed JSON. You'll get text that was meant to be one JSON object. Reply with only that object as valid JSON: no markdown, no code fences, no commentary. Keep the content; fix only the syntax (quotes, commas, brackets). If the text was cut off, close the open strings, arrays and objects.`;
