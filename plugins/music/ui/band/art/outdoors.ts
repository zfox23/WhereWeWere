/** Band Class art — out in the open: the beach, the forest clearing, the garden and the hilltop under the stars. */

import { Px, hex, mix, rng, type RGB } from '../pixel';
import { bayer } from './canvas';
import { INK, blob, box, ell, extra, flat, glowAt, limb, mod, paint, plant, poly, ramp, screen, shadow, type Ctx, type Music, type Pt } from './stage';
import { birds, cat, daylight, dog, hills, isDark, lamp, pine, ripples, sky, steam, tree, water } from './scenery';

const tintOf = (c: Ctx) => (v: RGB) => v.map((q, i) => (q * Math.min(255, c.figure.ambient[i])) / 255) as unknown as RGB;

/** Grass from `y0(x)` down, lit in tufts. */
function meadow(c: Ctx, y0: (x: number) => number, col: RGB, tufts = 170) {
  const { fg, L, R, B } = c;
  const g = ramp(col);
  for (let x = L; x < R; x++) {
    const y = Math.round(y0(x));
    for (let j = y; j < B; j++) {
      const n = Math.sin(x * 0.045 + j * 0.13) + Math.sin(x * 0.021 - j * 0.05);
      fg.set(x, j, j - y < 2 ? g[4] : bayer(x, j) < 0.2 + 0.14 * n ? g[3] : bayer(x + 2, j + 1) < 0.14 - 0.1 * n ? g[1] : g[2]);
    }
  }
  const q = rng(c.seed + 77);
  for (let k = 0; k < tufts * ((R - L) / 480); k++) {
    const x = L + q() * (R - L);
    const y = y0(x) + 6 + q() ** 0.8 * (B - y0(x) - 6);
    for (let j = -1; j <= 1; j++) fg.line(x, y, x + j * 2, y - 4 - q() * 3, q() > 0.45 ? g[4] : g[1]);
  }
}

/** Someone with their light: what outdoor extras need. */
const lit = (c: Ctx) => ({ ambient: c.figure.ambient, rim: c.figure.rim.col, a: c.figure.rim.a, side: c.figure.rim.side });

