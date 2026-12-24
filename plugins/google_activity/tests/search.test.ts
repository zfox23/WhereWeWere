import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cleanText } from '../services/entries';
import { describeSearchPlan, planSearchImport, searchSourceRef, visitedUrl } from '../services/searchPlan';
import { htmlEntryBlocks, jsonArrayItems, readSearchUpload } from '../services/searchUpload';
import { entryFromHtml, entryFromJson, type RawActivityEntry } from '../services/takeout';
import { activityHtml, searchJson } from './fixtures';

const entries = () => searchJson().map(entryFromJson) as RawActivityEntry[];
const plan = (list: RawActivityEntry[], over: Partial<Parameters<typeof planSearchImport>[0]> = {}) =>
  planSearchImport({
    files: [{ path: 'MyActivity.json', entries: list }],
    exportTimezone: 'America/New_York',
    anchors: [],
    existingRefs: new Set(),
    ...over,
  });

/** The text in pieces of `size`, as a stream would hand it over. */
async function* pieces(text: string, size: number) {
  for (let i = 0; i < text.length; i += size) yield text.slice(i, i + size);
}
async function collect<T>(items: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const item of items) out.push(item);
  return out;
}

describe('reading a big file in pieces', () => {
  it('finds the same JSON items however the text is cut', async () => {
    const text = JSON.stringify(searchJson(), null, 2);
    for (const size of [1, 7, 64, 100_000]) {
      expect(await collect(jsonArrayItems(pieces(text, size)))).toEqual(searchJson());
    }
  });

  it('refuses what is cut short or not a list', async () => {
    const text = JSON.stringify(searchJson());
    await expect(collect(jsonArrayItems(pieces(text.slice(0, -40), 50)))).rejects.toThrow(/cut short/);
    await expect(collect(jsonArrayItems(pieces('{"a":1}', 50)))).rejects.toThrow(/My Activity/);
    await expect(collect(jsonArrayItems(pieces('', 50)))).rejects.toThrow(/empty/);
  });

  it('finds the same HTML entries however the text is cut', async () => {
    const html = activityHtml([
      { title: 'Searched for red pandas', url: 'https://www.google.com/search?q=red+pandas', time: 'Mar 2, 2026, 11:17:26 AM EST', product: 'Search' },
      { title: 'Searched for tea & cake', url: 'https://www.google.com/search?q=tea', time: 'Mar 1, 2026, 11:17:26 AM EST', product: 'Search' },
    ]);
    for (const size of [1, 13, 100_000]) {
      const titles = (await collect(htmlEntryBlocks(pieces(html, size)))).map((b) => entryFromHtml(b)?.title);
      expect(titles).toEqual(['Searched for red pandas', 'Searched for tea & cake']);
    }
  });
});

