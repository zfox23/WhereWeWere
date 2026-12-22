/**
 * Band Class — a student's room: a scene kit, then its modifiers (time of
 * day, weather, lighting, props), coloured from their album art, with a prop
 * for their instrument and the student standing in it. Weather and a few kit
 * details move with `tick`.
 *
 * The room is composed in a 160×100 core (SCENE_W×SCENE_H), but can be drawn
 * at any larger size (a SceneFrame) to fill a window: the core sits at an
 * offset, and walls, floors, skies, seas and the like run on to the edges,
 * with more windows, trees, booths... out in the extra space. Kits draw in
 * core coordinates; Ctx's L/R/T/B are the frame's edges in those coordinates.
 */

import type { Character } from '../../band/state';
import { KITS as KIT_LIST, modifierGroupOf } from '../../band/catalog';
import { Px, hex, luminance, mix, rng, shade, type RGB } from './pixel';
import { SPRITE_H, SPRITE_W, drawSprite, hopOf, type Palette } from './sprite';
import type { Groove } from './tempo';

export const SCENE_W = 160;
export const SCENE_H = 100;
/** Where the student's feet are. */
const FLOOR = 90;

type Rect = [number, number, number, number];

interface Ctx {
  p: Px;
  pal: Palette;
  time: string;
  sky: [RGB, RGB];
  night: boolean;
  tick: number;
  seed: number;
  /** Where weather shows: the whole scene outdoors, windows indoors. */
  windows: Rect[];
  /** The frame's edges, in core coordinates (L, T ≤ 0; R ≥ SCENE_W; B ≥ SCENE_H). */
  L: number;
  R: number;
  T: number;
  B: number;
  /** Frame width and height (R − L, B − T). */
  W: number;
  H: number;
  /** The song's beat, for things in the room that move with it. */
  beat: Beat;
}

/**
 * Where the music is in its beat. While a song with a steady beat plays,
 * lights flash, speakers pump and things sway on it; otherwise `n` and `t`
 * count on slowly from `tick` so the room still drifts, with no flashes.
 */
export interface Beat {
  /** A song with a known beat is playing. */
  on: boolean;
  /** Beats so far, smoothly. */
  t: number;
  /** Whole beats so far. */
  n: number;
  /** How far into this beat, 0..1. */
  f: number;
  /** 1 on the beat, gone by half way through it; always 0 when not `on`. */
  pulse: number;
}

/** Idle, a "beat" every six ticks (0.75 s). */
const IDLE_TICKS_PER_BEAT = 6;

export function beatOf(groove: Groove | null | undefined, tick: number): Beat {
  if (groove && groove.amount > 0.03 && Number.isFinite(groove.phase)) {
    const n = Math.floor(groove.phase);
    const f = groove.phase - n;
    return { on: true, t: groove.phase, n, f, pulse: Math.max(0, 1 - f * 2) ** 2 };
  }
  const t = tick / IDLE_TICKS_PER_BEAT;
  const n = Math.floor(t);
  return { on: false, t, n, f: t - n, pulse: 0 };
}

/** `a` mod `m`, never negative. */
const mod = (a: number, m: number) => ((a % m) + m) % m;
/** A steady pseudo-random whole number for a pair of ints. */
const hash2 = (a: number, b: number) => {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
};

/** A room drawn larger than its core: `w`×`h`, with the core's top-left at (`ox`, `oy`). */
export interface SceneFrame {
  w: number;
  h: number;
  ox: number;
  oy: number;
}

/** The first multiple of `step` (plus `phase`) at or before `x`. */
const alignDown = (x: number, step: number, phase = 0) => Math.floor((x - phase) / step) * step + phase;

/**
 * Call `f(x)` at spots out in the frame's extra width, `step` apart, beyond
 * the core (`[from, to)` is what the core already fills): for repeating a
 * kit's windows, booths, trees... `w` is the thing's width.
 */
function alongMargins(c: Ctx, step: number, w: number, f: (x: number) => void, from = 0, to = SCENE_W) {
  for (let x = from - step; x >= c.L + 2; x -= step) f(x);
  for (let x = to + step - w; x + w <= c.R - 2; x += step) f(x);
}

/** The whole frame is sky-lit (outdoors): weather everywhere. */
const open = (c: Ctx) => c.windows.push([c.L, c.T, c.W, c.H]);

const SKIES: Record<string, [RGB, RGB]> = {
  dawn: [hex('#e98f9a'), hex('#fcd9a4')],
  day: [hex('#6fb6ea'), hex('#cfe8f6')],
  dusk: [hex('#3a2a63'), hex('#f2875a')],
  night: [hex('#0a0f2c'), hex('#2b2f5f')],
};

const WOOD = hex('#9a6234');
const INK: RGB = [30, 26, 36];

/** A sky over x, y, w, h; the sun or moon sits in `sun` (default: the same box). */
function drawSky(c: Ctx, x: number, y: number, w: number, h: number, sun: Rect = [x, y, w, h]) {
  const { p, sky, night, time, seed, tick } = c;
  p.vgrad(x, y, w, h, sky[0], sky[1], 6);
  if (night || time === 'dusk') {
    const r = rng(seed + 7);
    for (let k = 0; k < (w * h) / 60; k++) {
      const sx = x + Math.floor(r() * w);
      const sy = y + Math.floor(r() * h * 0.8);
      const tw = (tick + k) % 11 === 0 ? 0.3 : night ? 0.9 : 0.35;
      p.set(sx, sy, [255, 250, 230], tw);
    }
  }
  // Sun or moon.
  const [sx0, sy0, sw, sh] = sun;
  const big = sw > 60;
  if (big) {
    const cx = sx0 + Math.floor(sw * 0.78);
    const cy = sy0 + Math.floor(sh * (time === 'day' ? 0.22 : time === 'night' ? 0.25 : 0.62));
    if (night) {
      p.circle(cx, cy, 4, [244, 240, 214]);
      p.circle(cx + 2, cy - 1, 3, sky[0]);
    } else p.circle(cx, cy, time === 'day' ? 4 : 6, time === 'day' ? [255, 240, 170] : [255, 200, 140], time === 'day' ? 1 : 0.9);
  }
}

function inWindows(c: Ctx, x: number, y: number): boolean {
  return c.windows.some(([wx, wy, ww, wh]) => x >= wx && y >= wy && x < wx + ww && y < wy + wh);
}

function windowAt(c: Ctx, x: number, y: number, w: number, h: number, frame: RGB = WOOD) {
  c.p.rect(x - 2, y - 2, w + 4, h + 4, frame);
  drawSky(c, x, y, w, h);
  c.p.rect(x + Math.floor(w / 2), y, 1, h, frame);
  c.p.rect(x, y + Math.floor(h / 2), w, 1, frame);
  c.p.rect(x - 3, y + h + 2, w + 6, 2, shade(frame, 0.15));
  c.windows.push([x, y, w, h]);
}

function planks({ p, L, R, B, W }: Ctx, y: number, color: RGB) {
  p.rect(L, y, W, B - y, color);
  for (let j = y + 3; j < B; j += 4) p.rect(L, j, W, 1, shade(color, -0.12));
  for (let j = y; j < B; j += 4) for (let i = alignDown(L, 26, ((j / 4) % 2) * 13); i < R; i += 26) p.rect(i, j, 1, 3, shade(color, -0.12));
}

function checker({ p, L, R, B }: Ctx, y: number, a: RGB, b: RGB) {
  for (let j = y; j < B; j++) for (let i = L; i < R; i++) p.set(i, j, (Math.floor(i / 6) + Math.floor((j - y) / 4)) % 2 ? a : b);
}

function ground({ p, L, B, W }: Ctx, y: number, color: RGB, r: () => number) {
  p.rect(L, y, W, B - y, color);
  const dots = Math.round((120 * W * (B - y)) / (SCENE_W * (SCENE_H - y)));
  for (let k = 0; k < dots; k++) p.set(L + Math.floor(r() * W), y + 1 + Math.floor(r() * (B - y)), shade(color, r() > 0.5 ? 0.12 : -0.12));
}

/** A pine; `lean` tips its top that many pixels sideways (it sways). */
function pine(p: Px, x: number, base: number, h: number, color: RGB, lean = 0) {
  for (let j = 0; j < h; j++) {
    const half = Math.floor((j / h) * (h / 2.6)) + ((j % 4) === 3 ? -1 : 0);
    p.rect(x - half + Math.round(lean * (1 - j / h) ** 2), base - h + j, half * 2 + 1, 1, color);
  }
  p.rect(x, base, 1, 2, shade(WOOD, -0.3));
}

/** A soft glow that swells on the beat. */
function glow(c: Ctx, x: number, y: number, rx: number, ry: number, col: RGB, base: number, extra = 0.15) {
  c.p.ellipse(x, y, rx, ry, col, base + extra * c.beat.pulse);
}

/** A speaker cone (housing `w`×`h` at x, y) that pumps on the beat. */
function speaker(c: Ctx, x: number, y: number, w: number, h: number) {
  const { p, beat } = c;
  p.rect(x, y, w, h, INK);
  const r = Math.max(1, Math.floor(Math.min(w, h) / 2) - 1);
  const cx = x + Math.floor(w / 2);
  const cy = y + h - r - 1;
  p.circle(cx, cy, r, hex('#3a3a44'));
  p.circle(cx, cy, Math.max(0, Math.round((r - 1) * (0.45 + 0.55 * beat.pulse))), hex('#5a5a66'));
  if (h - 2 * r >= 4) p.circle(cx, y + 2, 1, hex('#4a4a55'));
}

