/**
 * Band Class art — a room as layers. The background (sky, city, what's
 * outside a window) is painted in its final colours; the foreground is
 * painted in plain colours and then lit by the room's own lights; things that
 * move are drawn each frame, behind the foreground, on it, or in front of
 * the student. The still layers are painted once and kept.
 *
 * Rooms are composed in a 480×300 core and run on to a larger frame's edges.
 */

import { Px, hex, mix, rng, type RGB } from '../pixel';
import { blob, box, ell, flat, glow, limb, lightFigure, paint, poly, ramp, relight, screen, type Light, type Pt } from './canvas';
import type { Character } from '../../../band/state';
import { modifierGroupOf } from '../../../band/catalog';
import type { Hearing } from '../tempo';
import { FIG_X, FIG_Y, feelOf, figureFrame, type FigureLight, type Palette } from './figure';

export const CORE_W = 480;
export const CORE_H = 300;
/** Where the student stands. */
export const STAND: Pt = [240, 278];

export type Time = 'dawn' | 'day' | 'dusk' | 'night';

/** What the music is doing now; everything 0..1 but `t` and `clock`. */
export interface Music {
  on: boolean;
  /** Beats so far (drifting slowly when nothing plays). */
  t: number;
  /** Strong on the beat, gone by half way through it. */
  pulse: number;
  bass: number;
  mids: number;
  highs: number;
  /** How intense the song is just now, over a few seconds. */
  energy: number;
  /** Seconds, for things that don't follow the music. */
  clock: number;
  /** Seconds since something in the room was touched (Infinity: never). */
  since: (id: string) => number;
  /**
   * Beats gone by, on and on: unlike `t` it never jumps when a song starts,
   * stops or changes. For wheels, water, and whatever travels with the beat.
   */
  roll: number;
  /**
   * How much energy, bass and mids there has been, added up (1 for each
   * second at full strength). Something that speeds up with the song goes
   * `clock * a + ran.energy * b`, never `clock * (a + b * energy)`: that
   * moves everything already travelled each time the energy changes.
   */
  ran: { energy: number; bass: number; mids: number };
}

/** What a room carries from frame to frame, so what travels in it never jumps. */
export interface Flow {
  clock: number | null;
  /** The beat it was at, when there was one. */
  t: number | null;
  roll: number;
  energy: number;
  bass: number;
  mids: number;
}
export const newFlow = (): Flow => ({ clock: null, t: null, roll: 0, energy: 0, bass: 0, mids: 0 });

function carryOn(flow: Flow, m: Pick<Music, 'on' | 't' | 'clock' | 'energy' | 'bass' | 'mids'>): Pick<Music, 'roll' | 'ran'> {
  // (After a while hidden, carry on from where it was.)
  const dt = Math.min(0.5, Math.max(0, m.clock - (flow.clock ?? m.clock)));
  const beats = m.on && flow.t !== null ? m.t - flow.t : NaN;
  // Follow the song's beat; across a change of song, keep going at about its pace.
  flow.roll += beats > -0.1 && beats < 2 ? beats : dt * (m.on ? 2 : IDLE_BEATS);
  flow.energy += m.energy * dt;
  flow.bass += m.bass * dt;
  flow.mids += m.mids * dt;
  flow.clock = m.clock;
  flow.t = m.on ? m.t : null;
  return { roll: flow.roll, ran: { energy: flow.energy, bass: flow.bass, mids: flow.mids } };
}

/** Beats a second with nothing playing. */
const IDLE_BEATS = 0.55;

/** What's heard, as the room feels it. `poked`: when each thing was last touched (clock seconds). `flow`: what the room carries from its last frame. */
export function musicOf(h: Hearing | null, clock: number, poked: Record<string, number> = {}, flow?: Flow): Music {
  const m = feltNow(h, clock, poked);
  return { ...m, ...(flow ? carryOn(flow, m) : { roll: m.t, ran: { energy: 0, bass: 0, mids: 0 } }) };
}

