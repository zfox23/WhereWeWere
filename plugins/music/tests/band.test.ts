import { describe, expect, it } from 'vitest';
import { detectEras, segmentSpan, type MonthFeatures } from '../band/eras';
import {
  defaultCharacter,
  editedFieldsOf,
  monthRange,
  sanitizeCatalog,
  sanitizeCharacter,
  sanitizeGuest,
  sanitizeSegments,
  sanitizeState,
  sanitizeLore,
} from '../band/state';
import { CATALOG, KITS, MODIFIER_GROUPS, cleanModifiers, cleanExtras } from '../band/catalog';

/** Months of one taste: `artists` share the plays evenly. */
function stretch(from: string, to: string, artists: string[], plays = 120, genre?: string): MonthFeatures[] {
  return monthRange(from, to).map((month) => {
    const features: Record<string, number> = {};
    for (const a of artists) features[`a:${a}`] = plays / artists.length;
    if (genre) features[`g:${genre}`] = plays * 0.5;
    return { month, plays, features };
  });
}

describe('detectEras', () => {
  it('cuts where the music changes', () => {
    const months = [
      ...stretch('2015-01', '2015-08', ['north', 'south'], 120, 'folk'),
      ...stretch('2015-09', '2016-04', ['neon', 'grid'], 120, 'synth'),
      ...stretch('2016-05', '2016-12', ['brass', 'reed'], 120, 'jazz'),
    ];
    const eras = detectEras(months, { minEras: 3, maxEras: 3 });
    expect(eras.map((e) => [e.start, e.kind])).toEqual([
      ['2015-01', 'era'],
      ['2015-09', 'era'],
      ['2016-05', 'era'],
    ]);
    expect(eras[0].id).toBe('e-2015-01');
  });

  it('aims for 8 to 20 students on a long history', () => {
    const tastes = Array.from({ length: 12 }, (_, i) => [`artist${i}a`, `artist${i}b`]);
    const months = tastes.flatMap((t, i) => {
      const y = 2010 + i;
      return stretch(`${y}-01`, `${y}-12`, t, 100 + i * 7);
    });
    const eras = detectEras(months).filter((e) => e.kind === 'era');
    expect(eras.length).toBeGreaterThanOrEqual(8);
    expect(eras.length).toBeLessThanOrEqual(20);
  });

  it('cuts at a broad change in what was played, not at one artist\'s binge', () => {
    // Half the regulars change in 2019-09; from 2020-05 one newcomer takes half the plays.
    const before = Array.from({ length: 24 }, (_, i) => `regular${i}`);
    const after = [...before.slice(0, 12), ...Array.from({ length: 12 }, (_, i) => `later${i}`)];
    const months = [
      ...stretch('2019-01', '2019-08', before, 240),
      ...stretch('2019-09', '2020-04', after, 240),
      ...stretch('2020-05', '2020-12', after, 240).map((m) => ({ ...m, plays: 480, features: { ...m.features, 'a:newcomer': 240 } })),
    ];
    const eras = detectEras(months, { minEras: 2, maxEras: 2 });
    expect(eras.map((e) => e.start)).toEqual(['2019-01', '2019-09']);
  });

  it('turns a long quiet stretch into an interlude', () => {
    const months = [
      ...stretch('2018-01', '2018-06', ['a'], 150),
      ...stretch('2018-07', '2018-12', ['x'], 1),
      ...stretch('2019-01', '2019-06', ['b'], 150),
    ];
    const segs = detectEras(months, { minEras: 2 });
    expect(segs.find((s) => s.start === '2018-07')?.kind).toBe('interlude');
    expect(segs.filter((s) => s.kind === 'era').length).toBeGreaterThanOrEqual(2);
  });

  it('never has eras shorter than two months, and handles tiny histories', () => {
    expect(detectEras([])).toEqual([]);
    expect(detectEras(stretch('2020-03', '2020-03', ['a']))).toEqual([{ id: 'e-2020-03', start: '2020-03', kind: 'era' }]);
    const months = stretch('2020-01', '2021-12', ['a', 'b', 'c']).map((m, i) => ({ ...m, features: { [`a:${i % 3}`]: 50 } }));
    const segs = detectEras(months);
    for (let i = 0; i < segs.length - 1; i++) {
      expect(monthRange(segs[i].start, segs[i + 1].start).length - 1).toBeGreaterThanOrEqual(2);
    }
  });

  it('spans run to the next segment, the last to the last month', () => {
    const segs = [
      { id: 'a', start: '2020-01', kind: 'era' as const },
      { id: 'b', start: '2020-05', kind: 'era' as const },
    ];
    expect(segmentSpan(segs, 0, '2021-02')).toEqual({ start: '2020-01', end: '2020-04' });
    expect(segmentSpan(segs, 1, '2021-02')).toEqual({ start: '2020-05', end: '2021-02' });
  });
});