/** A ring of pixels (for wheels and portholes). */
function ring(p: Px, cx: number, cy: number, r: number, col: RGB, a = 1) {
  const steps = Math.max(12, Math.round(r * 7));
  for (let k = 0; k < steps; k++) {
    const ang = (k / steps) * Math.PI * 2;
    p.set(Math.round(cx + Math.cos(ang) * r), Math.round(cy + Math.sin(ang) * r), col, a);
  }
}

const KITS: Record<string, (c: Ctx) => void> = {
  bedroom(c) {
    const { p, pal } = c;
    const wall = mix(pal.secondary, hex('#efe3d0'), 0.65);
    p.rect(c.L, c.T, c.W, 72 - c.T, wall);
    p.rect(c.L, 70, c.W, 2, shade(wall, -0.2));
    windowAt(c, 16, 14, 34, 28);
    alongMargins(c, 64, 34, (x) => windowAt(c, x, 14, 34, 28));
    // An LED strip under the ceiling: it changes colour on each beat.
    const leds = [c.pal.accent, c.pal.primary, c.pal.secondary];
    const led = c.beat.on ? leds[mod(c.beat.n, 3)] : c.pal.accent;
    p.rect(c.L, 3, c.W, 1, mix(led, [255, 255, 255], 0.2 + 0.4 * c.beat.pulse));
    p.rect(c.L, 4, c.W, 3, led, 0.12 + 0.2 * c.beat.pulse);
    // Speakers on the windowsill.
    speaker(c, 14, 36, 6, 8);
    speaker(c, 46, 36, 6, 8);
    planks(c, 72, hex('#b98552'));
    // Bed.
    p.rect(108, 66, 48, 16, shade(pal.primary, -0.1));
    p.rect(108, 62, 12, 7, [245, 244, 240]);
    p.rect(104, 56, 4, 30, WOOD);
    p.rect(108, 80, 48, 4, WOOD);
    p.rect(122, 66, 34, 2, shade(pal.primary, 0.25));
    // Rug.
    p.ellipse(80, 92, 30, 5, mix(pal.accent, wall, 0.4));
  },
  rooftop(c) {
    const { p, pal, night, seed } = c;
    drawSky(c, c.L, c.T, c.W, 80 - c.T, [0, 0, SCENE_W, 80]);
    open(c);
    const r = rng(seed + 3);
    for (let x = c.L; x < c.R; ) {
      const w = 10 + Math.floor(r() * 16);
      const h = 18 + Math.floor(r() * 40);
      const col = shade(mix(pal.primary, [40, 44, 70], 0.7), -0.2 - r() * 0.2);
      p.rect(x, 80 - h, w - 1, h, col);
      for (let j = 80 - h + 3; j < 78; j += 4) {
        for (let i = x + 2; i < x + w - 3; i += 3) {
          if (r() > (night ? 0.55 : 0.85)) p.set(i, j, night ? [255, 214, 120] : [190, 215, 235]);
          // On the beat, a scatter of other windows lights up.
          else if (c.beat.pulse > 0.2 && hash2(i, j) % 5 === mod(c.beat.n, 5)) p.set(i, j, mix(pal.accent, [255, 240, 200], 0.5), c.beat.pulse);
        }
      }
      x += w;
    }
    p.rect(c.L, 80, c.W, c.B - 80, hex('#5a5d68'));
    p.rect(c.L, 80, c.W, 2, hex('#7a7d88'));
    // Water tower.
    p.rect(128, 56, 18, 14, WOOD);
    p.rect(126, 54, 22, 3, shade(WOOD, -0.3));
    p.line(130, 70, 128, 80, INK);
    p.line(144, 70, 146, 80, INK);
    // A red light on the tower, blinking on the beat.
    p.rect(137, 50, 1, 4, INK);
    const blink = c.beat.on ? c.beat.pulse : c.tick % 8 < 2 ? 1 : 0;
    p.set(137, 49, shade([220, 40, 50], -0.5 + 0.5 * blink));
    if (blink > 0.1) p.circle(137, 49, 2, [255, 60, 60], 0.25 * blink);
  },
  beach(c) {
    const { p, tick } = c;
    drawSky(c, c.L, c.T, c.W, 58 - c.T, [0, 0, SCENE_W, 58]);
    open(c);
    const sea = mix(hex('#2f7fb5'), c.sky[1], 0.25);
    p.rect(c.L, 58, c.W, 16, sea);
    const roll = c.beat.on ? Math.floor(c.beat.t * 3) : tick * 2;
    for (let k = 0; k < Math.round((14 * c.W) / SCENE_W); k++) p.rect(c.L + mod(k * 23 + roll, c.W), 60 + (k % 4) * 3, 4, 1, shade(sea, 0.35));
    p.rect(c.L, 74, c.W, c.B - 74, hex('#e8cf98'));
    // The surf runs up the sand on each beat.
    const surf = Math.round(2 * c.beat.pulse);
    for (let i = c.L; i < c.R; i++) {
      p.set(i, 74 + (mod(i + tick, 9) === 0 ? 1 : 0), [250, 250, 245]);
      for (let j = 1; j <= surf; j++) if (mod(i * 7 + j, 5)) p.set(i, 74 + j, [250, 250, 245], 0.8);
    }
    // A beach ball, bouncing on the beat.
    const hop = c.beat.on ? Math.round(7 * Math.sin(Math.PI * c.beat.f)) : 0;
    p.ellipse(146, 92, 3 - Math.min(2, hop >> 2), 1, [0, 0, 0], 0.2);
    p.circle(146, 88 - hop, 3, [245, 245, 240]);
    p.rect(143, 87 - hop, 3, 3, c.pal.accent);
    p.rect(147, 86 - hop, 2, 3, c.pal.primary);
    // Umbrella.
    p.line(30, 60, 30, 92, INK);
    p.ellipse(30, 60, 14, 4, c.pal.primary);
    p.rect(16, 60, 29, 1, shade(c.pal.primary, -0.3));
  },
  forest(c) {
    const { p, pal, seed } = c;
    drawSky(c, c.L, c.T, c.W, 84 - c.T, [0, 0, SCENE_W, 84]);
    open(c);
    const r = rng(seed + 11);
    const green = mix(hex('#2f6b3f'), pal.primary, 0.15);
    // The core's trees as they were; more of the same out to the edges.
    // The front trees sway to one side on a beat and back on the next.
    const sway = c.beat.on ? 1.6 * Math.cos(Math.PI * c.beat.t) : 0;
    const more = (n: number, base: number, h0: number, dh: number, col: RGB, lean: number) => {
      for (let k = 0; k < n; k++) pine(p, Math.floor(r() * SCENE_W), base, h0 + Math.floor(r() * dh), col, lean);
      const r2 = rng(seed + base);
      alongMargins(c, Math.round(SCENE_W / n), 1, (x) => pine(p, x + Math.floor(r2() * 8), base, h0 + Math.floor(r2() * dh), col, lean));
    };
    more(14, 76, 26, 20, shade(green, -0.25), sway / 2);
    more(10, 84, 34, 24, green, sway);
    ground(c, 84, hex('#4f7a3a'), r);
    p.ellipse(130, 88, 6, 2, hex('#7a7266'));
  },
  cafe(c) {
    const { p, pal } = c;
    p.rect(c.L, c.T, c.W, 74 - c.T, hex('#f0e2cc'));
    for (let j = 0; j < 30; j += 5) for (let i = alignDown(c.L, 12, ((j / 5) % 2) * 6); i < c.R; i += 12) p.rect(i, 44 + j, 11, 4, hex('#b5603f'));
    windowAt(c, 12, 10, 40, 26, hex('#3b3a40'));
    alongMargins(c, 60, 40, (x) => windowAt(c, x, 10, 40, 26, hex('#3b3a40')));
    // Menu board.
    p.rect(64, 8, 30, 20, hex('#2d3a33'));
    p.text(67, 11, 'MENU', [240, 240, 230]);
    p.rect(67, 18, 22, 1, [200, 200, 190]);
    p.rect(67, 22, 16, 1, [200, 200, 190]);
    checker(c, 74, hex('#2f2f36'), hex('#e9e4da'));
    // Counter + machine.
    p.rect(110, 58, 50, 30, shade(pal.primary, -0.2));
    p.rect(110, 56, 50, 3, WOOD);
    p.rect(132, 44, 14, 12, [190, 195, 200]);
    p.rect(135, 52, 2, 3, INK);
    // Steam puffs from the machine on the beat.
    if (c.beat.pulse > 0.05) for (let k = 0; k < 3; k++) p.set(139 + (k % 2), 42 - k * 2 - Math.round(c.beat.f * 6), [255, 255, 255], 0.7 * c.beat.pulse);
    // Pendant lamps over the counter, glowing on the beat.
    for (const x of [128, 158]) {
      p.rect(x, c.T, 1, 26 - c.T, INK);
      p.rect(x - 3, 26, 7, 3, shade(pal.accent, -0.2));
      p.rect(x - 2, 29, 5, 1, [255, 236, 180]);
      glow(c, x, 32, 9, 5, [255, 230, 160], 0.06, 0.2);
    }
  },
  train(c) {
    const { p, pal, tick } = c;
    const wall = mix(pal.secondary, hex('#d9dbe0'), 0.6);
    p.rect(c.L, c.T, c.W, 76 - c.T, wall);
    const along = (phase: number) => {
      const out: number[] = [];
      for (let x = alignDown(c.L, 48, phase); x < c.R; x += 48) out.push(x);
      return out;
    };
    for (const x of along(14)) {
      c.p.rect(x - 2, 14, 40, 30, shade(wall, -0.3));
      drawSky(c, x, 16, 36, 26);
      c.windows.push([x, 16, 36, 26]);
      // Scenery rolling by.
      for (let i = 0; i < 36; i++) {
        const h = 6 + Math.round(4 * Math.sin((i + tick * 3 + x) / 7));
        p.rect(x + i, 42 - h, 1, h, mix(hex('#4c7a4a'), c.sky[0], 0.3));
      }
      p.rect(x, 16, 36, 1, shade(wall, -0.3));
    }
    p.rect(c.L, 76, c.W, c.B - 76, hex('#4a4d57'));
    for (const x of along(6)) {
      p.rect(x, 56, 48, 20, shade(pal.primary, -0.15));
      p.rect(x, 54, 48, 4, shade(pal.primary, 0.1));
    }
    p.rect(c.L, 8, c.W, 2, [170, 172, 180]);
    // Hand straps, swinging with the beat.
    const swing = c.beat.on ? Math.round(1.4 * Math.cos(Math.PI * c.beat.t)) : 0;
    for (let x = alignDown(c.L, 16, 4); x < c.R; x += 16) {
      p.line(x, 10, x + swing, 15, shade(pal.primary, -0.3));
      p.rect(x + swing - 1, 16, 3, 3, [200, 202, 208]);
      p.set(x + swing, 17, wall);
    }
  },
  stage(c) {
    const { p, pal, tick } = c;
    p.rect(c.L, c.T, c.W, 78 - c.T, hex('#15131c'));
    // The curtains are drawn back to the frame's edges.
    for (let x = c.L; x < c.L + 26; x++) p.rect(x, c.T, 1, 78 - c.T, shade(hex('#8c1c2c'), x % 4 === 0 ? -0.3 : 0));
    for (let x = c.R - 26; x < c.R; x++) p.rect(x, c.T, 1, 78 - c.T, shade(hex('#8c1c2c'), x % 4 === 0 ? -0.3 : 0));
    p.rect(c.L, c.T, c.W, 6 - c.T, hex('#6a1522'));
    planks(c, 78, hex('#5a3a22'));
    // Coloured beams from the rig, left and right in turn on each beat.
    if (c.beat.on) {
      const left = mod(c.beat.n, 2) === 0;
      const from = left ? 24 : 136;
      const col = left ? pal.accent : pal.secondary;
      for (let d = -6; d <= 6; d += 2) p.line(from, 6, 80 + (left ? -1 : 1) * 10 + d * 3, 78, col, 0.08 + 0.22 * c.beat.pulse);
    }
    // Spotlight.
    for (let j = c.T; j < 90; j++) {
      const half = 6 + Math.max(0, j) * 0.28;
      p.rect(Math.round(80 - half), j, Math.round(half * 2), 1, mix(pal.accent, [255, 240, 200], 0.6), 0.1 + (Math.max(0, j) / 90) * 0.08 + 0.1 * c.beat.pulse);
    }
    // Amps.
    const amps = [30, 112];
    alongMargins(c, 52, 18, (x) => amps.push(x), 30, 130);
    for (const x of amps) {
      p.rect(x, 62, 18, 18, INK);
      p.circle(x + 9, 71, 5, hex('#3a3a44'));
      p.circle(x + 9, 71, c.beat.on ? 2 + Math.round(2 * c.beat.pulse) : 2 + (tick % 2), hex('#55555f'));
    }
  },
  observatory(c) {
    const { p, pal } = c;
    const sky: [RGB, RGB] = c.night || c.time === 'dusk' ? c.sky : [shade(c.sky[0], -0.3), c.sky[1]];
    drawSky({ ...c, sky, night: true }, c.L, c.T, c.W, 82 - c.T, [0, 0, SCENE_W, 82]);
    open(c);
    // A band of the Milky Way.
    const r = rng(c.seed + 5);
    for (let k = 0; k < Math.round((160 * c.W) / SCENE_W); k++) {
      const t = r();
      const x = c.L + t * c.W;
      p.set(Math.floor(x), Math.floor(10 + (x / SCENE_W) * 40 + (r() - 0.5) * 14), [230, 220, 255], 0.35 + r() * 0.4);
    }
    // A few bright stars, taking turns to flare on the beat.
    if (c.beat.on) {
      const rs = rng(c.seed + 23);
      for (let k = 0; k < Math.round((9 * c.W) / SCENE_W); k++) {
        const x = Math.floor(c.L + rs() * c.W);
        const y = Math.floor(c.T + rs() * (70 - c.T));
        if (mod(c.beat.n + k, 3)) continue;
        const a = c.beat.pulse;
        p.set(x, y, [255, 255, 240], 0.5 + 0.5 * a);
        if (a > 0.3) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.set(x + dx, y + dy, [220, 225, 255], a * 0.7);
      }
    }
    const hill = shade(mix(hex('#25344a'), pal.primary, 0.2), -0.2);
    p.rect(c.L, 82, c.W, c.B - 82, shade(hill, -0.15));
    p.ellipse(80, 108, 110, 24, hill);
    // Telescope.
    p.line(120, 86, 126, 72, INK);
    p.line(132, 86, 126, 72, INK);
    p.line(118, 68, 138, 58, hex('#c9ced6'));
    p.line(118, 69, 138, 59, hex('#a9aeb6'));
  },
  cabin(c) {
    const { p, tick } = c;
    for (let j = alignDown(c.T, 5); j < 76; j += 5) {
      p.rect(c.L, j, c.W, 5, shade(hex('#8a5a33'), (((j / 5) % 2) + 2) % 2 ? -0.08 : 0));
      p.rect(c.L, j + 4, c.W, 1, shade(hex('#8a5a33'), -0.3));
    }
    windowAt(c, 20, 16, 28, 24, hex('#5a3a22'));
    alongMargins(c, 60, 28, (x) => windowAt(c, x, 16, 28, 24, hex('#5a3a22')));
    // Fireplace.
    p.rect(108, 36, 40, 42, hex('#7d7a78'));
    for (let j = 36; j < 78; j += 4) for (let i = 108 + ((j / 4) % 2) * 4; i < 148; i += 8) p.rect(i, j, 7, 3, hex('#8f8b88'));
    p.rect(116, 56, 24, 22, hex('#1e1a1c'));
    // The fire flares up on the beat.
    const flare = Math.round(5 * c.beat.pulse);
    for (let k = 0; k < 6; k++) {
      const h = 6 + ((tick + k * 3) % 5) + flare - (k === 0 || k === 5 ? flare >> 1 : 0);
      p.rect(119 + k * 3, 76 - h, 2, h, k % 2 ? hex('#ffb347') : hex('#ff6a2c'));
    }
    if (c.beat.pulse > 0.4) for (let k = 0; k < 3; k++) p.set(122 + k * 6, 76 - 14 - flare - k, [255, 220, 140]);
    glow(c, 128, 70, 22, 9, [255, 150, 60], 0.05, 0.12);
    p.rect(104, 34, 48, 3, hex('#5a3a22'));
    planks(c, 78, hex('#6e4527'));
    p.ellipse(80, 92, 34, 5, mix(c.pal.primary, hex('#7a2f2f'), 0.4));
  },
  desert(c) {
    const { p, pal, seed } = c;
    drawSky(c, c.L, c.T, c.W, 70 - c.T, [0, 0, SCENE_W, 70]);
    open(c);
    const mesa = mix(hex('#b8613b'), pal.primary, 0.15);
    alongMargins(c, 70, 40, (x) => p.rect(x, 50 + (Math.abs(x) % 3) * 4, 40, 20 - (Math.abs(x) % 3) * 4, shade(mesa, -0.15)));
    p.rect(8, 46, 34, 24, mesa);
    p.rect(14, 42, 22, 4, mesa);
    p.rect(108, 52, 44, 18, shade(mesa, -0.1));
    const r = rng(seed + 9);
    ground(c, 70, hex('#d9a066'), r);
    // Road.
    for (let j = 70; j < c.B; j++) {
      const half = 2 + (j - 70) * 1.6;
      p.rect(Math.round(80 - half), j, Math.round(half * 2), 1, hex('#4b4750'));
      // The lines come towards you, a step on each beat.
      if (mod(j - 70 - (c.beat.on ? Math.floor(c.beat.t * 3) : 0), 6) < 3) p.rect(79, j, 2, 1, [240, 220, 120]);
    }
    // Cactus.
    p.rect(134, 72, 4, 18, hex('#4f8a4a'));
    p.rect(130, 76, 4, 2, hex('#4f8a4a'));
    p.rect(130, 72, 2, 4, hex('#4f8a4a'));
    // A tumbleweed rolling by, hopping on each beat.
    const tx = c.L + mod(Math.round(c.beat.t * 4), c.W + 12) - 6;
    const hop = c.beat.on ? Math.round(5 * Math.sin(Math.PI * c.beat.f)) : 0;
    p.ellipse(tx, 92, 3, 1, [0, 0, 0], 0.15);
    p.circle(tx, 88 - hop, 3, hex('#a07a45'));
    for (let k = 0; k < 4; k++) {
      const a = c.beat.t * 1.5 + k * 0.8;
      p.line(tx, 88 - hop, tx + Math.round(Math.cos(a) * 3), 88 - hop + Math.round(Math.sin(a) * 3), hex('#6e4f2a'));
    }
  },
  library(c) {
    const { p, pal, seed } = c;
    p.rect(c.L, c.T, c.W, 78 - c.T, hex('#4a3426'));
    const r = rng(seed + 13);
    for (let shelf = -Math.ceil(-c.T / 18); shelf < 4; shelf++) {
      const y = 6 + shelf * 18;
      p.rect(c.L, y + 14, c.W, 2, hex('#2e2018'));
      for (let x = c.L + 2; x < c.R - 2; ) {
        const w = 2 + Math.floor(r() * 3);
        const h = 9 + Math.floor(r() * 5);
        const col = [pal.primary, pal.secondary, pal.accent, hex('#7a4a3a'), hex('#2f4a6a'), hex('#5f6a3a')][Math.floor(r() * 6)];
        p.rect(x, y + 14 - h, w, h, shade(col, -0.15 + r() * 0.2));
        x += w + (r() > 0.85 ? 3 : 0);
      }
    }
    planks(c, 78, hex('#7a4f2e'));
    p.rect(118, 66, 30, 4, WOOD);
    p.rect(120, 70, 2, 14, WOOD);
    p.rect(144, 70, 2, 14, WOOD);
    // A green reading lamp on the table, glowing on the beat.
    p.rect(136, 64, 7, 2, hex('#b08a3a'));
    p.rect(139, 58, 1, 6, hex('#b08a3a'));
    p.rect(135, 55, 9, 3, hex('#2f7a4a'));
    p.rect(136, 58, 7, 1, mix([255, 236, 170], [255, 255, 255], c.beat.pulse * 0.5));
    glow(c, 139, 63, 12, 4, [255, 230, 150], 0.1, 0.22);
  },
  garden(c) {
    const { p, pal, seed } = c;
    drawSky(c, c.L, c.T, c.W, 76 - c.T, [0, 0, SCENE_W, 76]);
    open(c);
    const r = rng(seed + 17);
    ground(c, 76, hex('#6a9a4a'), r);
    for (let x = alignDown(c.L, 8); x < c.R; x += 8) {
      p.rect(x, 56, 5, 22, [244, 240, 232]);
      p.rect(x + 1, 54, 3, 2, [244, 240, 232]);
    }
    p.rect(c.L, 62, c.W, 2, [224, 220, 212]);
    p.rect(c.L, 72, c.W, 2, [224, 220, 212]);
    for (let k = 0; k < Math.round((26 * c.W * (c.B - 78)) / (SCENE_W * 22)); k++) {
      const x = c.L + Math.floor(r() * c.W);
      const y = 78 + Math.floor(r() * (c.B - 82));
      // Half the flowers nod on one beat, half on the next.
      const nod = c.beat.on && mod(k + c.beat.n, 2) === 0 && c.beat.pulse > 0.25 ? 1 : 0;
      p.line(x, y, x, y + 3, hex('#3f7a3a'));
      p.set(x + nod, y - 1 + nod, [pal.accent, pal.secondary, hex('#f2a7c3'), hex('#fff1a8')][k % 4]);
    }
  },
  subway(c) {
    const { p, pal } = c;
    p.rect(c.L, c.T, c.W, 76 - c.T, hex('#e9ece9'));
    for (let j = alignDown(c.T, 5); j < 76; j += 5) p.rect(c.L, j, c.W, 1, hex('#cfd3d0'));
    for (let i = alignDown(c.L, 8); i < c.R; i += 8) p.rect(i, c.T, 1, 76 - c.T, hex('#cfd3d0'));
    p.rect(c.L, 30, c.W, 6, pal.primary);
    p.rect(56, 12, 48, 12, INK);
    p.text(60, 15, 'TO TOWN', [245, 245, 245]);
    p.rect(c.L, 76, c.W, 14, hex('#8d8f95'));
    p.rect(c.L, 76, c.W, 2, hex('#f2c94c'));
    p.rect(c.L, 90, c.W, c.B - 90, hex('#2b2a30'));
    p.rect(c.L, 94, c.W, 1, hex('#77767e'));
    if (c.B > 104) p.rect(c.L, 99, c.W, 1, hex('#77767e'));
    // Strip lights, buzzing brighter on the beat.
    for (let x = alignDown(c.L, 40, 6); x < c.R; x += 40) {
      p.rect(x, 3, 28, 2, mix([225, 235, 230], [255, 255, 255], c.beat.pulse));
      glow(c, x + 14, 6, 18, 3, [235, 255, 245], 0.05, 0.15);
    }
    // The signal at the platform's end blinks on the beat.
    p.rect(148, 46, 5, 12, INK);
    p.set(150, 49, c.beat.on && c.beat.pulse > 0.2 ? [90, 255, 120] : [40, 90, 50]);
    p.set(150, 54, c.beat.on && c.beat.pulse <= 0.2 ? [255, 70, 60] : [90, 40, 40]);
    c.windows.push([0, 0, 0, 0]);
  },
  lighthouse(c) {
    const { p, night, tick } = c;
    drawSky(c, c.L, c.T, c.W, 64 - c.T, [0, 0, SCENE_W, 64]);
    open(c);
    p.rect(c.L, 64, c.W, c.B - 64, mix(hex('#24577f'), c.sky[1], 0.2));
    const waves = Math.round((12 * c.W * (c.B - 64)) / (SCENE_W * 36));
    const roll = c.beat.on ? Math.floor(c.beat.t * 3) : tick * 2;
    for (let k = 0; k < waves; k++) p.rect(c.L + mod(k * 29 + roll, c.W), 68 + (k % Math.max(5, Math.floor((c.B - 68) / 6))) * 6, 5, 1, [200, 225, 240], 0.7);
    p.ellipse(132, 86, 30, 10, hex('#5d5a58'));
    p.ellipse(40, 96, 40, 8, hex('#6b6764'));
    // Tower.
    for (let j = 0; j < 46; j++) {
      const half = 6 - Math.floor(j / 12);
      p.rect(132 - half, 78 - j, half * 2, 1, Math.floor(j / 8) % 2 ? hex('#c8323a') : [245, 245, 240]);
    }
    p.rect(127, 26, 10, 6, hex('#3a3a44'));
    p.rect(128, 27, 8, 4, night ? hex('#fff0a0') : hex('#cfe3ef'));
    p.rect(125, 24, 14, 2, hex('#2a2a32'));
    // The beam swings round, a side on each beat (in the dark).
    if (night || (c.beat.on && c.time === 'dusk')) {
      const dir = c.beat.on ? (mod(c.beat.n, 2) ? 1 : -1) : tick % 8 < 4 ? -1 : 1;
      const a = 0.25 + 0.2 * c.beat.pulse;
      for (let k = 0; k < 40; k++) p.rect(132 + dir * (6 + k), 28 - Math.floor(k / 10), 1, 3 + Math.floor(k / 10), [255, 240, 170], a);
    }
  },
  diner(c) {
    const { p, pal, tick } = c;
    p.rect(c.L, c.T, c.W, 76 - c.T, mix(pal.secondary, hex('#f4ecd8'), 0.7));
    p.rect(c.L, 40, c.W, 36, hex('#d6eae4'));
    p.rect(c.L, 40, c.W, 2, hex('#a8c8c0'));
    windowAt(c, 92, 8, 56, 26, hex('#b0b4ba'));
    const neon = c.beat.on ? mix(hex('#7a3a55'), hex('#ff5fa2'), 0.45 + 0.55 * c.beat.pulse) : tick % 12 < 11 ? hex('#ff5fa2') : hex('#7a3a55');
    p.text(18, 14, 'DINER', neon);
    p.rect(14, 10, 26, 13, neon, 0.15);
    checker(c, 76, hex('#e74c3c'), [245, 245, 245]);
    const booths = [14, 50];
    alongMargins(c, 36, 28, (x) => booths.push(x), 14, 160);
    for (const x of booths) {
      p.rect(x, 50, 28, 26, shade(pal.primary, -0.1));
      p.rect(x, 46, 28, 6, shade(pal.primary, 0.2));
    }
    p.rect(20, 66, 16, 3, [235, 235, 235]);
    // A jukebox, its lights running round on the beat.
    p.rect(124, 50, 20, 26, shade(hex('#c8323a'), -0.1));
    p.ellipse(134, 50, 10, 6, shade(hex('#c8323a'), -0.1));
    p.ellipse(134, 51, 7, 4, hex('#3a2a2a'));
    p.rect(128, 58, 12, 7, hex('#e9d9b0'));
    for (let k = 0; k < 4; k++) p.rect(129 + k * 3, 60, 2, 1, INK, 0.5);
    p.rect(127, 67, 14, 6, hex('#3a2a2a'));
    const bulbs: [number, number][] = [[125, 74], [125, 66], [125, 58], [126, 51], [130, 46], [134, 45], [138, 46], [142, 51], [143, 58], [143, 66], [143, 74]];
    bulbs.forEach(([x, y], k) => {
      const lit = c.beat.on ? mod(k - c.beat.n, 3) === 0 : mod(k - (tick >> 2), 3) === 0;
      p.set(x, y, lit ? [255, 230, 120] : [150, 90, 60]);
      if (lit && c.beat.on) p.circle(x, y, 1, [255, 220, 120], 0.3 * c.beat.pulse);
    });
  },
  harbor(c) {
    const { p, pal, tick } = c;
    drawSky(c, c.L, c.T, c.W, 60 - c.T, [0, 0, SCENE_W, 60]);
    open(c);
    p.rect(c.L, 60, c.W, 20, mix(hex('#2f6c86'), c.sky[1], 0.2));
    const roll = c.beat.on ? Math.floor(c.beat.t * 2) : tick;
    for (let k = 0; k < Math.round((10 * c.W) / SCENE_W); k++) p.rect(c.L + mod(k * 31 + roll, c.W), 63 + (k % 4) * 4, 6, 1, [210, 230, 240], 0.6);
    // The boats rock with the beat.
    const bob = c.beat.on ? Math.round(Math.sin(Math.PI * c.beat.t)) : tick % 4 < 2 ? 0 : 1;
    // Boats.
    p.rect(14, 64 + bob, 30, 6, pal.primary);
    p.rect(18, 60 + bob, 10, 4, [240, 240, 235]);
    p.line(36, 44 + bob, 36, 64 + bob, INK);
    p.rect(110, 66 - bob, 24, 5, hex('#c8323a'));
    p.line(122, 50 - bob, 122, 66 - bob, INK);
    for (let j = 0; j < 14; j++) p.rect(123, 51 - bob + j, Math.floor(j * 0.7), 1, [240, 236, 226]);
    // Quay.
    p.rect(c.L, 80, c.W, c.B - 80, hex('#8a8580'));
    for (let i = alignDown(c.L, 10); i < c.R; i += 10) p.rect(i, 80, 1, c.B - 80, hex('#6e6a66'));
    p.rect(140, 74, 6, 7, INK);
  },
  club(c) {
    const { p, pal, beat } = c;
    p.rect(c.L, c.T, c.W, 74 - c.T, hex('#120e1c'));
    for (let x = alignDown(c.L, 20); x < c.R; x += 20) p.rect(x, c.T, 1, 74 - c.T, hex('#1c1630'));
    p.rect(c.L, 72, c.W, 2, hex('#2a2340'));
    // Light spots from the mirror ball, wheeling round the walls.
    const spots = Math.round((26 * c.W) / SCENE_W);
    for (let k = 0; k < spots; k++) {
      const x = c.L + mod(k * 37 + Math.round(beat.t * 5), c.W);
      const y = c.T + mod(k * 23, Math.max(1, 70 - c.T));
      p.set(x, y, [pal.accent, pal.secondary, [255, 255, 255] as RGB][k % 3], 0.35 + 0.65 * beat.pulse);
    }
    // The mirror ball.
    p.rect(80, c.T, 1, 8 - c.T, [90, 90, 100]);
    p.circle(80, 12, 4, [170, 175, 190]);
    for (let j = -4; j <= 4; j += 2) for (let i = -4; i <= 4; i += 2) if (i * i + j * j <= 16 && mod(i + j + beat.n, 4) === 0) p.set(80 + i, 12 + j, [255, 255, 255]);
    // Lasers from the corners, fanning on each beat.
    if (beat.on) {
      const swing = Math.sin(beat.t * Math.PI * 0.5);
      for (let k = 0; k < 4; k++) {
        const tx = 80 + (k - 1.5) * 26 + swing * 30;
        p.line(c.L + 2, 6, tx, 74, pal.accent, 0.15 + 0.45 * beat.pulse);
        p.line(c.R - 3, 6, 160 - tx, 74, pal.secondary, 0.15 + 0.45 * beat.pulse);
      }
    }
    // The light-up floor: a new pattern on every beat.
    const cols = [pal.primary, pal.secondary, pal.accent];
    const dark = hex('#1a1626');
    for (let j = 74; j < c.B; j += 4) {
      for (let i = alignDown(c.L, 10); i < c.R; i += 10) {
        const ti = Math.floor(i / 10);
        const tj = Math.floor((j - 74) / 4);
        const lit = hash2(ti, tj + beat.n * 17) % 3 === 0;
        const col = lit ? mix(dark, cols[hash2(tj, ti) % 3], beat.on ? 0.45 + 0.45 * beat.pulse : 0.3) : dark;
        p.rect(i, j, 9, 3, col);
        p.rect(i, j + 3, 10, 1, hex('#0c0a12'));
        p.rect(i + 9, j, 1, 3, hex('#0c0a12'));
      }
    }
    // The DJ booth.
    p.rect(114, 58, 40, 16, hex('#24203a'));
    p.rect(114, 58, 40, 2, pal.accent, 0.5 + 0.5 * beat.pulse);
    p.rect(118, 54, 12, 4, INK);
    p.rect(136, 54, 12, 4, INK);
    speaker(c, 4, 52, 12, 22);
  },
  arcade(c) {
    const { p, pal, beat } = c;
    p.rect(c.L, c.T, c.W, 76 - c.T, hex('#1b1433'));
    // Neon squiggles on the wall.
    for (let x = alignDown(c.L, 24); x < c.R; x += 24) {
      p.line(x, 10, x + 6, 16, pal.accent, 0.35);
      p.line(x + 6, 16, x + 12, 10, pal.accent, 0.35);
    }
    const sign = mix(hex('#5ff2e6'), [255, 255, 255], beat.pulse * 0.6);
    p.text(57, 4, 'ARCADE', sign);
    p.rect(54, 2, 48, 9, sign, 0.08 + 0.15 * beat.pulse);
    // Cabinets along the back wall, each playing its own little game.
    const cabinet = (x: number, k: number) => {
      const body = shade([pal.primary, pal.accent, pal.secondary][mod(k, 3)], -0.35);
      p.rect(x, 38, 18, 38, body);
      p.rect(x + 1, 34, 16, 5, shade(body, 0.25));
      p.rect(x + 2, 35, 14, 3, mix(body, [255, 240, 200], 0.4 + 0.5 * beat.pulse));
      p.rect(x + 2, 42, 14, 11, INK);
      p.rect(x + 1, 56, 16, 4, shade(body, -0.3));
      p.set(x + 5, 57, [240, 60, 60]);
      p.set(x + 11, 57, [60, 200, 240]);
      p.set(x + 13, 58, [240, 220, 60]);
      const sx = x + 3;
      if (mod(k, 2) === 0) {
        // Bars, jumping on the beat.
        for (let i = 0; i < 6; i++) {
          const h = 1 + Math.round((2 + (hash2(i + k * 7, beat.n) % 7)) * (beat.on ? 0.3 + 0.7 * beat.pulse : 0.3));
          p.rect(sx + i * 2, 52 - h, 1, h, [pal.accent, [120, 255, 140] as RGB][i % 2]);
        }
      } else {
        // A ball back and forth between two bats, hitting one on each beat.
        const along = Math.abs(mod(beat.t + k * 0.5, 2) - 1);
        const bx = sx + Math.round(1 + along * 10);
        const by = 47 + Math.round(Math.sin(beat.t * 1.3 + k) * 3);
        p.rect(sx, by - 1, 1, 3, [240, 240, 240]);
        p.rect(sx + 11, by - 1, 1, 3, [240, 240, 240]);
        p.set(bx, by, [255, 255, 200]);
      }
    };
    const xs = [4, 26, 116, 138];
    xs.forEach((x, k) => cabinet(x, k));
    let extra = 4;
    alongMargins(c, 22, 18, (x) => cabinet(x, extra++), 4, 156);
    // Carpet with a neon confetti print.
    p.rect(c.L, 76, c.W, c.B - 76, hex('#191a3a'));
    const r = rng(c.seed + 31);
    for (let k = 0; k < Math.round((90 * c.W * (c.B - 76)) / (SCENE_W * 24)); k++) {
      p.set(c.L + Math.floor(r() * c.W), 77 + Math.floor(r() * (c.B - 77)), [hex('#ff5fa2'), hex('#5ff2e6'), hex('#f2e65f')][k % 3], 0.6);
    }
  },
  festival(c) {
    const { p, pal, beat } = c;
    drawSky(c, c.L, c.T, c.W, 70 - c.T, [0, 0, SCENE_W, 70]);
    open(c);
    // Light beams from the main stage, sweeping the sky.
    if (beat.on) {
      for (let k = 0; k < 4; k++) {
        const ang = -Math.PI / 2 + Math.sin(beat.t * Math.PI * 0.25 + k * 1.7) * 0.7;
        const fx = 50 + k * 20;
        const col = mix([pal.accent, pal.secondary][k % 2], [255, 255, 255], 0.4);
        p.line(fx, 28, fx + Math.cos(ang) * 120, 28 + Math.sin(ang) * 120, col, (c.night || c.time === 'dusk' ? 0.25 : 0.1) + 0.3 * beat.pulse);
      }
    }
    // Distant hills.
    p.ellipse(20, 72, 60, 12, mix(hex('#3d6b48'), c.sky[1], 0.35));
    p.ellipse(150, 72, 70, 10, mix(hex('#3d6b48'), c.sky[1], 0.25));
    // The main stage.
    const steel = hex('#2a2a33');
    p.rect(40, 26, 80, 3, steel);
    p.rect(40, 26, 2, 36, steel);
    p.rect(118, 26, 2, 36, steel);
    p.rect(42, 29, 76, 33, hex('#17151f'));
    const screen = mix(pal.primary, pal.accent, mod(beat.n, 2) ? 0.7 : 0.2);
    p.rect(56, 33, 48, 20, shade(screen, -0.5 + 0.5 * beat.pulse));
    p.circle(80, 43, 6, mix(screen, [255, 255, 255], 0.3 + 0.5 * beat.pulse));
    for (let k = 0; k < 8; k++) p.set(44 + k * 10, 30, k % 2 === mod(beat.n, 2) ? [255, 240, 200] : [90, 80, 70]);
    p.rect(44, 40, 8, 22, INK);
    p.rect(108, 40, 8, 22, INK);
    // Flags on poles, flapping on the beat.
    const flag = (x: number, k: number) => {
      p.rect(x, 34, 1, 30, [210, 210, 215]);
      const flap = beat.on ? (mod(beat.n + k, 2) ? 1 : -1) : mod((c.tick >> 2) + k, 2) ? 1 : -1;
      const col = [pal.accent, pal.secondary, pal.primary][mod(k, 3)];
      for (let j = 0; j < 5; j++) p.rect(x + 1, 34 + j + (flap < 0 && j > 2 ? 1 : 0), 6 - Math.abs(j - 2) + (flap > 0 ? 1 : -1), 1, shade(col, j % 2 ? -0.1 : 0));
    };
    flag(22, 0);
    flag(136, 1);
    let k2 = 2;
    alongMargins(c, 44, 8, (x) => flag(x, k2++), 22, 144);
    // Grass, then the crowd, bouncing on the beat (half on each).
    ground(c, 70, hex('#5f8f45'), rng(c.seed + 37));
    // Two rows of people, the back row darker; half jump on each beat.
    const row = (base: number, dark: number, phase: number) => {
      for (let x = alignDown(c.L, 6, phase); x < c.R; x += 6) {
        const h = hash2(x, base);
        const jump = beat.on && (h & 1) === mod(beat.n, 2) ? Math.round(2 * beat.pulse) : 0;
        const y = base - 9 - (h % 3) - jump;
        const shirt = shade(mix([pal.primary, pal.accent, pal.secondary][h % 3], INK, 0.35), -dark);
        const skin = shade(hex(['#eec1a0', '#b97a52', '#8d5636', '#d9a07a'][(h >>> 3) % 4]), -dark);
        p.rect(x, y + 3, 4, base - y - 3, shirt);
        p.rect(x + 1, y, 3, 3, skin);
        p.rect(x + 1, y, 3, 1, shade(INK, 0.2 - dark));
        // Hands in the air, for some, on the beat.
        if (beat.on && h % 4 === 0 && (x < 66 || x > 92)) {
          p.line(x, y + 3, x - 1, y - 1 - jump, skin);
          p.line(x + 3, y + 3, x + 4, y - 1 - jump, skin);
        }
      }
    };
    row(72, 0.45, 3);
    row(76, 0.25, 0);
  },
  studio(c) {
    const { p, pal, beat } = c;
    // Foam panels.
    const foam = shade(mix(pal.primary, hex('#3a3d4a'), 0.75), -0.2);
    p.rect(c.L, c.T, c.W, 76 - c.T, foam);
    for (let j = alignDown(c.T, 6); j < 76; j += 6) {
      for (let i = alignDown(c.L, 6); i < c.R; i += 6) {
        const across = mod(Math.floor(i / 6) + Math.floor(j / 6), 2) === 0;
        for (let k = 0; k < 5; k++) p.rect(across ? i : i + k, across ? j + k : j, across ? 5 : 1, 1, shade(foam, k % 2 ? -0.12 : 0.06));
      }
    }
    // The booth window, a mic waiting inside.
    p.rect(12, 14, 46, 32, hex('#24262e'));
    p.rect(14, 16, 42, 28, mix(hex('#2b3a48'), pal.secondary, 0.15));
    p.line(30, 44, 34, 30, [150, 150, 160]);
    p.rect(33, 26, 3, 5, [200, 200, 210]);
    p.rect(14, 16, 42, 2, [255, 255, 255], 0.08);
    // ON AIR, lit on the beat.
    const onAir = beat.on ? mix([120, 30, 30], [255, 60, 50], 0.5 + 0.5 * beat.pulse) : [120, 30, 30] as RGB;
    p.rect(70, 6, 30, 9, INK);
    p.text(72, 8, 'ON AIR', onAir);
    if (beat.on) p.rect(68, 4, 34, 13, [255, 60, 50], 0.08 + 0.15 * beat.pulse);
    // Carpet.
    p.rect(c.L, 76, c.W, c.B - 76, hex('#3a3540'));
    for (let j = 78; j < c.B; j += 3) for (let i = alignDown(c.L, 5, j % 2); i < c.R; i += 5) p.set(i, j, hex('#443e4b'));
    // The mixing desk, its meters jumping to the music.
    p.rect(112, 44, 44, 14, INK);
    for (let ch = 0; ch < 8; ch++) {
      const level = beat.on ? (3 + (hash2(ch, beat.n) % 7)) * (0.35 + 0.65 * beat.pulse) : 2;
      for (let s2 = 0; s2 < 10; s2++) {
        const col: RGB = s2 > 7 ? [240, 70, 60] : s2 > 5 ? [240, 210, 70] : [90, 220, 110];
        p.set(115 + ch * 5, 55 - s2, col, s2 < level ? 1 : 0.15);
        p.set(116 + ch * 5, 55 - s2, col, s2 < level ? 1 : 0.15);
      }
    }
    p.rect(114, 60, 44, 6, hex('#4a4d57'));
    p.rect(112, 66, 48, 14, hex('#2e3038'));
    for (let ch = 0; ch < 8; ch++) {
      p.rect(117 + ch * 5, 61, 1, 4, INK);
      p.rect(116 + ch * 5, 62 + (hash2(ch, 9) % 3), 3, 1, [220, 220, 225]);
    }
    p.rect(115, 80, 2, 8, INK);
    p.rect(154, 80, 2, 8, INK);
    speaker(c, 110, 32, 9, 12);
    speaker(c, 149, 32, 9, 12);
  },
  carnival(c) {
    const { p, pal, beat } = c;
    drawSky(c, c.L, c.T, c.W, 74 - c.T, [0, 0, SCENE_W, 74]);
    open(c);
    // The big wheel: it turns with the music, its lights chasing on the beat.
    const cx = 118;
    const cy = 38;
    const R = 28;
    const turn = beat.t * (Math.PI / 16);
    const steel: RGB = [235, 232, 226];
    p.line(cx, cy, cx - 16, 76, steel);
    p.line(cx, cy, cx + 16, 76, steel);
    for (let k = 0; k < 8; k++) {
      const a = turn + (k / 8) * Math.PI * 2;
      p.line(cx, cy, cx + Math.cos(a) * R, cy + Math.sin(a) * R, steel, 0.8);
    }
    ring(p, cx, cy, R, steel);
    for (let k = 0; k < 16; k++) {
      const a = turn + (k / 16) * Math.PI * 2;
      const lit = mod(k - beat.n, 4) === 0;
      p.set(Math.round(cx + Math.cos(a) * R), Math.round(cy + Math.sin(a) * R), lit ? mix([255, 230, 140], [255, 255, 255], beat.pulse) : [230, 160, 90]);
    }
    for (let k = 0; k < 8; k++) {
      const a = turn + (k / 8) * Math.PI * 2 + Math.PI / 8;
      const x = Math.round(cx + Math.cos(a) * R);
      const y = Math.round(cy + Math.sin(a) * R);
      p.rect(x - 2, y + 1, 5, 4, [pal.primary, pal.accent, pal.secondary][k % 3]);
      p.set(x, y, INK);
    }
    p.circle(cx, cy, 2, shade(pal.accent, -0.2));
    // Striped tents.
    const tent = (x: number, w: number, k: number) => {
      const top = 46;
      const col = [pal.primary, pal.accent][mod(k, 2)];
      for (let j = 0; j < 12; j++) {
        const half = Math.round((j / 12) * (w / 2));
        for (let i = -half; i <= half; i++) p.set(x + w / 2 + i, top + j, mod(Math.floor((i + w) / 4), 2) ? col : [245, 240, 230]);
      }
      for (let i = 0; i < w; i++) p.rect(x + i, top + 12, 1, 16, mod(Math.floor(i / 4), 2) ? col : [245, 240, 230]);
      p.rect(x + w / 2 - 3, top + 18, 6, 10, shade(col, -0.5));
      p.rect(x + w / 2, top - 4, 1, 4, INK);
      p.rect(x + w / 2 + 1, top - 4, 3, 2, pal.secondary);
    };
    tent(8, 40, 0);
    let k3 = 1;
    alongMargins(c, 56, 40, (x) => tent(x, 40, k3++), 8, 160);
    // Bunting with bulbs, blinking in turn on the beat.
    for (let i = 28; i < 116; i++) {
      const y = 30 + Math.round(10 * Math.sin(((i - 28) / 88) * Math.PI));
      p.set(i, y, [60, 60, 60]);
      if (mod(i, 6) === 0) p.set(i, y + 1, mod(i / 6 + beat.n, 2) ? [255, 226, 140] : [255, 120, 100], beat.on ? 0.6 + 0.4 * beat.pulse : 0.8);
    }
    ground(c, 74, hex('#a5825a'), rng(c.seed + 41));
    for (let i = alignDown(c.L, 3); i < c.R; i += 3) p.set(i, 74, hex('#6f9a4a'));
  },
  space(c) {
    const { p, pal, beat } = c;
    const hull = mix(hex('#8a92a4'), pal.secondary, 0.1);
    p.rect(c.L, c.T, c.W, 76 - c.T, hull);
    for (let x = alignDown(c.L, 32); x < c.R; x += 32) p.rect(x, c.T, 1, 76 - c.T, shade(hull, -0.2));
    for (let y = alignDown(c.T, 24, 2); y < 76; y += 24) p.rect(c.L, y, c.W, 1, shade(hull, -0.2));
    for (let x = alignDown(c.L, 32, 3); x < c.R; x += 32) for (let y = alignDown(c.T, 24, 5); y < 76; y += 24) p.set(x, y, shade(hull, 0.3));
    // Portholes out to space, stars streaking past on the beat.
    const port = (x: number, k: number) => {
      const cy = 30;
      p.circle(x, cy, 17, shade(hull, -0.35));
      p.circle(x, cy, 14, hex('#05060f'));
      const r = rng(c.seed + 51 + k);
      for (let s2 = 0; s2 < 26; s2++) {
        const sx = x - 14 + mod(Math.floor(r() * 28) - Math.floor(beat.t * (1 + (s2 % 3))), 28);
        const sy = cy - 14 + Math.floor(r() * 28);
        const len = 1 + Math.round(3 * beat.pulse * (s2 % 3));
        for (let j = 0; j < len; j++) if ((sx + j - x) ** 2 + (sy - cy) ** 2 <= 13 * 13) p.set(sx + j, sy, [230, 235, 255], 1 - j / (len + 1));
      }
      // A ringed planet in every other one.
      if (k % 2 === 0) {
        const px = x - 4;
        const py = cy + 4;
        p.circle(px, py, 5, shade(pal.primary, -0.15));
        p.circle(px - 1, py - 1, 3, shade(pal.primary, 0.1));
        p.set(px - 2, py - 3, shade(pal.primary, 0.4));
        for (let i = -9; i <= 9; i++) if (Math.abs(i) > 4 || i > -3) p.set(px + i, py + Math.round(i * 0.3), shade(pal.secondary, Math.abs(i) > 7 ? -0.3 : 0));
      }
      ring(p, x, cy, 15, shade(hull, 0.15));
    };
    port(30, 0);
    port(130, 1);
    let k4 = 2;
    alongMargins(c, 50, 34, (x) => port(x + 17, k4++), 13, 147);
    // A console of lights, a new set lit on every beat.
    p.rect(c.L, 60, c.W, 16, shade(hull, -0.3));
    for (let x = alignDown(c.L, 4, 2); x < c.R; x += 4) {
      for (const y of [63, 67, 71]) {
        const on = hash2(Math.floor(x / 4) + y, beat.n) % 3 === 0;
        const col = [pal.accent, [120, 255, 160] as RGB, [255, 200, 80] as RGB][hash2(x, y) % 3];
        p.set(x, y, on ? col : shade(col, -0.65), on && beat.on ? 0.6 + 0.4 * beat.pulse : 1);
      }
    }
    // Grating.
    p.rect(c.L, 76, c.W, c.B - 76, hex('#3e4350'));
    for (let j = 78; j < c.B; j += 3) p.rect(c.L, j, c.W, 1, hex('#4a505e'));
    for (let i = alignDown(c.L, 6); i < c.R; i += 6) p.rect(i, 76, 1, c.B - 76, hex('#333845'));
    // A beacon overhead, flashing on the beat.
    p.rect(77, c.T, 7, 4 - c.T, shade(hull, -0.4));
    p.rect(78, 4, 5, 2, beat.on ? mix([120, 30, 30], [255, 70, 60], beat.pulse) : [120, 30, 30]);
    if (beat.on) glow(c, 80, 6, 14, 5, [255, 70, 60], 0, 0.25);
  },
};