function feltNow(h: Hearing | null, clock: number, poked: Record<string, number>): Omit<Music, 'roll' | 'ran'> {
  const since = (id: string) => (id in poked ? clock - poked[id] : Infinity);
  if (!h) return { on: false, t: clock * IDLE_BEATS, pulse: 0, bass: 0, mids: 0, highs: 0, energy: 0, clock, since };
  const on = h.phase !== null;
  const t = h.phase ?? clock * IDLE_BEATS;
  const f = t - Math.floor(t);
  const k = Math.min(1, h.amount * 1.6);
  return {
    on, t, clock, since,
    // Softer when the song is quiet.
    pulse: on ? Math.max(0, 1 - f * 2) ** 2 * (0.35 + 0.65 * h.energy) * k : 0,
    bass: h.bass * k,
    mids: h.mids * k,
    highs: h.highs * k,
    energy: h.energy * k,
  };
}

/** What someone has changed in a room during their visit. */
export interface Visit {
  /** Things switched from how they were. */
  flipped: Record<string, boolean>;
  poked: Record<string, number>;
  flow: Flow;
  time: Time | null;
  /** Counts changes that need the room painted again. */
  rev: number;
}
export const newVisit = (): Visit => ({ flipped: {}, poked: {}, flow: newFlow(), time: null, rev: 0 });

export const TIMES: Time[] = ['dawn', 'day', 'dusk', 'night'];