export function beach(c: Ctx) {
  const { bg, fg, L, R, T, B, pal, time } = c;
  const h = daylight(c);
  c.outdoors = true;
  c.floor = [[164, 276], [400, 280], [112, 292], [430, 294]];
  c.gear = [294, 284];
  c.wall = [];
  const far = hex(h.far);
  const sun: Pt = time === 'day' ? [330, 40] : [286, 126];
  sky(c, L, T, R - L, 150 - T, { sun, r: 17 });
  hills(bg, L, L + 210, 140, 152, 12, mix(far, hex('#5f8a72'), 0.25), 2, h.side);
  const near = mix(hex('#2a9ab8'), hex(h.sky[0]), time === 'day' ? 0.05 : 0.45);
  const wf = mix(hex('#8fdcd8'), hex(h.sky[h.sky.length - 1]), time === 'day' ? 0.1 : 0.5);
  water(bg, L, R - L, 150, 232, near, mix(near, wf, 0.5));
  birds(c, 58, 5);
  const t = tintOf(c);
  c.liveBg.push((p, m) => {
    ripples(p, L, R - L, 150, 226, m, mix(wf, [255, 255, 255], 0.5), time === 'day' ? null : { x: sun[0], col: h.rim });
    // Sails; a surfer picking up speed with the song.
    for (let k = 0; k < 2; k++) {
      const x = Math.round(L + mod(k * 230 + 70 + m.clock * 3, R - L + 40) - 20);
      paint(p, poly([[x, 128], [x + 14, 152], [x, 152]]), ramp(t(k ? pal.accent : hex('#f6f1ea'))), { sh: 2, hi: 0 });
      paint(p, poly([[x - 2, 134], [x - 10, 152], [x - 2, 152]]), ramp(t(pal.secondary)), { sh: 1, hi: 0 });
      p.rect(x - 9, 153, 20, 3, t(hex('#7a4f40')));
    }
    if (time !== 'night') {
      // (Whole pixels, so the board, the wave and whoever's on it move as one.)
      const x = Math.round(L + mod(m.clock * 12 + m.ran.energy * 14, R - L + 120) - 60);
      const y = Math.round(196 + Math.sin(m.clock * 1.5) * 3);
      for (let q = 0; q < 46; q++) {
        const hh = 13 * Math.exp(-(((q - 20) / 14) ** 2)) * (0.7 + 0.3 * m.energy);
        for (let j = 0; j < hh; j++) p.set(x - q, y + 6 - j, j > hh - 3 ? [246, 252, 255] : mix(near, wf, j / 13));
      }
      paint(p, poly([[x - 26, y - 5], [x - 6, y - 1], [x - 8, y + 2], [x - 27, y - 2]]), ramp(t(pal.accent)), { sh: 1, hi: 0 });
      extra(p, x - 16, y - 2, { top: '#e2574c', bottom: '#4f86b8', skin: '#b97a52', hair: '#e0bd6a', hairStyle: 'long', arms: 'up', shade: lit(c) }, m.t, 0.4);
    }
  });
  // Sand, dampening to the sea; the surf runs up and back, highest on every other beat.
  const sand = ramp('#ecd2a0');
  const shore = (x: number) => 226 + 4 * Math.sin(x * 0.017 + 1) + 2 * Math.sin(x * 0.05);
  for (let x = L; x < R; x++) for (let y = Math.round(shore(x)); y < B; y++) {
    const d = y - shore(x);
    const n = Math.sin(x * 0.06 + y * 0.21) + Math.sin(x * 0.02 - y * 0.12);
    fg.set(x, y, d < 9 ? mix(sand[1], hex('#a98a6a'), 0.35 - d * 0.03) : bayer(x, y) < 0.18 + 0.12 * n ? sand[3] : bayer(x + 1, y + 3) < 0.1 - 0.07 * n ? sand[1] : sand[2]);
  }
  c.live.push((p, m) => {
    const run = m.on ? 2 + 8 * Math.cos((Math.PI * m.t) / 2) ** 2 * (0.4 + 0.6 * m.energy) : 4 + 3 * Math.sin(m.clock * 0.9);
    const foam = t([250, 252, 255]);
    for (let x = L; x < R; x++) {
      const y = shore(x) + run * (0.7 + 0.3 * Math.sin(x * 0.06 + m.roll * 0.5)) - 2;
      for (let j = Math.round(shore(x)) - 1; j < y; j++) p.set(x, j, wf, 0.6);
      p.rect(x, y, 1, 2, foam);
      if ((x * 7) % 5 < 2) p.set(x, y - 3, foam, 0.7);
    }
  });
  // Palms lean over; a hut selling ices; parasol, towel, castle, ball, crab.
  const palm = (x: number, y: number, s: number, lean: number) => {
    const trunk = ramp('#a9774f');
    const top: Pt = [x + lean * 46 * s, y - 122 * s];
    const mid: Pt = [x + lean * 10 * s, y - 66 * s];
    paint(fg, limb([[x, y], mid, top], [5.5 * s, 4 * s, 3 * s]), trunk, { sh: 3, hi: 1 });
    for (let k = 0; k < 15; k++) {
      const u = k / 15;
      const px = u < 0.5 ? x + (mid[0] - x) * u * 2 : mid[0] + (top[0] - mid[0]) * (u - 0.5) * 2;
      fg.line(px - 4 * s, y - 122 * s * u, px + 4 * s, y - 122 * s * u - 1, trunk[1]);
    }
    c.live.push((p, m) => {
      const sway = m.on ? Math.cos(Math.PI * m.t * 0.5) * (1.5 + 3 * m.energy) : Math.sin(m.clock) * 2;
      const g = ramp(t(hex('#4f9a55')));
      for (let k = 0; k < 9; k++) {
        const a = -Math.PI * (k / 8) * 1.24 + 0.38;
        const len = (40 + (k % 3) * 6) * s;
        const e: Pt = [top[0] + Math.cos(a) * len + sway, top[1] + Math.sin(a) * len * 0.55 + 17 * s];
        const q: Pt = [top[0] + Math.cos(a) * len * 0.55 + sway * 0.5, top[1] + Math.sin(a) * len * 0.55 - 5 * s];
        paint(p, limb([top, q, e], [1.5, 4 * s, 0.6]), k % 2 ? g : [g[0], g[1], g[3], g[4], g[4]], { sh: 2, hi: 1 });
      }
      for (const [a, b] of [[-4, 3], [3, 4], [0, 7]]) paint(p, ell(Math.round(top[0] + a * s), Math.round(top[1] + b * s), Math.round(3.4 * s)), ramp(t(hex('#8a5a3c'))), { sh: 1, hi: 1 });
    });
  };
  palm(40, 268, 1.15, 0.9);
  palm(458, 262, 1, -0.5);
  if (R > 560) palm(R - 46, 270, 1.1, -0.8);
  if (L < -80) palm(L + 40, 270, 1, 0.8);
  paint(fg, box(376, 186, 62, 60), ramp('#c9a06a'), { sh: 5, hi: 1 });
  for (let x = 380; x < 438; x += 7) fg.rect(x, 188, 1, 57, ramp('#c9a06a')[1]);
  fg.rect(382, 200, 50, 24, hex('#5a4038'));
  c.touch.push({ id: 'hut', kind: 'flip', x: 370, y: 162, w: 74, h: 84 });
  const open = c.is('hut', time !== 'night');
  for (let k = 0; k < 8; k++) paint(fg, poly([[372 + k * 9, 186], [381 + k * 9, 186], [382 + k * 9.4, 201], [373 + k * 9.4, 201]]), ramp(k % 2 ? pal.primary : '#f6f1ea'), { sh: 0, hi: 1, line: false });
  paint(fg, poly([[366, 187], [380, 168], [434, 168], [448, 187]]), ramp('#d9b46a'), { sh: 3, hi: 1 });
  for (let x = 370; x < 446; x += 4) fg.line(x, 186, 380 + (x - 370) * 0.72, 169, ramp('#d9b46a')[1]);
  c.live.push((p, m) => {
    if (open) {
      extra(p, 407, 240, { top: '#f4f0ea', skin: '#8d5636', hair: '#2b2333', hairStyle: 'cap', arms: m.energy > 0.6 ? 'one' : 'glass', shade: lit(c) }, m.t, 0.5 * m.energy);
      if (isDark(time)) glowAt(p, 407, 210, 60, 44, [255, 206, 130], 0.5);
    }
    paint(p, box(376, 222, 62, 25), ramp(t(hex('#c9a06a'))), { sh: 3, hi: 0 });
    paint(p, box(372, 219, 70, 5), ramp(t(hex('#e8c890'))), { sh: 1, hi: 1 });
    for (const [x, a] of [[388, pal.accent], [398, hex('#f2a7c3')], [420, hex('#a9dcc4')]] as [number, RGB][]) {
      paint(p, poly([[x - 3, 212], [x + 3, 212], [x, 220]]), ramp(t(hex('#d99a4e'))), { sh: 0, hi: 0 });
      paint(p, ell(x, 210, 3), ramp(t(a)), { sh: 1, hi: 1 });
    }
  });
  const pr = ramp(pal.primary);
  shadow(fg, 104, 262, 30, 0.22);
  paint(fg, limb([[100, 262], [108, 198]], [1.5, 1.5]), ramp('#f0e6da'), { sh: 1 });
  const canopy = blob([[68, 212], [78, 194], [108, 184], [138, 197], [146, 216], [108, 206]]);
  paint(fg, canopy, pr, { sh: 4, hi: 2 });
  for (let k = 0; k < 4; k++) {
    const s = poly([[108, 184], [74 + k * 20, 212], [84 + k * 20, 212]]).and((x, y) => canopy.has(x, y) && canopy.has(x, y + 1) && canopy.has(x - 1, y) && canopy.has(x + 1, y));
    flat(fg, s, hex('#f8f2ea'));
  }
  paint(fg, poly([[72, 262], [128, 256], [140, 270], [78, 278]]), ramp(pal.accent), { sh: 1, hi: 1 });
  for (let k = 0; k < 4; k++) fg.line(82 + k * 13, 261 - k * 1.3, 89 + k * 13, 276 - k * 1.6, [255, 250, 240]);
  // The sandcastle: touch it and its flag's up; touch again, the tide's had it.
  c.touch.push({ id: 'castle', kind: 'flip', x: 186, y: 236, w: 36, h: 24 });
  if (c.is('castle')) {
    const s = ramp('#dcb77c');
    paint(fg, box(192, 246, 24, 12), s, { sh: 2, hi: 1 });
    for (const x of [188, 199, 212]) {
      paint(fg, box(x, 240 - (x === 199 ? 5 : 0), 8, 18 + (x === 199 ? 0 : 0)), s, { sh: 2, hi: 1 });
      for (const u of [0, 3, 6]) fg.rect(x + u, 238 - (x === 199 ? 5 : 0), 2, 2, s[2]);
    }
    fg.rect(202, 226, 1, 8, INK);
    fg.rect(203, 226, 5, 3, pal.accent);
  } else paint(fg, blob([[186, 259], [194, 252], [206, 254], [218, 259]]), ramp('#dcb77c'), { sh: 2, hi: 1 });
  c.touch.push({ id: 'ball', kind: 'poke', x: 346, y: 262, w: 30, h: 30 });
  c.live.push((p, m) => {
    const s = m.since('ball');
    const kick = s < 1.6 ? 46 * Math.abs(Math.sin((s / 1.6) * Math.PI * 2)) * (1 - s / 1.6) : 0;
    const y = 281 - Math.round((m.on ? 13 * Math.abs(Math.sin(Math.PI * m.t)) * (0.3 + 0.7 * m.energy) : 0) + kick);
    shadow(p, 360, 289, 8, 0.25);
    const b = ell(360, y, 8);
    paint(p, b, ramp(t(hex('#f8f4ee'))), { sh: 3, hi: 1 });
    for (let j = -7; j < 8; j++) for (let i = -7; i < 8; i++) if (b.has(360 + i - 1, y + j - 1) && b.has(360 + i + 1, y + j + 1)) {
      const a = Math.floor(((Math.atan2(j + 2, i + 2) + m.t * 0.5) / Math.PI) * 3);
      if (mod(a, 2)) p.set(360 + i, y + j, t([pal.accent, pal.primary, pal.secondary][mod(a, 3)]));
    }
    // A crab, sideways.
    const cx = 252 + Math.sin(m.clock * 0.5) * 56;
    const g = ramp(t(hex('#e2574c')));
    for (const q of [-1, 1]) {
      for (let k = 0; k < 3; k++) p.line(cx + q * 4, 293, cx + q * (8 + k), 296 - (Math.floor(m.clock * 8 + k) % 2), g[1]);
      paint(p, ell(Math.round(cx + q * 9), 288 - (m.pulse > 0.3 ? 2 : 0), 2), g, { sh: 0, hi: 0 });
    }
    paint(p, ell(Math.round(cx), 292, 6, 3), g, { sh: 1, hi: 1 });
    for (const q of [-2, 2]) p.rect(cx + q, 287, 1, 3, INK);
    if (time === 'day') extra(p, 96, 268, { top: '#5fa8c0', skin: '#eec1a0', hair: '#c8662c', hairStyle: 'bun', arms: 'glass', shade: lit(c) }, m.t, 0.3 * m.energy);
  });
  if (isDark(time)) {
    // A fire on the sand, with friends round it.
    c.lights.push({ x: 346, y: 262, rx: 150, ry: 60, col: [255, 160, 80], a: 1.2 });
    c.live.push((p, m) => {
      extra(p, 320, 258, { top: '#7a4f8f', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'long', arms: m.energy > 0.5 ? 'up' : 'glass', shade: { ...lit(c), rim: [255, 170, 90], side: 1 } }, m.t, m.energy);
      campfire(p, 347, 262, m, 1);
      extra(p, 374, 258, { top: '#3f9a8a', skin: '#5e3a26', hair: '#8a5ad6', hairStyle: 'short', arms: m.energy > 0.5 ? 'one' : 'glass', shade: { ...lit(c), rim: [255, 170, 90], side: -1 } }, m.t + 1, m.energy);
    });
  }
  const q = rng(c.seed + 3);
  for (let k = 0; k < 26; k++) {
    const x = L + q() * (R - L);
    const y = 246 + q() * (B - 248);
    if (k % 3) fg.rect(x, y, 2, 1, hex('#fff6e8'));
    else paint(fg, poly([[x - 3, y + 2], [x, y - 3], [x + 3, y + 2]]), ramp(['#f2b0a0', '#f6e6d0', '#c9a0c0'][k % 3]), { sh: 1, hi: 0 });
  }
}

