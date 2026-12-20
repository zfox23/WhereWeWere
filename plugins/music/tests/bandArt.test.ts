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
import { ROOM_H, ROOM_W, drawClassroom, layoutGuests, layoutSeats } from '../ui/band/classroom';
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
    const plain = drawClassroom('Room 2014', students, seats, 0, null);
    const lit = drawClassroom('Room 2014', students, seats, 0, 'b');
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
  it('stands up to four guests at the front, and the board counts only students', () => {
    const guests = layoutGuests(['g1', 'g2', 'g3', 'g4', 'g5']);
    expect(guests).toHaveLength(4);
    expect(guests.every((g) => g.standing && g.y + g.h <= 82)).toBe(true);
    const ids = ['a', 'b'];
    const all = [...ids, 'g1'].map((id) => ({ id, character: defaultCharacter(id), palette: fallbackPalette(id) }));
    const withGuest = drawClassroom('R', all, [...layoutGuests(['g1']), ...layoutSeats(ids)], 0, null);
    const without = drawClassroom('R', all, layoutSeats(ids), 0, null);
    // Same count on the board: the only difference is the guest's own pixels.
    let diffAboveFloor = 0;
    for (let y = 10; y < 40; y++) for (let x = 96; x < 224; x++) if (withGuest.get(x, y)?.join() !== without.get(x, y)?.join()) diffAboveFloor++;
    expect(diffAboveFloor).toBe(0);
  });
});