/** Something that answers a touch. `sky`: moves the time on; `flip`: stays changed; `poke`: just moves. */
export interface Touchable {
  id: string;
  kind: 'sky' | 'flip' | 'poke';
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Touch something: what it does to the visit. */
export function touch(v: Visit, z: Touchable, time: Time, clock: number): void {
  v.poked[z.id] = clock;
  if (z.kind === 'sky') {
    v.time = TIMES[(TIMES.indexOf(time) + 1) % 4];
    v.rev++;
  } else if (z.kind === 'flip') {
    v.flipped[z.id] = !v.flipped[z.id];
    v.rev++;
  }
}

export interface Frame {
  w: number;
  h: number;
  ox: number;
  oy: number;
}

export interface Ctx {
  time: Time;
  pal: Palette;
  seed: number;
  L: number;
  R: number;
  T: number;
  B: number;
  bg: Px;
  fg: Px;
  /** What stands about the student (props, their gear): lit like the foreground, but over what moves there. */
  near: Px;
  /** Lights on the foreground (core coordinates). */
  lights: Light[];
  ambient: RGB;
  /** Painted on the foreground after it's lit (screens, bulbs, flames). */
  emit: ((p: Px) => void)[];
  emitNear: ((p: Px) => void)[];
  liveBg: ((p: Px, m: Music) => void)[];
  live: ((p: Px, m: Music) => void)[];
  front: ((p: Px, m: Music) => void)[];
  figure: FigureLight;
  /** Is a thing that can be switched on? `usual`: how it is before anyone touches it. */
  is: (id: string, usual?: boolean) => boolean;
  touch: Touchable[];
  /** Free floor and wall, for props (where they stand; the top middle of what hangs). */
  floor: Pt[];
  wall: Pt[];
  /** Where what goes with their instrument stands. */
  gear: Pt;
  /** Out in the weather, or seeing it through windows. */
  outdoors: boolean;
  /** No daylight reaches this room. */
  dark: boolean;
}

export type RoomArt = (c: Ctx) => void;

export interface Room {
  c: Ctx;
}

const sized = (f: Frame) => {
  const p = new Px(f.w, f.h);
  p.ox = f.ox;
  p.oy = f.oy;
  return p;
};

export const CORE: Frame = { w: CORE_W, h: CORE_H, ox: 0, oy: 0 };

/** The room's own time of day: what the visitor last set, else the student's. */
export function timeOf(c: Character, visit?: Visit): Time {
  return visit?.time ?? (c.scene.modifiers.find((m) => modifierGroupOf(m) === 'time') as Time | undefined) ?? 'day';
}

/** Paint a room's still layers. `dress` adds the student's props, weather and lighting before the light is worked out. */
export function buildRoom(art: RoomArt, time: Time, pal: Palette, seed: number, f: Frame = CORE, visit?: Visit, dress?: (c: Ctx) => void): Room {
  const c: Ctx = {
    time, pal, seed,
    L: -f.ox, R: f.w - f.ox, T: -f.oy, B: f.h - f.oy,
    bg: sized(f), fg: sized(f), near: sized(f),
    lights: [], ambient: [255, 255, 255], emit: [], emitNear: [], liveBg: [], live: [], front: [],
    figure: { ambient: [255, 255, 255], rim: { col: [255, 255, 255], a: 0.2, side: 1 } },
    is: (id, usual = true) => usual !== !!visit?.flipped[id],
    touch: [], floor: [[60, 286], [420, 284], [100, 294], [380, 294]], wall: [[240, 60]], gear: [308, 280],
    outdoors: false, dark: false,
  };
  art(c);
  dress?.(c);
  const lights = c.lights.map((l) => ({ ...l, x: l.x + f.ox, y: l.y + f.oy }));
  relight(c.fg, c.ambient, lights);
  for (const e of c.emit) e(c.fg);
  if (dress) {
    relight(c.near, c.ambient, lights);
    for (const e of c.emitNear) e(c.near);
  }
  fillGaps(c.bg);
  return { c };
}

/** Where the background was left unpainted, carry on what's above (or below) it. */
function fillGaps(p: Px) {
  const d = new Uint32Array(p.data.buffer);
  for (let x = 0; x < p.w; x++) {
    let last = 0;
    for (let y = 0; y < p.h; y++) {
      const i = y * p.w + x;
      if (d[i]) last = d[i] = (d[i] | 0xff000000) >>> 0;
      else if (last) d[i] = last;
    }
    for (let y = p.h - 1; y >= 0; y--) {
      const i = y * p.w + x;
      if (d[i]) last = d[i];
      else d[i] = last || 0xff201820;
    }
  }
}

/** Solid pixels of `src` onto `p` (same size). */
export function over(p: Px, src: Px) {
  const a = new Uint32Array(p.data.buffer);
  const b = new Uint32Array(src.data.buffer);
  for (let i = 0; i < a.length; i++) if (b[i] >>> 24 === 255) a[i] = b[i];
    else if (b[i] >>> 24) {
      const k = (b[i] >>> 24) / 255;
      for (let q = 0; q < 3; q++) p.data[i * 4 + q] += (src.data[i * 4 + q] - p.data[i * 4 + q]) * k;
    }
}

export function drawRoom(room: Room, who: { character: Character; pal: Palette; look?: -1 | 0 | 1 } | null, m: Music): Px {
  const { c } = room;
  const p = sized({ w: c.bg.w, h: c.bg.h, ox: c.bg.ox, oy: c.bg.oy });
  p.data.set(c.bg.data);
  for (const d of c.liveBg) d(p, m);
  over(p, c.fg);
  for (const d of c.live) d(p, m);
  if (who) {
    // Touched, they hop.
    const s = m.since('student');
    const hop = s < 0.5 ? Math.round(9 * Math.sin((s / 0.5) * Math.PI)) : 0;
    shadow(p, STAND[0], STAND[1], 20 - (hop >> 1));
    const fig = figureFrame(who.character, who.pal, feelOf(m.t, m.on ? m.energy : null, m.clock, c.seed, who.look), c.figure);
    p.blit(fig, STAND[0] - FIG_X, STAND[1] - FIG_Y - hop);
  }
  for (const d of c.front) d(p, m);
  return p;
}

// --- shared pieces ---------------------------------------------------------------

export const mod = (a: number, n: number) => ((a % n) + n) % n;
export const INK: RGB = [28, 20, 38];

/**
 * Something that comes through by itself `every` so many seconds, or when `id`
 * is touched: seconds into its pass, or Infinity when it isn't there. One that
 * would already be half way when the touched one has gone waits its next turn.
 */
export function passing(m: Music, id: string, every: number, lasts: number, offset = 0): number {
  const touched = m.since(id);
  if (touched < lasts) return touched;
  const own = mod(m.clock + offset, every);
  return own < lasts && touched - lasts >= own ? own : Infinity;
}

export function shadow(p: Px, x: number, y: number, r: number, a = 0.34) {
  for (let j = -3; j <= 3; j++) for (let i = -r; i <= r; i++) if ((i / r) ** 2 + (j / 3.4) ** 2 <= 1) p.set(x + i, y + j, [14, 8, 28], a);
}

/**
 * The shadow something throws along the ground: its pixels, laid over from
 * its foot at `y`. Every px of height falls `dx` across and `dy` down.
 */
export function cast(p: Px, pts: Iterable<Pt>, y: number, dx: number, dy: number, a = 0.3) {
  const done = new Set<number>();
  for (const [i, j] of pts) {
    const up = y - j;
    if (up < 0) continue;
    const x1 = Math.round(i + up * dx);
    const y1 = Math.round(y + up * dy);
    const key = (y1 + 2000) * 8192 + x1 + 2000;
    if (done.has(key)) continue;
    done.add(key);
    p.set(x1, y1, [24, 12, 34], a * (1 - Math.min(0.6, up / 260)));
  }
}

/** A floor in perspective: `f(u, v)` gives the colour at a point on it. */
export function floor3d(c: Ctx, p: Px, y0: number, vanish: number, f: (u: number, v: number, x: number, y: number) => RGB) {
  for (let y = y0; y < c.B; y++) {
    const k = 100 / (y - vanish);
    const v = 60 * k;
    for (let x = c.L; x < c.R; x++) p.set(x, y, f((x - 240) * k, v, x, y));
  }
}

/** Boards running away from the viewer. */
export function boards(c: Ctx, y0: number, vanish: number, base: RGB, width = 14) {
  const tones = [ramp(base)[2], mix(ramp(base)[2], ramp(base)[1], 0.3), mix(ramp(base)[2], ramp(base)[3], 0.35), mix(ramp(base)[2], ramp(base)[1], 0.15)];
  const line = mix(ramp(base)[1], ramp(base)[0], 0.45);
  floor3d(c, c.fg, y0, vanish, (u, v, x, y) => {
    const b = Math.floor(u / width);
    const fu = mod(u / width, 1);
    const off = mod(b * 37, 11);
    if (fu < 100 / (y - vanish) / width) return line;
    const seam = mod(v + off * 4, 42);
    if (seam < 1.1) return line;
    // A few streaks of grain.
    if (mod(b * 13 + Math.floor((v + off) * 1.7), 17) === 0 && (x + b) % 7 < 4) return mix(tones[mod(b * 5, 4)], line, 0.3);
    return tones[mod(b * 5 + Math.floor((v + off * 4) / 42), 4)];
  });
}

export function bricks(p: Px, x: number, y: number, w: number, h: number, base: RGB, bw = 9, bh = 4) {
  const r = ramp(base);
  p.rect(x, y, w, h, mix(r[1], r[0], 0.4));
  for (let j = 0, row = 0; j < h; j += bh + 1, row++) {
    for (let i = row % 2 ? -Math.floor(bw / 2) : 0; i < w; i += bw + 1) {
      const k = mod(i * 7 + row * 13, 9);
      const col = k === 0 ? r[3] : k < 3 ? mix(r[2], r[1], 0.5) : k < 5 ? mix(r[2], r[3], 0.3) : r[2];
      const x0 = Math.max(0, i);
      const x1 = Math.min(w, i + bw);
      if (x1 <= x0) continue;
      const hh = Math.min(bh, h - j);
      p.rect(x + x0, y + j, x1 - x0, hh, col);
      p.rect(x + x0, y + j, x1 - x0, 1, mix(col, r[4], 0.25));
      if (hh === bh) p.rect(x + x0, y + j + bh - 1, x1 - x0, 1, mix(col, r[1], 0.5));
    }
  }
}

/** A sagging wire with bulbs; returns where the bulbs are. */
export function wire(p: Px, a: Pt, b: Pt, sag: number, every: number): Pt[] {
  const out: Pt[] = [];
  const n = Math.max(2, Math.round(Math.abs(b[0] - a[0])));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t + sag * 4 * t * (1 - t);
    p.set(x, y, INK);
    if (i % every === Math.floor(every / 2)) out.push([Math.round(x), Math.round(y) + 1]);
  }
  return out;
}