describe('band state', () => {
  it('gives every id a stable, valid default look', () => {
    const a = defaultCharacter('e-2019-04');
    expect(defaultCharacter('e-2019-04')).toEqual(a);
    expect(sanitizeCharacter(a, a)).toEqual(a);
    expect(CATALOG.kits.some((k) => k.id === a.scene.kit)).toBe(true);
  });

  it('keeps what is valid and falls back field by field', () => {
    const base = defaultCharacter('x');
    const c = sanitizeCharacter(
      {
        name: '  Juniper\u0007 Vale ',
        instrument: 'kazoo',
        look: { outfit: 'hoodie', skin: 99 },
        scene: { kit: 'beach', modifiers: ['night', 'day', 'rain', 'plant', 'cat', 'dog', 'lamp', 'books', 'nope'] },
        moods: [['Restless', 4], ['restless', 2], ['calm', 9]],
        sections: { who: 'Sits at the back.\r\nHums.' },
        edited: ['name', 'bogus'],
      },
      base,
    );
    expect(c.name).toBe('Juniper  Vale');
    expect(c.instrument).toBe(base.instrument);
    expect(c.look.outfit).toBe('hoodie');
    expect(c.look.skin).toBe(base.look.skin);
    expect(c.scene).toEqual({ kit: 'beach', modifiers: ['night', 'rain', 'plant', 'cat', 'dog', 'lamp'] });
    expect(c.moods).toEqual([['restless', 4], ['calm', 5]]);
    expect(c.sections.who).toBe('Sits at the back.\nHums.');
    expect(c.edited).toEqual(['name']);
  });

  it('marks the fields a user edit touches', () => {
    expect(editedFieldsOf({ name: 'a', sections: { life: 'b' }, note: 'c' })).toEqual(['name', 'life']);
  });

  it('cleans segments: sorted, unique, no interludes in a row', () => {
    expect(
      sanitizeSegments([
        { id: 'b', start: '2020-05', kind: 'interlude' },
        { id: 'a', start: '2020-01', kind: 'era' },
        { id: 'c', start: '2020-07', kind: 'interlude' },
        { id: 'a', start: '2021-01' },
        { id: 'BAD', start: '2021-02' },
        { id: 'd', start: '2020-05' },
      ]),
    ).toEqual([
      { id: 'a', start: '2020-01', kind: 'era' },
      { id: 'b', start: '2020-05', kind: 'interlude' },
    ]);
    expect(sanitizeSegments([])).toBeNull();
  });

  it('cleans guests and catalog overrides', () => {
    expect(sanitizeGuest({ id: 'g-1', from: '2020-02-10', to: '2020-01-01', songs: ['k1', 'k1'], artists: [' Band '] })).toEqual({
      id: 'g-1',
      from: '2020-01-01',
      to: '2020-02-10',
      songs: ['k1'],
      artists: ['Band'],
    });
    expect(sanitizeGuest({ id: 'g-1', from: '2020-02-30', to: '2020-03-01', songs: ['k'] })).toBeNull();
    expect(sanitizeGuest({ id: 'g-1', from: '2020-01-01', to: '2020-03-01' })).toBeNull();
    expect(sanitizeCatalog({ kits: { beach: { off: true, label: ' Shore ', extra: 1 }, moon: { off: true } }, nope: {} })).toEqual({
      kits: { beach: { off: true, label: 'Shore' } },
    });
  });

  it('reads any stored document', () => {
    expect(sanitizeState(null)).toEqual({ title: null, subtitle: null, segments: null, characters: {}, guests: [], catalog: {}, lore: null });
    const s = sanitizeState({ title: 'Room 9', characters: { 'e-2020-01': { name: 'Ana' }, 'Bad Id': {} } });
    expect(Object.keys(s.characters)).toEqual(['e-2020-01']);
    expect(s.characters['e-2020-01'].name).toBe('Ana');
  });
});

