import { describe, expect, it } from 'vitest';
import {
  addDays,
  bonusPerMeal,
  buildPrompt,
  extractJson,
  orderMealTypes,
  parseSuggestions,
  weekdayOf,
  type HistoryMeal,
  type LibraryRecipe,
} from '../services/suggest';

function recipe(id: string, name: string, over: Partial<LibraryRecipe> = {}): LibraryRecipe {
  return {
    id, slug: name.toLowerCase().replace(/\s+/g, '-'), name,
    description: null, tags: [], categories: [], total_time: null, rating: null, has_image: false,
    last_made: null, times_made: 0, avg_rating: null,
    ...over,
  };
}

const LIBRARY = [recipe('r1', 'Chicken Tikka Masala'), recipe('r2', 'Black Bean Soup'), recipe('r3', 'Fish Tacos')];

describe('helpers', () => {
  it('adds days across month ends and names weekdays', () => {
    expect(addDays('2026-10-30', 3)).toBe('2026-11-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(weekdayOf('2026-10-28')).toBe('Wednesday');
  });

  it('orders meal types breakfast to snack', () => {
    expect(orderMealTypes(['snack', 'dinner', 'breakfast'])).toEqual(['breakfast', 'dinner', 'snack']);
  });

  it('adds brand-new dishes only above comfort', () => {
    expect(bonusPerMeal('comfort')).toBe(0);
    expect(bonusPerMeal('balanced')).toBe(2);
    expect(bonusPerMeal('adventurous')).toBe(2);
  });
});

describe('buildPrompt', () => {
  const history: HistoryMeal[] = Array.from({ length: 40 }, (_, i) => ({
    date: addDays('2026-10-27', -i),
    meal_type: 'dinner',
    recipe_name: `Meal ${i}`,
    mealie_recipe_id: null,
    rating: i === 0 ? 4 : null,
    eaten_out: i === 1,
    notes: i === 0 ? 'too spicy\nnext time less chili' : null,
  }));

  const base = { meal_types: ['dinner'] as const, count: 5, library: LIBRARY, history, today: '2026-10-28', charBudget: 100_000 };

  it('asks for a list per meal with new dishes, the variety guidance, the library and history', () => {
    const { system, user } = buildPrompt({
      ...base,
      meal_types: ['dinner', 'breakfast'],
      variety: 'adventurous',
      library: [recipe('r1', 'Chicken Tikka Masala', { total_time: '45 min', last_made: '2026-10-01', times_made: 3, avg_rating: 3.5 })],
    });
    expect(system).toContain('JSON only');
    expect(system).toContain('new_dishes');
    expect(user).toContain('- breakfast: 5 library recipes, plus 2 new dishes not in the library\n- dinner: 5 library recipes, plus 2 new dishes');
    expect(user).toContain('Switch it up');
    expect(user).toContain('id=r1 | "Chicken Tikka Masala" | total 45 min | their rating 3.5/4 | last made 2026-10-01 | made 3x');
    expect(user).toContain('Meal 0 (rated 4/4) — note: "too spicy next time less chili"');
    expect(user).toContain('Meal 1 (eaten out)');
    expect(user).not.toMatch(/weather|forecast/i);
  });

  it('asks for no new dishes in comfort mode', () => {
    const { user } = buildPrompt({ ...base, meal_types: ['dinner'], variety: 'comfort' });
    expect(user).toContain('- dinner: 5 library recipes\n');
    expect(user).toContain('Return "new_dishes" as an empty list.');
  });

  it('asks for new dishes in place of library picks when the library is empty', () => {
    const { user } = buildPrompt({ ...base, meal_types: ['dinner'], variety: 'balanced', library: [] });
    expect(user).toContain('- dinner: 5 new dishes (put them in "suggestions" with "recipe_id": null)\n');
    expect(user).toContain('(empty: every suggestion is a new dish)');
  });

  it('drops the oldest history to fit the budget', () => {
    const full = buildPrompt({ ...base, meal_types: ['dinner'], variety: 'balanced' });
    const trimmed = buildPrompt({ ...base, meal_types: ['dinner'], variety: 'balanced', charBudget: full.user.length - 200 });
    expect(trimmed.user.length).toBeLessThanOrEqual(full.user.length - 200);
    expect(trimmed.user).toContain('Meal 0');
    expect(trimmed.user).not.toContain('Meal 39');
  });
});

describe('extractJson', () => {
  it('reads fenced and prose-wrapped replies', () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Sure! {"a":{"b":2}} Enjoy.')).toEqual({ a: { b: 2 } });
  });

  it('throws on replies without valid JSON', () => {
    expect(() => extractJson('no idea')).toThrow(/no JSON/);
    expect(() => extractJson('{"a":')).toThrow(/no JSON|not valid/);
  });
});

