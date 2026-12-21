/**
 * Band Class pixel art: every catalog choice draws, stays in bounds, and
 * animates; colours come from album art.
 */
import { describe, expect, it } from 'vitest';
import { ACCESSORIES, HAIR_STYLES, INSTRUMENTS, KITS, MODIFIERS, OUTFITS } from '../band/catalog';
import { defaultCharacter } from '../band/state';
import { Px, hex } from '../ui/band/pixel';
import { SPRITE_H, SPRITE_W, drawSprite, poseOf } from '../ui/band/sprite';
import { SCENE_H, SCENE_W, drawScene } from '../ui/band/scenes';
import { ROOM_H, ROOM_W, STRIP_H, chalkLine, chalkMarquee, drawClassroom, drawSongStrip, layoutGuests, layoutNarrow, layoutSeats, seatNearestY, type ClassFrame } from '../ui/band/classroom';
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

  it('keeps the student where the core puts them', () => {
    const c = { ...defaultCharacter('s'), scene: { kit: 'bedroom', modifiers: ['day', 'natural'] } };
    const core = drawScene(c, pal, 0);
    const big = drawScene(c, pal, 0, 0, null, { w: 260, h: 150, ox: 40, oy: 20 });
    // The middle of the core (the student and the floor about them) is drawn the same.
    for (let y = 60; y < 96; y++) for (let x = 64; x < 96; x++) expect(big.get(x + 40, y + 20)).toEqual(core.get(x, y));
  });
});