// --- props -----------------------------------------------------------------

/** Floor spots for props (bottom-centre), avoiding the student in the middle. */
const FLOOR_SPOTS: [number, number][] = [
  [34, 92],
  [126, 93],
  [52, 95],
  [108, 96],
  [16, 96],
  [146, 96],
];
const WALL_PROPS = new Set(['poster', 'neon-sign', 'string-lights', 'map']);
/** Free wall space per indoor kit (top-centre of a wall prop). */
const WALL_SPOTS: Record<string, [number, number][]> = {
  cafe: [[112, 12], [146, 14], [100, 30]],
  diner: [[66, 14], [80, 26], [54, 24]],
  train: [[80, 46], [40, 46], [120, 46]],
  stage: [[80, 8], [44, 20], [116, 20]],
  cabin: [[72, 14], [92, 16], [60, 30]],
  library: [[80, 2], [40, 2], [120, 2]],
  subway: [[28, 40], [132, 40], [80, 40]],
  bedroom: [[68, 12], [92, 16], [80, 36]],
  club: [[40, 24], [120, 24], [80, 30]],
  arcade: [[80, 14], [56, 16], [104, 16]],
  studio: [[80, 18], [64, 50], [100, 50]],
  space: [[80, 12], [64, 16], [96, 16]],
};

