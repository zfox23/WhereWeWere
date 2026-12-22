/**
 * Band Class — the classroom: a chalkboard with the room's name and the song
 * the class is dancing to, windows, a clock, and every student at a desk in
 * time order (back row first, left to right), idling, or all dancing to the
 * loudest song heard. Guests stand at the front.
 *
 * It's composed for 320×224 (ROOM_W×ROOM_H) but drawn at any larger size (a
 * ClassFrame) to fill the window: the wall and floor run on, the board
 * widens, more windows go up, and the desks spread out over the floor. A
 * ceiling band (`top`) sits above the wall, under the page's floating header.
 * Seats come back in canvas coordinates, so the page can put names under
 * them and know what the cursor is over.
 */

import type { Character } from '../../band/state';
import { Px, hex, mix, shade, textWidth, type RGB } from './pixel';
import { SPRITE_H, SPRITE_W, drawSprite, hopOf, type Palette } from './sprite';
import type { Groove } from './tempo';
import { beatOf, type Beat } from './scenes';

export const ROOM_W = 320;
export const ROOM_H = 224;

/** The canvas: `w`×`h` art px, the room's wall starting `top` px down (a ceiling above it). */
export interface ClassFrame {
  w: number;
  h: number;
  top: number;
}
export const CORE_FRAME: ClassFrame = { w: ROOM_W, h: ROOM_H, top: 0 };

export interface Seat {
  id: string;
  /** Centre of the student (canvas px). */
  cx: number;
  cy: number;
  /** Hit box. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Top of the label under their feet. */
  labelY: number;
  /** Each of their art pixels is `k`×`k` room pixels. */
  k: number;
  /** A guest performer (at the front). */
  guest?: boolean;
}

/** Where the wall meets the floor (room px, from the top of the wall). */
const WALL_H = 78;

/** Where things go on the wall, for a frame. */
function wallPlan(f: ClassFrame) {
  const mid = Math.round(f.w / 2);
  // The board grows with the room, to fit longer song names; in a narrow
  // room (a phone) it takes the wall.
  const bw = f.w >= ROOM_W ? Math.max(128, Math.min(232, Math.round((f.w * 0.42) / 4) * 4)) : Math.max(40, Math.min(128, f.w - 12));
  const bx = Math.round(mid - bw / 2);
  // The clock and windows go up only where they fit.
  const clockX: number | null = bx + bw + 16 + 7 <= f.w ? bx + bw + 16 : null;
  const windows: number[] = [];
  if (14 + 50 <= bx - 8) windows.push(14);
  if (f.w - 60 >= (clockX ?? bx + bw) + 10) windows.push(f.w - 60);
  if (windows.length === 2) {
    for (let x = 14 + 64; x + 50 <= bx - 26; x += 64) windows.push(x);
    for (let x = f.w - 60 - 64; x >= (clockX ?? bx + bw) + 12; x -= 64) windows.push(x);
  }
  return { bx, bw, clockX, windows };
}

/** The chalkboard's frame, in canvas coordinates (so a page can tell when it's out of view). */
export function boardRect(f: ClassFrame): { x: number; y: number; w: number; h: number } {
  const { bx, bw } = wallPlan(f);
  return { x: bx - 3, y: f.top + 7, w: bw + 6, h: 46 };
}

/** The most pixels a character's art pixel can grow to in the room. */
const MAX_K = 8;

/**
 * Where everyone stands: guests at the front, then the students in order,
 * in a grid packed onto the floor. Each character is drawn whole, playing,
 * as big (whole times their pixels, `k`) as lets everyone fit with `label`
 * (art px) of room under each for their name.
 */
export function layoutClass(studentIds: string[], guestIds: string[] = [], f: ClassFrame = CORE_FRAME, label: { w: number; h: number } = { w: 0, h: 10 }): Seat[] {
  const ids = [...guestIds.map((id) => ({ id, guest: true })), ...studentIds.map((id) => ({ id, guest: false }))];
  const n = ids.length;
  if (n === 0) return [];
  // Heads may come up over the skirting; nobody covers the board.
  const top = f.top + WALL_H - 10;
  const W = f.w - 8;
  const H = Math.max(SPRITE_H + label.h, f.h - 2 - top);
  const needW = (k: number) => Math.max((SPRITE_W + 2) * k, label.w);
  const needH = (k: number) => (SPRITE_H + 2) * k + label.h;
  let best: { perRow: number; k: number; slack: number } | null = null;
  for (let perRow = 1; perRow <= n; perRow++) {
    const rows = Math.ceil(n / perRow);
    const cellW = W / perRow;
    const cellH = H / rows;
    let k = 0;
    while (k < MAX_K && needW(k + 1) <= cellW && needH(k + 1) <= cellH) k++;
    // How well it fits: the room left in the looser direction (less is tighter); for k = 0, how far it overflows.
    const slack = k > 0 ? Math.max(cellW / needW(k), cellH / needH(k)) : 1 / Math.min(cellW / needW(1), cellH / needH(1));
    if (!best || k > best.k || (k === best.k && slack < best.slack)) best = { perRow, k, slack };
  }
  const { perRow } = best!;
  const k = Math.max(1, best!.k);
  const rows = Math.ceil(n / perRow);
  // As even as they go: the front rows take any extra.
  const base = Math.floor(n / rows);
  const extra = n % rows;
  const sizes = Array.from({ length: rows }, (_, r) => base + (r < extra ? 1 : 0));
  // Close together, the block a little toward the front.
  const sx = Math.min(W / sizes[0], needW(k) * 1.3);
  const sy = Math.min(H / rows, needH(k) * 1.15);
  const start = top + Math.max(0, Math.round((H - sy * rows) * 0.35));
  const seats: Seat[] = [];
  let r = 0;
  let c = 0;
  for (const { id, guest } of ids) {
    if (c === sizes[r]) {
      r++;
      c = 0;
    }
    const cx = Math.round(f.w / 2 - (sx * (sizes[r] - 1)) / 2 + c * sx);
    const y = Math.round(start + r * sy) + 2 * k; // room for a hop
    const w = SPRITE_W * k;
    const h = SPRITE_H * k;
    seats.push({ id, cx, cy: y + Math.round(h / 2), x: cx - w / 2, y, w, h, k, labelY: y + h + 1, ...(guest ? { guest: true } : {}) });
    c++;
  }
  return seats;
}

