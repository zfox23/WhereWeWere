/**
 * Band Class art — the open desert: a bare valley floor ringed by banded,
 * flat-topped mountains, with a few strange things built on it and hardly
 * anyone about. Dust, long light, a sky that does most of the work; by
 * night the effigy burns.
 */

import { hex, mix, rng, type Px, type RGB } from '../pixel';
import { beam, bayer, vivid } from './canvas';
import { INK, blob, box, ell, extra, glowAt, limb, mod, paint, passing, poly, ramp, shadow, type Ctx, type Music, type Pt, type Time } from './stage';
import { daylight, isDark, sky, type Hour } from './scenery';

/** Where the plain meets the mountains. */
const HORIZON = 180;

const LOOK: Record<Time, { hour: Partial<Hour>; sun: Pt; r: number; hi: string; mid: string; lo: string; foot: string; far: string; dust: RGB }> = {
  dawn: { hour: { sky: ['#8d8fb6', '#c3a7b8', '#e8b09e', '#ea9aa4', '#bb8cc2'], cloud: '#e3a0b4', amb: [206, 176, 186] }, sun: [214, 134], r: 9, hi: '#f0907a', mid: '#b66c80', lo: '#74588c', foot: '#947098', far: '#8a78a8', dust: [255, 206, 190] },
  day: { hour: { sky: ['#5f94c6', '#93bbd6', '#c9d8d6', '#efe0c6'], cloud: '#f2efe8', amb: [250, 240, 226] }, sun: [318, 40], r: 13, hi: '#d3a684', mid: '#ad806a', lo: '#84666a', foot: '#a88e80', far: '#8f9db4', dust: [255, 240, 214] },
  dusk: { hour: { sky: ['#64465f', '#9c5c58', '#dc8446', '#ffb02c', '#ffd65a'], cloud: '#c8663e', amb: [186, 134, 122], rim: [255, 176, 70], rimA: 0.75 }, sun: [222, 138], r: 13, hi: '#d8703c', mid: '#7c3f42', lo: '#46283c', foot: '#74423e', far: '#a85a48', dust: [255, 190, 100] },
  night: { hour: { sky: ['#050716', '#0e1132', '#201f4c', '#45335e'] }, sun: [262, 48], r: 11, hi: '#47528c', mid: '#2b3166', lo: '#171a40', foot: '#22264f', far: '#262a58', dust: [170, 160, 220] },
};

/** A height along x through these points. */
const along = (pts: readonly Pt[]) => (x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    if (x > x1) continue;
    const [x0, y0] = pts[i - 1];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return pts[pts.length - 1][1];
};

// The near walls stand high on either side and step down to a gap; plateaus further off close it.
const WALLS = along([[-420, 88], [-180, 88], [-172, 96], [-60, 96], [-52, 102], [96, 102], [99, 109], [107, 112], [110, 121], [120, 126], [140, 142], [163, 155], [196, 167], [236, 173], [272, 170], [300, 159], [318, 146], [332, 133], [336, 125], [350, 122], [353, 112], [372, 108], [376, 101], [500, 101], [508, 93], [900, 93]]);
/** The foot of the cliffs: ledges above, loose slopes below. */
const LEDGES = 130;
const PLATEAUS = along([[-420, 130], [120, 130], [150, 133], [158, 142], [184, 145], [192, 138], [232, 138], [240, 146], [262, 147], [270, 141], [330, 141], [900, 132]]);

