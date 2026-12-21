/**
 * Band Class — a student's room (160×100): a scene kit, then its modifiers
 * (time of day, weather, lighting, props), coloured from their album art,
 * with a prop for their instrument and the student standing in it.
 * Weather and a few kit details move with `tick`.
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
}

const SKIES: Record<string, [RGB, RGB]> = {
  dawn: [hex('#e98f9a'), hex('#fcd9a4')],
  day: [hex('#6fb6ea'), hex('#cfe8f6')],
  dusk: [hex('#3a2a63'), hex('#f2875a')],
  night: [hex('#0a0f2c'), hex('#2b2f5f')],
};

const WOOD = hex('#9a6234');
const INK: RGB = [30, 26, 36];

function drawSky(c: Ctx, x: number, y: number, w: number, h: number) {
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
  const big = w > 60;
  if (big) {
    const cx = x + Math.floor(w * 0.78);
    const cy = y + Math.floor(h * (time === 'day' ? 0.22 : time === 'night' ? 0.25 : 0.62));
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

function planks(p: Px, y: number, color: RGB) {
  p.rect(0, y, SCENE_W, SCENE_H - y, color);
  for (let j = y + 3; j < SCENE_H; j += 4) p.rect(0, j, SCENE_W, 1, shade(color, -0.12));
  for (let j = y; j < SCENE_H; j += 4) for (let i = ((j / 4) % 2) * 13; i < SCENE_W; i += 26) p.rect(i, j, 1, 3, shade(color, -0.12));
}

function checker(p: Px, y: number, a: RGB, b: RGB) {
  for (let j = y; j < SCENE_H; j++) for (let i = 0; i < SCENE_W; i++) p.set(i, j, (Math.floor(i / 6) + Math.floor((j - y) / 4)) % 2 ? a : b);
}

function ground(p: Px, y: number, color: RGB, r: () => number) {
  p.rect(0, y, SCENE_W, SCENE_H - y, color);
  for (let k = 0; k < 120; k++) p.set(Math.floor(r() * SCENE_W), y + 1 + Math.floor(r() * (SCENE_H - y)), shade(color, r() > 0.5 ? 0.12 : -0.12));
}

function pine(p: Px, x: number, base: number, h: number, color: RGB) {
  for (let j = 0; j < h; j++) {
    const half = Math.floor((j / h) * (h / 2.6)) + ((j % 4) === 3 ? -1 : 0);
    p.rect(x - half, base - h + j, half * 2 + 1, 1, color);
  }
  p.rect(x, base, 1, 2, shade(WOOD, -0.3));
}

const KITS: Record<string, (c: Ctx) => void> = {
  bedroom(c) {
    const { p, pal } = c;
    const wall = mix(pal.secondary, hex('#efe3d0'), 0.65);
    p.rect(0, 0, SCENE_W, 72, wall);
    p.rect(0, 70, SCENE_W, 2, shade(wall, -0.2));
    windowAt(c, 16, 14, 34, 28);
    planks(p, 72, hex('#b98552'));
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
    drawSky(c, 0, 0, SCENE_W, 80);
    c.windows.push([0, 0, SCENE_W, 100]);
    const r = rng(seed + 3);
    for (let x = 0; x < SCENE_W; ) {
      const w = 10 + Math.floor(r() * 16);
      const h = 18 + Math.floor(r() * 40);
      const col = shade(mix(pal.primary, [40, 44, 70], 0.7), -0.2 - r() * 0.2);
      p.rect(x, 80 - h, w - 1, h, col);
      for (let j = 80 - h + 3; j < 78; j += 4) for (let i = x + 2; i < x + w - 3; i += 3) if (r() > (night ? 0.55 : 0.85)) p.set(i, j, night ? [255, 214, 120] : [190, 215, 235]);
      x += w;
    }
    p.rect(0, 80, SCENE_W, 20, hex('#5a5d68'));
    p.rect(0, 80, SCENE_W, 2, hex('#7a7d88'));
    // Water tower.
    p.rect(128, 56, 18, 14, WOOD);
    p.rect(126, 54, 22, 3, shade(WOOD, -0.3));
    p.line(130, 70, 128, 80, INK);
    p.line(144, 70, 146, 80, INK);
  },
  beach(c) {
    const { p, tick } = c;
    drawSky(c, 0, 0, SCENE_W, 58);
    c.windows.push([0, 0, SCENE_W, 100]);
    const sea = mix(hex('#2f7fb5'), c.sky[1], 0.25);
    p.rect(0, 58, SCENE_W, 16, sea);
    for (let k = 0; k < 14; k++) p.rect((k * 23 + tick * 2) % SCENE_W, 60 + (k % 4) * 3, 4, 1, shade(sea, 0.35));
    p.rect(0, 74, SCENE_W, 26, hex('#e8cf98'));
    for (let i = 0; i < SCENE_W; i++) p.set(i, 74 + ((i + tick) % 9 === 0 ? 1 : 0), [250, 250, 245]);
    // Umbrella.
    p.line(30, 60, 30, 92, INK);
    p.ellipse(30, 60, 14, 4, c.pal.primary);
    p.rect(16, 60, 29, 1, shade(c.pal.primary, -0.3));
  },
  forest(c) {
    const { p, pal, seed } = c;
    drawSky(c, 0, 0, SCENE_W, 84);
    c.windows.push([0, 0, SCENE_W, 100]);
    const r = rng(seed + 11);
    const green = mix(hex('#2f6b3f'), pal.primary, 0.15);
    for (let k = 0; k < 14; k++) pine(p, Math.floor(r() * SCENE_W), 76, 26 + Math.floor(r() * 20), shade(green, -0.25));
    for (let k = 0; k < 10; k++) pine(p, Math.floor(r() * SCENE_W), 84, 34 + Math.floor(r() * 24), green);
    ground(p, 84, hex('#4f7a3a'), r);
    p.ellipse(130, 88, 6, 2, hex('#7a7266'));
  },
  cafe(c) {
    const { p, pal } = c;
    p.rect(0, 0, SCENE_W, 74, hex('#f0e2cc'));
    for (let j = 0; j < 30; j += 5) for (let i = ((j / 5) % 2) * 6; i < SCENE_W; i += 12) p.rect(i, 44 + j, 11, 4, hex('#b5603f'));
    windowAt(c, 12, 10, 40, 26, hex('#3b3a40'));
    // Menu board.
    p.rect(64, 8, 30, 20, hex('#2d3a33'));
    p.text(67, 11, 'MENU', [240, 240, 230]);
    p.rect(67, 18, 22, 1, [200, 200, 190]);
    p.rect(67, 22, 16, 1, [200, 200, 190]);
    checker(p, 74, hex('#2f2f36'), hex('#e9e4da'));
    // Counter + machine.
    p.rect(110, 58, 50, 30, shade(pal.primary, -0.2));
    p.rect(110, 56, 50, 3, WOOD);
    p.rect(132, 44, 14, 12, [190, 195, 200]);
    p.rect(135, 52, 2, 3, INK);
  },
  train(c) {
    const { p, pal, tick } = c;
    const wall = mix(pal.secondary, hex('#d9dbe0'), 0.6);
    p.rect(0, 0, SCENE_W, 76, wall);
    for (const x of [14, 62, 110]) {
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
    p.rect(0, 76, SCENE_W, 24, hex('#4a4d57'));
    for (const x of [6, 56, 104]) {
      p.rect(x, 56, 48, 20, shade(pal.primary, -0.15));
      p.rect(x, 54, 48, 4, shade(pal.primary, 0.1));
    }
    p.rect(0, 8, SCENE_W, 2, [170, 172, 180]);
  },
  stage(c) {
    const { p, pal, tick } = c;
    p.rect(0, 0, SCENE_W, 78, hex('#15131c'));
    for (let x = 0; x < 26; x++) p.rect(x, 0, 1, 78, shade(hex('#8c1c2c'), x % 4 === 0 ? -0.3 : 0));
    for (let x = 134; x < SCENE_W; x++) p.rect(x, 0, 1, 78, shade(hex('#8c1c2c'), x % 4 === 0 ? -0.3 : 0));
    p.rect(0, 0, SCENE_W, 6, hex('#6a1522'));
    planks(p, 78, hex('#5a3a22'));
    // Spotlight.
    for (let j = 0; j < 90; j++) {
      const half = 6 + j * 0.28;
      p.rect(Math.round(80 - half), j, Math.round(half * 2), 1, mix(pal.accent, [255, 240, 200], 0.6), 0.1 + (j / 90) * 0.08);
    }
    // Amps.
    for (const x of [30, 112]) {
      p.rect(x, 62, 18, 18, INK);
      p.circle(x + 9, 71, 5, hex('#3a3a44'));
      p.circle(x + 9, 71, 2 + (tick % 2), hex('#55555f'));
    }
  },
  observatory(c) {
    const { p, pal } = c;
    const sky: [RGB, RGB] = c.night || c.time === 'dusk' ? c.sky : [shade(c.sky[0], -0.3), c.sky[1]];
    drawSky({ ...c, sky, night: true }, 0, 0, SCENE_W, 82);
    c.windows.push([0, 0, SCENE_W, 100]);
    // A band of the Milky Way.
    const r = rng(c.seed + 5);
    for (let k = 0; k < 160; k++) {
      const t = r();
      p.set(Math.floor(t * SCENE_W), Math.floor(10 + t * 40 + (r() - 0.5) * 14), [230, 220, 255], 0.35 + r() * 0.4);
    }
    const hill = shade(mix(hex('#25344a'), pal.primary, 0.2), -0.2);
    p.rect(0, 82, SCENE_W, SCENE_H - 82, shade(hill, -0.15));
    p.ellipse(80, 108, 110, 24, hill);
    // Telescope.
    p.line(120, 86, 126, 72, INK);
    p.line(132, 86, 126, 72, INK);
    p.line(118, 68, 138, 58, hex('#c9ced6'));
    p.line(118, 69, 138, 59, hex('#a9aeb6'));
  },
  cabin(c) {
    const { p, tick } = c;
    for (let j = 0; j < 76; j += 5) {
      p.rect(0, j, SCENE_W, 5, shade(hex('#8a5a33'), (j / 5) % 2 ? -0.08 : 0));
      p.rect(0, j + 4, SCENE_W, 1, shade(hex('#8a5a33'), -0.3));
    }
    windowAt(c, 20, 16, 28, 24, hex('#5a3a22'));
    // Fireplace.
    p.rect(108, 36, 40, 42, hex('#7d7a78'));
    for (let j = 36; j < 78; j += 4) for (let i = 108 + ((j / 4) % 2) * 4; i < 148; i += 8) p.rect(i, j, 7, 3, hex('#8f8b88'));
    p.rect(116, 56, 24, 22, hex('#1e1a1c'));
    for (let k = 0; k < 6; k++) {
      const h = 6 + ((tick + k * 3) % 5);
      p.rect(119 + k * 3, 76 - h, 2, h, k % 2 ? hex('#ffb347') : hex('#ff6a2c'));
    }
    p.rect(104, 34, 48, 3, hex('#5a3a22'));
    planks(p, 78, hex('#6e4527'));
    p.ellipse(80, 92, 34, 5, mix(c.pal.primary, hex('#7a2f2f'), 0.4));
  },
  desert(c) {
    const { p, pal, seed } = c;
    drawSky(c, 0, 0, SCENE_W, 70);
    c.windows.push([0, 0, SCENE_W, 100]);
    const mesa = mix(hex('#b8613b'), pal.primary, 0.15);
    p.rect(8, 46, 34, 24, mesa);
    p.rect(14, 42, 22, 4, mesa);
    p.rect(108, 52, 44, 18, shade(mesa, -0.1));
    const r = rng(seed + 9);
    ground(p, 70, hex('#d9a066'), r);
    // Road.
    for (let j = 70; j < SCENE_H; j++) {
      const half = 2 + (j - 70) * 1.6;
      p.rect(Math.round(80 - half), j, Math.round(half * 2), 1, hex('#4b4750'));
      if ((j - 70) % 6 < 3) p.rect(79, j, 2, 1, [240, 220, 120]);
    }
    // Cactus.
    p.rect(134, 72, 4, 18, hex('#4f8a4a'));
    p.rect(130, 76, 4, 2, hex('#4f8a4a'));
    p.rect(130, 72, 2, 4, hex('#4f8a4a'));
  },
  library(c) {
    const { p, pal, seed } = c;
    p.rect(0, 0, SCENE_W, 78, hex('#4a3426'));
    const r = rng(seed + 13);
    for (let shelf = 0; shelf < 4; shelf++) {
      const y = 6 + shelf * 18;
      p.rect(0, y + 14, SCENE_W, 2, hex('#2e2018'));
      for (let x = 2; x < SCENE_W - 2; ) {
        const w = 2 + Math.floor(r() * 3);
        const h = 9 + Math.floor(r() * 5);
        const col = [pal.primary, pal.secondary, pal.accent, hex('#7a4a3a'), hex('#2f4a6a'), hex('#5f6a3a')][Math.floor(r() * 6)];
        p.rect(x, y + 14 - h, w, h, shade(col, -0.15 + r() * 0.2));
        x += w + (r() > 0.85 ? 3 : 0);
      }
    }
    planks(p, 78, hex('#7a4f2e'));
    p.rect(118, 66, 30, 4, WOOD);
    p.rect(120, 70, 2, 14, WOOD);
    p.rect(144, 70, 2, 14, WOOD);
  },
  garden(c) {
    const { p, pal, seed } = c;
    drawSky(c, 0, 0, SCENE_W, 76);
    c.windows.push([0, 0, SCENE_W, 100]);
    const r = rng(seed + 17);
    ground(p, 76, hex('#6a9a4a'), r);
    for (let x = 0; x < SCENE_W; x += 8) {
      p.rect(x, 56, 5, 22, [244, 240, 232]);
      p.rect(x + 1, 54, 3, 2, [244, 240, 232]);
    }
    p.rect(0, 62, SCENE_W, 2, [224, 220, 212]);
    p.rect(0, 72, SCENE_W, 2, [224, 220, 212]);
    for (let k = 0; k < 26; k++) {
      const x = Math.floor(r() * SCENE_W);
      const y = 78 + Math.floor(r() * 18);
      p.line(x, y, x, y + 3, hex('#3f7a3a'));
      p.set(x, y - 1, [pal.accent, pal.secondary, hex('#f2a7c3'), hex('#fff1a8')][k % 4]);
    }
  },
  subway(c) {
    const { p, pal } = c;
    p.rect(0, 0, SCENE_W, 76, hex('#e9ece9'));
    for (let j = 0; j < 76; j += 5) p.rect(0, j, SCENE_W, 1, hex('#cfd3d0'));
    for (let i = 0; i < SCENE_W; i += 8) p.rect(i, 0, 1, 76, hex('#cfd3d0'));
    p.rect(0, 30, SCENE_W, 6, pal.primary);
    p.rect(56, 12, 48, 12, INK);
    p.text(60, 15, 'TO TOWN', [245, 245, 245]);
    p.rect(0, 76, SCENE_W, 14, hex('#8d8f95'));
    p.rect(0, 76, SCENE_W, 2, hex('#f2c94c'));
    p.rect(0, 90, SCENE_W, 10, hex('#2b2a30'));
    p.rect(0, 94, SCENE_W, 1, hex('#77767e'));
    c.windows.push([0, 0, 0, 0]);
  },
  lighthouse(c) {
    const { p, night, tick } = c;
    drawSky(c, 0, 0, SCENE_W, 64);
    c.windows.push([0, 0, SCENE_W, 100]);
    p.rect(0, 64, SCENE_W, 36, mix(hex('#24577f'), c.sky[1], 0.2));
    for (let k = 0; k < 12; k++) p.rect((k * 29 + tick * 2) % SCENE_W, 68 + (k % 5) * 6, 5, 1, [200, 225, 240], 0.7);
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
    if (night) {
      const dir = tick % 8 < 4 ? -1 : 1;
      for (let k = 0; k < 40; k++) p.rect(132 + dir * (6 + k), 28 - Math.floor(k / 10), 1, 3 + Math.floor(k / 10), [255, 240, 170], 0.25);
    }
  },
  diner(c) {
    const { p, pal, tick } = c;
    p.rect(0, 0, SCENE_W, 76, mix(pal.secondary, hex('#f4ecd8'), 0.7));
    p.rect(0, 40, SCENE_W, 36, hex('#d6eae4'));
    p.rect(0, 40, SCENE_W, 2, hex('#a8c8c0'));
    windowAt(c, 92, 8, 56, 26, hex('#b0b4ba'));
    const neon = tick % 12 < 11 ? hex('#ff5fa2') : hex('#7a3a55');
    p.text(18, 14, 'DINER', neon);
    p.rect(14, 10, 26, 13, neon, 0.15);
    checker(p, 76, hex('#e74c3c'), [245, 245, 245]);
    for (const x of [14, 50]) {
      p.rect(x, 50, 28, 26, shade(pal.primary, -0.1));
      p.rect(x, 46, 28, 6, shade(pal.primary, 0.2));
    }
    p.rect(20, 66, 16, 3, [235, 235, 235]);
  },
  harbor(c) {
    const { p, pal, tick } = c;
    drawSky(c, 0, 0, SCENE_W, 60);
    c.windows.push([0, 0, SCENE_W, 100]);
    p.rect(0, 60, SCENE_W, 20, mix(hex('#2f6c86'), c.sky[1], 0.2));
    for (let k = 0; k < 10; k++) p.rect((k * 31 + tick) % SCENE_W, 63 + (k % 4) * 4, 6, 1, [210, 230, 240], 0.6);
    const bob = tick % 4 < 2 ? 0 : 1;
    // Boats.
    p.rect(14, 64 + bob, 30, 6, pal.primary);
    p.rect(18, 60 + bob, 10, 4, [240, 240, 235]);
    p.line(36, 44 + bob, 36, 64 + bob, INK);
    p.rect(110, 66 - bob, 24, 5, hex('#c8323a'));
    p.line(122, 50 - bob, 122, 66 - bob, INK);
    for (let j = 0; j < 14; j++) p.rect(123, 51 - bob + j, Math.floor(j * 0.7), 1, [240, 236, 226]);
    // Quay.
    p.rect(0, 80, SCENE_W, 20, hex('#8a8580'));
    for (let i = 0; i < SCENE_W; i += 10) p.rect(i, 80, 1, 20, hex('#6e6a66'));
    p.rect(140, 74, 6, 7, INK);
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
      p.line(x - 4, y - 3, x - 7, y - 6 - (tick % 4 < 2 ? 0 : 1), hex('#3b3a40'));
      break;
    case 'dog':
      p.rect(x - 5, y - 6, 9, 4, hex('#c08a50'));
      p.rect(x + 3, y - 9, 4, 4, hex('#c08a50'));
      p.set(x + 3, y - 8, hex('#7a5530'));
      p.set(x + 6, y - 7, INK);
      p.rect(x - 4, y - 2, 1, 2, hex('#c08a50'));
      p.rect(x + 2, y - 2, 1, 2, hex('#c08a50'));
      p.set(x - 6, y - 6 - (tick % 2), hex('#c08a50'));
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
      p.set(x - 2 + (tick % 2 ? 2 : -2), y - 5, pal.accent);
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
        const by = y - 26 - (k % 2) * 4 - (tick % 4 < 2 ? 0 : 1);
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
      const on = tick % 10 !== 0;
      p.text(x - 9, y + 2, 'PLAY', on ? hex('#5ff2e6') : hex('#2a6a66'));
      if (on) p.rect(x - 11, y, 22, 9, hex('#5ff2e6'), 0.12);
      break;
    }
    case 'string-lights':
      for (let i = 0; i < SCENE_W; i++) {
        const yy = y + Math.round(3 * Math.sin((i / SCENE_W) * Math.PI * 3) ** 2);
        p.set(i, yy, [60, 60, 60]);
        if (i % 8 === 4) p.set(i, yy + 1, (i / 8 + tick) % 3 ? [255, 222, 140] : [255, 160, 120]);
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
  const { p, tick, seed } = c;
  const r = rng(seed + 101);
  const put = (x: number, y: number, col: RGB, a = 1) => {
    const xx = ((Math.round(x) % SCENE_W) + SCENE_W) % SCENE_W;
    const yy = ((Math.round(y) % SCENE_H) + SCENE_H) % SCENE_H;
    if (inWindows(c, xx, yy)) p.set(xx, yy, col, a);
  };
  switch (id) {
    case 'rain':
      for (let k = 0; k < 90; k++) {
        const x = r() * SCENE_W - tick * 2;
        const y = r() * SCENE_H + tick * 7;
        for (let j = 0; j < 3; j++) put(x - j * 0.5, y - j, [170, 195, 230], 0.7);
      }
      break;
    case 'snow':
      for (let k = 0; k < 70; k++) {
        const y = r() * SCENE_H + tick * (1 + (k % 2));
        put(r() * SCENE_W + Math.sin((tick + k) / 3) * 2, y, [250, 250, 255], 0.9);
      }
      break;
    case 'fog':
      for (let k = 0; k < 6; k++) {
        const y = 30 + k * 10;
        for (let i = 0; i < SCENE_W; i++) if (inWindows(c, i, y)) p.rect(i, y, 1, 4, [230, 232, 238], 0.12 + 0.05 * Math.sin((i + tick * 2 + k * 30) / 18));
      }
      break;
    case 'fireflies':
      for (let k = 0; k < 18; k++) {
        if ((tick + k * 3) % 7 < 2) continue;
        put(r() * SCENE_W + Math.sin((tick + k) / 2) * 2, 30 + r() * 60 + Math.cos((tick + k) / 3) * 2, [230, 255, 140]);
      }
      break;
    case 'petals':
    case 'leaves': {
      const cols: RGB[] = id === 'petals' ? [hex('#f7b6cf'), hex('#fbd3e2')] : [hex('#d9822b'), hex('#b5452a'), hex('#e3b23c')];
      for (let k = 0; k < 26; k++) {
        const y = r() * SCENE_H + tick * 1.5;
        const x = r() * SCENE_W + tick + Math.sin((tick + k) / 2) * 3;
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
  const { p } = c;
  const tint = (col: RGB, a: number) => {
    for (let y = 0; y < SCENE_H; y++) for (let x = 0; x < SCENE_W; x++) p.set(x, y, col, a);
  };
  const vignette = (col: RGB, a: number) => {
    for (let y = 0; y < SCENE_H; y++) {
      for (let x = 0; x < SCENE_W; x++) {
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
      for (let y = 0; y < SCENE_H; y++) for (let x = 0; x < SCENE_W; x++) p.set(x, y, mix([255, 60, 180], [60, 220, 255], x / SCENE_W), 0.08);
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

/** The whole room with the student in it (dancing to `groove` while their song plays). */
export function drawScene(character: Character, pal: Palette, tick = 0, seed = 0, groove?: Groove | null): Px {
  const p = new Px(SCENE_W, SCENE_H);
  const mods = character.scene.modifiers;
  const pickGroup = (g: string, fallback: string) => mods.find((m) => modifierGroupOf(m) === g) ?? fallback;
  const time = pickGroup('time', 'day');
  const c: Ctx = { p, pal, time, sky: SKIES[time] ?? SKIES.day, night: time === 'night', tick, seed, windows: [] };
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
      const [x, y] = id === 'string-lights' ? [0, 2] : spots[wall++ % spots.length];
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