const WALL = hex('#e9dcc3');
const WOOD = hex('#a46d3e');
const FLOOR = hex('#b98552');

/** What's on the board under the room's name: the song the class is dancing to. */
export interface BoardSong {
  title: string;
  artist: string;
}

/** `s` in the chalk font's letters, cut to `max` characters. */
export function chalkLine(s: string, max: number): string {
  const t = chalkText(s);
  return t.length <= max ? t : `${t.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

/** `s` in the chalk font's letters (upper case, no accents). */
export function chalkText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[“”"]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

/** Eighths of a second a long line rests at its start before sliding. */
const MARQUEE_HOLD = 16;
const MARQUEE_GAP = 16;

/**
 * One line of chalk in a `w`-wide slot at (x, y): centred when it fits,
 * otherwise sliding past like a marquee, one pixel per tick, after a rest.
 */
export function chalkMarquee(p: Px, x: number, y: number, w: number, s: string, c: RGB, a: number, tick: number) {
  const t = chalkText(s);
  const tw = textWidth(t);
  if (tw <= w) {
    p.text(x + Math.floor((w - tw) / 2), y, t, c, a);
    return;
  }
  const loop = tw + MARQUEE_GAP;
  const phase = ((tick % (MARQUEE_HOLD + loop)) + MARQUEE_HOLD + loop) % (MARQUEE_HOLD + loop);
  const off = Math.max(0, phase - MARQUEE_HOLD);
  const strip = new Px(w, 5);
  strip.text(-off, 0, t, c, a);
  strip.text(-off + loop, 0, t, c, a);
  p.blit(strip, x, y);
}

/** The slim strip a phone shows under its header once the board has scrolled away. */
export const STRIP_H = 9;
export function drawSongStrip(song: BoardSong | null, w: number, tick: number): Px {
  const p = new Px(w, STRIP_H);
  p.rect(0, 0, w, STRIP_H, hex('#2e4a3d'));
  p.rect(0, STRIP_H - 1, w, 1, shade(WOOD, -0.2));
  const chalk: RGB = [236, 238, 228];
  if (song) chalkMarquee(p, 3, 2, w - 6, `${song.title} · ${song.artist}`, chalk, 1, tick);
  return p;
}

function drawRoom(p: Px, f: ClassFrame, title: string, song: BoardSong | null, tick: number, beat: Beat) {
  const { bx, bw, clockX, windows } = wallPlan(f);
  const W = f.w;
  const bottom = f.h - f.top;
  // The wall, up through the ceiling band.
  p.rect(0, -f.top, W, WALL_H + f.top, WALL);
  if (f.top > 0) {
    p.rect(0, -f.top, W, Math.min(f.top, 5), shade(WALL, 0.08));
    p.rect(0, -f.top + Math.min(f.top, 5), W, 1, shade(WALL, -0.18));
    // Lamps hanging from the ceiling, if there's room for them.
    if (f.top >= 14) {
      for (let x = (W % 80) / 2 + 40; x < W; x += 80) {
        const y = -f.top + 6;
        const drop = Math.min(f.top - 10, 10);
        p.rect(x, y, 1, drop, shade(WALL, -0.45));
        p.rect(x - 4, y + drop, 9, 3, shade(WOOD, -0.25));
        p.rect(x - 2, y + drop + 3, 5, 1, [255, 240, 190]);
        p.ellipse(x, y + drop + 6, 10, 4, [255, 240, 190], 0.1 + 0.18 * beat.pulse);
      }
    }
  }
  p.rect(0, 64, W, 14, shade(WALL, -0.1));
  p.rect(0, 64, W, 1, shade(WALL, -0.25));
  // Floor.
  p.rect(0, WALL_H, W, bottom - WALL_H, FLOOR);
  for (let j = WALL_H + 3; j < bottom; j += 5) p.rect(0, j, W, 1, shade(FLOOR, -0.12));
  for (let j = WALL_H; j < bottom; j += 5) for (let i = ((j / 5) % 2) * 17; i < W; i += 34) p.rect(i, j, 1, 4, shade(FLOOR, -0.12));
  // Chalkboard: the room's name, and under it what the class is dancing to.
  p.rect(bx - 3, 7, bw + 6, 46, WOOD);
  p.rect(bx, 10, bw, 40, hex('#2e4a3d'));
  for (let k = 0; k < bw / 3; k++) p.set(bx + ((k * 37) % bw), 12 + ((k * 13) % 36), [255, 255, 255], 0.06);
  const chalk: RGB = [236, 238, 228];
  // Lines too long for the board slide past.
  const line = (s: string, y: number, a = 1) => chalkMarquee(p, bx + 2, y, bw - 4, s, chalk, a, tick);
  if (song) {
    line(title, 15, 0.75);
    p.line(bx + bw / 2 - 12, 23, bx + bw / 2 + 12, 23, chalk, 0.25);
    line(song.title, 28);
    line(song.artist, 37, 0.7);
  } else line(title, 27);
  p.rect(bx, 50, bw, 2, shade(WOOD, -0.2));
  p.rect(bx + 10, 49, 6, 1, [250, 250, 250]);
  // A metronome on the ledge, ticking to the class's song (still when none is playing).
  if (bw >= 60) {
    const mx = bx + bw - 12;
    p.rect(mx - 4, 47, 9, 3, shade(WOOD, -0.3));
    for (let j = 0; j < 10; j++) p.rect(mx - 3 + Math.floor(j / 3), 37 + 10 - j - 1, 7 - 2 * Math.floor(j / 3), 1, shade(WOOD, 0.15));
    p.rect(mx - 1, 41, 3, 4, [236, 230, 210]);
    const swing = beat.on ? Math.cos(Math.PI * beat.t) * 0.55 : 0;
    p.line(mx, 46, mx + Math.round(Math.sin(swing) * 10), 46 - Math.round(Math.cos(swing) * 10), [40, 36, 40]);
    p.set(mx + Math.round(Math.sin(swing) * 7), 46 - Math.round(Math.cos(swing) * 7), [200, 190, 120]);
  }
  // Windows.
  for (const x of windows) {
    p.rect(x - 2, 10, 50, 40, WOOD);
    p.vgrad(x, 12, 46, 36, hex('#6fb6ea'), hex('#d4ecf8'), 5);
    p.ellipse(x + 12 + (((tick >> 3) + x) % 30), 20, 6, 2, [255, 255, 255], 0.9);
    p.rect(x + 22, 12, 2, 36, WOOD);
    p.rect(x, 29, 46, 2, WOOD);
    p.rect(x - 4, 50, 54, 3, shade(WOOD, 0.1));
  }
  // Clock.
  if (clockX !== null) {
    p.circle(clockX, 18, 6, [250, 248, 240]);
    p.circle(clockX, 18, 6, [40, 40, 40], 0.15);
    p.line(clockX, 18, clockX, 14, [40, 40, 40]);
    const a = (tick / 40) % (Math.PI * 2);
    p.line(clockX, 18, clockX + Math.round(Math.cos(a) * 4), 18 + Math.round(Math.sin(a) * 4), [190, 50, 50]);
  }
}

export interface ClassStudent {
  id: string;
  character: Character;
  palette: Palette;
}

/**
 * One frame of the classroom, at `frame`'s size; with a `groove`, everyone
 * dances to it together, and the board shows `song`.
 */
export function drawClassroom(
  title: string,
  song: BoardSong | null,
  students: ClassStudent[],
  seats: Seat[],
  tick: number,
  hovered: string | null,
  groove?: Groove | null,
  frame: ClassFrame = CORE_FRAME,
): Px {
  const p = new Px(frame.w, frame.h);
  p.oy = frame.top;
  drawRoom(p, frame, title, song, tick, beatOf(groove, tick));
  // Seats are in canvas coordinates.
  p.oy = 0;
  const byId = new Map(students.map((s) => [s.id, s]));
  seats.forEach((seat, i) => {
    const s = byId.get(seat.id);
    if (!s) return;
    const { k } = seat;
    const hop = hopOf(groove) * k;
    const sprite = drawSprite(s.character, s.palette, tick + i * 3, i, groove).scaled(k);
    p.ellipse(seat.cx, seat.y + seat.h - k, 9 * k - hop, k + 1, [0, 0, 0], 0.25);
    if (seat.id === hovered) {
      p.ellipse(seat.cx, seat.cy, seat.w / 2 + 2 * k, seat.h / 2 + 2 * k, [255, 240, 160], 0.12);
      p.blit(sprite.outline([255, 247, 200]), seat.x, seat.y - hop);
    }
    p.blit(sprite, seat.x, seat.y - hop);
  });
  return p;
}

/** Fade the room toward the board's dark green (for a dimmed backdrop). */
export const dim = (c: RGB, t: number) => mix(c, hex('#18161f'), t);