export function desert(c: Ctx) {
  const { bg, fg, L, R, T, B, pal, time, seed } = c;
  const k = LOOK[time];
  const h = daylight(c, k.hour);
  const dark = isDark(time);
  c.outdoors = true;
  c.floor = [[164, 284], [376, 284], [98, 292], [424, 294]];
  c.gear = [302, 282];
  c.wall = [];
  const tint = (v: RGB) => v.map((q, i) => (q * Math.min(255, c.figure.ambient[i])) / 255) as unknown as RGB;
  const lit = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };

  sky(c, L, T, R - L, HORIZON - T, { sun: k.sun, r: k.r, hour: h, stars: 1.7, clouds: time === 'night' ? 0 : Math.round((R - L) / 150) });
  if (time === 'night') {
    // The Milky Way stands up out of the gap.
    const q = rng(seed + 5);
    for (let i = 0; i < 2600; i++) {
      const v = q();
      const y = T + v * (HORIZON - T);
      const x = 120 + v * 90 + (q() + q() + q() - 1.5) * 62;
      bg.set(x, y, i % 5 === 0 ? [255, 214, 196] : i % 3 ? [150, 150, 228] : [206, 164, 232], 0.12 + 0.2 * q());
    }
  }

  // --- the mountains ---
  for (let x = L; x < R; x++) {
    const y = Math.round(PLATEAUS(x));
    for (let j = y; j < HORIZON + 2; j++) bg.set(x, j, mix(hex(k.far), hex(k.foot), bayer(x, j) < (j - y) / 60 ? 0.5 : j - y < 2 ? 0.3 : 0));
  }
  const [hi, mid, lo, foot] = [k.hi, k.mid, k.lo, k.foot].map(hex);
  for (let x = L; x < R; x++) {
    const top = Math.round(WALLS(x) + 0.9 * Math.sin(x * 0.083 + 2));
    // Gullies cut the edge back here and there, and run on down as the hollows between spurs.
    for (let j = top; j < HORIZON + 2; j++) {
      const d = j - top;
      const w = Math.max(0, (j - LEDGES) / (HORIZON + 2 - LEDGES));
      const u = x + (x - 240) * 0.1 * w + 2.5 * Math.sin(j * 0.11 + x * 0.02);
      const spur = Math.sin(u * 0.085 + 1.9 * Math.sin(u * 0.031)) + 0.5 * Math.sin(u * 0.23 + 1) + 0.3 * w * Math.sin(u * 0.51 + j * 0.05);
      const e = bayer(x, j);
      let col: RGB;
      if (j < LEDGES + 3 * Math.sin(x * 0.06)) {
        // Level beds of rock, hard over soft, broken where a gully comes through.
        const band = mod(j + Math.round(0.8 * Math.sin(x * 0.045)), 6);
        col = band < 2 ? mix(mid, hi, e < 0.7 ? 0.95 : 0.6) : band < 5 ? mix(mid, hi, e < 0.35 ? 0.6 : 0.3) : mix(mid, lo, 0.35);
        // Some beds weather back into the slope for a stretch.
        const bed = Math.floor(j / 6);
        if (Math.sin(x * (0.05 + mod(bed * 7, 5) * 0.012) + bed * 2.4) + e * 0.5 > 0.85) col = mix(col, mid, 0.6);
        if (spur < -0.95) col = mix(col, lo, e < 0.6 ? 0.75 : 0.35);
      } else {
        const v = spur * h.side;
        // Loose slopes: soft light on one flank, soft shade on the other, sinking into the haze.
        col = v > 0.25 && e < (v - 0.1) * 0.9 ? mix(mid, hi, 0.4) : v < 0 && e < -v * 1.1 ? lo : mix(mid, lo, 0.3);
        if (e < w * 1.15 - 0.3) col = mix(col, foot, 0.7);
      }
      if (d < 1 && top < LEDGES + 8) col = mix(hi, h.rim, time === 'day' ? 0.4 : 0.25);
      bg.set(x, j, col);
    }
  }

  // --- the plain ---
  const earth = ramp(time === 'day' ? '#a5866c' : '#9c7c68');
  for (let y = HORIZON; y < B; y++) {
    const z = (y - HORIZON) / 100;
    for (let x = L; x < R; x++) {
      // Long low streaks: tracks of wind and wheels, wider the nearer they are.
      const n = Math.sin(y * (0.9 - Math.min(0.6, z * 0.55)) + 1.6 * Math.sin(x * 0.012 + y * 0.06)) + 0.6 * Math.sin(x * 0.03 - y * 0.31);
      const e = bayer(x, y);
      fg.set(x, y, e < 0.2 + 0.2 * n ? earth[3] : bayer(x + 1, y + 2) < 0.17 - 0.13 * n ? earth[1] : earth[2]);
    }
  }
  const q = rng(seed + 4);
  for (let i = 0; i < (R - L) * 0.42; i++) {
    const z = q() ** 0.8;
    const x = L + q() * (R - L);
    const y = HORIZON + 5 + z * (B - HORIZON - 6);
    if (i % 4) {
      // Stones.
      const w = 1 + Math.round(z * 2 * q());
      fg.rect(x, y, w + 1, 1, earth[0]);
      fg.rect(x, y - 1, w, 1, earth[4]);
    } else {
      // Dry scrub, mostly far off.
      const s = 1 + z * 4;
      for (let a = -2; a <= 2; a++) fg.line(x, y, x + a * s * 0.6, y - s * (1.2 - Math.abs(a) * 0.25), a & 1 ? hex('#6f6048') : hex('#94805a'));
    }
  }
  // Pale grass in clumps at the edges, where nobody's walked.
  const grass = [hex('#7d6a4a'), hex('#b0986a'), hex('#d8bf8a')];
  for (let i = 0; i < Math.round((R - L) / 20); i++) {
    const side = i % 2 ? 1 : -1;
    const x = side < 0 ? L + q() ** 1.4 * (96 - L) : R - q() ** 1.4 * (R - 396);
    const y = Math.min(B, 300) - 1 - q() * 22 + (B > 300 ? q() * (B - 300) : 0);
    for (let a = 0; a < 15; a++) {
      const g = (a - 7) / 7;
      fg.line(x + g * 4, y, x + g * 11 + (q() - 0.5) * 3, y - 6 - (1 - g * g) * 8 - q() * 4, grass[a % 3]);
    }
  }

  farCamp(c, dark);
  c.liveBg.push((p, m) => {
    // Light comes over the walls in shafts, when the sun's low.
    if (time === 'dusk' || time === 'dawn') for (const [x, w, lean] of [[k.sun[0] - 6, 16, -120], [k.sun[0] + 6, 18, 96]] as const) {
      beam(p, [[x, k.sun[1] + 8], [x + w * 0.4, k.sun[1] + 8], [x + lean + w * 2.4, HORIZON + 2], [x + lean - w * 1.4, HORIZON + 2]], h.sun, 0.08 + 0.08 * m.mids, 0.5);
    }
  });

  arch(c, tint);
  passersBy(c, tint, k.dust, dark);
  thorns(c, h.side, dark, tint);
  effigy(c, tint, dark);
  wheel(c, tint, dark);

  // --- who's about ---
  c.live.push((p, m) => {
    // A wanderer in a silver jacket and a wide hat, looking out at it all.
    shadow(p, 432, 244, 10, 0.26);
    extra(p, 432, 244, { top: '#aebace', bottom: '#5a3aa0', skin: '#c08a64', hair: '#2b2333', hairStyle: 'long', arms: m.energy > 0.6 ? 'one' : 'down', shade: lit }, m.t, 0.4 * m.energy);
    const hx = 432 + (m.energy > 0.3 ? (mod(m.t, 2) < 1 ? 1 : -1) : 0);
    paint(p, blob([[hx - 6, 204], [hx - 5, 197], [hx + 5, 197], [hx + 6, 204]]), ramp(tint(hex('#3a2c30'))), { sh: 1, hi: 1 });
    paint(p, ell(hx, 205, 14, 2), ramp(tint(hex('#3a2c30'))), { sh: 0, hi: 1 });
  });

  // Dust: a low haze that never quite settles, and a gust across now and then (or on a touch of the ground).
  c.touch.push({ id: 'gust', kind: 'poke', x: L, y: 252, w: R - L, h: B - 252 });
  c.live.push((p, m) => {
    for (let y = HORIZON - 6; y < HORIZON + 22; y++) {
      const near = 1 - Math.abs(y - HORIZON - 4) / 20;
      for (let x = L; x < R; x++) {
        const v = 0.5 + 0.3 * Math.sin(x * 0.017 - m.clock * 0.22 + y * 0.05) + 0.2 * Math.sin(x * 0.043 - m.clock * 0.35 - y * 0.11);
        if (v * near * (0.55 + 0.35 * m.energy) > bayer(x, y)) p.set(x, y, k.dust, time === 'night' ? 0.12 : 0.24);
      }
    }
  });
  c.front.push((p, m) => {
    const s = passing(m, 'gust', 53, 7, 12);
    if (s >= 7) return;
    const mid2 = L - 200 + (s / 7) * (R - L + 400);
    for (let y = 150; y < B; y++) {
      const lift = Math.min(1, (y - 150) / 70);
      for (let x = Math.max(L, Math.floor(mid2 - 190)); x < Math.min(R, mid2 + 190); x++) {
        const d = 1 - Math.abs(x - mid2) / 190;
        const v = 0.55 + 0.45 * Math.sin(x * 0.045 - s * 5 + 1.5 * Math.sin(y * 0.06 + s * 2));
        if (d * v * lift > bayer(x, y)) p.set(x, y, k.dust, time === 'night' ? 0.16 : 0.32);
      }
    }
  });
}

