import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import { Readable } from 'stream';
import { ZipArchive } from 'archiver';
import { afterAll, describe, expect, it } from 'vitest';
import { parseActivityHtml, parseActivityJson, parseActivityTime, zoneForLabel, commonTimeLabel, isFlightsEntry } from '../services/takeout';
import { decodeFlightLink, learnPlaceNames, parseFlightTitle, tripTypeOf } from '../services/flightLink';
import { entryDetails, flightSummary, planFlightsImport, sourceRef } from '../services/plan';
import { readFlightsUpload, readTarFiles, UploadError } from '../services/upload';
import { buildFlightsModel, tripWindow, type FlightEntry, type ResolvedPlace } from '../services/flights';
import { evaluateTrips, sightingStretches, textNamesPlace } from '../services/trips';
import { readFlightsToySettings, validateFlightsToySettings } from '../services/toySettings';
import { fillPlaceholders, pickHomeRoute, placeholderValues, routeChoiceKey } from '../ui/flights/prose';
import { activityHtml, flightUrl, sampleEntries } from './fixtures';

const iso = (ms: number | null) => (ms == null ? null : new Date(ms).toISOString());
const NY = 'America/New_York';

describe('Takeout times', () => {
  it('reads "EST" wall times as New York time, DST-aware', () => {
    expect(iso(parseActivityTime('Mar 2, 2026, 11:17:26 AM EST', NY))).toBe('2026-03-02T16:17:26.000Z');
    // Takeout labels August "EST" too; it is EDT wall time.
    expect(iso(parseActivityTime('Aug 14, 2019, 11:32:19 PM EST', NY))).toBe('2019-08-15T03:32:19.000Z');
    expect(iso(parseActivityTime('Jan 1, 2020, 12:00:00 AM EST', NY))).toBe('2020-01-01T05:00:00.000Z');
  });

  it('reads ISO instants (the JSON export) and rejects nonsense', () => {
    expect(iso(parseActivityTime('2026-03-02T16:17:26.123Z', NY))).toBe('2026-03-02T16:17:26.123Z');
    expect(parseActivityTime('Feb 30, 2020, 1:00:00 PM EST', NY)).toBeNull();
    expect(parseActivityTime('yesterday', NY)).toBeNull();
  });

  it('maps zone labels to IANA zones', () => {
    expect(zoneForLabel('EST')).toBe(NY);
    expect(zoneForLabel('EDT')).toBe(NY);
    expect(zoneForLabel('PST')).toBe('America/Los_Angeles');
    expect(zoneForLabel('XYZ')).toBeNull();
  });
});

describe('My Activity files', () => {
  it('reads the HTML: title, link, time and product of each entry', () => {
    const entries = parseActivityHtml(activityHtml(sampleEntries()));
    expect(entries).toHaveLength(5);
    expect(entries[2]).toMatchObject({
      header: 'Flights',
      title: 'Searched for flights from San Francisco to LIS on Jun 10, 2020 returning Jun 18, 2020',
      time: 'Aug 14, 2019, 11:32:19 PM EST',
      products: ['Flights'],
    });
    expect(entries[2].url).toMatch(/^https:\/\/www\.google\.com\/travel\/flights\?tfs=/);
    expect(entries.every(isFlightsEntry)).toBe(true);
    expect(commonTimeLabel(entries)).toBe('EST');
  });

  it('reads the JSON variant and skips other products', () => {
    const json = JSON.stringify([
      { header: 'Flights', title: 'Searched for flights from BOS to SFO on Feb 2, 2020', titleUrl: flightUrl([{ date: '2020-02-02', from: 'BOS', to: 'SFO' }]), time: '2020-01-05T13:00:00.000Z', products: ['Flights'] },
      { header: 'Search', title: 'Searched for weather', time: '2020-01-05T13:00:00.000Z', products: ['Search'] },
    ]);
    const entries = parseActivityJson(json);
    expect(entries).toHaveLength(2);
    expect(entries.filter(isFlightsEntry)).toHaveLength(1);
  });
});