/** A leafy plant in a pot. */
export function plant(p: Px, x: number, y: number, size: number, pot: RGB, leaf: RGB = hex('#4d9a5b'), seed = 1) {
  const r = rng(seed * 97);
  const g = ramp(leaf);
  const n = Math.round(size * 0.7);
  for (let k = 0; k < n; k++) {
    const ang = -Math.PI * (0.08 + 0.84 * ((k + 0.5) / n));
    const len = size * (0.65 + r() * 0.5);
    const tip: Pt = [x + Math.cos(ang) * len * 0.8, y - size * 0.35 + Math.sin(ang) * len];
    const midp: Pt = [x + Math.cos(ang) * len * 0.3, y - size * 0.45 + Math.sin(ang) * len * 0.75];
    paint(p, limb([[x, y - size * 0.35], midp, tip], [1, 2.2, 0.5]), [g[0], g[1], k % 3 ? g[2] : g[3], g[3], g[4]], { sh: 1, hi: 1, line: k % 2 === 0 });
  }
  const w = size * 0.34;
  paint(p, poly([[x - w, y - size * 0.42], [x + w, y - size * 0.42], [x + w * 0.72, y], [x - w * 0.72, y]]), ramp(pot), { sh: 3, hi: 1 });
  paint(p, box(Math.round(x - w - 1), Math.round(y - size * 0.45), Math.round(w * 2 + 3), 3), ramp(pot), { sh: 1, hi: 1 });
}