/** Someone far off: `s` px tall, in a coat or a wide skirt. */
function walker(p: Px, x: number, y: number, s: number, coat: RGB, skin: RGB, step: number, skirt: RGB | null) {
  const head = Math.round(s * 0.3);
  p.rect(x - 1, y - s, 3, head, skin);
  p.rect(x - 1, y - s - 1, 3, 2, mix(coat, INK, 0.6));
  p.rect(x - 2, y - s + head, 5, Math.round(s * 0.4), coat);
  if (skirt) for (let j = 0; j < s * 0.42; j++) p.rect(x - 2 - j * 0.4, y - s * 0.42 + j, 5 + j * 0.8, 1, skirt);
  else {
    p.rect(x - 2 + step, y - s * 0.32, 2, s * 0.32, coat);
    p.rect(x + 1 - step, y - s * 0.32, 2, s * 0.32, coat);
  }
}

/** People crossing the plain: far off, so behind the thorns and the effigy. */
function passersBy(c: Ctx, tint: (v: RGB) => RGB, dust: RGB, dark: boolean) {
  const { L, R, pal } = c;
  c.live.push((p, m) => {
    // A couple out walking, one in black, one in a long white skirt.
    const x = Math.round(L + mod(m.clock * 2.4 + 170, R - L + 40) - 20);
    const step = Math.floor(m.clock * 3) % 2;
    walker(p, x, 203, 16, tint(hex('#2c2632')), tint(hex('#8a5a40')), step, null);
    walker(p, x + 6, 203, 15, tint(hex('#d8d4dc')), tint(hex('#d9a07a')), 1 - step, tint([250, 246, 240]));
    // Someone on a bicycle, now and then, strung with lights after dark.
    const s = passing(m, 'rider', 46, 22, 30);
    if (s < 22) {
      const bx = Math.round(R + 20 - (s / 22) * (R - L + 40));
      const by = 205;
      for (const u of [-6, 6]) for (let a = 0; a < 14; a++) p.set(bx + u + Math.cos(a * 0.45) * 4, by - 4 + Math.sin(a * 0.45) * 4, tint(INK));
      p.line(bx - 6, by - 4, bx - 1, by - 10, tint(pal.accent));
      p.line(bx + 6, by - 4, bx - 1, by - 10, tint(pal.accent));
      p.line(bx - 6, by - 4, bx - 6, by - 12, tint(pal.accent));
      const pedal = Math.floor(m.clock * 5) % 2;
      p.line(bx + 3, by - 12, bx + pedal * 2 - 1, by - 3 - pedal, tint(hex('#5a4a8a')));
      p.rect(bx, by - 19, 5, 7, tint(pal.primary));
      p.line(bx + 1, by - 17, bx - 5, by - 13, tint(pal.primary));
      p.rect(bx - 1, by - 24, 5, 5, tint(hex('#8d5636')));
      p.rect(bx - 2, by - 25, 7, 2, tint(hex('#2b2333')));
      if (dark) for (const u of [-6, 6]) glowAt(p, bx + u, by - 4, 9, 9, vivid(u < 0 ? pal.accent : pal.secondary), 0.7);
      for (let a = 0; a < 7; a++) if (bayer(bx + a, a) < 0.6) p.set(bx + 11 + a * 2, by - (a % 3), dust, 0.35 - a * 0.04);
    }
  });
  c.touch.push({ id: 'rider', kind: 'poke', x: 200, y: HORIZON, w: 80, h: 24 });
}