describe('Google Flights links', () => {
  it('decodes legs, places, passengers and cabin from tfs', () => {
    const link = decodeFlightLink(
      flightUrl(
        [
          { date: '2020-06-10', from: '/m/0d6lp', to: 'LIS' },
          { date: '2020-06-18', from: 'LIS', to: '/m/0d6lp' },
        ],
        { passengers: 2, cabin: 3 },
      ),
    );
    expect(link).not.toBeNull();
    expect(link!.legs.map((l) => [l.date, l.from, l.to])).toEqual([
      ['2020-06-10', { type: 'city', id: '/m/0d6lp' }, { type: 'airport', id: 'LIS' }],
      ['2020-06-18', { type: 'airport', id: 'LIS' }, { type: 'city', id: '/m/0d6lp' }],
    ]);
    expect(link!.passengers).toBe(2);
    expect(link!.cabin).toBe('business');
    expect(tripTypeOf(link)).toBe('round_trip');
  });

  it('decodes segments of a viewed flight', () => {
    const link = decodeFlightLink(
      flightUrl([{ date: '2027-03-01', from: 'SFO', to: 'JFK', segments: [{ from: 'SFO', to: 'JFK', date: '2027-03-01', airline: 'UA', number: '1234' }] }]),
    );
    expect(link!.legs[0].segments).toEqual([{ from: 'SFO', to: 'JFK', date: '2027-03-01', airline: 'UA', number: '1234' }]);
  });

  it('returns null for links without a readable tfs', () => {
    expect(decodeFlightLink(null)).toBeNull();
    expect(decodeFlightLink('https://www.google.com/travel/flights')).toBeNull();
    expect(decodeFlightLink('https://www.google.com/travel/flights?tfs=%%%')).toBeNull();
    expect(decodeFlightLink('https://www.google.com/travel/flights?tfs=_____')).toBeNull();
  });

  it('reads entry titles', () => {
    expect(parseFlightTitle('Searched for flights from Kalamazoo to DEN on Mar 3, 2027 returning Mar 9, 2027')).toEqual({
      kind: 'search', trip: 'round_trip', from: 'Kalamazoo', to: 'DEN', airline: null,
    });
    expect(parseFlightTitle('Searched for flights from SFO to ? on Dec 5, 2018')).toMatchObject({ trip: 'one_way', from: 'SFO', to: null });
    expect(parseFlightTitle('Searched for multi-city flights from ORD to DEN and 2 other destinations from Jan 1, 2020 to Jan 9, 2020')).toMatchObject({
      trip: 'multi_city', from: 'ORD', to: 'DEN',
    });
    expect(parseFlightTitle('Viewed flight on United')).toEqual({ kind: 'view', trip: null, from: null, to: null, airline: 'United' });
    expect(parseFlightTitle('Multiple airlines').kind).toBe('view');
  });

  it('learns city names from titles', () => {
    const entries = parseActivityHtml(activityHtml(sampleEntries()));
    const names = learnPlaceNames(entries.map((e) => entryDetails(e).details));
    expect(names.get('/m/0d6lp')).toBe('San Francisco');
    expect(names.has('LIS')).toBe(false);
  });
});

