/**
 * Band Class pixel art: every catalog choice draws, fills its frame, and
 * moves with the music; rooms answer a touch; the class always fits.
 */
import { describe, expect, it } from 'vitest';
import { CATALOG, INSTRUMENTS, INSTRUMENT_FINISHES, INSTRUMENT_MODELS, KITS, LOOK_KINDS, MODIFIERS, type LookPart } from '../band/catalog';
import { defaultCharacter } from '../band/state';
import { Px, hex } from '../ui/band/pixel';
import { BODY_H, FIG_H, FIG_W, drawFigure, feelOf, figureFrame, poseOf } from '../ui/band/art/figure';
import { CORE_H, CORE_W, STAND, drawRoom, musicOf, newFlow, newVisit, passing, timeOf, touch, type Time } from '../ui/band/art/stage';
import { ROOMS, roomFor } from '../ui/band/art/rooms';
import {
  CORE_FRAME,
  STRIP_H,
  boardRect,
  buildClassroom,
  chalkLine,
  chalkMarquee,
  drawClassroom,
  drawSongStrip,
  fitClass,
  hourOf,
  layoutClass,
  wallHeight,
  type ClassFrame,
  type Seat,
} from '../ui/band/art/classroom';
import { fitArt } from '../ui/band/fit';
import { fallbackPalette, paletteFromPixels } from '../ui/band/palette';

const pal = { primary: hex('#3f7fbf'), secondary: hex('#e8c547'), accent: hex('#d94f70') };
const opaque = (p: Px) => {
  let k = 0;
  for (let i = 3; i < p.data.length; i += 4) if (p.data[i] === 255) k++;
  return k;
};
const same = (a: Px, b: Px) => Buffer.compare(Buffer.from(a.data.buffer), Buffer.from(b.data.buffer)) === 0;
const still = { step: 0, size: 0 } as const;
const loud = (phase: number, clock = 40) => musicOf({ phase, amount: 1, bass: 0.9, mids: 0.8, highs: 0.8, energy: 0.9 }, clock);

describe('band figures', () => {
  it('draws every instrument in every design and finish, and every part of a look, whole', () => {
    const base = defaultCharacter('t');
    const draws = [
      ...INSTRUMENTS.flatMap((i) => INSTRUMENT_MODELS.map((m) => ({ ...base, instrument: i.id, look: { ...base.look, model: m.id } }))),
      ...INSTRUMENT_FINISHES.map((f) => ({ ...base, instrument: 'electric-guitar', look: { ...base.look, finish: f.id } })),
      ...(Object.keys(LOOK_KINDS) as LookPart[]).flatMap((part) => CATALOG[LOOK_KINDS[part]].map((i) => ({ ...base, instrument: 'none', look: { ...base.look, [part]: i.id } }))),
    ];
    for (const c of draws) {
      const p = drawFigure(c, pal, still);
      expect([p.w, p.h]).toEqual([FIG_W, FIG_H]);
      expect(opaque(p)).toBeGreaterThan(900);
    }
  });

  it('shows a difference for each choice in the wardrobe', () => {
    const base = defaultCharacter('t');
    const c = { ...base, instrument: 'none', look: { ...base.look, outfit: 'tee', hair: 'short', accessory: 'none', build: 'average', height: 'medium', bottom: 'jeans', shoes: 'trainers' } };
    for (const part of ['build', 'height', 'bottom', 'shoes', 'layer', 'pattern', 'facialHair', 'hair', 'accessory'] as LookPart[]) {
      const looks = CATALOG[LOOK_KINDS[part]].map((i) => drawFigure({ ...c, look: { ...c.look, [part]: i.id } }, pal, still));
      looks.forEach((a, i) => looks.slice(i + 1).forEach((b, j) => expect(same(a, b), `${part} ${i} ${i + 1 + j}`).toBe(false)));
    }
  });

  it('reads a mood from the words', () => {
    expect(poseOf([['joyful', 5], ['wistful', 2]])).toBe('bright');
    expect(poseOf([['melancholy', 4]])).toBe('low');
    expect(poseOf([])).toBe('calm');
  });

  it('dances in eight poses over two beats, bigger when it is loud, and idles otherwise', () => {
    expect(feelOf(4, 0.9, 1, 0)).toMatchObject({ step: 0, size: 2 });
    expect(feelOf(5.5, 0.2, 1, 0)).toMatchObject({ step: 6, size: 1 });
    expect(feelOf(5.5, null, 1, 0).size).toBe(0);
    const c = defaultCharacter('dance');
    const poses = new Set([0, 1, 2, 3, 4, 5, 6, 7].map((step) => Buffer.from(drawFigure(c, pal, { step, size: 2 }).data.buffer).toString('base64')));
    expect(poses.size).toBeGreaterThan(3);
    // The same pose is drawn once and kept.
    expect(figureFrame(c, pal, { step: 1, size: 1 })).toBe(figureFrame(c, pal, { step: 1, size: 1 }));
  });
});

