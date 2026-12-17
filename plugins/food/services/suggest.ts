// ============================================================================
// Meal suggestions: prompt building and response validation for the LLM call
// behind Profile > Food > Suggestions. Pure functions (no DB, no network) so
// they can be unit-tested; the route in ../server.ts gathers the inputs.
//
// The result is a list of ideas per meal type (not a day-by-day plan): N picks
// from the Mealie library, plus, in Balanced and Switch it up, a few
// brand-new LLM-invented dishes ("bonus") that are not in Mealie at all.
// ============================================================================

import { MEAL_TYPES, MEAL_TYPE_LABELS, isMealType, type MealType } from '../manifest';
import type { MealieRecipe } from './mealie';

export const VARIETY_LEVELS = ['comfort', 'balanced', 'adventurous'] as const;
export type Variety = (typeof VARIETY_LEVELS)[number];

export function isVariety(value: unknown): value is Variety {
  return typeof value === 'string' && (VARIETY_LEVELS as readonly string[]).includes(value);
}

/** Most library picks asked for per meal type. */
export const MAX_SUGGESTION_COUNT = 14;
export const HISTORY_DAYS = 90;

/** Brand-new (not in Mealie) dishes per meal type for a variety level. */
export function bonusPerMeal(variety: Variety): number {
  return variety === 'comfort' ? 0 : 2;
}

/** One past meal, already converted to its local date. */
export interface HistoryMeal {
  date: string;
  meal_type: MealType;
  recipe_name: string;
  mealie_recipe_id: string | null;
  rating: number | null;
  /** True when linked to a location check-in (eaten out). */
  eaten_out: boolean;
  notes: string | null;
}

/** A library recipe plus what WhereWeWere knows about it (all-time). */
export interface LibraryRecipe extends MealieRecipe {
  last_made: string | null;
  times_made: number;
  avg_rating: number | null;
}