describe('band classroom', () => {
  it('seats up to twenty in at most three rows, inside the room', () => {
    for (const n of [1, 5, 9, 14, 20]) {
      const seats = layoutSeats(Array.from({ length: n }, (_, i) => `s${i}`));
      expect(seats).toHaveLength(n);
      expect(new Set(seats.map((s) => s.labelY)).size).toBeLessThanOrEqual(3);
      for (const s of seats) {
        expect(s.x).toBeGreaterThanOrEqual(0);
        expect(s.x + s.w).toBeLessThanOrEqual(ROOM_W);
        expect(s.labelY).toBeLessThan(ROOM_H);
      }
      // Seats in a row don't overlap.
      const row = seats.filter((s) => s.labelY === seats[0].labelY);
      for (let i = 1; i < row.length; i++) expect(row[i].x).toBeGreaterThanOrEqual(row[i - 1].x + 28);
    }
  });

  it('draws a frame with a highlighted student', () => {
    const ids = ['a', 'b', 'c'];
    const students = ids.map((id) => ({ id, character: defaultCharacter(id), palette: fallbackPalette(id) }));
    const seats = layoutSeats(ids);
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
  it('stands up to four guests at the front, clear of the board', () => {
    const guests = layoutGuests(['g1', 'g2', 'g3', 'g4', 'g5']);
    expect(guests).toHaveLength(4);
    expect(guests.every((g) => g.standing && g.y + g.h <= 82)).toBe(true);
    const ids = ['a', 'b'];
    const all = [...ids, 'g1'].map((id) => ({ id, character: defaultCharacter(id), palette: fallbackPalette(id) }));
    const withGuest = drawClassroom('R', null, all, [...layoutGuests(['g1']), ...layoutSeats(ids)], 0, null);
    const without = drawClassroom('R', null, all, layoutSeats(ids), 0, null);
    // The board is the same: the only difference is the guest's own pixels.
    let diffAboveFloor = 0;
    for (let y = 10; y < 40; y++) for (let x = 96; x < 224; x++) if (withGuest.get(x, y)?.join() !== without.get(x, y)?.join()) diffAboveFloor++;
    expect(diffAboveFloor).toBe(0);
  });
});

describe('band classroom at any size', () => {
  const frames: ClassFrame[] = [
    { w: 480, h: 250, top: 22 }, // a wide desktop
    { w: 320, h: 640, top: 70 }, // a phone, a tall header
    { w: 320, h: 224, top: 0 },
  ];
  const students = (n: number) => Array.from({ length: n }, (_, i) => `s${i}`);

  it('seats everyone on the floor, inside the room, rows apart and desks apart', () => {
    for (const f of frames) {
      for (const n of [1, 5, 9, 16, 20]) {
        const seats = layoutSeats(students(n), f);
        expect(seats).toHaveLength(n);
        for (const s of seats) {
          expect(s.x).toBeGreaterThanOrEqual(0);
          expect(s.x + s.w).toBeLessThanOrEqual(f.w);
          expect(s.y).toBeGreaterThan(f.top + 78); // below the wall
          expect(s.labelY + 16).toBeLessThanOrEqual(f.h);
        }
        const rows = [...new Set(seats.map((s) => s.labelY))].sort((a, b) => a - b);
        for (let i = 1; i < rows.length; i++) expect(rows[i] - rows[i - 1]).toBeGreaterThanOrEqual(48);
        for (const y of rows) {
          const row = seats.filter((s) => s.labelY === y);
          for (let i = 1; i < row.length; i++) expect(row[i].x).toBeGreaterThanOrEqual(row[i - 1].x + 28);
        }
      }
    }
  });

  it('gives a tall room more rows than a wide one', () => {
    const rows = (f: ClassFrame) => new Set(layoutSeats(students(16), f).map((s) => s.labelY)).size;
    expect(rows(frames[1])).toBeGreaterThan(rows(frames[0]));
  });

  it('fills the frame, ceiling and all', () => {
    for (const f of frames) {
      const ids = students(6);
      const cls = ids.map((id) => ({ id, character: defaultCharacter(id), palette: fallbackPalette(id) }));
      const p = drawClassroom('Room 2014', { title: 'A Song', artist: 'Someone' }, cls, [...layoutGuests(['s0'], f), ...layoutSeats(ids.slice(1), f)], 3, null, null, f);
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

describe('band classroom on a phone', () => {
  const ids = (n: number, p = 's') => Array.from({ length: n }, (_, i) => `${p}${i}`);

  it('seats one student at a time down the room, alternating sides, the guests at the back', () => {
    const { seats, h } = layoutNarrow(ids(7), ids(3, 'g'), 98, 14);
    const desks = seats.filter((s) => !s.standing);
    const guests = seats.filter((s) => s.standing);
    // Every student at a height of their own, so scrolling meets them one by one.
    expect(new Set(desks.map((s) => s.cy)).size).toBe(7);
    for (let i = 1; i < seats.length; i++) {
      expect(seats[i].cy).toBeGreaterThan(seats[i - 1].cy + 30);
      expect(Math.sign(seats[i].cx - 49)).toBe(-Math.sign(seats[i - 1].cx - 49)); // left, right, left...
    }
    expect(guests).toHaveLength(3);
    const lastDesk = Math.max(...desks.map((s) => s.labelY));
    for (const g of guests) expect(g.labelY).toBeGreaterThan(lastDesk + 10);
    for (const s of seats) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x + s.w).toBeLessThanOrEqual(98);
      expect(s.y + s.h).toBeLessThan(h);
    }
    expect(seatNearestY(seats, desks[3].cy + 5)?.id).toBe('s3');
  });

  it('draws the tall room whole, the board fitting the narrow wall', () => {
    const { seats, h } = layoutNarrow(ids(5), ['g0'], 98, 14);
    const frame = { w: 98, h, top: 14 };
    const cls = [...ids(5), 'g0'].map((id) => ({ id, character: defaultCharacter(id), palette: fallbackPalette(id) }));
    const p = drawClassroom('Room 2014', { title: 'A very long song title indeed', artist: 'Someone' }, cls, seats, 3, null, null, frame);
    expect([p.w, p.h]).toEqual([98, h]);
    expect(opaque(p)).toBe(98 * h);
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