// (Every room is painted several times over: more than the usual five seconds on a slow machine.)
describe('band rooms', { timeout: 60_000 }, () => {
  const student = (kit: string, ...modifiers: string[]) => ({ ...defaultCharacter(kit), scene: { kit, modifiers } });
  const TIMES: Time[] = ['dawn', 'day', 'dusk', 'night'];

  it('has a room for every kit, painted differently at each hour', () => {
    expect(Object.keys(ROOMS).sort()).toEqual(KITS.map((k) => k.id).sort());
    for (const kit of KITS) {
      const hours = TIMES.map((t) => drawRoom(roomFor(student(kit.id, t), pal, 1), null, musicOf(null, 3)));
      for (const p of hours) {
        expect([p.w, p.h]).toEqual([CORE_W, CORE_H]);
        expect(opaque(p), kit.id).toBe(CORE_W * CORE_H);
      }
      hours.forEach((a, i) => hours.slice(i + 1).forEach((b) => expect(same(a, b), kit.id).toBe(false)));
    }
  });

  it('shows every modifier, indoors and out', () => {
    for (const kit of ['bedroom', 'beach']) {
      const plain = drawRoom(roomFor(student(kit, 'night'), pal, 1), null, musicOf(null, 3));
      for (const m of MODIFIERS.filter((x) => !['night', 'clear', 'natural'].includes(x.id))) {
        const p = drawRoom(roomFor(student(kit, ...(m.group === 'time' ? [m.id] : ['night', m.id])), pal, 1), null, musicOf(null, 3));
        expect(opaque(p)).toBe(CORE_W * CORE_H);
        if (m.id !== 'shooting-stars') expect(same(p, plain), `${kit} ${m.id}`).toBe(false);
      }
    }
  });

  it('grows every room to fill a wide or a tall window', () => {
    for (const frame of [
      { w: 640, h: 360, ox: 20, oy: 40 }, // a desktop, the core left of the panel
      { w: 480, h: 620, ox: 0, oy: 18 }, // a phone, the core at the top
    ]) {
      for (const kit of KITS) {
        const c = student(kit.id, 'night', 'rain', 'neon', 'string-lights', 'poster', 'plant');
        const p = drawRoom(roomFor(c, pal, 5, frame), { character: c, pal }, loud(8.1));
        expect([p.w, p.h]).toEqual([frame.w, frame.h]);
        expect(opaque(p), `${kit.id} ${frame.w}×${frame.h}`).toBe(frame.w * frame.h);
      }
    }
  });

  it('moves every room with the music, away from the student: on the beat and between, loud and quiet', () => {
    for (const kit of KITS) {
      const room = roomFor(student(kit.id, 'night'), pal, 1);
      const at = (phase: number, energy: number) =>
        drawRoom(room, null, musicOf({ phase, amount: 1, bass: energy, mids: energy, highs: energy, energy }, 40));
      expect(same(at(8, 0.9), at(8.5, 0.9)), kit.id).toBe(false);
      expect(same(at(8, 0.9), at(8, 0.1)), kit.id).toBe(false);
    }
  });

  it('gives every room things to touch; what is switched stays switched for the visit', () => {
    for (const kit of KITS) {
      const c = student(kit.id, 'night');
      const visit = newVisit();
      const before = roomFor(c, pal, 1, undefined, visit);
      expect(before.c.touch.length, kit.id).toBeGreaterThan(1);
      const flips = before.c.touch.filter((z) => z.kind === 'flip');
      expect(flips.length, kit.id).toBeGreaterThan(0);
      const m = musicOf(null, 100);
      const was = drawRoom(before, null, m);
      touch(visit, flips[0], 'night', 1);
      const after = drawRoom(roomFor(c, pal, 1, undefined, visit), null, m);
      expect(same(after, was), `${kit.id} ${flips[0].id}`).toBe(false);
      touch(visit, flips[0], 'night', 2);
      expect(visit.flipped[flips[0].id]).toBe(false);
      expect(visit.rev).toBe(2);
    }
  });

  it('moves the hour on when the sun or moon is touched, all the way round', () => {
    const c = student('beach', 'dusk');
    const visit = newVisit();
    expect(timeOf(c, visit)).toBe('dusk');
    for (const next of ['night', 'dawn', 'day', 'dusk']) {
      const sky = roomFor(c, pal, 1, undefined, visit).c.touch.find((z) => z.kind === 'sky')!;
      expect(sky).toBeTruthy();
      touch(visit, sky, timeOf(c, visit), 5);
      expect(timeOf(c, visit)).toBe(next);
    }
  });

  it('stands the student in the same place whatever the window', () => {
    const c = student('bedroom', 'day');
    const frame = { w: 640, h: 360, ox: 40, oy: 20 };
    const m = musicOf(null, 0);
    const box = (p: Px, q: Px) => {
      // Where the student changes the picture.
      let [l, r, b] = [Infinity, -Infinity, -Infinity];
      for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (`${p.get(x, y)}` !== `${q.get(x, y)}`) [l, r, b] = [Math.min(l, x), Math.max(r, x), Math.max(b, y)];
      return [l, r, b];
    };
    const core = roomFor(c, pal, 1);
    const big = roomFor(c, pal, 1, frame);
    const who = { character: c, pal };
    const a = box(drawRoom(core, who, m), drawRoom(core, null, m));
    const b = box(drawRoom(big, who, m), drawRoom(big, null, m));
    expect(b).toEqual([a[0] + 40, a[1] + 40, a[2] + 20]);
    expect(a[2]).toBeGreaterThanOrEqual(STAND[1]);
  });
});

