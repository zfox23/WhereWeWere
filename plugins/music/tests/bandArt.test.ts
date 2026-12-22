/**
 * Band Class pixel art: every catalog choice draws, stays in bounds, and
 * animates; colours come from album art.
 */
import { describe, expect, it } from 'vitest';
import { ACCESSORIES, HAIR_STYLES, INSTRUMENTS, KITS, MODIFIERS, OUTFITS } from '../band/catalog';
import { defaultCharacter } from '../band/state';
import { Px, hex } from '../ui/band/pixel';
import { SPRITE_H, SPRITE_W, drawSprite, poseOf } from '../ui/band/sprite';
import { SCENE_H, SCENE_W, beatOf, drawScene } from '../ui/band/scenes';
import { CORE_FRAME, ROOM_H, ROOM_W, STRIP_H, chalkLine, boardRect, chalkMarquee, drawClassroom, drawSongStrip, layoutClass, type Seat, type ClassFrame } from '../ui/band/classroom';
import { fitArt } from '../ui/band/fit';
import { fallbackPalette, paletteFromPixels } from '../ui/band/palette';

const pal = { primary: hex('#3f7fbf'), secondary: hex('#e8c547'), accent: hex('#d94f70') };
const opaque = (p: Px) => {
  let k = 0;
  for (let i = 3; i < p.data.length; i += 4) if (p.data[i]) k++;
  return k;
};
const same = (a: Px, b: Px) => a.data.every((v, i) => v === b.data[i]);

describe('band sprites', () => {
  it('draws every instrument, outfit, hair style and accessory', () => {
    const base = defaultCharacter('t');
    for (const list of [INSTRUMENTS, OUTFITS, HAIR_STYLES, ACCESSORIES]) {
      for (const item of list) {
        const c = { ...base, instrument: list === INSTRUMENTS ? item.id : base.instrument, look: { ...base.look } };
        if (list === OUTFITS) c.look.outfit = item.id;
        if (list === HAIR_STYLES) c.look.hair = item.id;
        if (list === ACCESSORIES) c.look.accessory = item.id;
        const p = drawSprite(c, pal, 0);
        expect([p.w, p.h]).toEqual([SPRITE_W, SPRITE_H]);
        expect(opaque(p)).toBeGreaterThan(150);
      }
    }
  });

  it('reads a pose from the moods and animates', () => {
    expect(poseOf([['joyful', 5], ['wistful', 2]])).toBe('bright');
    expect(poseOf([['melancholy', 4]])).toBe('low');
    expect(poseOf([])).toBe('calm');
    const c = { ...defaultCharacter('anim'), moods: [['excited', 5]] as [string, number][] };
    const frames = [0, 1, 2, 3].map((t) => drawSprite(c, pal, t));
    expect(frames.some((f) => !same(f, frames[0]))).toBe(true);
  });
});