/** The camp, a long way off: pale specks by day, a thread of coloured lights by night. */
function farCamp(c: Ctx, dark: boolean) {
  const { fg, L, R, pal } = c;
  const q = rng(c.seed + 21);
  const specks = Array.from({ length: Math.round((R - L) / 11) }, () => [Math.round(L + q() * (R - L)), HORIZON + 1 + Math.floor(q() * 3), Math.floor(q() * 12)] as const).filter(([x]) => Math.sin(x * 0.019 + 1) > -0.25);
  const cloth = [hex('#e9e4de'), hex('#cfc9c8'), hex('#8d8790'), hex('#b8a58e')];
  for (const [x, y, k] of specks) {
    if (k % 3) fg.rect(x, y - 1, 2 + (k % 4), 2, cloth[k % 4]);
    else for (let j = 0; j < 3; j++) fg.rect(x - j, y - 2 + j, 1 + j * 2, 1, cloth[k % 4]);
  }
  if (!dark) return;
  const lights = [vivid(pal.accent), [255, 214, 130] as RGB, vivid(pal.primary), [120, 240, 220] as RGB, vivid(pal.secondary)];
  c.live.push((p, m) => {
    specks.forEach(([x, y, k], i) => {
      const on = m.on ? (mod(i + Math.floor(m.t), 3) === 0 ? 0.6 + 0.4 * m.pulse : 0.45) : 0.55;
      p.rect(x, y - 2, 1 + (k % 2), 1, lights[k % 5], on);
      if (k % 3 === 0) glowAt(p, x, y - 2, 6, 4, lights[k % 5], 0.6 * on);
    });
    if (c.time !== 'night') return;
    // One beam up from the biggest camp, sweeping with the song.
    const a = 0.35 * Math.sin((Math.PI * m.roll) / 8);
    beam(p, [[210, HORIZON], [211, HORIZON], [211 + a * 260 + 9, c.T - 4], [211 + a * 260 - 9, c.T - 4]], [180, 200, 255], 0.1 + 0.16 * m.energy, 0);
  });
}