describe('the music as a room feels it', () => {
  it('drifts with nothing playing, and beats with a song', () => {
    const idle = musicOf(null, 10);
    expect(idle).toMatchObject({ on: false, pulse: 0, energy: 0, bass: 0 });
    expect(idle.since('lamp')).toBe(Infinity);
    expect(loud(3).pulse).toBeGreaterThan(0.9);
    expect(loud(3.6).pulse).toBe(0);
    expect(musicOf(null, 10, { lamp: 8 }).since('lamp')).toBe(2);
  });

  it('still hears the levels of a song without a steady beat, but doesn’t dance', () => {
    const m = musicOf({ phase: null, amount: 1, bass: 0.5, mids: 0.5, highs: 0.5, energy: 0.8 }, 10);
    expect(m.on).toBe(false);
    expect(m.pulse).toBe(0);
    expect(m.energy).toBeCloseTo(0.8);
  });
});

describe('things that travel through a room', { timeout: 60_000 }, () => {
  const student = (kit: string, ...modifiers: string[]) => ({ ...defaultCharacter(kit), scene: { kit, modifiers } });
  const hear = (phase: number | null, energy: number) => ({ phase, amount: 1, bass: energy, mids: energy, highs: 0.5, energy });
  /** How many pixels are plainly different. */
  const moved = (a: Px, b: Px) => {
    let k = 0;
    for (let i = 0; i < a.data.length; i += 4) if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > 90) k++;
    return k;
  };

  it('speeds up with the song without jumping, however long the page has been open', () => {
    const flow = newFlow();
    let last = musicOf(hear(0, 0.5), 5000, {}, flow);
    for (let i = 1; i < 200; i++) {
      const m = musicOf(hear(i / 12, i % 2 ? 0.9 : 0.1), 5000 + i / 24, {}, flow);
      expect(m.ran.energy - last.ran.energy).toBeGreaterThan(0);
      expect(m.ran.energy - last.ran.energy).toBeLessThan(0.05);
      expect(m.roll - last.roll).toBeCloseTo(1 / 12);
      last = m;
    }
  });

  it('rolls on across a change of song, a stop, and a while hidden', () => {
    const flow = newFlow();
    let roll = 0;
    let clock = 100;
    for (const phase of [40, 40.1, -0.3, -0.2, null, null, 12, 12.1]) {
      const m = musicOf(phase === null ? null : hear(phase, 0.5), (clock += 0.05), {}, flow);
      expect(m.roll - roll).toBeGreaterThanOrEqual(0);
      expect(m.roll - roll).toBeLessThan(0.2);
      roll = m.roll;
    }
    expect(musicOf(hear(90, 0.5), clock + 600, {}, flow).roll - roll).toBeLessThanOrEqual(1);
  });

  it('keeps everything in its place when only the energy flickers', () => {
    for (const [kit, ...mods] of [['beach', 'day'], ['beach', 'day', 'rain'], ['train', 'day'], ['rooftop', 'day'], ['space', 'day'], ['bedroom', 'day'], ['diner', 'day'], ['rink', 'day'], ['square', 'day'], ['harbor', 'day'], ['reef', 'day'], ['hills', 'day'], ['waterfall', 'day']]) {
      const room = roomFor(student(kit, ...mods), pal, 1);
      const at = (energy: number) => drawRoom(room, null, { ...musicOf(hear(8.7, energy), 5000), bass: 0.5, mids: 0.5, highs: 0.5 });
      expect(moved(at(0.52), at(0.55)), `${kit} ${mods}`).toBeLessThan(150);
    }
  });

  it('draws every room before a song’s first beat', () => {
    for (const kit of KITS) for (const time of ['day', 'night']) {
      const room = roomFor(student(kit.id, time), pal, 1);
      for (const phase of [-0.4, -1.7, -3.2]) expect(() => drawRoom(room, null, loud(phase)), `${kit.id} ${time} ${phase}`).not.toThrow();
    }
  });

  it('ends a touch where things would have been anyway', () => {
    for (const [kit, id, lasts] of [['carnival', 'wheel', 8], ['club', 'ball', 3], ['library', 'globe', 3], ['rooftop', 'fan', 2], ['harbor', 'gull', 8], ['arcade', 'claw', 6]] as [string, string, number][]) {
      const room = roomFor(student(kit, 'day'), pal, 1);
      const at = (since: number) => drawRoom(room, null, musicOf(null, 500, { [id]: 500 - since }));
      expect(moved(at(lasts / 2), at(lasts + 0.001)), `${kit} ${id} moves`).toBeGreaterThan(5);
      expect(moved(at(lasts - 0.001), at(lasts + 0.001)), `${kit} ${id} ends`).toBeLessThan(kit === 'arcade' ? 250 : 40);
    }
  });

  it('sends one train through at a time', () => {
    const own = (clock: number, touched?: number) => passing(musicOf(null, clock, touched === undefined ? {} : { board: touched }), 'board', 34, 8);
    expect(own(36)).toBe(2);
    expect(own(50)).toBe(Infinity);
    expect(own(50, 49)).toBe(1);
    // The touched one leaves at 38; the one that would be half way by then doesn't appear.
    expect(own(39, 30)).toBe(Infinity);
    expect(own(70, 30)).toBe(2);
  });
});