describe('planning a Search import', () => {
  it('makes searches and visits, oldest first, and hangs place cards on their search', () => {
    const { rows, leftOut } = plan(entries());
    expect(rows.map((r) => [r.kind, r.title])).toEqual([
      ['visit', 'Visited http://ads.example.com/buy'],
      ['visit', 'Visited Lighthouse - Encyclopedia'],
      ['search', 'Searched for quotes " and { braces ] \\'],
      ['search', 'Searched for lighthouse'],
      ['search', 'Searched for lighthouse cafe'],
    ]);
    expect(rows[0].details).toEqual({ page_title: null, ad: true });
    expect(rows[1]).toMatchObject({ url: 'https://example.org/wiki/Lighthouse?a=1', details: { page_title: 'Lighthouse - Encyclopedia', ad: false } });
    expect(rows[3].details).toEqual({ query: 'lighthouse' });
    expect(rows[4].details).toEqual({
      query: 'lighthouse cafe',
      places: ['Lighthouse Cafe'],
      location: { latitude: 10.5, longitude: -20.25, zoom: 12, source: 'From your places (Home)' },
    });
    expect(leftOut).toEqual([{ label: 'Used Search', count: 1 }]);
  });

  it('counts a place card with no search, and unreadable times', () => {
    const [search, card] = entries();
    const p = plan([card, { ...search, time: 'yesterday' }]);
    expect(p.rows).toEqual([]);
    expect(p.leftOut).toEqual([{ label: 'Viewed (a place, with no search)', count: 1 }]);
    expect(p.unreadable).toBe(1);
  });

  it('takes the zone from check-ins, else the fallback', () => {
    const anchors = [{ at: Date.parse('2020-01-01T00:00:00Z'), timezone: 'Europe/Lisbon' }];
    const { rows } = plan(entries(), { anchors });
    expect(rows.map((r) => r.timezone)).toEqual(['America/New_York', 'America/New_York', 'Europe/Lisbon', 'Europe/Lisbon', 'Europe/Lisbon']);
    expect(rows[0].tz_source).toBe('fallback');
  });

  it('marks what is already imported and what repeats', () => {
    const first = plan(entries()).rows;
    const again = plan([...entries(), entries()[2]], { existingRefs: new Set([first[4].source_ref]) }).rows;
    expect(again.filter((r) => r.duplicate === 'imported').map((r) => r.title)).toEqual(['Searched for lighthouse cafe']);
    expect(again.filter((r) => r.duplicate === 'batch').map((r) => r.title)).toEqual(['Searched for lighthouse']);
  });

  it('gives an entry the same ref from the HTML and the JSON export', () => {
    const html = activityHtml([{ title: 'Searched for lighthouse cafe', url: 'https://www.google.com/search?q=x', time: 'Mar 2, 2026, 10:00:05 AM EST', product: 'Search' }]);
    const fromHtml = plan([entryFromHtml(html.slice(html.indexOf('outer-cell')))!]).rows[0];
    expect(fromHtml.source_ref).toBe(plan(entries()).rows[4].source_ref);
    expect(searchSourceRef('visit', fromHtml.at, fromHtml.title)).not.toBe(fromHtml.source_ref);
  });

  it('describes the plan by local year, with samples', () => {
    const d = describeSearchPlan(plan(entries()));
    expect(d.counts).toEqual({ searches: 3, visits: 2, ads: 1, places: 1, located: 1 });
    // 2012-01-01T02:00Z is still 2011 in New York.
    expect(d.years).toEqual([
      { year: 2011, searches: 0, visits: 2 },
      { year: 2025, searches: 1, visits: 0 },
      { year: 2026, searches: 2, visits: 0 },
    ]);
    expect(d.samples).toHaveLength(5);
    expect(d.samples[0]).toMatchObject({ kind: 'search', text: 'lighthouse cafe', places: ['Lighthouse Cafe'] });
  });
});

describe('small helpers', () => {
  it('unwraps result links', () => {
    expect(visitedUrl('https://www.google.com/url?q=https://example.com/a%3Fb%3D1&usg=z')).toBe('https://example.com/a?b=1');
    expect(visitedUrl('https://example.com/url?q=https://other.example')).toBe('https://example.com/url?q=https://other.example');
    expect(visitedUrl('not a link')).toBe('not a link');
    expect(visitedUrl(null)).toBeNull();
  });

  it('drops what Postgres refuses, and keeps whole emoji', () => {
    expect(cleanText('a\0b🦊', 10)).toBe('ab🦊');
    expect(cleanText('ab🦊', 3)).toBe('ab');
  });
});

describe('reading an upload', () => {
  let dir: string;
  beforeAll(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-search-')); });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('keeps only Search entries, and says when there are none', async () => {
    const file = path.join(dir, 'a.json');
    fs.writeFileSync(file, JSON.stringify([...searchJson(), { header: 'Maps', title: 'Searched for x', time: '2020-01-01T00:00:00Z', products: ['Maps'] }]));
    const [read] = await readSearchUpload(file, 'MyActivity.json');
    expect(read.entries).toHaveLength(searchJson().length);
    fs.writeFileSync(file, '[]');
    await expect(readSearchUpload(file, 'MyActivity.json')).rejects.toThrow(/No Google Search activity/);
  });

  it('reads details and locations from HTML captions', () => {
    const html = activityHtml([{ title: 'Searched for x', url: 'https://www.google.com/search?q=x', time: 'Mar 2, 2026, 10:00:05 AM EST', product: 'Search' }])
      .replace('<b>Products:</b>', '<b>Locations:</b><br>&emsp;At <a href="https://www.google.com/maps/@?api=1&amp;center=10.5,-20.25&amp;zoom=12">this general area</a> - From your device<br><b>Details:</b><br>&emsp;From Google Ads<br><b>Products:</b>');
    expect(entryFromHtml(html.slice(html.indexOf('outer-cell')))).toMatchObject({
      products: ['Search'],
      details: ['From Google Ads'],
      location: { url: 'https://www.google.com/maps/@?api=1&center=10.5,-20.25&zoom=12', source: 'From your device' },
    });
  });
});