export interface ExtraLook {
  skin?: string;
  hair?: string;
  top: string;
  bottom?: string;
  arms?: 'up' | 'one' | 'down' | 'fold' | 'mop' | 'glass';
  hairStyle?: 'short' | 'long' | 'bun' | 'cap';
  /** Drawn as a dark shape with a lit edge. */
  shade?: { ambient: RGB; rim: RGB; a: number; side: -1 | 1 };
}

const people = new Map<string, Px>();

/** Someone in the background, about 44 px tall, dancing at `amp` (kept pose by pose, like the students). */
export function extra(p: Px, x: number, y: number, l: ExtraLook, t: number, amp: number) {
  const step = Math.floor(mod(t, 2) * 4) & 7;
  const size = amp < 0.12 ? 0 : amp < 0.6 ? 0.5 : 1;
  const sh = l.shade;
  const key = `${l.skin}|${l.hair}|${l.top}|${l.bottom}|${l.arms}|${l.hairStyle}|${sh ? `${sh.ambient}${sh.rim}${sh.a}${sh.side}` : ''}|${size ? step : step >> 2}|${size}`;
  let q = people.get(key);
  if (!q) {
    q = person(l, step, size);
    if (people.size > 900) people.clear();
    people.set(key, q);
  }
  p.blit(q, x - 28, y - 66);
}

