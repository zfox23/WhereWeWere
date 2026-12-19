/**
 * My Future — turning the model's reply into a forecast we can trust.
 *
 * The agenda is always built from the calendar snapshot, so the model can
 * annotate real events but never invent one. Everything else is clamped,
 * capped and checked against the period.
 */

import { bucketOf, type Period } from './periods';

/** An upcoming event as stored in the forecast's inputs (the snapshot). */
export interface SnapshotEvent {
  id: string;
  plugin: string;
  alias: string;
  title: string;
  date: string;
  time: string | null;
  end_time: string | null;
  all_day: boolean;
  /** Last covered date for multi-day all-day events. */
  last_date: string | null;
  location: string | null;
  calendar: string | null;
  series_key: string;
  recurring: boolean;
}

export interface AgendaEventItem {
  kind: 'event';
  event_id: string;
  plugin: string;
  date: string;
  time: string | null;
  end_time: string | null;
  all_day: boolean;
  last_date: string | null;
  title: string;
  location: string | null;
  calendar: string | null;
  note: string | null;
  /** Quarter forecasts fold a repeating event's instances in one week into one item. */
  count?: number;
  dates?: string[];
  event_ids?: string[];
}

export interface AgendaLikelyItem {
  kind: 'likely';
  date: string;
  time: string | null;
  title: string;
  reason: string;
  match: { type: string; keyword: string } | null;
}

export type AgendaItem = AgendaEventItem | AgendaLikelyItem;

export interface ForecastResult {
  headline: string;
  agenda: { key: string; label: string; items: AgendaItem[] }[];
  possibilities: { title: string; detail: string; likelihood: 'likely' | 'possible' | 'wildcard' }[];
  feelings: {
    summary: string;
    curve: { key: string; label: string; mood: number | null; energy: number | null; note: string | null; estimated: boolean }[];
  };
  mindful: { title: string; detail: string }[];
}