describe('band scenes', () => {
  it('draws every kit with every modifier', () => {
    for (const kit of KITS) {
      for (const mod of MODIFIERS) {
        const c = { ...defaultCharacter(kit.id), scene: { kit: kit.id, modifiers: [mod.id] } };
        const p = drawScene(c, pal, 3);
        expect([p.w, p.h]).toEqual([SCENE_W, SCENE_H]);
        // A room fills the frame.
        expect(opaque(p)).toBe(SCENE_W * SCENE_H);
      }
    }
  });

  it('moves with the weather', () => {
    const c = { ...defaultCharacter('w'), scene: { kit: 'beach', modifiers: ['rain'] } };
    expect(same(drawScene(c, pal, 0), drawScene(c, pal, 1))).toBe(false);
  });

  it('grows every kit to fill a wide or a tall window', () => {
    const frames = [
      { w: 300, h: 120, ox: 30, oy: 12 }, // a desktop, the core left of the panel
      { w: 160, h: 330, ox: 0, oy: 18 }, // a phone, the core at the top
    ];
    for (const frame of frames) {
      for (const kit of KITS) {
        const c = { ...defaultCharacter(kit.id), scene: { kit: kit.id, modifiers: ['night', 'rain', 'neon', 'string-lights', 'poster', 'plant'] } };
        const p = drawScene(c, pal, 5, 0, null, frame);
        expect([p.w, p.h]).toEqual([frame.w, frame.h]);
        expect(opaque(p), `${kit.id} ${frame.w}×${frame.h}`).toBe(frame.w * frame.h);
      }
    }
  });

  it('counts the beat from the song, and slowly from the clock when none plays', () => {
    const on = beatOf({ phase: 6.25, amount: 0.8 }, 40);
    expect(on).toMatchObject({ on: true, n: 6, f: 0.25, t: 6.25 });
    expect(on.pulse).toBeCloseTo(0.25);
    expect(beatOf({ phase: 3, amount: 1 }, 0).pulse).toBe(1);
    expect(beatOf({ phase: 3.6, amount: 1 }, 0).pulse).toBe(0);
    for (const idle of [beatOf(null, 13), beatOf({ phase: 2, amount: 0 }, 13), beatOf({ phase: NaN, amount: 1 }, 13)]) {
      expect(idle.on).toBe(false);
      expect(idle.pulse).toBe(0);
      expect(idle.n).toBe(2);
    }
  });

  it('moves every kit with the music: on the beat and between beats differ', () => {
    for (const kit of KITS) {
      const c = { ...defaultCharacter(kit.id), scene: { kit: kit.id, modifiers: ['night', 'clear', 'natural'] } };
      const hit = drawScene(c, pal, 4, 0, { phase: 8, amount: 0.8 });
      const off = drawScene(c, pal, 4, 0, { phase: 8.5, amount: 0.8 });
      // Compare away from the dancing student, so it's the room that moved.
      let differs = false;
      for (let y = 0; y < SCENE_H && !differs; y++) for (let x = 0; x < SCENE_W && !differs; x++) {
        if (x >= 64 && x < 96 && y >= 55) continue;
        if (`${hit.get(x, y)}` !== `${off.get(x, y)}`) differs = true;
      }
      expect(differs, kit.id).toBe(true);
    }
  });

  it('keeps the student where the core puts them', () => {
    const c = { ...defaultCharacter('s'), scene: { kit: 'bedroom', modifiers: ['day', 'natural'] } };
    const core = drawScene(c, pal, 0);
    const big = drawScene(c, pal, 0, 0, null, { w: 260, h: 150, ox: 40, oy: 20 });
    // The middle of the core (the student and the floor about them) is drawn the same.
    for (let y = 60; y < 96; y++) for (let x = 64; x < 96; x++) expect(big.get(x + 40, y + 20)).toEqual(core.get(x, y));
  });
});

/** No two characters' boxes (and the labels under them) overlap. */
function apart(seats: Seat[], labelH = 10) {
  for (const a of seats)
    for (const b of seats) {
      if (a === b) continue;
      const overlapX = a.x < b.x + b.w && b.x < a.x + a.w;
      const overlapY = a.y < b.y + b.h + labelH && b.y < a.y + a.h + labelH;
      expect(overlapX && overlapY).toBe(false);
    }
}