function drawProp(c: Ctx, id: string, x: number, y: number) {
  const { p, pal, tick } = c;
  switch (id) {
    case 'plant':
      p.rect(x - 3, y - 5, 7, 5, hex('#b5603f'));
      for (let k = 0; k < 5; k++) p.line(x, y - 5, x - 4 + k * 2, y - 11 - (k % 2) * 2, hex('#3f8a4a'));
      break;
    case 'records':
      p.rect(x - 6, y - 7, 12, 7, WOOD);
      for (let k = 0; k < 4; k++) p.rect(x - 5 + k * 3, y - 10, 2, 4, [pal.primary, pal.accent, INK, pal.secondary][k]);
      break;
    case 'cat':
      p.rect(x - 4, y - 4, 7, 4, hex('#3b3a40'));
      p.rect(x + 2, y - 7, 4, 4, hex('#3b3a40'));
      p.set(x + 2, y - 8, hex('#3b3a40'));
      p.set(x + 5, y - 8, hex('#3b3a40'));
      p.set(x + 3, y - 6, [240, 220, 120]);
      p.line(x - 4, y - 3, x - 7, y - 6 - ((c.beat.on ? c.beat.f < 0.5 : tick % 4 < 2) ? 0 : 1), hex('#3b3a40'));
      break;
    case 'dog':
      p.rect(x - 5, y - 6, 9, 4, hex('#c08a50'));
      p.rect(x + 3, y - 9, 4, 4, hex('#c08a50'));
      p.set(x + 3, y - 8, hex('#7a5530'));
      p.set(x + 6, y - 7, INK);
      p.rect(x - 4, y - 2, 1, 2, hex('#c08a50'));
      p.rect(x + 2, y - 2, 1, 2, hex('#c08a50'));
      p.set(x - 6, y - 6 - (c.beat.on ? mod(c.beat.n, 2) : tick % 2), hex('#c08a50'));
      break;
    case 'lamp':
      p.rect(x, y - 22, 1, 22, INK);
      p.rect(x - 2, y - 1, 5, 1, INK);
      p.rect(x - 4, y - 27, 9, 5, mix(pal.secondary, [255, 240, 200], 0.5));
      p.ellipse(x, y - 22, 10, 6, [255, 230, 160], 0.12);
      break;
    case 'telescope':
      p.line(x - 3, y, x, y - 8, INK);
      p.line(x + 3, y, x, y - 8, INK);
      p.line(x - 6, y - 7, x + 6, y - 13, [200, 205, 212]);
      break;
    case 'books':
      for (let k = 0; k < 4; k++) p.rect(x - 5 + (k % 2), y - 2 - k * 2, 10 - (k % 2) * 2, 2, [pal.primary, pal.accent, pal.secondary, hex('#7a4a3a')][k]);
      break;
    case 'coffee':
      p.rect(x - 2, y - 4, 4, 4, [245, 245, 240]);
      p.set(x + 2, y - 3, [245, 245, 240]);
      if (tick % 4 < 2) p.set(x - 1, y - 6, [255, 255, 255], 0.6);
      else p.set(x, y - 7, [255, 255, 255], 0.6);
      break;
    case 'suitcase':
      p.rect(x - 6, y - 9, 12, 9, shade(pal.accent, -0.2));
      p.rect(x - 2, y - 11, 4, 2, INK);
      p.rect(x - 6, y - 5, 12, 1, shade(pal.accent, -0.45));
      break;
    case 'bicycle':
      p.circle(x - 6, y - 4, 4, INK);
      p.circle(x - 6, y - 4, 3, [0, 0, 0], 0);
      p.circle(x + 6, y - 4, 4, INK);
      p.line(x - 6, y - 4, x, y - 9, pal.primary);
      p.line(x, y - 9, x + 6, y - 4, pal.primary);
      p.line(x - 2, y - 4, x + 3, y - 9, pal.primary);
      p.rect(x - 1, y - 11, 4, 1, INK);
      break;
    case 'skateboard':
      p.rect(x - 7, y - 3, 14, 2, pal.accent);
      p.set(x - 5, y - 1, INK);
      p.set(x + 4, y - 1, INK);
      break;
    case 'candles':
      for (let k = 0; k < 3; k++) {
        p.rect(x - 4 + k * 4, y - 4 - k, 2, 4 + k, [245, 238, 220]);
        p.set(x - 4 + k * 4, y - 5 - k - (tick + k) % 2, [255, 190, 80]);
      }
      p.ellipse(x, y - 6, 8, 5, [255, 190, 100], 0.1);
      break;
    case 'radio':
      p.rect(x - 6, y - 7, 12, 7, shade(pal.secondary, -0.25));
      p.circle(x - 2, y - 3, 2, INK);
      p.rect(x + 2, y - 5, 3, 1, [230, 230, 230]);
      p.line(x + 4, y - 7, x + 7, y - 12, INK);
      p.set(x + 3, y - 2, c.beat.pulse > 0.2 ? [255, 90, 70] : [110, 40, 40]);
      break;
    case 'camera':
      p.rect(x - 4, y - 5, 8, 5, INK);
      p.circle(x, y - 3, 1, [150, 170, 190]);
      p.rect(x - 3, y - 6, 2, 1, INK);
      break;
    case 'cassettes':
      for (let k = 0; k < 3; k++) {
        p.rect(x - 5, y - 3 - k * 3, 10, 3, [pal.primary, pal.accent, INK][k]);
        p.rect(x - 2, y - 2 - k * 3, 4, 1, [240, 240, 235]);
      }
      break;
    case 'turntable':
      p.rect(x - 8, y - 5, 16, 5, hex('#2b2a30'));
      p.ellipse(x - 2, y - 5, 5, 1, INK);
      {
        // The record turns half a revolution a beat.
        const ang = c.beat.on ? c.beat.t * Math.PI : tick * 0.8;
        p.set(x - 2 + Math.round(Math.cos(ang) * 3), y - 5, pal.accent);
      }
      break;
    case 'flowers':
      p.rect(x - 2, y - 6, 4, 6, hex('#a9c4d8'));
      for (let k = 0; k < 4; k++) {
        p.line(x, y - 6, x - 3 + k * 2, y - 11, hex('#3f7a3a'));
        p.set(x - 3 + k * 2, y - 12, [pal.accent, hex('#f2a7c3'), hex('#fff1a8'), pal.secondary][k]);
      }
      break;
    case 'balloons':
      for (let k = 0; k < 3; k++) {
        const bx = x - 4 + k * 4;
        const by = y - 26 - (k % 2) * 4 - (c.beat.on ? (mod(c.beat.n + k, 2) ? 1 : 0) : tick % 4 < 2 ? 0 : 1);
        p.line(bx, by + 3, x, y, [220, 220, 220]);
        p.ellipse(bx, by, 2, 3, [pal.accent, pal.secondary, pal.primary][k]);
      }
      break;
    // Wall props.
    case 'poster':
      p.rect(x - 9, y, 18, 24, shade(pal.accent, -0.1));
      p.rect(x - 7, y + 2, 14, 12, pal.primary);
      p.circle(x, y + 8, 3, pal.secondary);
      p.text(x - 7, y + 17, 'LIVE', [250, 250, 245]);
      break;
    case 'neon-sign': {
      const on = c.beat.on ? c.beat.f < 0.6 : tick % 10 !== 0;
      p.text(x - 9, y + 2, 'PLAY', on ? hex('#5ff2e6') : hex('#2a6a66'));
      if (on) p.rect(x - 11, y, 22, 9, hex('#5ff2e6'), 0.12);
      break;
    }
    case 'string-lights':
      for (let i = c.L; i < c.R; i++) {
        const yy = y + Math.round(3 * Math.sin((i / SCENE_W) * Math.PI * 3) ** 2);
        p.set(i, yy, [60, 60, 60]);
        if (mod(i, 8) === 4) p.set(i, yy + 1, mod(Math.floor(i / 8) + (c.beat.on ? c.beat.n : tick), 3) ? [255, 222, 140] : [255, 160, 120]);
      }
      break;
    case 'map':
      p.rect(x - 11, y, 22, 15, [236, 222, 186]);
      p.line(x - 8, y + 4, x + 6, y + 11, hex('#c8323a'));
      p.rect(x - 6, y + 9, 4, 3, hex('#8fb58a'));
      p.rect(x + 3, y + 2, 5, 4, hex('#8fb58a'));
      break;
  }
}

