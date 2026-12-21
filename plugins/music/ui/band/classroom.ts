/**
 * Band Class — the classroom (320×180): a chalkboard with the room's name,
 * windows, a clock, and every student at a desk in time order (back row
 * first, left to right), idling, or dancing while their song is heard. Returns where each seat is, so the page can
 * put names under them and know what the cursor is over.
 */

import type { Character } from '../../band/state';
import { Px, hex, mix, shade, textWidth, type RGB } from './pixel';
import { SPRITE_H, SPRITE_W, drawSprite, hopOf, type Palette } from './sprite';
import type { Groove } from './tempo';

export const ROOM_W = 320;
export const ROOM_H = 224;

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

/** Where guests stand: beside the board and under the windows (at most four). */
const GUEST_SPOTS = [78, 243, 38, 282];
export const MAX_STANDING_GUESTS = GUEST_SPOTS.length;

export function layoutGuests(ids: string[]): Seat[] {
  return ids.slice(0, GUEST_SPOTS.length).map((id, i) => {
    const cx = GUEST_SPOTS[i];
    return { id, cx, cy: 65, x: cx - 12, y: 50, w: 24, h: 30, labelY: 49, standing: true };
  });
}

/** Where `n` students sit: up to three rows, as even as they go. */
export function layoutSeats(ids: string[]): Seat[] {
  const n = ids.length;
  if (n === 0) return [];
  const rows = n <= 6 ? 1 : n <= 12 ? 2 : 3;
  const perRow = Math.ceil(n / rows);
  const rowY = rows === 1 ? [150] : rows === 2 ? [122, 178] : [104, 152, 200];
  const seats: Seat[] = [];
  ids.forEach((id, i) => {
    const r = Math.floor(i / perRow);
    const inRow = Math.min(perRow, n - r * perRow);
    const k = i - r * perRow;
    const gap = Math.min(46, (ROOM_W - 24) / inRow);
    const cx = Math.round(ROOM_W / 2 - (gap * (inRow - 1)) / 2 + k * gap);
    const deskTop = rowY[r];
    seats.push({ id, cx, cy: deskTop - 10, x: cx - 15, y: deskTop - 22, w: 30, h: 30, labelY: deskTop + 8 });
  });
  return seats;
}

const WALL = hex('#e9dcc3');
const WOOD = hex('#a46d3e');

function drawRoom(p: Px, title: string, tick: number, students: number) {
  p.rect(0, 0, ROOM_W, 78, WALL);
  p.rect(0, 64, ROOM_W, 14, shade(WALL, -0.1));
  p.rect(0, 64, ROOM_W, 1, shade(WALL, -0.25));
  // Floor.
  p.rect(0, 78, ROOM_W, ROOM_H - 78, hex('#b98552'));
  for (let j = 81; j < ROOM_H; j += 5) p.rect(0, j, ROOM_W, 1, shade(hex('#b98552'), -0.12));
  for (let j = 78; j < ROOM_H; j += 5) for (let i = ((j / 5) % 2) * 17; i < ROOM_W; i += 34) p.rect(i, j, 1, 4, shade(hex('#b98552'), -0.12));
  // Chalkboard.
  const bx = 96;
  const bw = 128;
  p.rect(bx - 3, 7, bw + 6, 46, WOOD);
  p.rect(bx, 10, bw, 40, hex('#2e4a3d'));
  for (let k = 0; k < 40; k++) p.set(bx + ((k * 37) % bw), 12 + ((k * 13) % 36), [255, 255, 255], 0.06);
  const chalk: RGB = [236, 238, 228];
  const t = title.toUpperCase().slice(0, 30);
  p.text(bx + Math.max(2, Math.floor((bw - textWidth(t)) / 2)), 18, t, chalk);
  const sub = `${students} STUDENT${students === 1 ? '' : 'S'}`;
  p.text(bx + Math.floor((bw - textWidth(sub)) / 2), 28, sub, chalk, 0.7);
  // A treble clef-ish squiggle and notes.
  p.line(bx + 20, 42, bx + 108, 42, chalk, 0.35);
  for (let k = 0; k < 5; k++) {
    const x = bx + 30 + k * 16;
    const y = 38 - ((k * 3) % 5);
    p.circle(x, y + 2, 1, chalk, 0.8);
    p.line(x + 1, y + 2, x + 1, y - 3, chalk, 0.8);
  }
  p.rect(bx, 50, bw, 2, shade(WOOD, -0.2));
  p.rect(bx + 10, 49, 6, 1, [250, 250, 250]);
  // Windows.
  for (const x of [14, 260]) {
    p.rect(x - 2, 10, 50, 40, WOOD);
    p.vgrad(x, 12, 46, 36, hex('#6fb6ea'), hex('#d4ecf8'), 5);
    p.ellipse(x + 12 + ((tick >> 3) % 30), 20, 6, 2, [255, 255, 255], 0.9);
    p.rect(x + 22, 12, 2, 36, WOOD);
    p.rect(x, 29, 46, 2, WOOD);
    p.rect(x - 4, 50, 54, 3, shade(WOOD, 0.1));
  }
  // Clock.
  p.circle(240, 18, 6, [250, 248, 240]);
  p.circle(240, 18, 6, [40, 40, 40], 0.15);
  p.line(240, 18, 240, 14, [40, 40, 40]);
  const a = (tick / 40) % (Math.PI * 2);
  p.line(240, 18, 240 + Math.round(Math.cos(a) * 4), 18 + Math.round(Math.sin(a) * 4), [190, 50, 50]);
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

/** One frame of the classroom; `grooves`: the students whose songs are heard, dancing to them. */
export function drawClassroom(title: string, students: ClassStudent[], seats: Seat[], tick: number, hovered: string | null, grooves?: Map<string, Groove>): Px {
  const p = new Px(ROOM_W, ROOM_H);
  drawRoom(p, title, tick, seats.filter((s) => !s.standing).length);
  const byId = new Map(students.map((s) => [s.id, s]));
  seats.forEach((seat, i) => {
    const s = byId.get(seat.id);
    if (!s) return;
    const groove = grooves?.get(seat.id);
    const hop = hopOf(groove);
    if (seat.standing) {
      const sprite = drawSprite(s.character, s.palette, tick + i * 3, i, groove);
      p.ellipse(seat.cx, 80, 9 - hop, 1, [0, 0, 0], 0.25);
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