describe('band palette', () => {
  it('takes the most common distinct colours of the art', () => {
    const px: number[] = [];
    for (let i = 0; i < 600; i++) px.push(200, 40, 40, 255);
    for (let i = 0; i < 300; i++) px.push(30, 90, 200, 255);
    for (let i = 0; i < 100; i++) px.push(240, 220, 60, 255);
    const p = paletteFromPixels(px, 'x');
    expect(p.primary.map(Math.round)).toEqual([200, 40, 40]);
    expect(p.secondary.map(Math.round)).toEqual([30, 90, 200]);
    expect(p.accent.map(Math.round)).toEqual([240, 220, 60]);
  });

  it('falls back to colours from the id', () => {
    expect(paletteFromPixels([], 'abc')).toEqual(fallbackPalette('abc'));
    expect(fallbackPalette('abc')).toEqual(fallbackPalette('abc'));
  });
});

/** No two characters' boxes (and the labels under them) overlap. */
function apart(seats: Seat[], labelH: number) {
  for (const a of seats)
    for (const b of seats) {
      if (a === b) continue;
      const overlapX = a.x < b.x + b.w && b.x < a.x + a.w;
      const overlapY = a.y < b.labelY + labelH && b.y < a.labelY + labelH;
      expect(overlapX && overlapY).toBe(false);
    }
}