/** A prop that goes with the instrument. */
function instrumentProp(c: Ctx, instrument: string) {
  const { p, pal } = c;
  const x = 104;
  const y = FLOOR;
  if (['electric-guitar', 'bass', 'keytar', 'synth'].includes(instrument)) {
    p.rect(x - 7, y - 12, 14, 12, INK);
    p.circle(x, y - 6, 4, hex('#3a3a44'));
    p.rect(x - 6, y - 11, 12, 1, pal.accent);
  } else if (['violin', 'flute', 'clarinet', 'trumpet', 'trombone', 'saxophone', 'cello', 'harp', 'accordion'].includes(instrument)) {
    p.line(x, y, x, y - 16, INK);
    p.line(x - 3, y, x, y - 3, INK);
    p.line(x + 3, y, x, y - 3, INK);
    p.rect(x - 6, y - 22, 12, 7, [245, 242, 232]);
    for (let k = 0; k < 3; k++) p.rect(x - 5, y - 20 + k * 2, 10, 1, [140, 140, 150]);
  } else if (['turntables', 'microphone'].includes(instrument)) {
    p.rect(x - 5, y - 16, 10, 16, hex('#25232e'));
    p.circle(x, y - 11, 3, hex('#3a3a44'));
    p.circle(x, y - 4, 2, hex('#3a3a44'));
  } else if (['acoustic-guitar', 'ukulele', 'banjo'].includes(instrument)) {
    p.rect(x - 4, y - 18, 8, 18, shade(pal.primary, -0.5));
    p.rect(x - 3, y - 17, 6, 16, shade(pal.primary, -0.35));
  }
}

