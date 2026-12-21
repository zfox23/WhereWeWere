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
  /** Top of the label under the desk (for a standing guest: the bottom of the label over their head). */
  labelY: number;
  /** A guest performer, standing at the front. */
  standing?: boolean;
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

/** Where guests stand: beside the board and under the end windows (at most four). */
export const MAX_STANDING_GUESTS = 4;

export function layoutGuests(ids: string[], f: ClassFrame = CORE_FRAME): Seat[] {
  const { bx, bw } = wallPlan(f);
  const spots = [bx - 18, bx + bw + 19, 37, f.w - 37];
  return ids.slice(0, MAX_STANDING_GUESTS).map((id, i) => {
    const cx = spots[i];
    return { id, cx, cy: 65 + f.top, x: cx - 12, y: 50 + f.top, w: 24, h: 30, labelY: 49 + f.top, standing: true };
  });
}

/** Rows apart, at the least and most; desks apart, at the most. */
const ROW_MIN = 48;
const ROW_MAX = 80;
const COL_MAX = 80;

/**
 * Where `n` students sit: in as many rows as suit the room's shape (a tall
 * room gets more, shorter rows), rows about as far apart as desks, using the
 * floor; each row as even as it goes.
 */
export function layoutSeats(ids: string[], f: ClassFrame = CORE_FRAME): Seat[] {
  const n = ids.length;
  if (n === 0) return [];
  // Desk tops between the front of the floor and the bottom of the room.
  const first = 104;
  const last = Math.max(first, f.h - f.top - 24);
  const avail = last - first;
  const maxRows = Math.max(1, Math.floor(avail / ROW_MIN) + 1);
  const colGapOf = (perRow: number) => Math.min(COL_MAX, (f.w - 24) / perRow);
  const rowGapOf = (rows: number) => (rows === 1 ? 0 : Math.min(ROW_MAX, avail / (rows - 1)));
  let best: { perRow: number; score: number } | null = null;
  for (let perRow = n; perRow >= 1; perRow--) {
    const rows = Math.ceil(n / perRow);
    if (rows > maxRows) break;
    if (perRow < Math.min(n, 3)) break; // never a column of students
    const colGap = colGapOf(perRow);
    if (colGap < 34 && rows < maxRows) continue;
    const rowGap = rows === 1 ? avail + ROW_MIN : rowGapOf(rows);
    const unused = 1 - (rowGapOf(rows) * (rows - 1) + ROW_MIN) / (avail + ROW_MIN);
    const score = Math.abs(Math.log(rowGap / colGap)) + 0.8 * unused;
    if (!best || score < best.score) best = { perRow, score };
  }
  const rows = Math.ceil(n / (best?.perRow ?? Math.ceil(n / maxRows)));
  // As even as they go: the front rows take any extra.
  const base = Math.floor(n / rows);
  const extra = n % rows;
  const sizes = Array.from({ length: rows }, (_, r) => base + (r < extra ? 1 : 0));
  const gap = colGapOf(sizes[0]);
  const rowGap = rowGapOf(rows);
  // One row sits where a single row always did; more sit a little toward the front.
  const block = rowGap * (rows - 1);
  const start = rows === 1 ? Math.min(last, Math.max(first, Math.round(first + avail * 0.48))) : first + Math.round((avail - block) * 0.35);
  const seats: Seat[] = [];
  let r = 0;
  let k = 0;
  ids.forEach((id) => {
    if (k === sizes[r]) {
      r++;
      k = 0;
    }
    const inRow = sizes[r];
    const cx = Math.round(f.w / 2 - (gap * (inRow - 1)) / 2 + k * gap);
    const deskTop = Math.round(start + r * rowGap) + f.top;
    seats.push({ id, cx, cy: deskTop - 10, x: cx - 15, y: deskTop - 22, w: 30, h: 30, labelY: deskTop + 8 });
    k++;
  });
  return seats;
}

/** Narrower than this (art px) is a phone's room: a tall one, scrolled. */
export const NARROW_W = 160;

/** Down the phone's room: how far apart one desk is from the next (they alternate sides), and one standing guest from the next. */
const NARROW_STEP = 38;
const NARROW_GUEST_STEP = 46;