describe('band classroom', () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `s${i}`);
  const LABEL = { w: 80, h: 27 };
  const screens: [string, number, number, number, number][] = [
    ['laptop', 1366, 600, 56, 1],
    ['desktop', 1920, 960, 64, 1],
    ['big retina', 2560, 1300, 64, 2],
    ['phone', 390, 750, 48, 3],
    ['tablet', 820, 1080, 56, 2],
  ];

  it('fits everyone in any window: whole, apart, inside, feet on the floor, clear of the board’s words', () => {
    for (const [name, w, h, head, dpr] of screens) {
      for (const n of [1, 5, 9, 14, 20]) {
        const f = fitClass(w, h, head, n, dpr, LABEL);
        // Whole device pixels to an art pixel, so they stay crisp.
        expect(Number.isInteger(Math.round(f.scale * dpr * 1000) / 1000)).toBe(true);
        expect(f.frame.w * f.scale).toBeGreaterThanOrEqual(w);
        expect(f.frame.h * f.scale).toBeGreaterThanOrEqual(h);
        const seats = layoutClass(ids(n), [], f.frame, f.label, f.maxK);
        expect(seats).toHaveLength(n);
        for (const s of seats) {
          expect(s.x, name).toBeGreaterThanOrEqual(0);
          expect(s.x + s.w).toBeLessThanOrEqual(f.frame.w);
          expect(s.h).toBe(BODY_H * s.k);
          expect(s.y).toBeGreaterThan(f.frame.top + 73);
          expect(s.feet, `${name} ${n}`).toBeGreaterThanOrEqual(f.frame.top + wallHeight(f.frame));
          expect(s.labelY + f.label.h).toBeLessThanOrEqual(f.frame.h + 1);
        }
        apart(seats, f.label.h);
      }
    }
  });

  it('gives a tall room more rows than a wide one', () => {
    const rows = (w: number, h: number, dpr: number) => {
      const f = fitClass(w, h, 50, 16, dpr, LABEL);
      return new Set(layoutClass(ids(16), [], f.frame, f.label, f.maxK).map((s) => s.y)).size;
    };
    expect(rows(390, 750, 3)).toBeGreaterThan(rows(1920, 960, 1));
  });

  it('puts guests nearest the board, the same size as everyone', () => {
    const seats = layoutClass(['a', 'b', 'c', 'd', 'e', 'f', 'g'], ['g1', 'g2']);
    expect(seats.slice(0, 2).map((s) => [s.id, s.guest])).toEqual([
      ['g1', true],
      ['g2', true],
    ]);
    expect(new Set(seats.map((s) => s.k)).size).toBe(1);
    expect(Math.max(seats[0].y, seats[1].y)).toBeLessThanOrEqual(Math.min(...seats.slice(2).map((s) => s.y)));
  });

  const cast = (list: string[]) => list.map((id) => ({ id, character: defaultCharacter(id), palette: fallbackPalette(id) }));
  const accents = [pal.primary, pal.secondary, pal.accent, hex('#3fae7a'), hex('#7a4fd0')];

  it('fills its frame at every hour, wide or narrow', () => {
    for (const frame of [CORE_FRAME, { w: 683, h: 300, top: 28 }, { w: 300, h: 560, top: 40 }] as ClassFrame[]) {
      const hours = (['dawn', 'day', 'dusk', 'night'] as Time[]).map((t) =>
        drawClassroom(buildClassroom(frame, t, accents), 'Room 2014', { title: 'A Song', artist: 'Someone' }, cast(ids(6)), layoutClass(ids(6), [], frame), loud(4.1)),
      );
      for (const p of hours) {
        expect([p.w, p.h]).toEqual([frame.w, frame.h]);
        expect(opaque(p)).toBe(frame.w * frame.h);
      }
      hours.forEach((a, i) => hours.slice(i + 1).forEach((b) => expect(same(a, b)).toBe(false)));
    }
  });

  it('reads the hour from the clock', () => {
    const at = (h: number) => hourOf(new Date(2026, 5, 1, h, 30));
    expect([2, 6, 12, 18, 22].map(at)).toEqual(['night', 'dawn', 'day', 'dusk', 'night']);
  });

  it('lights up who is pointed at, and they glance at the cursor', () => {
    const room = buildClassroom(CORE_FRAME, 'day', accents);
    const seats = layoutClass(ids(3));
    const draw = (hovered: string | null, cursor: { x: number; y: number } | null) => drawClassroom(room, 'Room', null, cast(ids(3)), seats, musicOf(null, 2), hovered, cursor);
    expect(same(draw(null, null), draw('s1', null))).toBe(false);
    expect(same(draw(null, null), draw(null, { x: 0, y: 200 }))).toBe(false);
  });

  it('answers a touch: lamps switch, a window moves the hour on, the rest just move', () => {
    const visit = newVisit();
    const day = buildClassroom(CORE_FRAME, 'day', accents, visit);
    const find = (id: string) => day.touch.find((z) => z.id === id)!;
    touch(visit, find('lamp-0'), day.time, 1);
    expect(buildClassroom(CORE_FRAME, 'day', accents, visit).lamps.map((l) => l.on)).toEqual([true, ...day.lamps.slice(1).map(() => false)]);
    touch(visit, find('sky'), day.time, 1);
    expect(buildClassroom(CORE_FRAME, 'day', accents, visit).time).toBe('dusk');
    const quiet = drawClassroom(day, 'Room', null, [], [], musicOf(null, 50));
    for (const z of day.touch.filter((t) => t.kind === 'poke' && t.id !== 'clock')) {
      expect(same(drawClassroom(day, 'Room', null, [], [], musicOf(null, 50, { [z.id]: 49.6 })), quiet), z.id).toBe(false);
    }
  });

  it('writes the song on the board under the room’s name, and ticks the metronome to it', () => {
    const b = boardRect(CORE_FRAME);
    const room = buildClassroom(CORE_FRAME, 'day', accents);
    const board = (song: { title: string; artist: string } | null, m = musicOf(null, 0)) => {
      const p = drawClassroom(room, 'Room 2014', song, [], [], m);
      const out: string[] = [];
      for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) out.push(`${p.get(x, y)}`);
      return out.join('|');
    };
    const one = { title: 'First Song', artist: 'Band A' };
    expect(board(one)).not.toBe(board(null));
    expect(board(one)).not.toBe(board({ title: 'Second Song', artist: 'Band B' }));
    expect(board(one, loud(4))).not.toBe(board(one, loud(5)));
    expect(b.y).toBeGreaterThan(CORE_FRAME.top);
    expect(b.x + b.w).toBeLessThanOrEqual(CORE_FRAME.w);
  });

  it('cuts long names to the board, in the chalk font’s letters', () => {
    expect(chalkLine('Café del Mar', 31)).toBe('CAFE DEL MAR');
    expect(chalkLine('A very long song title that goes on and on', 12)).toBe('A VERY LONG…');
    expect(chalkLine('  two   spaces ', 31)).toBe('TWO SPACES');
  });

  it('slides a long line past like a marquee, and centres a short one', () => {
    const at = (tick: number, s: string) => {
      const p = new Px(40, 5);
      chalkMarquee(p, 0, 0, 40, s, [255, 255, 255], 1, tick);
      return p;
    };
    const long = 'A SONG FAR TOO LONG FOR THIS BOARD';
    expect(same(at(0, long), at(10, long))).toBe(true); // resting at its start
    expect(same(at(20, long), at(30, long))).toBe(false); // then sliding
    expect(same(at(0, 'SHORT'), at(40, 'SHORT'))).toBe(true);
  });

  it('shows the playing song in a strip', () => {
    const quiet = drawSongStrip(null, 98, 0);
    const playing = drawSongStrip({ title: 'Song', artist: 'Band' }, 98, 0);
    expect([playing.w, playing.h]).toEqual([98, STRIP_H]);
    expect(same(quiet, playing)).toBe(false);
  });
});