export function campfire(p: Px, x: number, y: number, m: Music, s: number) {
  for (const q of [-1, 1]) paint(p, limb([[x - 10 * q * s, y], [x + 10 * q * s, y - 4 * s]], [2.4 * s, 2.4 * s]), ramp('#6a4030'), { sh: 1 });
  for (let k = -8; k <= 8; k++) {
    const hh = (20 - Math.abs(k) * 1.9) * s * (0.55 + 0.25 * Math.sin(m.clock * 7 + k) + 0.15 * Math.sin(m.clock * 13 + k * 2) + 0.5 * m.bass * m.pulse + 0.2 * m.energy);
    for (let j = 0; j < hh; j++) p.set(x + k, y - 4 * s - j, j < hh * 0.3 ? [255, 244, 180] : j < hh * 0.62 ? [255, 190, 70] : j < hh * 0.85 ? [246, 124, 44] : [200, 60, 34]);
  }
  for (let q = 0; q < 8; q++) {
    const a = mod(m.clock * 0.6 + q * 0.37, 1);
    if (q < 3 + 6 * m.energy) p.set(x - 8 + ((q * 13) % 17) + Math.sin(a * 7 + q) * 6, y - 16 - a * 56, [255, 206, 110], 1 - a);
  }
  glowAt(p, x, y - 8, 90 * s, 56 * s, [255, 150, 70], 0.45 + 0.2 * m.pulse);
}