describe('planning an import', () => {
  const files = [{ path: 'Takeout/My Activity/Flights/MyActivity.html', entries: parseActivityHtml(activityHtml(sampleEntries())) }];

  it('orders oldest first, zones from the export, and labels each row', () => {
    const { rows } = planFlightsImport({ files, exportTimezone: NY, anchors: [], existingRefs: new Set() });
    expect(rows.map((r) => r.checked_in_at)).toEqual([
      '2019-08-15T02:02:00.000Z',
      '2019-08-15T03:32:19.000Z',
      '2020-01-05T13:00:00.000Z',
      '2020-03-04T04:45:10.000Z',
      '2027-01-11T02:05:00.000Z',
    ]);
    expect(rows.map((r) => r.kind)).toEqual(['search', 'search', 'search', 'search', 'view']);
    expect(rows[0]).toMatchObject({ timezone: NY, local_date: '2019-08-14', tz_source: 'fallback', duplicate: null, selected_default: true, error: null });
    expect(rows[0].summary).toBe('San Francisco → LIS · Jun 10 – Jun 18, 2020');
    expect(rows[3].summary).toBe('SFO → LIS → MAD → SFO · Jun 10 – Jun 18, 2020');
    expect(rows[2].summary).toBe('BOS → SFO · Feb 2, 2020');
    expect(rows[4].summary).toBe('United · SFO → JFK · Mar 1, 2027');
    expect(rows[3].details.trip).toBe('multi_city');
  });

  it('marks entries imported before and repeats within the file', () => {
    const first = planFlightsImport({ files, exportTimezone: NY, anchors: [], existingRefs: new Set() });
    const again = planFlightsImport({ files: [files[0], files[0]], exportTimezone: NY, anchors: [], existingRefs: new Set([first.rows[0].source_ref]) });
    expect(again.rows.filter((r) => r.duplicate === 'imported')).toHaveLength(2);
    expect(again.rows.filter((r) => r.duplicate === 'batch')).toHaveLength(4);
    expect(again.rows.filter((r) => r.selected_default)).toHaveLength(4);
  });

  it('keeps rows with unreadable times, unticked', () => {
    const bad = [{ path: 'x.html', entries: [{ ...files[0].entries[4], time: 'sometime' }] }];
    const { rows } = planFlightsImport({ files: bad, exportTimezone: NY, anchors: [], existingRefs: new Set() });
    expect(rows[0]).toMatchObject({ selected_default: false, error: 'Unreadable time: sometime' });
  });

  it('makes stable source refs', () => {
    expect(sourceRef(1000, 'a', null)).toBe(sourceRef(1400, 'a', null));
    expect(sourceRef(1000, 'a', null)).not.toBe(sourceRef(1000, 'b', null));
    expect(sourceRef(1000, 'a', null)).toMatch(/^google-activity:flights:[0-9a-f]{32}$/);
  });

  it('summarizes open jaws', () => {
    const details = entryDetails({
      header: 'Flights',
      title: 'Searched for multi-city flights from SFO to LHR and 1 other destination from Jun 1, 2020 to Jun 9, 2020',
      url: flightUrl([
        { date: '2020-06-01', from: 'SFO', to: 'LHR' },
        { date: '2020-06-09', from: 'CDG', to: 'SFO' },
      ]),
      time: '',
      products: ['Flights'],
    }).details;
    expect(flightSummary(details)).toBe('SFO → LHR → … CDG → SFO · Jun 1 – Jun 9, 2020');
  });
});

describe('uploads', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-upload-'));
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
  const html = activityHtml(sampleEntries());

  function write(name: string, data: Buffer | string): string {
    const p = path.join(dir, name);
    fs.writeFileSync(p, data);
    return p;
  }

  function tar(files: Record<string, string>): Buffer {
    const blocks: Buffer[] = [];
    for (const [name, content] of Object.entries(files)) {
      const body = Buffer.from(content);
      const header = Buffer.alloc(512);
      header.write(name.slice(0, 100), 0);
      header.write('0000644\0', 100);
      header.write('0000000\0', 108);
      header.write('0000000\0', 116);
      header.write(body.length.toString(8).padStart(11, '0') + '\0', 124);
      header.write('00000000000\0', 136);
      header.write('        ', 148);
      header.write('0', 156);
      header.write('ustar\0', 257);
      header.write('00', 263);
      let sum = 0;
      for (const b of header) sum += b;
      header.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
      blocks.push(header, body, Buffer.alloc((512 - (body.length % 512)) % 512));
    }
    blocks.push(Buffer.alloc(1024));
    return Buffer.concat(blocks);
  }

  function zip(files: Record<string, string>): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const archive = new ZipArchive({ zlib: { level: 6 } });
      const parts: Buffer[] = [];
      archive.on('data', (c: Buffer) => parts.push(c));
      archive.on('end', () => resolve(Buffer.concat(parts)));
      archive.on('error', reject);
      for (const [name, content] of Object.entries(files)) archive.append(content, { name });
      archive.finalize().catch(reject);
    });
  }

  it('reads MyActivity.html on its own', async () => {
    const files = await readFlightsUpload(write('MyActivity.html', html), 'MyActivity.html');
    expect(files).toHaveLength(1);
    expect(files[0].entries).toHaveLength(5);
  });

  it('finds the Flights file in a .zip and a .tgz, past other products', async () => {
    const other = activityHtml([{ title: 'Searched for weather', time: 'Jan 1, 2020, 1:00:00 PM EST', product: 'Search' }]);
    const layout = {
      'Takeout/My Activity/Search/MyActivity.html': other,
      'Takeout/My Activity/Flights/MyActivity.html': html,
      '__MACOSX/Takeout/My Activity/Flights/._MyActivity.html': 'junk',
    };
    const z = await readFlightsUpload(write('takeout.zip', await zip(layout)), 'takeout.zip');
    expect(z.map((f) => [f.path, f.entries.length])).toEqual([['Takeout/My Activity/Flights/MyActivity.html', 5]]);
    const t = await readFlightsUpload(write('takeout.tgz', zlib.gzipSync(tar(layout))), 'takeout.tgz');
    expect(t.map((f) => [f.path, f.entries.length])).toEqual([['Takeout/My Activity/Flights/MyActivity.html', 5]]);
  });

  it('reads tar entries by name', async () => {
    const found = await readTarFiles(Readable.from([tar({ 'a.txt': 'A', 'b/c.txt': 'CC' })]), (p) => p.endsWith('c.txt'), (f) => f.length > 0);
    expect(found.map((f) => [f.path, f.data.toString()])).toEqual([['b/c.txt', 'CC']]);
  });

  it('turns bad uploads into UploadErrors', async () => {
    await expect(readFlightsUpload(write('notes.txt', 'hi'), 'notes.txt')).rejects.toBeInstanceOf(UploadError);
    await expect(readFlightsUpload(write('broken.zip', 'not a zip'), 'broken.zip')).rejects.toBeInstanceOf(UploadError);
    await expect(readFlightsUpload(write('broken.tgz', 'not gzip'), 'broken.tgz')).rejects.toBeInstanceOf(UploadError);
    const search = activityHtml([{ title: 'Searched for weather', time: 'Jan 1, 2020, 1:00:00 PM EST', product: 'Search' }]);
    await expect(readFlightsUpload(write('Search.html', search), 'Search.html')).rejects.toThrow(/No Google Flights activity/);
  });
});