/** Great curved thorns, shingled in burnt planks and tipped with steel, leaning together. */
function thorns(c: Ctx, side: -1 | 1, dark: boolean, tint: (v: RGB) => RGB) {
  const { fg, pal } = c;
  const all: [number, number, number, number][] = [[58, 224, 84, 6], [118, 226, 74, 6], [20, 230, 122, 9], [84, 231, 126, 9], [38, 237, 146, 11], [102, 238, 112, 9]];
  const ROW = 9;
  const solid: Pt[] = [];
  const wood = ramp('#4d454f');
  const steel = ramp('#b4b8c6');
  const at = (x: number, tall: number, u: number) => x + tall * (0.06 * u + 0.3 * u * u);
  for (const [x, y, tall, w] of all) {
    shadow(fg, x + 6, y, w + 9, 0.3);
    for (let j = 0; j < tall; j++) {
      const u = j / tall;
      const cx = at(x, tall, u);
      const f = (j % ROW) / ROW;
      const row = Math.floor(j / ROW);
      const tip = u > 0.9;
      // Each course of planks stands a little proud of the one below.
      const half = w * (1 - u) ** 0.85 * (tip ? 1 : 1.12 - 0.16 * f) + 0.4;
      for (let i = -Math.round(half); i <= Math.round(half); i++) {
        const e = i / Math.max(1, half);
        const plank = mod(i + row * 2, 3) === 0;
        // Near the top the planks part, and the sky shows between.
        if (!tip && u > 0.62 && plank && f > 0.35 && Math.abs(e) < 0.75) continue;
        const r = tip ? steel : wood;
        const px = Math.round(cx + i);
        if (px < c.L || px >= c.R) continue;
        solid.push([px, y - j]);
        fg.set(px, y - j, !tip && f < 0.12 ? r[0] : plank && !tip ? r[1] : e * side > 0.55 ? r[4] : e * side > 0.1 ? r[3] : e * side < -0.55 ? r[1] : r[2]);
      }
    }
  }
  // (Whoever walks by goes behind them.)
  c.live.push((p) => {
    for (const [x, y] of solid) {
      const i = ((y + fg.oy) * fg.w + x + fg.ox) * 4;
      p.set(x, y, [fg.data[i], fg.data[i + 1], fg.data[i + 2]]);
    }
  });
  c.touch.push({ id: 'thorns', kind: 'flip', x: 8, y: 92, w: 136, h: 146 });
  const on = c.is('thorns', dark);
  if (on) c.lights.push({ x: 68, y: 232, rx: 100, ry: 34, col: vivid(pal.accent, 0.7), a: dark ? 0.8 : 0.25 });
  c.live.push((p, m) => {
    all.forEach(([x, y, tall, w], n) => {
      const tip = Math.round(at(x, tall, 0.95));
      // The steel catches the light, each in turn.
      if (m.on && mod(Math.floor(m.t), all.length) === n) glowAt(p, tip, y - tall * 0.95, 9, 9, [255, 246, 226], 0.8 * m.pulse);
      if (!on) return;
      // Lit from within: a glow that climbs, course by course.
      const rows = Math.floor((tall * 0.88) / ROW);
      for (let r = 0; r < rows; r++) {
        const u = (r * ROW + 5) / tall;
        const behind = mod(m.roll * 2 + n * 2 - r, rows + 3);
        const a = Math.max(0.16, 1 - behind / 5) * (dark ? 1 : 0.55);
        const col = mix(vivid(pal.accent), vivid(pal.secondary), u);
        const half = Math.floor(w * (1 - u) ** 0.85 * 0.7);
        for (let i = -half; i <= half; i++) if (mod(i + r * 2, 3) === 0) p.rect(Math.round(at(x, tall, u)) + i, y - r * ROW - 7, 1, 4, mix(tint(wood[1]), col, a));
      }
    });
    if (on) glowAt(p, 72, 206, 78, 48, vivid(pal.accent), (dark ? 0.2 : 0.06) + 0.12 * m.bass);
  });
}