function person(l: ExtraLook, step: number, amp: number): Px {
  const q = new Px(56, 70);
  q.ox = 28;
  q.oy = 66;
  const side = step < 4 ? 1 : -1;
  const dip = amp ? [2, 1, 0, 1][step & 3] * amp : step < 4 ? 0 : 0.6;
  const hx = side * 1.6 * amp;
  const skin = ramp(l.skin ?? '#c98f68');
  const top = ramp(l.top);
  const bot = ramp(l.bottom ?? '#4a4e70');
  const hair = ramp(l.hair ?? '#3a2630');
  const hip: Pt = [hx * 0.5, -11 + dip];
  const sh: Pt = [hx, -22 + dip];
  const hd: Pt = [Math.round(sh[0] * 1.3), Math.round(-32 + dip)];
  if (l.hairStyle === 'long') paint(q, blob([[hd[0], hd[1] - 11], [hd[0] + 11, hd[1] - 4], [hd[0] + 11, hd[1] + 12], [hd[0] - 11, hd[1] + 12], [hd[0] - 11, hd[1] - 4]]), hair, { sh: 2 });
  if (l.hairStyle === 'bun') paint(q, ell(hd[0], hd[1] - 11, 4), hair, { sh: 1 });
  for (const s of [-1, 1]) {
    const lift = amp > 0.2 && side === s && (step & 3) === 2 ? 2 * amp : 0;
    paint(q, limb([[hip[0] + s * 2.6, hip[1]], [s * 3.6, -3 - lift]], [2.9, 2.4]), bot, { sh: 1, hi: 0 });
    q.rect(s * 3.6 - 3, -2 - lift, 7, 2, INK);
  }
  paint(q, poly([[sh[0] - 5, sh[1]], [sh[0] + 5, sh[1]], [sh[0] + 6, sh[1] + 3], [hip[0] + 5, hip[1] + 1], [hip[0] - 5, hip[1] + 1], [sh[0] - 6, sh[1] + 3]]), top, { sh: 2 });
  const a = l.arms ?? 'down';
  for (const s of [-1, 1]) {
    const from: Pt = [sh[0] + s * 5, sh[1] + 2];
    const up = a === 'up' || (a === 'one' && s > 0);
    const to: Pt = up ? [sh[0] + s * 13 + side, sh[1] - 12 + dip * 2] : a === 'fold' ? [sh[0] - s * 2, sh[1] + 6] : a === 'mop' ? [sh[0] + 9 + s * 2, sh[1] + 5 + s * 2] : a === 'glass' ? [sh[0] + s * 4 + 2, sh[1] + 5] : [sh[0] + s * 8, sh[1] + 10];
    const el: Pt = up ? [from[0] + s * 5, from[1] - 3] : [(from[0] + to[0]) / 2 + s * 2, (from[1] + to[1]) / 2 + 1];
    paint(q, limb([from, el, to], [2.2, 2, 1.7]), skin, { sh: 0, hi: 0 });
    paint(q, limb([from, [(from[0] + el[0]) / 2, (from[1] + el[1]) / 2]], [2.5, 2.4]), top, { sh: 0, hi: 0 });
  }
  if (a === 'mop') {
    q.line(sh[0] + 10, sh[1] - 8, sh[0] + 16, -2, hex('#d8b487'));
    paint(q, blob([[sh[0] + 11, -5], [sh[0] + 20, -5], [sh[0] + 23, 0], [sh[0] + 8, 0]]), ramp('#e7e2ea'), { sh: 1 });
  }
  paint(q, ell(hd[0], hd[1], 9.5, 9), skin, { sh: 2, hi: 0 });
  for (const s of [-1, 1]) q.rect(hd[0] + s * 4, hd[1] + 1, 1, 3, INK);
  q.rect(hd[0], hd[1] + 6, 2, 1, skin[0]);
  if (l.hairStyle === 'cap') {
    paint(q, blob([[hd[0] - 10, hd[1] - 2], [hd[0] - 9, hd[1] - 9], [hd[0], hd[1] - 12], [hd[0] + 9, hd[1] - 9], [hd[0] + 10, hd[1] - 2]]), top, { sh: 2 });
    q.rect(hd[0] + 4, hd[1] - 3, 11, 2, top[1]);
  } else paint(q, blob([[hd[0] - 10, hd[1] + 2], [hd[0] - 10, hd[1] - 7], [hd[0], hd[1] - 12], [hd[0] + 10, hd[1] - 7], [hd[0] + 10, hd[1] + 2], [hd[0] + 7, hd[1] - 3], [hd[0] - 3, hd[1] - 4]]), hair, { sh: 2 });
  if (l.shade) lightFigure(q, l.shade.ambient, { col: l.shade.rim, a: l.shade.a, side: l.shade.side });
  return q;
}

/** Dust or sparks drifting in a box. */
export function motes(p: Px, x: number, y: number, w: number, h: number, n: number, clock: number, col: RGB, a: number, rise = 3) {
  for (let k = 0; k < n; k++) {
    // (The sway is outside the wrap, or one near the edge would flick from side to side.)
    const mx = x + mod(k * 47.3, w) + Math.sin(clock * 0.4 + k) * 9;
    const my = y + mod(k * 31.7 - clock * rise * (1 + (k % 3) * 0.4), h);
    const tw = 0.5 + 0.5 * Math.sin(clock * 1.7 + k * 2.1);
    if (tw > 0.25) screen(p, mx, my, col, a * tw);
  }
}

export const glowAt = (p: Px, x: number, y: number, rx: number, ry: number, col: RGB, a: number) => glow(p, { x, y, rx, ry, col, a });
export { blob, box, ell, flat, limb, paint, poly, ramp, screen };
export type { Pt };