// --- weather & light ---------------------------------------------------------

function weather(c: Ctx, id: string) {
  const { p, tick, seed, L, T, W, H } = c;
  const r = rng(seed + 101);
  // Wrapped into the frame, so what falls off the bottom comes back at the top.
  const put = (x: number, y: number, col: RGB, a = 1) => {
    const xx = L + ((((Math.round(x) - L) % W) + W) % W);
    const yy = T + ((((Math.round(y) - T) % H) + H) % H);
    if (inWindows(c, xx, yy)) p.set(xx, yy, col, a);
  };
  /** As many as in the core, for the frame's area. */
  const many = (n: number) => Math.round((n * W * H) / (SCENE_W * SCENE_H));
  switch (id) {
    case 'rain':
      for (let k = 0; k < many(90); k++) {
        const x = L + r() * W - tick * 2;
        const y = T + r() * H + tick * 7;
        for (let j = 0; j < 3; j++) put(x - j * 0.5, y - j, [170, 195, 230], 0.7);
      }
      break;
    case 'snow':
      for (let k = 0; k < many(70); k++) {
        const y = T + r() * H + tick * (1 + (k % 2));
        put(L + r() * W + Math.sin((tick + k) / 3) * 2, y, [250, 250, 255], 0.9);
      }
      break;
    case 'fog':
      for (let k = 0; k < 6; k++) {
        const y = 30 + k * 10;
        for (let i = L; i < c.R; i++) if (inWindows(c, i, y)) p.rect(i, y, 1, 4, [230, 232, 238], 0.12 + 0.05 * Math.sin((i + tick * 2 + k * 30) / 18));
      }
      break;
    case 'fireflies':
      for (let k = 0; k < Math.round((18 * W) / SCENE_W); k++) {
        if ((tick + k * 3) % 7 < 2) continue;
        put(L + r() * W + Math.sin((tick + k) / 2) * 2, 30 + r() * 60 + Math.cos((tick + k) / 3) * 2, [230, 255, 140]);
      }
      break;
    case 'petals':
    case 'leaves': {
      const cols: RGB[] = id === 'petals' ? [hex('#f7b6cf'), hex('#fbd3e2')] : [hex('#d9822b'), hex('#b5452a'), hex('#e3b23c')];
      for (let k = 0; k < many(26); k++) {
        const y = T + r() * H + tick * 1.5;
        const x = L + r() * W + tick + Math.sin((tick + k) / 2) * 3;
        put(x, y, cols[k % cols.length]);
        put(x + 1, y, cols[k % cols.length], 0.6);
      }
      break;
    }
    case 'shooting-stars': {
      const k = Math.floor(tick / 6) % 5;
      const sx = 30 + k * 24;
      const t = tick % 6;
      for (let j = 0; j < 8; j++) put(sx + t * 4 - j, 8 + t * 2 - j * 0.5, [255, 250, 220], 1 - j / 8);
      break;
    }
  }
}

