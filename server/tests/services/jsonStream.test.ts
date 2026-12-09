import { describe, expect, it } from 'vitest';
import { jsonArrayItems, type JsonStreamStats } from '../../src/services/jsonStream';

/** The document fed in pieces of `size` bytes (to cross every boundary). */
async function* chunks(text: string, size: number): AsyncGenerator<Buffer> {
  const bytes = Buffer.from(text, 'utf8');
  for (let i = 0; i < bytes.length; i += size) yield bytes.subarray(i, i + size);
}

async function collect(text: string, keys: string[], size = 7, stats?: JsonStreamStats) {
  const out: { key: string | null; value: Record<string, unknown> }[] = [];
  for await (const item of jsonArrayItems(chunks(text, size), new Set(keys), stats)) out.push(item);
  return out;
}

describe('jsonArrayItems', () => {
  const doc = JSON.stringify({
    createdTime: 'x',
    locations: [
      { a: 1, s: 'brace } and [ and "quote" \\ back' },
      { a: 2, nested: { deep: [1, { b: 2 }] } },
    ],
    other: [{ skip: true }],
    timelineObjects: [{ placeVisit: { name: 'Café ☕ 東京' } }],
  });

  it('yields each object of the chosen top-level arrays, whatever the chunking', async () => {
    for (const size of [1, 2, 3, 7, 64, 100_000]) {
      const items = await collect(doc, ['locations', 'timelineObjects'], size);
      expect(items).toEqual([
        { key: 'locations', value: { a: 1, s: 'brace } and [ and "quote" \\ back' } },
        { key: 'locations', value: { a: 2, nested: { deep: [1, { b: 2 }] } } },
        { key: 'timelineObjects', value: { placeVisit: { name: 'Café ☕ 東京' } } },
      ]);
    }
  });

  it('reads a top-level array, past a byte-order mark', async () => {
    const items = await collect('﻿[{"startTime":"t1"}, {"startTime":"t2"}]', [], 3);
    expect(items.map((i) => [i.key, i.value.startTime])).toEqual([[null, 't1'], [null, 't2']]);
  });

  it('ignores arrays under other keys and nested arrays of the same name', async () => {
    const items = await collect(JSON.stringify({ x: { locations: [{ no: 1 }] }, locations: [{ yes: 1 }] }), ['locations']);
    expect(items.map((i) => i.value)).toEqual([{ yes: 1 }]);
  });

  it('skips elements that are not objects, and counts objects that do not parse', async () => {
    const stats = { invalid: 0 };
    const items = await collect('{"locations": [1, "two", {"ok": true}, null, {"broken": }, {"ok": 2}]}', ['locations'], 5, stats);
    expect(items.map((i) => i.value)).toEqual([{ ok: true }, { ok: 2 }]);
    expect(stats.invalid).toBe(1);
  });

  it('yields nothing for a document without the keys', async () => {
    expect(await collect('{"deviceSettings": [{"a": 1}]}', ['locations'])).toEqual([]);
  });
});