// --- The toy's model ---------------------------------------------------------

const PLACES: Record<string, ResolvedPlace> = {
  SFO: { id: 'SFO', lat: 37.62, lng: -122.38, city: 'San Francisco', code: 'SFO' },
  OAK: { id: 'OAK', lat: 37.72, lng: -122.22, city: 'Oakland', code: 'OAK' },
  '/m/0d6lp': { id: '/m/0d6lp', lat: 37.77, lng: -122.42, city: 'San Francisco', code: 'SFO' },
  LIS: { id: 'LIS', lat: 38.77, lng: -9.13, city: 'Lisbon', code: 'LIS' },
  MAD: { id: 'MAD', lat: 40.47, lng: -3.56, city: 'Madrid', code: 'MAD' },
  BOS: { id: 'BOS', lat: 42.36, lng: -71.01, city: 'Boston', code: 'BOS' },
};
const resolved = new Map(Object.entries(PLACES));

function entry(id: string, date: string, hour: number, legs: [string, string, string][], trip: 'round_trip' | 'one_way' | 'multi_city'): FlightEntry {
  const p = (code: string) => ({ type: code.startsWith('/') ? ('city' as const) : ('airport' as const), id: code });
  return {
    id,
    kind: 'search',
    occurred_at: `${date}T${String(hour).padStart(2, '0')}:00:00Z`,
    timezone: 'UTC',
    local_date: date,
    local_hour: hour,
    details: {
      trip,
      from_name: null,
      to_name: null,
      airline: null,
      legs: legs.map(([d, from, to]) => ({ date: d, from: p(from), to: p(to), segments: [] })),
      passengers: 1,
      cabin: null,
      currency: null,
    },
  };
}

const ENTRIES: FlightEntry[] = [
  entry('1', '2019-08-14', 23, [['2020-06-10', '/m/0d6lp', 'LIS'], ['2020-06-18', 'LIS', '/m/0d6lp']], 'round_trip'),
  entry('2', '2019-08-14', 22, [['2020-06-10', 'SFO', 'LIS'], ['2020-06-18', 'LIS', 'SFO']], 'round_trip'),
  entry('3', '2019-09-01', 9, [['2020-06-10', 'OAK', 'LIS'], ['2020-06-18', 'LIS', 'OAK']], 'round_trip'),
  entry('4', '2020-03-03', 23, [['2020-06-10', 'SFO', 'LIS'], ['2020-06-13', 'LIS', 'MAD'], ['2020-06-18', 'MAD', 'SFO']], 'multi_city'),
  entry('5', '2020-01-05', 8, [['2020-02-02', 'BOS', 'SFO']], 'one_way'),
];