describe('fitting art to a window', () => {
  it('scales the core to fit the free part, and grows the art to cover the rest', () => {
    // A 1440×800 desktop with a 420 px panel on the right.
    const f = fitArt(160, 100, 1440, 800, { x: 0, y: 0, w: 1020, h: 800 }, 1);
    expect(f.scale).toBe(6); // 1020/160 = 6.4, whole pixels
    expect(f.w * f.scale).toBeGreaterThanOrEqual(1440);
    expect(f.h * f.scale).toBeGreaterThanOrEqual(800);
    // The core is centred in the free part.
    expect(Math.abs(f.ox + 80 - 1020 / 2 / f.scale)).toBeLessThanOrEqual(1);
    expect(f.oy + 100).toBeLessThanOrEqual(f.h);
  });

  it('keeps a phone’s room in its top part', () => {
    const f = fitArt(160, 100, 390, 760, { x: 0, y: 40, w: 390, h: 280 }, 3);
    // A little wider than the core: each art pixel is a whole number of device pixels.
    expect(f.w).toBeGreaterThanOrEqual(160);
    expect(f.w).toBeLessThan(176);
    expect(f.oy * f.scale).toBeGreaterThanOrEqual(40);
    expect((f.oy + 100) * f.scale).toBeLessThanOrEqual(320 + f.scale);
    expect(f.h * f.scale).toBeGreaterThanOrEqual(760);
  });

  it('never draws smaller than the core', () => {
    const f = fitArt(320, 224, 200, 100);
    expect(f.w).toBeGreaterThanOrEqual(320);
    expect(f.h).toBeGreaterThanOrEqual(224);
  });
});