export function forest(c: Ctx) {
  const { bg, fg, L, R, T, pal, time } = c;
  const h = daylight(c, time === 'night' ? { amb: [74, 88, 136] } : time === 'day' ? { amb: [232, 240, 222] } : {});
  c.outdoors = true;
  c.floor = [[196, 254], [340, 292], [112, 290], [420, 288]];
  c.wall = [];
  const far = hex(h.far);
  sky(c, L, T, R - L, 190 - T, { sun: time === 'day' ? [262, 46] : [230, 104], r: 15 });
  hills(bg, L, R, 138, 220, 22, mix(far, hex('#6f8fa0'), 0.25), 3, h.side);
  // Ranks of trees, each nearer and darker; the front ones sway.
  const q = rng(c.seed + 11);
  const ranks: [number, number, number, RGB][] = [
    [18, 186, 46, mix(hex('#4f8a72'), far, 0.6)],
    [15, 202, 72, mix(hex('#3f7a5c'), far, 0.36)],
  ];
  for (const [n, y, s, col] of ranks) {
    const step = 480 / n;
    for (let x = L - 10; x < R + 10; x += step) pine(bg, Math.round(x + q() * step * 0.6), y + q() * 6, s * (0.75 + q() * 0.5), col);
    for (let x = L; x < R; x++) for (let j = y - 6; j < y + 24; j++) if (bayer(x, j) < 0.3) bg.set(x, j, mix(hex(h.sky[h.sky.length - 1]), col, 0.5), 0.5);
  }
  // A stream comes down through the middle; a deer drinks at dawn.
  const y0 = (x: number) => 218 + 5 * Math.sin(x * 0.02 + 2) + 2 * Math.sin(x * 0.07);
  meadow(c, y0, hex('#5f8f4c'), 230);
  const near = mix(hex('#4fa0b8'), hex(h.sky[0]), time === 'day' ? 0.1 : 0.4);
  const bank = (y: number) => {
    const s = (y - 218) / 82;
    return { x: 372 - 40 * s + 22 * Math.sin(s * 5), w: 7 + 34 * s };
  };
  for (let y = 219; y < c.B; y++) {
    const { x, w } = bank(y);
    fg.rect(x - w - 3, y, w * 2 + 6, 1, hex('#8a7a62'));
    fg.rect(x - w, y, w * 2, 1, (y * 5) % 7 < 2 ? mix(near, [255, 255, 255], 0.25) : near);
  }
  c.live.push((p, m) => {
    for (let k = 0; k < 40; k++) {
      const y = 220 + mod(k * 17.3 + m.roll * 8, 80);
      const { x, w } = bank(y);
      // Each keeps its place across the stream as it widens.
      p.rect(x - w + (((k * 37) % 40) / 40) * Math.max(1, w * 2 - 6), y, 3 + (y - 218) * 0.06, 1, [226, 244, 255], 0.55 + 0.35 * m.highs);
    }
  });
  for (let y = 236; y < c.B; y += 17) {
    const { x, w } = bank(y);
    for (const s of [-1, 1]) paint(fg, blob([[x + s * w - 6, y + 4], [x + s * w - 5, y - 3], [x + s * w + 2, y - 6], [x + s * w + 7, y - 1], [x + s * w + 6, y + 4]]), ramp('#8f8a92'), { sh: 2, hi: 1 });
  }
  const t = tintOf(c);
  const front: [number, number, number][] = [[22, 236, 168], [78, 228, 128], [118, 226, 104], [452, 238, 176], [418, 228, 120]];
  for (let x = -40; x > L - 40; x -= 62) front.push([x, 236, 150 + ((x * 7) % 30)]);
  for (let x = 520; x < R + 40; x += 62) front.push([x, 236, 150 + ((x * 7) % 30)]);
  // (Swaying trees are repainted only in a few positions.)
  const cached = new Map<number, Px>();
  const snapshot = (lean: number) => {
    const px = new Px(fg.w, fg.h);
    px.ox = fg.ox;
    px.oy = fg.oy;
    front.forEach(([x, y, s], k) => pine(px, x, y, s, t(mix(hex('#3f7f4c'), pal.primary, k % 4 === 1 ? 0.14 : 0.04)), false, lean * (s / 130)));
    return px;
  };
  c.live.push((p, m) => {
    const lean = Math.round((m.on ? Math.cos(Math.PI * m.t) * (0.6 + 2.4 * m.energy) : Math.sin(m.clock * 0.8)) * 1.5);
    let px = cached.get(lean);
    if (!px) cached.set(lean, (px = snapshot(lean)));
    const [a, b] = [p.ox, p.oy];
    p.ox = p.oy = 0;
    p.blit(px, 0, 0);
    p.ox = a;
    p.oy = b;
  });
  // A tent, a fire ring, a log to sit on, mushrooms, an owl.
  const te = ramp(mix(pal.accent, hex('#c98a4a'), 0.15));
  c.touch.push({ id: 'tent', kind: 'flip', x: 40, y: 206, w: 92, h: 52 });
  const camp = c.is('tent', isDark(time));
  c.live.push((p) => {
    const r = ramp(t(te[2]));
    for (let i = -44; i <= 44; i++) p.set(86 + i, 257, [14, 10, 26], 0.3);
    paint(p, poly([[44, 256], [80, 206], [128, 256]]), r, { sh: 5, hi: 2 });
    paint(p, poly([[80, 206], [92, 206], [132, 250], [128, 256]]), ramp(t(te[1])), { sh: 2, hi: 0 });
    paint(p, poly([[68, 256], [80, 216], [96, 256]]), camp ? ramp([255, 206, 120]) : ramp(t(hex('#4a3a40'))), { sh: camp ? 0 : 3, hi: 0 });
    if (camp) {
      paint(p, ell(83, 246, 5, 6), ramp([190, 120, 70]), { sh: 0, hi: 0 });
      glowAt(p, 84, 236, 66, 46, [255, 200, 120], 0.55);
    }
    p.line(44, 256, 34, 262, INK);
    p.line(132, 252, 142, 260, INK);
  });
  if (camp) c.lights.push({ x: 84, y: 246, rx: 120, ry: 50, col: [255, 196, 110], a: 0.9 });
  paint(fg, limb([[52, 288], [100, 284]], [6, 6]), ramp('#8a5f42'), { sh: 4, hi: 1 });
  paint(fg, ell(100, 284, 5, 6), ramp('#c99a68'), { sh: 1, hi: 0 });
  for (const q2 of [2, 4]) fg.set(100 - q2, 284, ramp('#c99a68')[1]);
  for (const [x, y] of [[40, 276], [204, 290], [424, 262], [120, 292]]) {
    paint(fg, box(x - 1, y - 5, 3, 6), ramp('#f0e6d6'), { sh: 1, hi: 0 });
    paint(fg, blob([[x - 6, y - 4], [x - 4, y - 9], [x + 4, y - 9], [x + 6, y - 4]]), ramp('#d8404a'), { sh: 1, hi: 1 });
    fg.rect(x - 2, y - 8, 1, 1, [255, 250, 244]);
    fg.rect(x + 2, y - 7, 1, 1, [255, 250, 244]);
  }
  for (let k = 0; k < 8; k++) paint(fg, ell(Math.round(162 + Math.cos(k * 0.785) * 17), Math.round(270 + Math.sin(k * 0.785) * 5), 4, 3), ramp('#8a848c'), { sh: 1, hi: 1 });
  if (c.is('campfire', time !== 'day')) c.lights.push({ x: 162, y: 268, rx: 170, ry: 70, col: [255, 160, 80], a: time === 'night' ? 1.3 : 0.6 });
  c.touch.push({ id: 'campfire', kind: 'flip', x: 142, y: 242, w: 40, h: 34 }, { id: 'owl', kind: 'poke', x: 432, y: 128, w: 26, h: 28 });
  c.live.push((p, m) => {
    if (c.is('campfire', time !== 'day')) campfire(p, 162, 269, m, 1.1);
    if (time === 'night' || time === 'dusk') {
      const s = m.since('owl');
      const o = ramp(t(hex('#a9805a')));
      const x = 445;
      const y = 150 - (s < 0.6 ? Math.round(10 * Math.sin((s / 0.6) * Math.PI)) : 0);
      paint(p, blob([[x - 8, y], [x - 9, y - 12], [x - 6, y - 19], [x + 6, y - 19], [x + 9, y - 12], [x + 8, y]]), o, { sh: 3, hi: 1 });
      const turn = s < 3 ? 0 : Math.round(Math.sin(m.clock * 0.6) * 2);
      const shut = mod(m.clock, 4) < 0.2;
      for (const e of [-4, 4]) {
        paint(p, ell(x + e + turn, y - 13, 3), ramp([255, 220, 110]), { sh: 0, hi: 0 });
        if (!shut) p.rect(x + e + turn, y - 14, 1, 2, INK);
        else p.rect(x + e + turn - 2, y - 13, 5, 1, INK);
      }
      p.rect(x + turn, y - 10, 1, 3, hex('#e8a13a'));
    } else {
      // A deer at the water, ears up; it bounds off if you reach for it.
      const s = m.since('deer');
      // Off to the right the way it faces, then it walks back.
      const off = R - 310;
      const running = s < 6;
      const walking = !running && s < 12;
      const f = walking ? -1 : 1;
      const x = Math.round(340 + (running ? s * Math.max(130, off / 3) : walking ? off * (1 - (s - 6) / 6) : 0));
      const y = Math.round(236 - (running ? Math.abs(Math.sin(s * 7)) * 14 : 0));
      const d = ramp(t(hex('#b07a4c')));
      const down = Math.sin(m.clock * 0.5) > 0.2 && s > 12;
      [-9, -5, 6, 10].forEach((u, k) => paint(p, limb([[x + u * f, y - 14], [x + u * f + (running ? 5 : walking ? Math.round(3 * Math.sin(s * 8 + k * 1.6)) : 0), y]], [1.5, 1]), d, { sh: 0 }));
      paint(p, blob([[x - 12 * f, y - 13], [x - 10 * f, y - 21], [x + 8 * f, y - 21], [x + 13 * f, y - 15], [x + 9 * f, y - 11], [x - 9 * f, y - 11]]), d, { sh: 3, hi: 1 });
      const hd: Pt = down ? [x + 20 * f, y - 8] : [x + 18 * f, y - 32];
      paint(p, limb([[x + 10 * f, y - 17], hd], [3.4, 2.6]), d, { sh: 1 });
      paint(p, blob([[hd[0] - 4 * f, hd[1] - 3], [hd[0] + 3 * f, hd[1] - 4], [hd[0] + 10 * f, hd[1] + 1], [hd[0] + 8 * f, hd[1] + 4], [hd[0] - 3 * f, hd[1] + 3]]), d, { sh: 1, hi: 1 });
      for (const e of [-3, 1]) paint(p, poly([[hd[0] + e * f, hd[1] - 3], [hd[0] + (e - 3) * f, hd[1] - 9], [hd[0] + (e + 2) * f, hd[1] - 5]]), d, { sh: 0, hi: 0 });
      p.rect(hd[0] + 3 * f, hd[1] - 1, 1, 2, INK);
      p.rect(f > 0 ? x - 14 : x + 12, y - 19, 3, 3, t([250, 246, 240]));
      for (const e of [-4, 0, 3]) p.set(x + e * f, y - 18 + (e & 1), t([240, 220, 190]));
    }
    // Shafts of light between the trunks.
    if (time === 'day' || time === 'dawn') for (let k = 0; k < 3; k++) {
      const x = 150 + k * 66;
      for (let y = 128; y < 256; y++) for (let i = 0; i < 20; i++) if (bayer(x + i - Math.round(y * 0.3), y) < 0.16 + 0.12 * m.mids) screen(p, x + i - y * 0.3 + 40, y, h.sun, 0.3);
    }
  });
  if (!isDark(time)) c.touch.push({ id: 'deer', kind: 'poke', x: 322, y: 200, w: 46, h: 38 });
}