describe('parseSuggestions', () => {
  const opts = { meal_types: ['dinner', 'lunch'] as ('dinner' | 'lunch')[], count: 2, variety: 'balanced' as const, library: LIBRARY };

  it('maps library ids, falls back to a name match, and keeps new dishes, meal by meal', () => {
    const reply = JSON.stringify({
      suggestions: [
        { meal_type: 'dinner', recipe_id: 'r2', title: 'whatever', reason: 'Warming.' },
        { meal_type: 'lunch', recipe_id: 'bogus', title: 'fish tacos', reason: 'Quick.' },
      ],
      new_dishes: [
        { meal_type: 'dinner', title: 'Miso butter mushroom risotto', reason: 'Creamy and new.' },
      ],
    });
    const { suggestions, bonus } = parseSuggestions(reply, opts);
    expect(suggestions).toEqual([
      { meal_type: 'lunch', kind: 'recipe', recipe_id: 'r3', recipe_slug: 'fish-tacos', title: 'Fish Tacos', reason: 'Quick.' },
      { meal_type: 'dinner', kind: 'recipe', recipe_id: 'r2', recipe_slug: 'black-bean-soup', title: 'Black Bean Soup', reason: 'Warming.' },
    ]);
    expect(bonus).toEqual([
      { meal_type: 'dinner', kind: 'bonus', recipe_id: null, recipe_slug: null, title: 'Miso butter mushroom risotto', reason: 'Creamy and new.' },
    ]);
  });

  it('keeps the main list Mealie-only and drops repeats, overflow, unrequested meals and library "new" dishes', () => {
    const reply = JSON.stringify({
      suggestions: [
        { meal_type: 'breakfast', recipe_id: 'r1' },
        { meal_type: 'dinner', recipe_id: 'r1', reason: 'first' },
        { meal_type: 'lunch', recipe_id: 'r1', reason: 'repeat' },
        { meal_type: 'dinner', recipe_id: null, title: 'Mushroom risotto' },
        { meal_type: 'dinner', recipe_id: 'r2' },
        { meal_type: 'dinner', recipe_id: 'r3', reason: 'overflow' },
      ],
      new_dishes: [
        { meal_type: 'dinner', title: 'Black Bean Soup' },
        { meal_type: 'dinner', title: '  ' },
        { meal_type: 'dinner', title: 'A' },
        { meal_type: 'dinner', title: 'B' },
        { meal_type: 'dinner', title: 'C' },
        { meal_type: 'snack', title: 'D' },
      ],
    });
    const { suggestions, bonus } = parseSuggestions(reply, opts);
    expect(suggestions.map((s) => [s.meal_type, s.recipe_id, s.reason])).toEqual([['dinner', 'r1', 'first'], ['dinner', 'r2', '']]);
    expect(bonus.map((s) => s.title)).toEqual(['A', 'B']);
  });

  it('ignores new dishes in comfort mode', () => {
    const reply = JSON.stringify({ suggestions: [], new_dishes: [{ meal_type: 'dinner', title: 'A' }] });
    expect(parseSuggestions(reply, { ...opts, variety: 'comfort' }).bonus).toEqual([]);
  });

  it('accepts new ideas in the main list when the library is empty', () => {
    const reply = JSON.stringify({
      suggestions: [{ meal_type: 'dinner', recipe_id: null, title: 'Pad see ew' }, { meal_type: 'dinner', title: 'pad see ew' }],
      new_dishes: [{ meal_type: 'dinner', title: 'A' }],
    });
    const { suggestions, bonus } = parseSuggestions(reply, { ...opts, library: [] });
    expect(suggestions.map((s) => [s.kind, s.title])).toEqual([['idea', 'Pad see ew']]);
    expect(bonus).toEqual([]);
  });
});