/** Strip reasoning blocks and code fences, and return the first balanced JSON object. */
export function extractJson(text: string): unknown | null {
  const cleaned = text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^[\s\S]*?<\/think>/i, '')
    .replace(/```(?:json)?/gi, '');
  for (let start = cleaned.indexOf('{'); start !== -1; start = cleaned.indexOf('{', start + 1)) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < cleaned.length; i++) {
      const c = cleaned[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (c === '\\') escaped = true;
        else if (c === '"') inString = false;
        continue;
      }
      if (c === '"') inString = true;
      else if (c === '{') depth++;
      else if (c === '}') {
        depth--;
        if (depth === 0) {
          try {
            const parsed = JSON.parse(cleaned.slice(start, i + 1));
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
          } catch {
            /* try the next opening brace */
          }
          break;
        }
      }
    }
  }
  return null;
}

function str(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  const s = value.replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

/** Like str() but keeps paragraph breaks. */
function prose(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  const s = value.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

function arr(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v)) : [];
}

function num(value: unknown): number | null {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function round(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function timeOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const t = value.trim().padStart(5, '0');
  return TIME.test(t) ? t : null;
}

const sortKey = (item: AgendaItem) => `${item.date} ${item.kind === 'event' && item.all_day ? '00:00' : item.time ?? '99:99'}`;

export interface ValidateContext {
  period: Period;
  events: SnapshotEvent[];
  baselines: Record<string, { mood: number | null; energy: number | null }>;
  /** Check-in types a likely item may name (timeline plugins). */
  types: Set<string>;
}

export function validateForecast(raw: unknown, ctx: ValidateContext): ForecastResult {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const { period } = ctx;

  const byAlias = new Map(ctx.events.map((e) => [e.alias.toLowerCase(), e]));
  const notes = new Map<string, string>();
  for (const n of arr(obj.agenda_notes)) {
    const alias = str(n.event, 10).toLowerCase();
    const event = byAlias.get(alias);
    const note = str(n.note, 400);
    if (event && note && !notes.has(event.id)) notes.set(event.id, note);
  }

  const likely: AgendaLikelyItem[] = [];
  for (const l of arr(obj.likely)) {
    const date = str(l.date, 10);
    const title = str(l.title, 120);
    if (!DATE.test(date) || !bucketOf(period, date) || !title) continue;
    const type = str(l.type, 40).toLowerCase();
    const keyword = str(l.keyword, 120);
    likely.push({
      kind: 'likely',
      date,
      time: timeOrNull(l.time),
      title,
      reason: str(l.reason, 300),
      match: ctx.types.has(type) ? { type, keyword: keyword || title } : null,
    });
    if (likely.length >= (period.horizon === 'week' ? 20 : 60)) break;
  }

  const agenda = period.buckets.map((b) => ({ key: b.key, label: b.label, items: [] as AgendaItem[] }));
  const bucketIndex = new Map(period.buckets.map((b, i) => [b.key, i]));
  for (const e of ctx.events) {
    const bucket = bucketOf(period, e.date);
    if (!bucket) continue;
    const items = agenda[bucketIndex.get(bucket.key)!].items;
    const item: AgendaEventItem = {
      kind: 'event',
      event_id: e.id,
      plugin: e.plugin,
      date: e.date,
      time: e.time,
      end_time: e.end_time,
      all_day: e.all_day,
      last_date: e.last_date,
      title: e.title,
      location: e.location,
      calendar: e.calendar,
      note: notes.get(e.id) ?? null,
    };
    if (period.bucketKind === 'week' && e.recurring) {
      const same = items.find((x): x is AgendaEventItem => x.kind === 'event' && x.event_ids !== undefined && seriesOf(ctx.events, x) === e.series_key);
      if (same) {
        same.count = (same.count ?? 1) + 1;
        same.dates!.push(e.date);
        same.event_ids!.push(e.id);
        if (!same.note && item.note) same.note = item.note;
        continue;
      }
      item.count = 1;
      item.dates = [e.date];
      item.event_ids = [e.id];
    }
    items.push(item);
  }
  for (const l of likely) {
    const bucket = bucketOf(period, l.date)!;
    agenda[bucketIndex.get(bucket.key)!].items.push(l);
  }
  for (const b of agenda) b.items.sort((x, y) => sortKey(x).localeCompare(sortKey(y)));

  const possibilities = arr(obj.possibilities)
    .map((p) => {
      const likelihood = str(p.likelihood, 20).toLowerCase();
      return {
        title: str(p.title, 120),
        detail: str(p.detail, 500),
        likelihood: (likelihood === 'likely' || likelihood === 'wildcard' ? likelihood : 'possible') as 'likely' | 'possible' | 'wildcard',
      };
    })
    .filter((p) => p.title)
    .slice(0, 8);

  const mindful = arr(obj.mindful)
    .map((m) => ({ title: str(m.title, 120), detail: str(m.detail, 500) }))
    .filter((m) => m.title)
    .slice(0, 6);

  const feelingsRaw = (obj.feelings && typeof obj.feelings === 'object' ? obj.feelings : {}) as Record<string, unknown>;
  const given = new Map<string, Record<string, unknown>>();
  for (const c of arr(feelingsRaw.curve)) {
    const key = str(c.key, 10);
    if (bucketIndex.has(key) && !given.has(key)) given.set(key, c);
  }
  const curve = period.buckets.map((b) => {
    const c = given.get(b.key);
    const base = ctx.baselines[b.key] ?? { mood: null, energy: null };
    const mood = num(c?.mood);
    const energy = num(c?.energy);
    return {
      key: b.key,
      label: b.label,
      mood: mood !== null ? round(clamp(mood, 1, 5), 2) : base.mood,
      energy: energy !== null ? round(clamp(energy, 0, 1), 2) : base.energy,
      note: c ? str(c.note, 120) || null : null,
      estimated: !c || mood === null || energy === null,
    };
  });

  return {
    headline: str(obj.headline, 240),
    agenda,
    possibilities,
    feelings: { summary: prose(feelingsRaw.summary, 2000), curve },
    mindful,
  };
}

function seriesOf(events: SnapshotEvent[], item: AgendaEventItem): string | undefined {
  return events.find((e) => e.id === item.event_id)?.series_key;
}

/** True when the reply carries enough to show: a headline or any section. */
export function looksUsable(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false;
  const o = raw as Record<string, unknown>;
  return typeof o.headline === 'string' || Array.isArray(o.possibilities) || Boolean(o.feelings);
}