const RAINBOW = ['#c8443a', '#d9853a', '#dcc04a', '#5fa35a', '#4a7fc0', '#5a4a9c'].map(hex);

/** A rainbow made of sticks, with a swing hung under it. */
function arch(c: Ctx, tint: (v: RGB) => RGB) {
  const { fg } = c;
  const [cx, y, RX, RY] = [182, 208, 19, 15];
  shadow(fg, cx, y, RX + 3, 0.22);
  for (let k = 0; k < 60; k++) {
    const a = Math.PI + (k / 59) * Math.PI;
    for (let r = 0; r < 7; r++) {
      const s = 1 - r * 0.05 + ((k * 7) % 5) * 0.012 * (r === 0 ? 1 : 0);
      fg.set(cx + Math.cos(a) * RX * s, y + Math.sin(a) * RY * s, k % 3 ? RAINBOW[Math.min(5, r)] : ramp(RAINBOW[Math.min(5, r)])[1]);
    }
  }
  c.touch.push({ id: 'swing', kind: 'poke', x: cx - 21, y: y - 18, w: 42, h: 20 });
  c.live.push((p, m) => {
    const s = m.since('swing');
    const a = (m.on ? 0.1 + 0.14 * m.energy : 0.06) * Math.cos((Math.PI * m.roll) / 2) + (s < 5 ? 0.7 * Math.sin(s * 3) * (1 - s / 5) : 0);
    const x = Math.round(cx + Math.sin(a) * 7);
    const yy = Math.round(y - 11 + Math.cos(a) * 7);
    for (const u of [-2, 2]) p.line(cx + u, y - 10, x + u, yy, tint(hex('#d8ccb8')));
    p.rect(x - 3, yy, 7, 1, tint(hex('#efe6d4')));
  });
}

/** A figure of lattice, arms up, taller than anything for miles. Touch it to light it; by night it's burning. */
function effigy(c: Ctx, tint: (v: RGB) => RGB, dark: boolean) {
  const [x, y] = [306, 207];
  const parts = [
    limb([[x - 11, y], [x - 7, y - 16], [x - 4, y - 28]], [2.6, 3, 4]),
    limb([[x + 11, y], [x + 7, y - 16], [x + 4, y - 28]], [2.6, 3, 4]),
    poly([[x - 7, y - 25], [x - 9, y - 46], [x + 9, y - 46], [x + 7, y - 25]]),
    limb([[x - 8, y - 44], [x - 14, y - 52], [x - 12, y - 68]], [3, 2.6, 1.8]),
    limb([[x + 8, y - 44], [x + 14, y - 52], [x + 12, y - 68]], [3, 2.6, 1.8]),
    box(x - 4, y - 60, 9, 14),
  ];
  const body = parts.reduce((a, b) => a.or(b));
  shadow(c.fg, x, y, 17, 0.3);
  c.touch.push({ id: 'effigy', kind: 'flip', x: x - 20, y: y - 72, w: 40, h: 74 });
  const burning = c.is('effigy', c.time === 'night');
  if (burning) c.lights.push({ x, y: y + 6, rx: 230, ry: 84, col: [255, 142, 62], a: dark ? 1.35 : 0.5 });
  c.live.push((p, m) => {
    const w = ramp(burning ? mix(tint(hex('#4a3438')), [120, 40, 20], 0.4) : tint(hex('#54404a')));
    for (let j = body.y; j < body.y + body.h; j++) for (let i = body.x; i < body.x + body.w; i++) {
      if (!body.has(i, j)) continue;
      const edge = !body.has(i - 1, j) || !body.has(i + 1, j) || !body.has(i, j - 1);
      // Cut through with a pattern of stars, so the sky (or the fire) shows.
      const hole = !edge && (mod(i - x, 4) === 0) !== (mod(j - y, 4) === 0) && mod(i + j, 2) === 1;
      if (hole) {
        if (burning) p.set(i, j, [255, 190, 80]);
      } else p.set(i, j, edge ? w[1] : w[2]);
    }
    if (burning) blaze(p, x, y, m);
    // Unlit, a red lamp inside keeps the beat.
    else glowAt(p, x, y - 36, 13, 17, [255, 60, 50], (dark ? 0.45 : 0.12) + 0.4 * m.pulse);
  });
}