export interface Suggestion {
  meal_type: MealType;
  /**
   * 'recipe' = from the Mealie library; 'idea' = a new dish standing in for a
   * library pick because the library is empty; 'bonus' = a brand-new dish
   * asked for on top of the library picks.
   */
  kind: 'recipe' | 'idea' | 'bonus';
  recipe_id: string | null;
  recipe_slug: string | null;
  title: string;
  reason: string;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function weekdayOf(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** The requested meal types in canonical (breakfast..snack) order. */
export function orderMealTypes(mealTypes: MealType[]): MealType[] {
  return MEAL_TYPES.filter((t) => mealTypes.includes(t));
}

export const VARIETY_GUIDANCE: Record<Variety, string> = {
  comfort:
    'Comfort rotation: lean on the household favorites they have made recently and rated well. Recently made recipes are fine and expected.',
  balanced:
    'Balanced: mix reliable favorites with good recipes they have not made in a while. Avoid anything eaten in the last 7 days.',
  adventurous:
    'Switch it up: something different. Avoid anything eaten in the last 3 weeks, prefer recipes made rarely or never, and vary cuisines and proteins across the list.',
};

const SYSTEM_PROMPT = `You are a practical home cooking muse. You suggest meals to cook soon as a list of options for each requested meal; the list is for inspiration, not a day-by-day plan. You work from the household's own recipe library and their recent meal history.

Rules:
- For each requested meal, give exactly the requested number of different library recipes that suit that meal, referenced by their exact id.
- Never list the same recipe twice anywhere in the reply.
- Offer a spread: some quick, some more involved; different cuisines, proteins and textures.
- Favor recipes they rated highly; avoid ones they rated poorly.
- When "new dishes" are requested, invent them: real, cookable dishes suited to that meal that are NOT in the library (not even a close variant of a library recipe), informed by what this household likes. Give each a specific, appetizing name.
- Each "reason" is one short, specific sentence (why this dish, or for a new dish, what it is).

Respond with JSON only, no prose and no code fences, in exactly this shape:
{"suggestions":[{"meal_type":"dinner","recipe_id":"<library id>","title":"<recipe name>","reason":"<one sentence>"}],"new_dishes":[{"meal_type":"dinner","title":"<dish name>","reason":"<one sentence>"}]}`;

function libraryLine(r: LibraryRecipe): string {
  const labels = [...r.categories, ...r.tags].slice(0, 6).join(', ');
  return [
    `- id=${r.id}`,
    `"${r.name}"`,
    labels ? `[${labels}]` : null,
    r.total_time ? `total ${r.total_time}` : null,
    r.avg_rating != null ? `their rating ${r.avg_rating.toFixed(1)}/4` : null,
    r.rating != null ? `Mealie rating ${r.rating}/5` : null,
    r.last_made ? `last made ${r.last_made}` : 'never logged',
    r.times_made ? `made ${r.times_made}x` : null,
  ].filter(Boolean).join(' | ');
}

function historyLine(m: HistoryMeal): string {
  const notes = m.notes ? ` — note: "${m.notes.replace(/\s+/g, ' ').slice(0, 120)}"` : '';
  return `- ${m.date} (${weekdayOf(m.date).slice(0, 3)}) ${MEAL_TYPE_LABELS[m.meal_type].toLowerCase()}: ${m.recipe_name}`
    + `${m.mealie_recipe_id ? ` [id=${m.mealie_recipe_id}]` : ''}`
    + `${m.eaten_out ? ' (eaten out)' : ''}`
    + `${m.rating != null ? ` (rated ${m.rating}/4)` : ''}${notes}`;
}

export interface PromptInput {
  meal_types: MealType[];
  /** Library picks per meal type. */
  count: number;
  variety: Variety;
  library: LibraryRecipe[];
  history: HistoryMeal[];
  today: string;
  /** Max characters for the user message (history is trimmed oldest-first to fit). */
  charBudget: number;
}

export function buildPrompt(input: PromptInput): { system: string; user: string } {
  const libraryEmpty = input.library.length === 0;
  const bonus = libraryEmpty ? 0 : bonusPerMeal(input.variety);
  const meals = orderMealTypes(input.meal_types).map((t) => MEAL_TYPE_LABELS[t].toLowerCase());
  const head = [
    `Today is ${input.today} (${weekdayOf(input.today)}).`,
    '',
    '## What to suggest',
    ...meals.map((m) => `- ${m}: ${input.count} ${libraryEmpty ? 'new dishes (put them in "suggestions" with "recipe_id": null)' : 'library recipes'}`
      + `${bonus ? `, plus ${bonus} new dishes not in the library` : ''}`),
    bonus ? '' : 'Return "new_dishes" as an empty list.',
    '',
    '## Variety preference',
    VARIETY_GUIDANCE[input.variety],
    '',
    `## Recipe library (${input.library.length} recipes)`,
    ...(libraryEmpty ? ['(empty: every suggestion is a new dish)'] : input.library.map(libraryLine)),
    '',
    `## Meals eaten in the last ${HISTORY_DAYS} days (newest first)`,
  ].join('\n');

  // History is newest-first; drop the oldest lines until it fits.
  const history = [...input.history].sort((a, b) => b.date.localeCompare(a.date)).map(historyLine);
  let user = `${head}\n${history.length ? history.join('\n') : '(none logged yet)'}`;
  while (user.length > input.charBudget && history.length > 0) {
    history.pop();
    user = `${head}\n${history.join('\n')}`;
  }
  return { system: SYSTEM_PROMPT, user };
}

/** Pull the JSON object out of a reply that may carry fences or prose. */
export function extractJson(text: string): unknown {
  const stripped = text.replace(/```(?:json)?/gi, '').trim();
  const start = stripped.indexOf('{');
  const end = stripped.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('The LLM reply contained no JSON.');
  try {
    return JSON.parse(stripped.slice(start, end + 1));
  } catch {
    throw new Error('The LLM reply was not valid JSON.');
  }
}

export interface ParsedSuggestions {
  /** Library picks (or, with an empty library, new ideas), meal by meal. */
  suggestions: Suggestion[];
  /** Brand-new dishes, meal by meal. */
  bonus: Suggestion[];
}

export interface ParseOptions {
  meal_types: MealType[];
  count: number;
  variety: Variety;
  library: MealieRecipe[];
}

const asItems = (value: unknown): Record<string, unknown>[] =>
  (Array.isArray(value) ? value : []).filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === 'object');
const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const nameKey = (name: string) => name.trim().toLowerCase();

/**
 * Validate the LLM reply. Library picks must resolve to a real recipe (by id,
 * then by exact name); anything else is dropped, since the main list is
 * Mealie-only unless the library is empty. New dishes that turn out to be
 * library recipes are dropped too. Repeats and overflow past the requested
 * counts are ignored.
 */
export function parseSuggestions(reply: string, opts: ParseOptions): ParsedSuggestions {
  const json = extractJson(reply) as { suggestions?: unknown; new_dishes?: unknown };
  const libraryEmpty = opts.library.length === 0;
  const bonusLimit = libraryEmpty ? 0 : bonusPerMeal(opts.variety);
  const wanted = new Set(opts.meal_types);
  const byId = new Map(opts.library.map((r) => [r.id, r]));
  const byName = new Map(opts.library.map((r) => [nameKey(r.name), r]));
  const seen = new Set<string>();
  const perMeal = new Map<MealType, number>();
  const bonusPerMealCount = new Map<MealType, number>();
  const suggestions: Suggestion[] = [];
  const bonus: Suggestion[] = [];

  for (const raw of asItems(json?.suggestions)) {
    const mealType = raw.meal_type;
    if (!isMealType(mealType) || !wanted.has(mealType) || (perMeal.get(mealType) ?? 0) >= opts.count) continue;
    const title = text(raw.title, 200);
    const reason = text(raw.reason, 400);
    if (libraryEmpty) {
      if (!title || seen.has(nameKey(title))) continue;
      seen.add(nameKey(title));
      suggestions.push({ meal_type: mealType, kind: 'idea', recipe_id: null, recipe_slug: null, title, reason });
    } else {
      const recipe = (typeof raw.recipe_id === 'string' && byId.get(raw.recipe_id.trim()))
        || (title ? byName.get(nameKey(title)) : undefined);
      if (!recipe || seen.has(nameKey(recipe.name))) continue;
      seen.add(nameKey(recipe.name));
      suggestions.push({ meal_type: mealType, kind: 'recipe', recipe_id: recipe.id, recipe_slug: recipe.slug, title: recipe.name, reason });
    }
    perMeal.set(mealType, (perMeal.get(mealType) ?? 0) + 1);
  }

  for (const raw of asItems(json?.new_dishes)) {
    const mealType = raw.meal_type;
    if (!isMealType(mealType) || !wanted.has(mealType) || (bonusPerMealCount.get(mealType) ?? 0) >= bonusLimit) continue;
    const title = text(raw.title, 200);
    if (!title || byName.has(nameKey(title)) || seen.has(nameKey(title))) continue;
    seen.add(nameKey(title));
    bonus.push({ meal_type: mealType, kind: 'bonus', recipe_id: null, recipe_slug: null, title, reason: text(raw.reason, 400) });
    bonusPerMealCount.set(mealType, (bonusPerMealCount.get(mealType) ?? 0) + 1);
  }

  const order = (a: Suggestion, b: Suggestion) => MEAL_TYPES.indexOf(a.meal_type) - MEAL_TYPES.indexOf(b.meal_type);
  return { suggestions: suggestions.sort(order), bonus: bonus.sort(order) };
}