describe('the Flights model', () => {
  const model = buildFlightsModel(ENTRIES, resolved, new Map([['/m/0d6lp', 'San Francisco']]));
  const label = (id: string) => model.places.find((p) => p.id === id)?.label;

  it('folds a metro area into one place', () => {
    expect(model.places.map((p) => p.label).sort()).toEqual(['Boston', 'Lisbon', 'Madrid', 'San Francisco']);
    const sf = model.places.find((p) => p.label === 'San Francisco')!;
    expect(sf.code).toBe('SFO');
    expect(sf.aliases).toEqual(expect.arrayContaining(['SFO', 'OAK', 'Oakland', 'San Francisco']));
  });

  it('counts routes, threads and days', () => {
    const top = model.routes[0];
    expect([label(top.a), label(top.b)].sort()).toEqual(['Lisbon', 'San Francisco']);
    expect(top).toMatchObject({ searches: 4, days: 3, first: '2019-08-14', last: '2020-03-03' });
    expect(model.threads.filter((t) => t.route === top.key).map((t) => [t.date, t.searches])).toEqual([
      ['2019-08-14', 2],
      ['2019-09-01', 1],
      ['2020-03-03', 1],
    ]);
    expect(model.stats).toMatchObject({
      searches: 5, days: 4, routes: 4, places: 4, unplaced: 0,
      first: '2019-08-14', last: '2020-03-03', busiest_day: '2019-08-14', busiest_count: 2,
      gap_days: 126, gap_from: '2019-09-01', gap_to: '2020-01-05', peak_hour: 23,
    });
    expect(model.stats.late_share).toBeCloseTo(3 / 5);
  });

  it('finds outbound trips, not the way home', () => {
    expect(model.candidates.map((c) => [label(c.origin), label(c.dest), c.depart, c.return, c.searches])).toEqual([
      ['Boston', 'San Francisco', '2020-02-02', null, 1],
      ['San Francisco', 'Lisbon', '2020-06-10', '2020-06-13', 1],
      ['San Francisco', 'Lisbon', '2020-06-10', '2020-06-18', 3],
      ['Lisbon', 'Madrid', '2020-06-13', '2020-06-18', 1],
    ]);
    expect(tripWindow({ depart: '2020-02-02', return: null })).toEqual({ from: '2020-02-01', to: '2020-02-07' });
  });

  it('works out trips from sightings and calendars', () => {
    const vno = model.places.find((p) => p.label === 'Lisbon')!;
    const sfo = model.places.find((p) => p.label === 'San Francisco')!;
    const t = (s: string) => Date.parse(s);
    const sightings = [
      { t: t('2020-01-20T12:00:00Z'), lat: 42.36, lng: -71.0, kind: 'checkin' },
      { t: t('2020-06-06T12:00:00Z'), lat: 37.7, lng: -122.4, kind: 'checkin' },
      { t: t('2020-06-11T12:00:00Z'), lat: 38.72, lng: -9.14, kind: 'photo' },
      { t: t('2020-06-12T12:00:00Z'), lat: 38.71, lng: -9.15, kind: 'checkin' },
    ];
    const events = [
      { title: 'Madrid with friends', location: null, starts_at: '2020-06-14T10:00:00Z', ends_at: '2020-06-15T10:00:00Z', attendance: null },
      { title: 'Boston trip', location: 'Boston', starts_at: '2020-02-02T10:00:00Z', ends_at: '2020-02-03T10:00:00Z', attendance: null },
    ];
    const { trips, verdicts } = evaluateTrips({ candidates: model.candidates, places: model.places, sightings, events, now: t('2026-01-01T00:00:00Z') });
    // Lisbon (two overlapping searches, one trip) and Madrid (calendar). Not
    // Boston → SF: nothing places them in SF around Feb 2.
    expect(trips.map((tr) => [label(tr.dest), tr.depart, tr.return, tr.candidates])).toEqual([
      ['Lisbon', '2020-06-10', '2020-06-18', 2],
      ['Madrid', '2020-06-13', '2020-06-18', 1],
    ]);
    const vilnius = trips.find((tr) => tr.dest === vno.id)!;
    expect(vilnius.origin).toBe(sfo.id);
    expect(vilnius.evidence).toMatchObject({ sightings: 2, kinds: ['checkin', 'photo'], first_seen: '2020-06-11', last_seen: '2020-06-12' });
    expect(trips.find((tr) => label(tr.dest) === 'Madrid')!.evidence.calendar).toEqual(['Madrid with friends']);
    expect(verdicts.filter((v) => v.taken)).toHaveLength(3);
  });

  it("doesn't count a trip home when already home", () => {
    const t = (s: string) => Date.parse(s);
    const sightings = [
      { t: t('2020-01-30T12:00:00Z'), lat: 37.7, lng: -122.4, kind: 'checkin' },
      { t: t('2020-02-03T12:00:00Z'), lat: 37.7, lng: -122.4, kind: 'checkin' },
    ];
    const { trips } = evaluateTrips({ candidates: model.candidates, places: model.places, sightings, events: [], now: t('2026-01-01T00:00:00Z') });
    expect(trips).toEqual([]);
  });

  it('skips future trips and missed events, and merges sighting stretches', () => {
    const t = (s: string) => Date.parse(s);
    const events = [{ title: 'Lisbon', location: null, starts_at: '2020-06-11T10:00:00Z', ends_at: '2020-06-12T10:00:00Z', attendance: 'missed' as const }];
    expect(evaluateTrips({ candidates: model.candidates, places: model.places, sightings: [], events, now: t('2026-01-01T00:00:00Z') }).trips).toEqual([]);
    expect(evaluateTrips({ candidates: model.candidates, places: model.places, sightings: [], events: [{ ...events[0], attendance: null }], now: t('2020-01-01T00:00:00Z') }).trips).toEqual([]);
    expect(sightingStretches(model.candidates, t('2026-01-01T00:00:00Z'))).toHaveLength(2);
  });

  it('matches place names in text', () => {
    const place = { label: 'San Francisco', aliases: ['SFO', 'Oakland'] };
    expect(textNamesPlace('Flight to SFO', place)).toBe(true);
    expect(textNamesPlace('sfo party', place)).toBe(false);
    expect(textNamesPlace('dinner in san francisco', place)).toBe(true);
    expect(textNamesPlace('Oaklandish', place)).toBe(false);
  });

  it("fills the prose's placeholders and picks the home route", () => {
    const home = pickHomeRoute(model, [], null)!;
    expect([home.from.label, home.to.label]).toEqual(['San Francisco', 'Lisbon']);
    const chosen = pickHomeRoute(model, [], 'San Francisco|Boston')!;
    expect([chosen.from.label, chosen.to.label]).toEqual(['Boston', 'San Francisco']);
    expect(routeChoiceKey(model, home.key)).toBe('Lisbon|San Francisco');
    const values = placeholderValues(model, null, home);
    expect(values).toMatchObject({ searches: '5', trips: '…', home_from: 'San Francisco', home_searches: '4', gap_months: '4', peak_hour: '11 pm', late_pct: '60' });
    expect(fillPlaceholders('{searches} searches, {nope}, {home_to}', values)).toBe('5 searches, {nope}, Lisbon');
  });
});

describe('toy settings', () => {
  it('validates what is saved', () => {
    expect(validateFlightsToySettings({ prose: { intro: 'Hi' }, home_route: 'A|B' })).toBeNull();
    expect(validateFlightsToySettings({ prose: { intro: 'x'.repeat(6001) } })).toMatch(/at most/);
    expect(validateFlightsToySettings({ prose: { 'Bad Id': 'x' } })).toMatch(/Unknown section/);
    expect(validateFlightsToySettings({ prose: { intro: 3 } })).toMatch(/text/);
    expect(validateFlightsToySettings([])).toMatch(/object/);
    expect(readFlightsToySettings({ prose: { intro: 'Hi', x: 2 }, home_route: '' })).toEqual({ prose: { intro: 'Hi' }, home_route: null });
    expect(readFlightsToySettings(undefined)).toEqual({ prose: {}, home_route: null });
  });
});
