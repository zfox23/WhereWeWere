import { describe, expect, it } from 'vitest';
import { parseMoodMapping, resolveEntryMoods, unknownMoods } from '../daylioMoods';
import type { DaylioImportEntry } from '../daylioCsv';
import type { MoodOption } from '../moodOptions';

function option(id: string, name: string, level: number, isDefault: boolean): MoodOption {
  return {
    id, name, level, default_level: isDefault ? level : null,
    icon_emoji: null, icon_lucide: null, icon_nature: null, display_order: 0, hidden: false,
  };
}

const OPTIONS = [
  option('d1', 'Awful', 1, true),
  option('d2', 'Bad', 2, true),
  option('d3', 'Meh', 3, true),
  option('d4', 'Happy', 4, true), // renamed default
  option('d5', 'Excellent', 5, true),
  option('c1', 'Tired', 3, false),
];

function entry(moodName: string | null, mood: number | null = null): DaylioImportEntry {
  return { label: 'x', key: 'k', instantMs: 0, timeZone: 'UTC', mood, moodName, note: null, activities: [] };
}

describe('unknownMoods', () => {
  it("lists names matching neither the user's moods nor Daylio's defaults, with counts and suggested levels", () => {
    const entries = [entry('rad'), entry('GOOD'), entry('tired'), entry('sad'), entry('Sad', 2), entry('Ecstatic', 5), entry(null, 3)];
    expect(unknownMoods(entries, OPTIONS)).toEqual([
      { name: 'sad', count: 2, suggested_level: 2 },
      { name: 'Ecstatic', count: 1, suggested_level: 5 },
    ]);
  });
});

describe('resolveEntryMoods', () => {
  it('stores defaults as null option ids and custom moods by id', () => {
    const mapped = new Map([['ecstatic', OPTIONS[4]]]);
    const created = [...OPTIONS, option('c2', 'sad', 2, false)];
    expect(resolveEntryMoods(
      [entry('rad'), entry('good'), entry('Tired'), entry('SAD'), entry('Ecstatic', 5), entry(null, 3), entry('nope')],
      created,
      mapped,
    )).toEqual([
      { level: 5, optionId: null },
      { level: 4, optionId: null },
      { level: 3, optionId: 'c1' },
      { level: 2, optionId: 'c2' },
      { level: 5, optionId: null },
      { level: 3, optionId: null },
      null,
    ]);
  });
});

describe('parseMoodMapping', () => {
  it('reads option and level choices keyed by lowercased name', () => {
    const mapping = parseMoodMapping(JSON.stringify({ Sad: { level: 2 }, ' Ecstatic ': { option_id: 'd5' } }));
    expect(mapping).toEqual(new Map<string, unknown>([['sad', { level: 2 }], ['ecstatic', { option_id: 'd5' }]]));
    expect(parseMoodMapping(undefined)).toEqual(new Map());
  });

  it('rejects malformed mappings', () => {
    expect(parseMoodMapping('{')).toMatch(/JSON/);
    expect(parseMoodMapping('[]')).toMatch(/object/);
    expect(parseMoodMapping(JSON.stringify({ sad: { level: 9 } }))).toMatch(/sad/);
  });
});