describe('band classroom', () => {
  it('stands everyone whole in the room, apart', () => {
    for (const n of [1, 5, 9, 14, 20]) {
      const seats = layoutClass(Array.from({ length: n }, (_, i) => `s${i}`));
      expect(seats).toHaveLength(n);
      for (const s of seats) {
        expect(s.x).toBeGreaterThanOrEqual(0);
        expect(s.x + s.w).toBeLessThanOrEqual(ROOM_W);
        expect(s.labelY).toBeLessThan(ROOM_H);
        expect([s.w, s.h]).toEqual([24 * s.k, 30 * s.k]);
      }
      apart(seats);
    }
  });

  it('grows the characters to fill the floor: fewer students, bigger', () => {
    const k = (n: number) => layoutClass(Array.from({ length: n }, (_, i) => `s${i}`), [], { w: 320, h: 640, top: 20 })[0].k;
    expect(k(3)).toBeGreaterThan(k(17));
    expect(k(17)).toBeGreaterThanOrEqual(2); // a phone-shaped room: double size at least
  });

  it('ticks the metronome to the song', () => {
    const ids = ['a', 'b'];
    const students = ids.map((id) => ({ id, character: defaultCharacter(id), palette: fallbackPalette(id) }));
    const seats = layoutClass(ids);
    const left = drawClassroom('Room 2014', null, students, seats, 0, null, { phase: 4, amount: 0.8 });
    const right = drawClassroom('Room 2014', null, students, seats, 0, null, { phase: 5, amount: 0.8 });
    const board = boardRect(CORE_FRAME);
    let differs = false;
    for (let y = board.y; y < board.y + board.h; y++) for (let x = board.x; x < board.x + board.w; x++) if (`${left.get(x, y)}` !== `${right.get(x, y)}`) differs = true;
    expect(differs).toBe(true);
  });

  it('draws a frame with a highlighted student', () => {
    const ids = ['a', 'b', 'c'];
    const students = ids.map((id) => ({ id, character: defaultCharacter(id), palette: fallbackPalette(id) }));
    const seats = layoutClass(ids);
    const plain = drawClassroom('Room 2014', null, students, seats, 0, null);
    const lit = drawClassroom('Room 2014', null, students, seats, 0, 'b');
    expect([plain.w, plain.h]).toEqual([ROOM_W, ROOM_H]);
    expect(same(plain, lit)).toBe(false);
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

describe('band classroom guests', () => {
  it('puts guests at the front, the same size as everyone', () => {
    const seats = layoutClass(['a', 'b', 'c', 'd'], ['g1', 'g2']);
    expect(seats.slice(0, 2).map((s) => [s.id, s.guest])).toEqual([
      ['g1', true],
      ['g2', true],
    ]);
    expect(new Set(seats.map((s) => s.k)).size).toBe(1);
    expect(Math.max(seats[0].y, seats[1].y)).toBeLessThanOrEqual(Math.min(...seats.slice(2).map((s) => s.y)));
  });
});

describe('band classroom at any size', () => {
  const frames: ClassFrame[] = [
    { w: 480, h: 250, top: 22 }, // a wide desktop
    { w: 320, h: 640, top: 70 }, // a phone, a tall header
    { w: 320, h: 224, top: 0 },
  ];
  const students = (n: number) => Array.from({ length: n }, (_, i) => `s${i}`);

  it('stands everyone on the floor, inside the room, apart, with room for their names', () => {
    for (const f of frames) {
      for (const n of [1, 5, 9, 16, 20]) {
        const seats = layoutClass(students(n), [], f, { w: 20, h: 8 });
        expect(seats).toHaveLength(n);
        for (const s of seats) {
          expect(s.x).toBeGreaterThanOrEqual(0);
          expect(s.x + s.w).toBeLessThanOrEqual(f.w);
          expect(s.y).toBeGreaterThan(f.top + 53); // clear of the board
          expect(s.y + s.h).toBeGreaterThan(f.top + 78); // feet on the floor
          expect(s.labelY + 8).toBeLessThanOrEqual(f.h);
        }
        apart(seats, 8);
      }
    }
  });

  it('gives a tall room more rows than a wide one', () => {
    const rows = (f: ClassFrame) => new Set(layoutClass(students(16), [], f).map((s) => s.y)).size;
    expect(rows(frames[1])).toBeGreaterThan(rows(frames[0]));
  });

  it('fills the frame, ceiling and all', () => {
    for (const f of frames) {
      const ids = students(6);
      const cls = ids.map((id) => ({ id, character: defaultCharacter(id), palette: fallbackPalette(id) }));
      const p = drawClassroom('Room 2014', { title: 'A Song', artist: 'Someone' }, cls, layoutClass(ids.slice(1), ['s0'], f), 3, null, null, f);
      expect([p.w, p.h]).toEqual([f.w, f.h]);
      expect(opaque(p)).toBe(f.w * f.h);
    }
  });

  it('writes the song on the board under the room’s name', () => {
    const board = (p: Px) => {
      const out: string[] = [];
      for (let y = 10; y < 50; y++) for (let x = 96; x < 224; x++) out.push(p.get(x, y)!.join());
      return out.join('|');
    };
    const quiet = drawClassroom('Room 2014', null, [], [], 0, null);
    const a = drawClassroom('Room 2014', { title: 'First Song', artist: 'Band A' }, [], [], 0, null);
    const b = drawClassroom('Room 2014', { title: 'Second Song', artist: 'Band B' }, [], [], 0, null);
    expect(board(a)).not.toBe(board(quiet));
    expect(board(a)).not.toBe(board(b));
  });

  it('cuts long names to the board, in the chalk font’s letters', () => {
    expect(chalkLine('Café del Mar', 31)).toBe('CAFE DEL MAR');
    expect(chalkLine('A very long song title that goes on and on', 12)).toBe('A VERY LONG…');
    expect(chalkLine('  two   spaces ', 31)).toBe('TWO SPACES');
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

describe('band classroom board and strip', () => {
  it('puts the board on the wall, under the ceiling', () => {
    const f: ClassFrame = { w: 320, h: 300, top: 20 };
    const b = boardRect(f);
    expect(b.y).toBeGreaterThan(f.top);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.w).toBeLessThanOrEqual(f.w);
    const seats = layoutClass(['a', 'b', 'c'], [], f);
    for (const s of seats) expect(s.y).toBeGreaterThan(b.y + b.h);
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
