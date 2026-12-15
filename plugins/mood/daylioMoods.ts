/**
 * Matching Daylio mood names to the user's moods on import.
 *
 * A Daylio entry names its mood (CSV: always; .daylio: for custom moods). A
 * name matches, case-insensitively, the user's mood of that name first, then
 * Daylio's own default names (rad, good, meh, bad, awful → that level's
 * default mood). Names matching neither are "unknown": the import stops and
 * asks the user to map each one to an existing mood or to a new mood at a
 * level they choose (`mood_mapping`), then runs again with that mapping.
 */

import { daylioMoodFromName, type DaylioImportEntry } from './daylioCsv';
import { storedOptionId, type MoodOption } from './moodOptions';

export interface UnknownMood {
  name: string;
  /** Entries using it. */
  count: number;
  /** Level Daylio files it under (.daylio custom moods), else null. */
  suggested_level: number | null;
}

/** For one unknown name: map to an existing mood, or create one at a level. */
export type MoodMappingChoice = { option_id: string } | { level: number };

const key = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * The `mood_mapping` form field: JSON `{ "<name>": { "option_id": "…" } |
 * { "level": 1-5 } }`. Returns the mapping keyed by lowercased name, or an
 * error string.
 */
export function parseMoodMapping(raw: unknown): Map<string, MoodMappingChoice> | string {
  const out = new Map<string, MoodMappingChoice>();
  if (raw === undefined || raw === null || raw === '') return out;
  let value: unknown;
  try {
    value = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return 'mood_mapping is not valid JSON';
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'mood_mapping must be an object';
  for (const [name, choice] of Object.entries(value as Record<string, unknown>)) {
    if (!name.trim() || !choice || typeof choice !== 'object') return `Invalid mapping for "${name}"`;
    const c = choice as Record<string, unknown>;
    if (typeof c.option_id === 'string' && c.option_id) {
      out.set(key(name), { option_id: c.option_id });
    } else if (Number.isInteger(c.level) && (c.level as number) >= 1 && (c.level as number) <= 5) {
      out.set(key(name), { level: c.level as number });
    } else {
      return `Invalid mapping for "${name}"`;
    }
  }
  return out;
}

/** The user's mood for `name`, or the default named by Daylio, else null. */
function knownMood(name: string, byName: Map<string, MoodOption>, defaults: Map<number, MoodOption>): MoodOption | null {
  const own = byName.get(key(name));
  if (own) return own;
  const level = daylioMoodFromName(name);
  return level === null ? null : defaults.get(level) ?? null;
}

function indexOptions(options: MoodOption[]) {
  return {
    byName: new Map(options.map((o) => [key(o.name), o])),
    defaults: new Map(options.filter((o) => o.default_level != null).map((o) => [o.level, o])),
  };
}

/** Names in `entries` that match none of `options` (nor Daylio's defaults). */
export function unknownMoods(entries: DaylioImportEntry[], options: MoodOption[]): UnknownMood[] {
  const { byName, defaults } = indexOptions(options);
  const unknown = new Map<string, UnknownMood>();
  for (const entry of entries) {
    if (!entry.moodName || knownMood(entry.moodName, byName, defaults)) continue;
    const k = key(entry.moodName);
    const found = unknown.get(k);
    if (found) {
      found.count++;
      found.suggested_level ??= entry.mood;
    } else {
      unknown.set(k, { name: entry.moodName.trim(), count: 1, suggested_level: entry.mood });
    }
  }
  return [...unknown.values()];
}

/**
 * The level and stored option id for each entry, once every name resolves
 * (after unknown names were mapped and new moods created into `options`).
 * `mapped` names an existing option for names mapped to one.
 */
export function resolveEntryMoods(
  entries: DaylioImportEntry[],
  options: MoodOption[],
  mapped: Map<string, MoodOption>,
): ({ level: number; optionId: string | null } | null)[] {
  const { byName, defaults } = indexOptions(options);
  return entries.map((entry) => {
    if (!entry.moodName) {
      return entry.mood !== null && entry.mood >= 1 && entry.mood <= 5 ? { level: entry.mood, optionId: null } : null;
    }
    const option = knownMood(entry.moodName, byName, defaults) ?? mapped.get(key(entry.moodName));
    return option ? { level: option.level, optionId: storedOptionId(option) } : null;
  });
}

export { key as moodNameKey };