/**
 * A phone's tall room: one student at a time down the floor, alternating
 * left and right, so as the page scrolls it's always clear whose turn it is;
 * then the guests standing along the back, the same way. Returns the seats
 * (canvas coordinates) and how tall the room must be to hold them all.
 */
export function layoutNarrow(studentIds: string[], guestIds: string[], w: number, top: number): { seats: Seat[]; h: number } {
  const side = (i: number) => Math.round(w / 2 + (i % 2 === 0 ? -1 : 1) * Math.min(w * 0.22, 40));
  const seats: Seat[] = [];
  let deskTop = 104;
  studentIds.forEach((id, i) => {
    deskTop = 104 + i * NARROW_STEP;
    const cx = side(i);
    seats.push({ id, cx, cy: deskTop - 10 + top, x: cx - 15, y: deskTop - 22 + top, w: 30, h: 30, labelY: deskTop + 8 + top });
  });
  // Guests stand along the back, their names over their heads.
  let y = studentIds.length ? deskTop + 24 + 14 : 104;
  guestIds.forEach((id, i) => {
    const gy = y + 10 + i * NARROW_GUEST_STEP;
    const cx = side(studentIds.length + i);
    seats.push({ id, cx, cy: gy + 15 + top, x: cx - 12, y: gy + top, w: 24, h: 30, labelY: gy - 1 + top, standing: true });
  });
  if (guestIds.length) y += 10 + (guestIds.length - 1) * NARROW_GUEST_STEP + 30;
  return { seats, h: top + y + 24 };
}

/** The seat nearest height `y` (for a phone's scroll, which listens down the room). */
export function seatNearestY(seats: Seat[], y: number): Seat | null {
  let best: Seat | null = null;
  for (const s of seats) if (!best || Math.abs(s.cy - y) < Math.abs(best.cy - y)) best = s;
  return best;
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

function drawRoom(p: Px, f: ClassFrame, title: string, song: BoardSong | null, tick: number) {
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
        p.ellipse(x, y + drop + 6, 10, 4, [255, 240, 190], 0.1);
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

function drawDesk(p: Px, cx: number, top: number, highlight: boolean) {
  const col = highlight ? shade(WOOD, 0.2) : WOOD;
  p.rect(cx - 14, top, 28, 5, col);
  p.rect(cx - 14, top, 28, 1, shade(col, 0.2));
  p.rect(cx - 13, top + 5, 2, 6, shade(col, -0.35));
  p.rect(cx + 11, top + 5, 2, 6, shade(col, -0.35));
  p.rect(cx - 6, top + 2, 6, 2, [245, 242, 232]);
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
  drawRoom(p, frame, title, song, tick);
  // Seats are in canvas coordinates.
  p.oy = 0;
  const byId = new Map(students.map((s) => [s.id, s]));
  seats.forEach((seat, i) => {
    const s = byId.get(seat.id);
    if (!s) return;
    const hop = hopOf(groove);
    if (seat.standing) {
      const sprite = drawSprite(s.character, s.palette, tick + i * 3, i, groove);
      p.ellipse(seat.cx, seat.y + 30, 9 - hop, 1, [0, 0, 0], 0.25);
      if (seat.id === hovered) p.blit(sprite.outline([255, 247, 200]), seat.x, seat.y - hop);
      p.blit(sprite, seat.x, seat.y - hop);
      return;
    }
    const top = seat.labelY - 8;
    // Chair back.
    p.rect(seat.cx - 8, top - 16, 16, 3, shade(WOOD, -0.25));
    const sprite = drawSprite(s.character, s.palette, tick + i * 3, i, groove);
    const x = seat.cx - SPRITE_W / 2;
    const y = top - 19 - hop;
    if (seat.id === hovered) {
      p.blit(sprite.outline([255, 247, 200]), x, y);
      p.ellipse(seat.cx, top - 4, 16, 14, [255, 240, 160], 0.12);
    }
    // Only the top of the student shows over the desk (more of them mid-hop).
    const upper = new Px(SPRITE_W, 21 + hop);
    upper.blit(sprite, 0, 0);
    p.blit(upper, x, y);
    drawDesk(p, seat.cx, top, seat.id === hovered);
  });
  return p;
}

/** Fade the room toward the board's dark green (for a dimmed backdrop). */
export const dim = (c: RGB, t: number) => mix(c, hex('#18161f'), t);
void SPRITE_H;