export function garden(c: Ctx) {
  const { bg, fg, L, R, T, pal, time } = c;
  const h = daylight(c);
  c.outdoors = true;
  c.floor = [[170, 270], [330, 274], [118, 290], [392, 290]];
  c.wall = [];
  const far = hex(h.far);
  sky(c, L, T, R - L, 170 - T, { sun: time === 'day' ? [120, 42] : [150, 118], r: 15 });
  hills(bg, L, R, 142, 200, 12, mix(hex('#7fae6a'), far, time === 'day' ? 0.35 : 0.65), 6, h.side);
  for (let x = L; x < R; x += 54) tree(bg, x + 14 + (x % 11), 176, 40 + (Math.abs(x) % 13), mix(hex('#5f9a55'), far, time === 'day' ? 0.25 : 0.6), hex('#6a4a40'), Math.abs(x) + 2);
  const t = tintOf(c);
  // The house: brick to the sills, clapboard above, a porch with a swing.
  const house = ramp(mix(pal.secondary, hex('#f4ecdf'), 0.62));
  paint(fg, box(342, 86, 190, 140), house, { sh: 6, hi: 1 });
  for (let y = 92; y < 196; y += 7) fg.rect(344, y, 186, 1, house[1]);
  for (let y = 198, k = 0; y < 226; y += 5, k++) for (let x = 342 - (k % 2) * 5; x < 532; x += 11) paint(fg, box(Math.max(343, x), y, 10, 4), ramp('#b8654f'), { sh: 1, hi: 0, line: false });
  paint(fg, poly([[328, 90], [372, 36], [560, 36], [560, 90]]), ramp(mix(pal.primary, hex('#7a4a4a'), 0.35)), { sh: 7, hi: 2 });
  for (let y = 44; y < 88; y += 7) for (let x = 340; x < 560; x += 11) if (x > 372 - (y - 36) * 0.8) fg.rect(x + ((y / 7) & 1) * 5, y, 6, 1, ramp(mix(pal.primary, hex('#7a4a4a'), 0.35))[1]);
  paint(fg, box(438, 18, 18, 30), ramp('#b8654f'), { sh: 4, hi: 1 });
  paint(fg, box(434, 14, 26, 6), ramp('#d9c4b0'), { sh: 1, hi: 1 });
  const home = c.is('house', time !== 'day');
  c.touch.push({ id: 'house', kind: 'flip', x: 342, y: 100, w: 130, h: 60 });
  for (const x of [366, 432]) {
    paint(fg, box(x - 4, 104, 38, 46), ramp('#fbf6ee'), { sh: 1, hi: 1 });
    paint(fg, box(x - 14, 104, 10, 46), ramp(pal.accent), { sh: 1, hi: 1 });
    paint(fg, box(x + 34, 104, 10, 46), ramp(pal.accent), { sh: 1, hi: 1 });
    paint(fg, box(x - 5, 148, 40, 9), ramp('#a9704a'), { sh: 1, hi: 1 });
    for (let k = 0; k < 9; k++) {
      fg.line(x - 2 + k * 4, 148, x - 2 + k * 4 + ((k * 5) % 3) - 1, 143, hex('#4f9a55'));
      paint(fg, ell(x - 2 + k * 4, 141 + (k % 2) * 2, 2), ramp([pal.accent, hex('#f2a7c3'), hex('#fff1a8')][k % 3]), { sh: 0, hi: 0 });
    }
    c.emit.push((p) => {
      p.rect(x, 108, 30, 36, home ? hex('#ffd890') : hex('#a9cbd8'));
      if (home && x === 432) {
        // Someone washing up at the window.
        paint(p, blob([[442, 144], [443, 132], [452, 132], [455, 144]]), ramp('#8a6a58'), { sh: 1, hi: 0 });
        paint(p, ell(448, 126, 6, 6), ramp('#a9785a'), { sh: 1, hi: 0 });
      }
      p.rect(x + 14, 108, 2, 36, hex('#fbf6ee'));
      p.rect(x, 125, 30, 2, hex('#fbf6ee'));
      for (const u of [0, 24]) p.rect(x + u, 108, 6, 30, mix(hex('#fbf6ee'), pal.secondary, 0.3), 0.8);
    });
  }
  if (home) {
    c.lights.push({ x: 410, y: 170, rx: 150, ry: 100, col: [255, 206, 130], a: 0.8 });
    c.live.push((p, m) => {
      for (const x of [381, 447]) glowAt(p, x, 126, 46, 42, [255, 214, 140], 0.4 + 0.1 * m.pulse);
      steam(p, 446, 12, m, 0.35);
    });
  }
  // Fence, sunflowers, a gate standing open.
  meadow(c, (x) => 212 + 2 * Math.sin(x * 0.03), hex('#7ab558'), 220);
  const fence = ramp('#f6f0e6');
  for (let x = Math.floor(L / 13) * 13; x < 340; x += 13) {
    if (x > 200 && x < 252) continue;
    paint(fg, poly([[x, 226], [x, 182], [x + 4, 176], [x + 9, 182], [x + 9, 226]]), fence, { sh: 2, hi: 1 });
  }
  for (const [a, b] of [[L, 208], [252, 342]]) for (const y of [190, 211]) paint(fg, box(a, y, b - a, 4), fence, { sh: 1, hi: 1 });
  for (const x of [205, 250]) paint(fg, box(x, 170, 7, 58), fence, { sh: 2, hi: 1 });
  c.touch.push({ id: 'gate', kind: 'flip', x: 204, y: 172, w: 54, h: 54 });
  const shut = c.is('gate', false);
  c.live.push((p, m) => {
    const s = Math.min(1, m.since('gate') / 0.4);
    const w = 38 * (shut ? 0.2 + 0.8 * s : 1 - 0.8 * (Number.isFinite(s) ? s : 1));
    const r = ramp(t(fence[2]));
    for (let k = 0; k < 4; k++) paint(p, box(Math.round(212 + (w * k) / 4), 184, Math.max(2, Math.round(w / 5)), 40), r, { sh: 1, hi: 0 });
    for (const y of [192, 212]) p.rect(212, y, w, 3, r[2]);
  });
  c.live.push((p, m) => {
    // Sunflowers turn and nod on the beat.
    for (let k = 0; k < 9; k++) {
      const x = 16 + k * 22 + ((k * 7) % 9);
      if (x > 198) continue;
      const nod = m.on && mod(k + Math.floor(m.t), 2) ? Math.round(3 * m.pulse) : 0;
      const y = 158 - ((k * 13) % 20) + nod;
      p.line(x, 214, x + 1, y + 6, t(hex('#4f8f45')));
      p.line(x + 1, 214, x + 2, y + 6, t(hex('#6fae55')));
      paint(p, blob([[x, 192], [x + 9, 186], [x + 12, 192], [x + 5, 196]]), ramp(t(hex('#5fa04c'))), { sh: 1, hi: 1 });
      const pet = ramp(t(hex('#f5c23a')));
      for (let a = 0; a < 10; a++) paint(p, ell(Math.round(x + Math.cos(a * 0.63) * 8), Math.round(y + Math.sin(a * 0.63) * 8), 3), a % 2 ? pet : ramp(t(hex('#eaa52c'))), { sh: 0, hi: 0 });
      paint(p, ell(x, y, 5), ramp(t(hex('#7a4a30'))), { sh: 2, hi: 1 });
    }
    for (let x = L + 8; x < -10; x += 24) {
      p.line(x, 214, x, 168, t(hex('#4f8f45')));
      for (let a = 0; a < 10; a++) paint(p, ell(Math.round(x + Math.cos(a * 0.63) * 8), Math.round(164 + Math.sin(a * 0.63) * 8), 3), ramp(t(hex('#f5c23a'))), { sh: 0, hi: 0 });
      paint(p, ell(x, 164, 5), ramp(t(hex('#7a4a30'))), { sh: 2, hi: 1 });
    }
  });
  // Beds: flowers that take turns to bob; a veg patch; a path of stones; a watering can.
  const beds: [number, number, number][] = [[24, 252, 120], [330, 250, 128]];
  for (const [x, y, w] of beds) {
    paint(fg, blob([[x, y + 14], [x + 6, y - 2], [x + w - 6, y - 4], [x + w, y + 12], [x + w / 2, y + 20]]), ramp('#8a5f45'), { sh: 3, hi: 1 });
    for (let k = 0; k < w; k += 9) fg.rect(x + 4 + k, y + 10 + ((k * 3) % 5), 3, 2, hex('#a97a58'));
  }
  c.live.push((p, m) => {
    for (const [i, [x, y, w]] of beds.entries()) for (let k = 0; k < w / 8; k++) {
      const fx = x + 8 + k * 8;
      const nod = m.on && mod(k + Math.floor(m.t), 2) ? Math.round(2 * m.pulse + m.highs) : 0;
      const fy = y - 10 - ((k * 7 + i) % 9) + nod;
      p.line(fx, y + 6, fx, fy, t(hex('#4f9a4c')));
      p.line(fx, y + 1, fx + 4, y - 3, t(hex('#6fb45a')));
      const col = [pal.accent, hex('#f2a7c3'), pal.primary, hex('#fff1a8'), hex('#a98ae0')][(k + i * 2) % 5];
      if (k % 3 === 0) paint(p, blob([[fx - 4, fy], [fx - 4, fy - 6], [fx - 1, fy - 4], [fx + 1, fy - 7], [fx + 2, fy - 4], [fx + 5, fy - 6], [fx + 4, fy]]), ramp(t(col)), { sh: 1, hi: 1 });
      else {
        for (const [a, b] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) paint(p, ell(fx + a, fy + b, 2), ramp(t(col)), { sh: 0, hi: 0 });
        p.rect(fx, fy, 2, 2, t(hex('#e3ab3a')));
      }
    }
  });
  for (let k = 0; k < 6; k++) paint(fg, blob([[222 - k * 3, 234 + k * 12], [230 - k * 3, 230 + k * 12], [246 + k * 3, 231 + k * 12], [252 + k * 3, 236 + k * 12], [238, 240 + k * 12]]), ramp('#c3b8ae'), { sh: 1, hi: 1 });
  paint(fg, box(96, 268, 20, 17), ramp('#6fa0a8'), { sh: 3, hi: 1 });
  fg.line(116, 278, 127, 267, hex('#4f8088'));
  fg.line(116, 279, 127, 268, hex('#6fa0a8'));
  for (let k = 0; k < 9; k++) fg.set(100 + k * 1.6, 267 - Math.sin(k * 0.39) * 7, hex('#4f8088'));
  // Washing on a line, a bird box, a tyre swing from a big tree.
  tree(fg, 6, 238, 150, hex('#5f9f52'), hex('#8a5f45'), 9);
  c.touch.push({ id: 'swing', kind: 'poke', x: 40, y: 160, w: 40, h: 70 });
  c.live.push((p, m) => {
    const s = m.since('swing');
    const a = (m.on ? 0.1 + 0.16 * m.energy : 0.06) * Math.cos(Math.PI * m.t * 0.5) + (s < 5 ? 0.75 * Math.sin(s * 2.6) * (1 - s / 5) : 0);
    const x = 52 + Math.sin(a) * 82;
    const y = 128 + Math.cos(a) * 82;
    p.line(52, 128, x, y - 10, t(hex('#c9a878')));
    paint(p, ell(Math.round(x), Math.round(y), 11), ramp(t(hex('#4a4654'))), { sh: 3, hi: 1 });
    paint(p, ell(Math.round(x), Math.round(y), 5), ramp(t(hex('#7ab558'))), { sh: 0, hi: 0 });
  });
  c.live.push((p, m) => {
    if (time !== 'night') extra(p, 152, 238, { top: '#5f8fb0', bottom: '#7a6a9a', skin: '#d9a07a', hair: '#a3a3ab', hairStyle: 'cap', arms: 'glass', shade: lit(c) }, m.t, 0.35 * m.energy);
    if (time === 'day' || time === 'dawn') for (let k = 0; k < 4; k++) {
      // Butterflies.
      const x = 90 + k * 88 + Math.sin(m.clock * 0.7 + k * 2) * 34;
      const y = 214 + Math.sin(m.clock * 1.3 + k) * 20;
      const w = Math.floor(m.clock * 9 + k) % 2 ? 3 : 1;
      p.rect(x - w, y - 1, w, 3, [pal.accent, hex('#fff1a8'), pal.primary, hex('#a9d0f0')][k]);
      p.rect(x + 1, y - 1, w, 3, [pal.accent, hex('#fff1a8'), pal.primary, hex('#a9d0f0')][k]);
      p.rect(x, y - 1, 1, 4, INK);
    }
    if (time === 'night') for (let k = 0; k < 16; k++) {
      const a = Math.sin(m.clock * 1.5 + k * 2);
      if (a > 0) glowAt(p, 30 + mod(k * 67, 420) + Math.sin(m.clock * 0.5 + k) * 20, 200 + ((k * 29) % 70), 6, 6, [220, 255, 120], a);
    }
  });
  if (time === 'day') dog(c, 'garden-dog', 420, 282, hex('#e8d8c4'), pal.accent);
  else cat(c, 'garden-cat', 152, 252, hex('#d98a4a'), 1);
  lamp(c, 'porch', 398, 176, 'hang', hex('#4a4460'), { on: time !== 'day', rx: 90, ry: 70, a: 0.7 });
}