function blaze(p: Px, x: number, y: number, m: Music) {
  const heat = 0.62 + 0.28 * m.energy + 0.22 * m.pulse * m.bass;
  for (let i = -19; i <= 19; i++) {
    const lick = 0.6 + 0.22 * Math.sin(i * 0.5 + m.clock * 5) + 0.18 * Math.sin(i * 1.1 - m.clock * 8.3);
    const hh = 104 * heat * lick * Math.cos((i / 19) * 1.45);
    for (let j = 0; j < hh; j++) {
      const v = j / hh;
      const gap = 0.35 + 0.5 * Math.sin(i * 0.7 + j * 0.16 - m.clock * 9);
      // Ragged, so the figure shows through it.
      if (gap * (0.5 + v) + bayer(x + i, j + Math.floor(m.clock * 12)) * 0.5 > 0.72) continue;
      p.set(x + i, y - 1 - j, v < 0.24 ? [255, 246, 196] : v < 0.5 ? [255, 204, 84] : v < 0.76 ? [255, 140, 44] : [206, 62, 34]);
    }
  }
  for (let k = 0; k < 26; k++) {
    const a = mod(m.clock * (0.16 + (k % 4) * 0.03) + k * 0.37, 1);
    p.set(x - 12 + ((k * 13) % 25) + Math.sin(a * 6 + k) * 9 + a * 34, y - 50 - a * 120, k % 3 ? [255, 176, 80] : [255, 236, 160], 1 - a);
  }
  glowAt(p, x, y - 34, 128, 88, [255, 132, 50], 0.42 + 0.2 * m.pulse * m.bass + 0.1 * m.energy);
}

/** A wheel of painted slats, every colour round, turning slowly. Touch it for a whole turn. */
function wheel(c: Ctx, tint: (v: RGB) => RGB, dark: boolean) {
  const [cx, cy, R1, R0] = [394, 192, 22, 10];
  const SLATS = 28;
  const hues = Array.from({ length: SLATS / 2 }, (_, k) => {
    const a = (k / (SLATS / 2)) * RAINBOW.length;
    return mix(RAINBOW[Math.floor(a)], RAINBOW[(Math.floor(a) + 1) % RAINBOW.length], a % 1);
  });
  shadow(c.fg, cx, 217, 20, 0.28);
  for (const s of [-1, 1]) paint(c.fg, limb([[cx + s * 9, 203], [cx + s * 17, 217]], [1.2, 1.2]), ramp('#4a4048'), { sh: 0 });
  c.touch.push({ id: 'wheel', kind: 'poke', x: cx - 24, y: cy - 24, w: 48, h: 50 });
  c.live.push((p, m) => {
    const s = m.since('wheel');
    const turn = m.roll * 0.06 + (s < 6 ? Math.PI * 2 * (1 - (1 - s / 6) ** 2) : 0);
    for (let j = -R1; j <= R1; j++) for (let i = -R1; i <= R1; i++) {
      const d = Math.hypot(i, j);
      if (d > R1 + 0.3 || d < R0) continue;
      const n = mod(Math.floor(((Math.atan2(j, i) - turn) / (Math.PI * 2)) * SLATS), SLATS);
      let col = tint(n % 2 ? [244, 240, 234] : hues[n >> 1]);
      // After dark it's lit, a few slats at a time.
      if (dark) col = mix(col, n % 2 ? [255, 250, 236] : vivid(hues[n >> 1]), mod(n - Math.floor(m.t * 2), 7) < 2 ? 0.75 : 0.22);
      if (d > R1 - 0.7 || d < R0 + 0.8) col = mix(col, INK, 0.45);
      p.set(cx + i, cy + j, col);
    }
    if (dark) glowAt(p, cx, cy, 40, 38, [255, 236, 214], 0.16 + 0.16 * m.pulse);
  });
}