describe('band catalog', () => {
  it('has unique ids in every list, and hundreds of rooms', () => {
    for (const items of Object.values(CATALOG)) expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    const [time, weather, light, props] = MODIFIER_GROUPS;
    // Rooms: kit × time × weather × light × up to 4 props (only counting 0–1 props here).
    const rooms = KITS.length * time.items.length * weather.items.length * light.items.length * (1 + props.items.length);
    expect(rooms).toBeGreaterThan(500);
  });

  it('caps modifiers per group', () => {
    expect(cleanModifiers(['dawn', 'dusk', 'snow', 'fog', 'neon'])).toEqual(['dawn', 'snow', 'neon']);
    expect(cleanModifiers('dawn')).toEqual([]);
  });
});

import { mergeWithNext, monthsOf, moveBoundary, splitSegment, toggleKind } from '../band/edit';

describe('era edits', () => {
  const segs = [
    { id: 'a', start: '2020-01', kind: 'era' as const },
    { id: 'b', start: '2020-05', kind: 'era' as const },
    { id: 'c', start: '2020-09', kind: 'interlude' as const },
  ];
  it('splits inside a segment only', () => {
    expect(splitSegment(segs, 'a', '2020-03', '2020-12').map((s) => [s.id, s.start])).toEqual([
      ['a', '2020-01'],
      ['e-2020-03', '2020-03'],
      ['b', '2020-05'],
      ['c', '2020-09'],
    ]);
    expect(splitSegment(segs, 'a', '2020-05', '2020-12')).toBe(segs);
    expect(splitSegment(segs, 'c', '2021-01', '2020-12')).toBe(segs);
  });
  it('merges, toggles and moves boundaries within their neighbours', () => {
    expect(mergeWithNext(segs, 'a').map((s) => s.id)).toEqual(['a', 'c']);
    expect(mergeWithNext(segs, 'c')).toBe(segs);
    expect(toggleKind(segs, 'c')[2].kind).toBe('era');
    expect(moveBoundary(segs, 1, '2019-01', '2020-12')[1].start).toBe('2020-02');
    expect(moveBoundary(segs, 1, '2020-12', '2020-12')[1].start).toBe('2020-08');
    expect(moveBoundary(segs, 2, '2021-06', '2020-12')[2].start).toBe('2020-12');
    expect(monthsOf(segs, 0, '2020-12')).toEqual(['2020-01', '2020-02', '2020-03', '2020-04']);
    expect(monthsOf(segs, 2, '2020-12')).toEqual(['2020-09', '2020-10', '2020-11', '2020-12']);
  });
});

describe('the class’s shared fiction', () => {
  it('keeps what’s usable and drops the rest', () => {
    expect(sanitizeLore(null)).toBeNull();
    expect(sanitizeLore({ premise: '  ' })).toBeNull();
    expect(sanitizeLore({ premise: 'A door.', threads: ['a fork', 3, ''], members: { 'e-1': { name: 'Ash', setting: 'Leeds', anchors: ['A move.', 4, ' '] }, 'Bad Id': { name: 'x' }, 'e-2': 'no' } })).toEqual({
      premise: 'A door.',
      threads: ['a fork'],
      members: { 'e-1': { name: 'Ash', setting: 'Leeds', arc: '', twist: '', ties: '', anchors: ['A move.'] } },
    });
  });
});

describe('the wardrobe', () => {
  it('gives students saved before it a whole look, and keeps what they had', () => {
    const old = { look: { outfit: 'robe', hair: 'bun', hairColor: 'grey', accessory: 'glasses', skin: 3 } };
    const c = sanitizeCharacter(old, defaultCharacter('e-2015-01'));
    expect(c.look).toMatchObject({ ...old.look, layer: 'none', pattern: 'plain', extras: [], hairColor2: 'none', model: 'classic', finish: 'album' });
    expect(['slim', 'average', 'broad', 'round', 'curvy']).toContain(c.look.build);
  });

  it('wears one thing in each place', () => {
    expect(cleanExtras(['beanie', 'chain', 'choker', 'freckles', 'nope'], 'cap')).toEqual(['chain', 'freckles']);
    expect(cleanExtras(['cap', 'none'], 'cap')).toEqual([]);
  });
});