export function observatory(c: Ctx) {
  const { bg, fg, L, R, T, pal, time } = c;
  // Always a starry place: even by day the sky up here is deep.
  const skies = { dawn: ['#0f1440', '#2c2f74', '#7a5a9c', '#e58a98', '#ffd0a0'], day: ['#152560', '#2b4f96', '#5a8cc4', '#a9d0e4'], dusk: ['#0e1038', '#2a2360', '#6a3a8a', '#d0587f', '#ffa868'], night: ['#04061a', '#0a0e34', '#161f58', '#2a3a7c'] }[time];
  const h = daylight(c, { sky: skies, ...(time === 'day' ? { amb: [206, 214, 232] as RGB } : {}) });
  c.outdoors = true;
  c.floor = [[172, 284], [330, 288], [108, 290], [410, 292]];
  c.wall = [];
  const t = tintOf(c);
  sky(c, L, T, R - L, 214 - T, { sun: time === 'night' ? [92, 60] : [84, 168], r: 12, hour: h, stars: 0, clouds: time === 'day' ? 2 : 0 });
  const starry = time === 'day' ? 0.35 : time === 'night' ? 1 : 0.75;
  const q = rng(c.seed + 5);
  const W = R - L;
  // The Milky Way, corner to corner: dust, then stars, brighter in its heart.
  for (let k = 0; k < W * 26 * starry; k++) {
    const u = q();
    const x = L + u * W;
    const along = 20 + (1 - (x - 0) / 480) * 130;
    const y = along + (q() + q() + q() - 1.5) * 46;
    if (y > 200) continue;
    const d = Math.abs(y - along) / 46;
    const dark = Math.sin(x * 0.05 + y * 0.03) + Math.sin(x * 0.021 - y * 0.09) > 0.9;
    if (dark && d < 0.4) continue;
    bg.set(x, y, k % 5 === 0 ? [255, 214, 190] : k % 3 ? [150, 150, 230] : [210, 160, 230], 0.1 + 0.14 * (1 - d));
  }
  for (let k = 0; k < W * 1.3 * starry; k++) {
    const x = L + q() * W;
    const y = T + q() ** 1.2 * (190 - T);
    const a = (0.35 + q() * 0.65) * (1 - y / 230);
    bg.set(x, y, k % 7 === 0 ? [255, 220, 170] : k % 5 === 0 ? [170, 200, 255] : [255, 255, 255], a);
    if (k % 34 === 0) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) bg.set(x + i, y + j, [200, 210, 255], a * 0.5);
  }
  // Constellations: they draw themselves in with the song (touch the sky for more).
  const figures: Pt[][] = [
    [[176, 40], [196, 28], [222, 32], [240, 48], [262, 52], [270, 74], [246, 72], [240, 48]],
    [[330, 96], [348, 84], [362, 98], [382, 88], [396, 104]],
    [[60, 98], [78, 110], [70, 132], [96, 138], [112, 122], [78, 110]],
    [[416, 30], [432, 52], [452, 40], [446, 66], [426, 78], [432, 52]],
  ];
  c.touch.push({ id: 'stars', kind: 'poke', x: 150, y: 10, w: 320, h: 110 });
  c.liveBg.push((p, m) => {
    figures.forEach((f, i) => {
      // How much of it is drawn follows the beat; only its brightness follows the levels.
      const slow = Math.max(0, Math.sin(m.roll * 0.2 + i * 1.6));
      const shown = Math.max(0, Math.min(1, m.since('stars') * 2, 6 - m.since('stars')));
      const drawn = Math.max(slow, shown);
      const s = Math.max(slow * (m.on ? 0.3 + 0.7 * m.mids : 0.25), shown);
      f.forEach(([x, y], k) => {
        if (k && s > 0.05) {
          const [a, b] = f[k - 1];
          const n = Math.max(1, Math.round(Math.hypot(x - a, y - b)));
          const upto = Math.min(1, drawn * f.length * 1.4 - k * 0.8);
          for (let j = 0; j < n * upto; j += 2) p.set(a + ((x - a) * j) / n, b + ((y - b) * j) / n, [170, 200, 255], 0.75 * s * starry);
        }
        const big = m.on && mod(Math.floor(m.t) + k + i, 3) === 0 ? m.pulse : 0;
        p.rect(x, y, 2, 2, [255, 255, 246], starry);
        if (big > 0.1) glowAt(p, x, y, 9, 9, [210, 224, 255], 0.9 * big);
      });
    });
    // Stars twinkle with the highs; one falls every so often.
    for (let k = 0; k < 40; k++) if (Math.sin(m.clock * 2.4 + k * 1.9) > 0.9 - 0.6 * m.highs) p.set(L + ((k * 97) % W), T + ((k * 53) % Math.max(1, 170 - T)), [255, 255, 255], starry);
    const a = mod(m.clock * 0.11, 1);
    if (a < 0.06) {
      const s = a / 0.06;
      for (let j = 0; j < 30; j++) p.set(120 + s * 190 - j, 24 + s * 66 - j * 0.35, [255, 252, 230], (1 - j / 30) * (1 - s * 0.5));
    }
    if (time === 'night') {
      const x = L + mod(m.clock * 13, W + 200);
      p.set(x, 118 - x * 0.09, [255, 255, 255], 0.9);
    }
  });
  hills(bg, L, R, 186, 230, 15, mix(hex('#4a5a8a'), hex(skies[Math.max(0, skies.length - 2)]), 0.35), 2, h.side);
  for (let k = 0; k < 40; k++) if (time !== 'day') bg.set(L + ((k * 61) % W), 196 + ((k * 7) % 14), k % 3 ? [255, 210, 130] : [255, 240, 200], 0.85);
  // The dome, its slit open to the sky.
  meadow(c, (x) => 236 - 22 * Math.exp(-(((x - 270) / 190) ** 2)), mix(hex('#5f7f5c'), pal.primary, 0.08), 210);
  const dome = ramp('#dfe3ee');
  paint(fg, box(352, 170, 92, 50), ramp('#c9ccd8'), { sh: 8, hi: 2 });
  for (let x = 362; x < 444; x += 16) fg.rect(x, 174, 1, 44, hex('#a9aec0'));
  const top = blob([[350, 172], [352, 146], [368, 124], [398, 114], [428, 124], [444, 146], [446, 172]], 7);
  paint(fg, top, dome, { sh: 9, hi: 3 });
  for (const u of [-28, 28]) for (let y = 118; y < 170; y++) {
    const x = Math.round(398 + u * Math.sin(((y - 112) / 62) * 1.5));
    if (top.has(x, y)) fg.set(x, y, dome[1]);
  }
  paint(fg, box(346, 168, 104, 6), ramp('#8f94aa'), { sh: 1, hi: 1 });
  paint(fg, box(388, 190, 20, 30), ramp(pal.primary), { sh: 2, hi: 1 });
  c.touch.push({ id: 'dome', kind: 'flip', x: 350, y: 114, w: 96, h: 100 });
  const open = c.is('dome');
  c.live.push((p, m) => {
    if (!open) return;
    const slit = poly([[388, 172], [386, 142], [392, 114], [404, 114], [410, 142], [408, 172]]);
    flat(p, slit, hex('#1c1a34'));
    const r = ramp(t(hex('#c9ced8')));
    paint(p, limb([[398, 164], [376, 112]], [7, 9]), r, { sh: 4, hi: 2 });
    paint(p, limb([[377, 114], [374, 107]], [10, 10]), ramp(t(pal.accent)), { sh: 2, hi: 1 });
    if (time !== 'day') glowAt(p, 398, 162, 36, 30, [255, 120, 90], 0.5 + 0.2 * m.pulse);
  });
  if (time !== 'day') {
    c.lights.push({ x: 398, y: 206, rx: 80, ry: 46, col: [255, 120, 90], a: 0.8 });
    c.emit.push((p) => {
      for (const x of [364, 420]) p.rect(x, 186, 10, 12, [255, 170, 130]);
    });
  }
  // Their own telescope, a blanket, a flask; people sharing the view.
  const wood = ramp('#b98552');
  for (const s of [-1, 0, 1]) paint(fg, limb([[126, 222], [126 + s * 15, 262 - (s ? 0 : 4)]], [1.7, 1.4]), wood, { sh: 1 });
  c.touch.push({ id: 'scope', kind: 'poke', x: 98, y: 186, w: 62, h: 78 });
  c.live.push((p, m) => {
    const s = m.since('scope');
    const a = -0.72 + (s < 4 ? Math.sin(s * 1.6) * 0.3 * (1 - s / 4) : 0) + Math.sin(m.clock * 0.2) * 0.05;
    const e: Pt = [126 + Math.cos(a) * 34, 220 + Math.sin(a) * 34];
    const b: Pt = [126 - Math.cos(a) * 22, 220 - Math.sin(a) * 22];
    paint(p, limb([b, e], [3.4, 6]), ramp(t(hex('#e8ebf2'))), { sh: 3, hi: 1 });
    paint(p, limb([[e[0] - Math.cos(a) * 4, e[1] - Math.sin(a) * 4], e], [7, 7]), ramp(t(pal.accent)), { sh: 1, hi: 1 });
    paint(p, limb([b, [b[0] - 2, b[1] - 6]], [2.4, 2.4]), ramp(t(hex('#4a4460'))), { sh: 0 });
    extra(p, 92, 262, { top: '#c8604a', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: 'glass', shade: lit(c) }, m.t, 0.3 * m.energy);
    if (time !== 'day') extra(p, 60, 268, { top: '#5a7fb0', skin: '#f0c8a8', hair: '#c8662c', hairStyle: 'cap', arms: m.energy > 0.5 ? 'one' : 'down', shade: lit(c) }, m.t + 1, 0.4 * m.energy);
  });
  const rug = poly([[330, 262], [406, 256], [424, 274], [344, 282]]);
  const rc = ramp(pal.primary);
  paint(fg, rug, rc, { sh: 1, hi: 1 });
  for (let y = 256; y < 283; y++) for (let x = 330; x < 425; x++) if (rug.has(x, y) && rug.has(x + 1, y) && rug.has(x - 1, y) && ((x + y) % 12 < 2 || y % 8 < 1)) fg.set(x, y, pal.secondary, 0.8);
  paint(fg, box(350, 252, 8, 16), ramp('#4f8a9a'), { sh: 2, hi: 1 });
  fg.rect(351, 249, 6, 3, hex('#c9ced8'));
  paint(fg, box(366, 262, 24, 5), ramp('#f4efe2'), { sh: 1, hi: 0 });
  paint(fg, box(396, 250, 11, 14), ramp('#4a4460'), { sh: 1, hi: 1 });
  if (time !== 'day') {
    c.lights.push({ x: 401, y: 258, rx: 70, ry: 40, col: [255, 196, 110], a: 0.9 });
    c.live.push((p, m) => {
      p.rect(398, 253, 7, 8, [255, 226, 150]);
      glowAt(p, 401, 257, 36, 28, [255, 206, 130], 0.5 + 0.15 * m.pulse);
    });
  }
  plant(fg, 30, 262, 16, hex('#8a848c'), hex('#7fa35f'), 3);
}