function light(c: Ctx, id: string) {
  const { p, L, R, T, B } = c;
  const tint = (col: RGB, a: number) => {
    for (let y = T; y < B; y++) for (let x = L; x < R; x++) p.set(x, y, col, a);
  };
  const vignette = (col: RGB, a: number) => {
    for (let y = T; y < B; y++) {
      for (let x = L; x < R; x++) {
        const d = Math.hypot((x - 80) / 80, (y - 60) / 60);
        if (d > 0.55) p.set(x, y, col, Math.min(a, (d - 0.55) * a * 1.6));
      }
    }
  };
  if (c.night) tint([10, 12, 40], 0.25);
  switch (id) {
    case 'warm':
      tint([255, 170, 80], 0.1);
      break;
    case 'neon':
      for (let y = T; y < B; y++) for (let x = L; x < R; x++) p.set(x, y, mix([255, 60, 180], [60, 220, 255], Math.min(1, Math.max(0, (x - L) / (R - L)))), 0.08);
      break;
    case 'candle':
      tint([255, 140, 40], 0.08);
      vignette([20, 8, 4], 0.6);
      break;
    case 'cool':
      tint([110, 150, 255], 0.12);
      break;
  }
}

/**
 * The whole room with the student in it (dancing to `groove` while their
 * song plays): the core alone, or grown to `frame`.
 */
