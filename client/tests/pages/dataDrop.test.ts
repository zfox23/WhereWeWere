import { describe, expect, it } from 'vitest';
import { matchFiles, buildQueue, allDropTargets } from '../../src/pages/data/drop/routing';
import { sampleFile, zipEntries, tarEntries } from '../../src/pages/data/drop/sampleFile';
import { unsupportedPrompt } from '../../src/pages/data/drop/unsupportedPrompt';

/** A stored (uncompressed) zip holding the given paths, each with tiny content. */
function makeZip(paths: string[]): Uint8Array {
  const enc = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const p of paths) {
    const name = enc.encode(p);
    const data = enc.encode('x');
    const local = new Uint8Array(30 + name.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(26, name.length, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    local.set(name, 30);
    local.set(data, 30 + name.length);
    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(8, 0x800, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    central.set(name, 46);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const dirSize = centrals.reduce((n, c) => n + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, paths.length, true);
  ev.setUint16(10, paths.length, true);
  ev.setUint32(12, dirSize, true);
  ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + dirSize + 22);
  let p = 0;
  for (const part of [...locals, ...centrals, eocd]) { out.set(part, p); p += part.length; }
  return out;
}

/** A tar holding the given paths. */
function makeTar(paths: string[]): Uint8Array {
  const out = new Uint8Array(paths.length * 1024 + 1024);
  paths.forEach((p, i) => {
    const header = out.subarray(i * 1024, i * 1024 + 512);
    header.set(new TextEncoder().encode(p), 0);
    header.set(new TextEncoder().encode('00000000001\0'), 124);
    header[156] = '0'.charCodeAt(0);
    header.set(new TextEncoder().encode('ustar'), 257);
  });
  return out;
}

const text = (name: string, body: string, type = '') => new File([body], name, { type });
const bin = (name: string, bytes: Uint8Array) => new File([bytes as BlobPart], name);

async function targetsFor(file: File): Promise<string[]> {
  const [m] = await matchFiles([{ file, path: file.name }]);
  return m.targets.map((t) => t.key);
}

describe('sampleFile', () => {
  it('lists a zip\'s entries from its central directory', async () => {
    const zip = bin('t.zip', makeZip(['Takeout/My Activity/Flights/MyActivity.html', 'a/b.json']));
    expect(await zipEntries(zip)).toEqual(['Takeout/My Activity/Flights/MyActivity.html', 'a/b.json']);
    const s = await sampleFile(zip);
    expect(s.binary).toBe(true);
    expect(s.entries).toHaveLength(2);
  });

  it('lists a tar\'s entries', () => {
    expect(tarEntries(makeTar(['Takeout/x.json', 'Takeout/y.html']))).toEqual(['Takeout/x.json', 'Takeout/y.html']);
  });

  it('reads text without a BOM', async () => {
    const s = await sampleFile(text('a.csv', '﻿uts,artist,track\n1,a,b'));
    expect(s.binary).toBe(false);
    expect(s.text.startsWith('uts')).toBe(true);
    expect(s.extension).toBe('csv');
  });
});

describe('importer detection', () => {
  it('sends a Google Flights My Activity page to Google Activity', async () => {
    const html = '<html><body><div class="outer-cell mdl-cell"><p class="mdl-typography--title">Flights</p></div></body></html>';
    expect(await targetsFor(text('MyActivity.html', html, 'text/html'))).toEqual(['google_activity/flights']);
  });

  it('sends Google Search history to its own importer', async () => {
    const json = '[{\n  "header": "Search",\n  "title": "Searched for Flights to the moon",\n  "products": ["Search"]\n}]';
    expect(await targetsFor(text('MyActivity.json', json))).toEqual(['google_activity/search']);
    // Mentioning Flights doesn't make a Search page a Flights one.
    const html = '<div class="outer-cell mdl-cell"><p class="mdl-typography--title">Search<br></p>Searched for Flights</div>';
    expect(await targetsFor(text('MyActivity.html', html, 'text/html'))).toEqual(['google_activity/search']);
    const zip = bin('takeout.zip', makeZip(['Takeout/My Activity/Flights/MyActivity.json', 'Takeout/My Activity/Search/MyActivity.json']));
    expect((await targetsFor(zip)).sort()).toEqual(['google_activity/flights', 'google_activity/search']);
  });

  it('offers a whole Takeout zip to every importer that reads part of it', async () => {
    const zip = bin('takeout.zip', makeZip([
      'Takeout/My Activity/Flights/MyActivity.html',
      'Takeout/Location History (Timeline)/Records.json',
    ]));
    expect((await targetsFor(zip)).sort()).toEqual(['google_activity/flights', 'location/google-timeline']);
  });

  it('tells CSV exports apart by their columns', async () => {
    expect(await targetsFor(text('lastfm.csv', 'uts,utc_time,artist,artist_mbid,album,album_mbid,track,track_mbid\n'))).toEqual(['music/lastfm']);
    expect(await targetsFor(text('sleep-export.csv', 'Id,Tz,From,To,Sched,Hours,Rating,Comment\n'))).toEqual(['sleep/sleep-as-android-csv']);
    expect(await targetsFor(text('swarm.csv', 'id,venue.name,venue.id,lat,lng,createdAt,shout\n'))).toEqual(['location/swarm']);
    expect(await targetsFor(text('daylio_export.csv', 'full_date,date,weekday,time,mood,activities,note_title,note\n'))).toEqual(['mood/daylio']);
    expect(await targetsFor(text('yamtrack.csv', 'media_id,source,media_type,title,status\n'))).toEqual(['media/yamtrack']);
    expect(await targetsFor(text('other.csv', 'name,price\nlamp,3\n'))).toEqual([]);
  });

  it('recognizes Spotify, Maloja and backups by content', async () => {
    expect(await targetsFor(text('Streaming_History_Audio_2024.json', '[{"ts":"2024-01-01T00:00:00Z","ms_played":1000,"master_metadata_track_name":"x"}]'))).toEqual(['music/spotify-history']);
    expect(await targetsFor(text('maloja_export.json', '{"maloja":{"export_time":1},"scrobbles":[{"time":1,"track":{"title":"x","artists":["a"]}}]}'))).toEqual(['music/maloja']);
    expect(await targetsFor(text('backup.json', '{"format":"wherewewere-backup","schemaVersion":1}'))).toEqual(['manage/backup']);
    expect(await targetsFor(bin('wherewewere-backup.zip', makeZip(['backup.json', 'plugins/mood.json'])))).toEqual(['manage/backup']);
  });

  it('recognizes Google Timeline JSON from the phone', async () => {
    expect(await targetsFor(text('Timeline.json', '{"semanticSegments":[{"startTime":"2024"}],"rawSignals":[]}'))).toEqual(['location/google-timeline']);
  });

  it('recognizes notes, audio, tracks, LinkedIn and Diving Log files', async () => {
    expect(await targetsFor(text('2024-01-01.md', '# Hello'))).toEqual(['notes/text']);
    expect(await targetsFor(bin('memo.m4a', new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])))).toEqual(['notes/audio']);
    expect(await targetsFor(text('ride.gpx', '<?xml version="1.0"?><gpx version="1.1"><trk></trk></gpx>'))).toEqual(['tracks/gpx']);
    expect(await targetsFor(bin('Basic_LinkedInDataExport.zip', makeZip(['Shares.csv', 'Profile.csv'])))).toEqual(['notes/linkedin']);
    const sqlite = new TextEncoder().encode('SQLite format 3\0........CREATE TABLE Logbook (ID INTEGER)');
    expect(await targetsFor(bin('logbook.sql', sqlite))).toEqual(['scuba/diving-log']);
  });

  it('claims nothing for an unknown file', async () => {
    expect(await targetsFor(text('notes.xyz', 'hello'))).toEqual([]);
  });

  it('gives every importer a format line and accepted types', () => {
    for (const t of allDropTargets()) {
      expect(t.importer.formats.length, t.key).toBeGreaterThan(10);
      expect(t.importer.accept.length, t.key).toBeGreaterThan(0);
    }
  });
});

describe('buildQueue', () => {
  it('groups files for importers that take several, one job per file otherwise', async () => {
    const a = text('a.md', '# a');
    const b = text('b.md', '# b');
    const c = text('c.csv', 'uts,artist,track\n');
    const matches = await matchFiles([a, b, c].map((file) => ({ file, path: file.name })));
    const jobs = buildQueue(matches.map((m) => ({ file: m.entry.file, targets: m.targets })));
    expect(jobs.map((j) => [j.target.key, j.files.map((f) => f.name)])).toEqual([
      ['notes/text', ['a.md', 'b.md']],
      ['music/lastfm', ['c.csv']],
    ]);
  });
});

describe('unsupportedPrompt', () => {
  it('names both skills and shows the file\'s first lines', async () => {
    const s = await sampleFile(text('export.xyz', 'line one\nline two'));
    const prompt = unsupportedPrompt([s]);
    expect(prompt).toContain('import-data-export');
    expect(prompt).toContain('create-checkin-plugin');
    expect(prompt).toContain('File: export.xyz');
    expect(prompt).toContain('line one');
  });
});
