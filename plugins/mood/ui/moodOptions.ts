/**
 * The user's moods on the client: one shared, lazily loaded list every mood
 * view reads (picker, cards, filters, stats, the 3D timeline's static icon
 * markup), refreshed after each change in Settings.
 *
 * A check-in names its mood by `mood_option_id`; null means its level's
 * default mood. Until the list loads (or when it can't), the built-in
 * defaults stand in, so nothing renders blank.
 */

import { useEffect, useSyncExternalStore } from 'react';
import { apiFetch, request } from '../../../client/src/api/client';

export interface MoodOption {
  id: string;
  name: string;
  /** 1 (awful) .. 5 (excellent): drives colours, stats and averages. */
  level: number;
  /** Set (= level) for the five defaults, null for custom moods. */
  default_level: number | null;
  icon_emoji: string | null;
  icon_lucide: string | null;
  icon_nature: string | null;
  display_order: number;
  hidden: boolean;
  checkin_count?: number;
}

export const BUILTIN_NAMES = ['', 'Awful', 'Bad', 'Meh', 'Good', 'Excellent'];

/** The five defaults as they are before any change (and before loading). */
export const BUILTIN_OPTIONS: MoodOption[] = [1, 2, 3, 4, 5].map((level) => ({
  id: `builtin-${level}`,
  name: BUILTIN_NAMES[level],
  level,
  default_level: level,
  icon_emoji: null,
  icon_lucide: null,
  icon_nature: null,
  display_order: level - 1,
  hidden: false,
}));

const BASE = '/mood-checkins/moods/options';

let cache: MoodOption[] | null = null;
let inflight: Promise<MoodOption[]> | null = null;
const listeners = new Set<() => void>();

function publish(next: MoodOption[]) {
  cache = next;
  listeners.forEach((l) => l());
}

/** The loaded list, or null before the first load. */
export function getMoodOptions(): MoodOption[] | null {
  return cache;
}

/** Load (once, or again with `force`) and share the user's moods. */
export function loadMoodOptions(force = false): Promise<MoodOption[]> {
  if (cache && !force) return Promise.resolve(cache);
  if (inflight && !force) return inflight;
  const p = request<MoodOption[]>(BASE)
    .then((list) => {
      publish(list);
      return list;
    })
    .finally(() => {
      if (inflight === p) inflight = null;
    });
  inflight = p;
  return p;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const snapshot = () => cache ?? BUILTIN_OPTIONS;
const serverSnapshot = () => cache ?? BUILTIN_OPTIONS;

/** The user's moods in order (built-in defaults until loaded). */
export function useMoodOptions(): MoodOption[] {
  const options = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  useEffect(() => {
    if (!cache) loadMoodOptions().catch(() => {});
  }, []);
  return options;
}

/** The mood a check-in shows: its custom mood, else its level's default. */
export function optionFor(options: MoodOption[], level: number, optionId?: string | null): MoodOption {
  if (optionId) {
    const own = options.find((o) => o.id === optionId);
    if (own) return own;
  }
  return (
    options.find((o) => o.default_level === level)
    ?? BUILTIN_OPTIONS.find((o) => o.level === level)
    ?? BUILTIN_OPTIONS[2]
  );
}

/** The name a level goes by (its default mood's, maybe renamed). */
export function levelName(options: MoodOption[], level: number): string {
  return options.find((o) => o.default_level === level)?.name ?? BUILTIN_NAMES[level] ?? String(level);
}

/** Moods offered in the picker: visible ones, plus `keepId` even if hidden. */
export function pickerOptions(options: MoodOption[], keepId?: string | null): MoodOption[] {
  return options.filter((o) => !o.hidden || o.id === keepId);
}

/** A check-in's stored option id for a chosen mood (null for a default). */
export function storedOptionId(option: MoodOption): string | null {
  return option.default_level == null ? option.id : null;
}

async function send<T>(path: string, method: string, body?: unknown): Promise<T> {
  const res = await apiFetch(`/api/v1${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed: ${res.status}`) as Error & { status?: number; data?: any };
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data as T;
}

export type MoodOptionInput = Partial<Pick<MoodOption, 'name' | 'level' | 'icon_emoji' | 'icon_lucide' | 'icon_nature' | 'hidden'>>;

/** Mutations; each refreshes the shared list. */
export const moodOptionsApi = {
  create: async (input: MoodOptionInput & { name: string; level: number }) => {
    const created = await send<MoodOption>(BASE, 'POST', input);
    await loadMoodOptions(true);
    return created;
  },
  update: async (id: string, input: MoodOptionInput) => {
    const updated = await send<MoodOption>(`${BASE}/${id}`, 'PUT', input);
    await loadMoodOptions(true);
    return updated;
  },
  reorder: async (ids: string[]) => {
    // Show the new order at once; the server's answer settles it.
    if (cache) {
      const byId = new Map(cache.map((o) => [o.id, o]));
      publish(ids.map((id, i) => ({ ...byId.get(id)!, display_order: i })).filter((o) => o.id));
    }
    await send<MoodOption[]>(`${BASE}/reorder`, 'PUT', { ids });
    return loadMoodOptions(true);
  },
  /** Delete a custom mood; `moveTo` takes its check-ins (required if it has any). */
  remove: async (id: string, moveTo?: string) => {
    const qs = moveTo ? `?move_to=${encodeURIComponent(moveTo)}` : '';
    const out = await send<{ id: string; moved: number }>(`${BASE}/${id}${qs}`, 'DELETE');
    await loadMoodOptions(true);
    return out;
  },
};