export function drawScene(character: Character, pal: Palette, tick = 0, seed = 0, groove?: Groove | null, frame?: SceneFrame): Px {
  const f = frame ?? { w: SCENE_W, h: SCENE_H, ox: 0, oy: 0 };
  const p = new Px(f.w, f.h);
  p.ox = f.ox;
  p.oy = f.oy;
  const edges = { L: -f.ox, R: f.w - f.ox, T: -f.oy, B: f.h - f.oy, W: f.w, H: f.h };
  const mods = character.scene.modifiers;
  const pickGroup = (g: string, fallback: string) => mods.find((m) => modifierGroupOf(m) === g) ?? fallback;
  const time = pickGroup('time', 'day');
  const beat = beatOf(groove, tick);
  const c: Ctx = { p, pal, time, sky: SKIES[time] ?? SKIES.day, night: time === 'night', tick, seed, windows: [], beat, ...edges };
  (KITS[character.scene.kit] ?? KITS.bedroom)(c);
  const props = mods.filter((m) => modifierGroupOf(m) === 'props');
  const indoor = KIT_LIST.find((k) => k.id === character.scene.kit)?.indoor ?? true;
  const spots = WALL_SPOTS[character.scene.kit] ?? [[64, 10], [100, 12], [80, 4]];
  let wall = 0;
  let floor = 0;
  for (const id of props) {
    if (WALL_PROPS.has(id)) {
      // Outdoors there are no walls: only the string lights hang.
      if (!indoor && id !== 'string-lights') continue;
      const [x, y] = id === 'string-lights' ? [c.L, 2] : spots[wall++ % spots.length];
      drawProp(c, id, x, y);
    } else {
      const [x, y] = FLOOR_SPOTS[floor++ % FLOOR_SPOTS.length];
      drawProp(c, id, x, y);
    }
  }
  instrumentProp(c, character.instrument);
  // The student, with a shadow.
  const hop = hopOf(groove);
  p.ellipse(80, FLOOR + 1, 9 - hop, 1, [0, 0, 0], 0.25);
  p.blit(drawSprite(character, pal, tick, seed, groove), 80 - SPRITE_W / 2, FLOOR + 1 - SPRITE_H - hop);
  weather(c, pickGroup('weather', 'clear'));
  light(c, pickGroup('light', 'natural'));
  return p;
}

/** Is a colour too dark to read text on? (for the page chrome over a scene) */
export const isDark = (c: RGB) => luminance(c) < 0.45;
