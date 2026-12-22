/**
 * Band Class art — the open desert, after AfrikaBurn in the Tankwa Karoo: a
 * bare valley floor under a long grey escarpment, a few strange things built
 * on it and hardly anyone about. Dust, long light, a sky that does most of
 * the work; by night the great red lattice burns.
 */

import { hex, mix, rng, type Px, type RGB } from '../pixel';
import { beam, bayer, noise, rough, speck, tone, vivid, type Shape } from './canvas';
import { INK, blob, box, cast, ell, extra, glowAt, limb, mod, paint, passing, poly, ramp, screen, shadow, type Ctx, type Music, type Pt, type Time } from './stage';
import { daylight, isDark, sky, type Hour } from './scenery';

/** Where the plain meets the mountains. */
const HORIZON = 180;

const LOOK: Record<Time, { hour: Partial<Hour>; sun: Pt; r: number; hi: string; mid: string; lo: string; foot: string; far: string; dust: RGB; cloud: [string, string, string]; cover: number; throws: Pt }> = {
  dawn: { hour: { sky: ['#8d8fb6', '#c3a7b8', '#e8b09e', '#ea9aa4', '#bb8cc2'], cloud: '#e3a0b4', amb: [206, 176, 186] }, sun: [214, 134], r: 9, hi: '#f0907a', mid: '#b66c80', lo: '#74588c', foot: '#947098', far: '#8a78a8', dust: [255, 206, 190], cloud: ['#8f7aa6', '#cf94ae', '#ffd4b6'], cover: 0.5, throws: [0.004, 0.42] },
  day: { hour: { sky: ['#5f94c6', '#93bbd6', '#c9d8d6', '#efe0c6'], cloud: '#f2efe8', amb: [250, 240, 226] }, sun: [318, 40], r: 13, hi: '#cbb099', mid: '#9c8780', lo: '#6d6a80', foot: '#a89a8c', far: '#7c97bc', dust: [255, 240, 214], cloud: ['#a3b4c8', '#d9e2e8', '#fffdf4'], cover: 0.44, throws: [-0.34, 0.14] },
  dusk: { hour: { sky: ['#64465f', '#9c5c58', '#dc8446', '#ffb02c', '#ffd65a'], cloud: '#c8663e', amb: [186, 134, 122], rim: [255, 176, 70], rimA: 0.75 }, sun: [222, 138], r: 13, hi: '#d8703c', mid: '#7c3f42', lo: '#46283c', foot: '#74423e', far: '#7a4c62', dust: [255, 190, 100], cloud: ['#6e3f58', '#b9583e', '#ffc458'], cover: 0.5, throws: [0.004, 0.46] },
  night: { hour: { sky: ['#050716', '#0e1132', '#201f4c', '#45335e'] }, sun: [262, 48], r: 11, hi: '#47528c', mid: '#2b3166', lo: '#171a40', foot: '#22264f', far: '#262a58', dust: [170, 160, 220], cloud: ['#14163a', '#20224a', '#34366a'], cover: 0.3, throws: [0, 0] },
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
const WALLS = along([[-420, 100], [-190, 101], [-182, 106], [-40, 107], [58, 108], [66, 113], [76, 116], [84, 122], [104, 133], [134, 149], [170, 164], [212, 174], [262, 175], [290, 168], [314, 157], [334, 146], [350, 137], [360, 130], [366, 127], [378, 124], [390, 117], [397, 111], [401, 111], [408, 117], [420, 122], [438, 126], [470, 124], [520, 116], [560, 112], [600, 106], [900, 104]]);
/** The foot of the cliffs: ledges above, loose slopes below. */
const LEDGES = 128;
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

  sky(c, L, T, R - L, HORIZON - T, { sun: k.sun, r: k.r, hour: h, stars: 1.7, clouds: 0 });
  if (time === 'night') milkyWay(bg, L, R, T, seed);
  clouds(c, k);
  mountains(c, k, h);

  // --- the plain ---
  ground(c, time);
  // Long shadows run away from the sun: toward us when it's low behind the gap.
  const thrown = (pts: Iterable<Pt>, x: number, y: number, a = 0.3) => {
    if (time !== 'night') cast(fg, pts, y, k.throws[0] ? (time === 'day' ? k.throws[0] : (x - k.sun[0]) * k.throws[0]) : 0, k.throws[1], a);
  };

  farCamp(c, dark);
  c.liveBg.push((p, m) => {
    // Light comes over the walls in shafts, when the sun's low.
    if (time === 'dusk' || time === 'dawn') for (const [x, w, lean] of [[k.sun[0] - 6, 16, -120], [k.sun[0] + 6, 18, 96]] as const) {
      beam(p, [[x, k.sun[1] + 8], [x + w * 0.4, k.sun[1] + 8], [x + lean + w * 2.4, HORIZON + 2], [x + lean - w * 1.4, HORIZON + 2]], h.sun, 0.08 + 0.08 * m.mids, 0.5);
    }
  });

  fort(c, 455, 198, tint, dark, thrown);
  face(c, 366, 198, thrown);
  arch(c, tint, thrown);
  passersBy(c, tint, k.dust, dark);
  wheel(c, tint, dark, thrown);
  pyramids(c, dark, thrown);
  thorns(c, h.side, dark, tint, thrown);
  lattice(c, tint, dark, thrown);
  mushroom(c, 398, 215, tint, dark, thrown);
  rug(c);
  bicycle(c, 58, 269, thrown);

  // --- who's about ---
  c.live.push((p, m) => {
    // Two watching the tower, in furs and tulle; after dark one of them spins fire.
    const sway = m.on && mod(m.t, 2) < 1 ? 1 : 0;
    onlooker(p, 338, 219, 27, { coat: tint(hex('#8a5a44')), legs: tint(hex('#2c2632')), hair: tint(hex('#d8b070')), fur: true }, sway, h.rim);
    const [sx, sy, ss] = time === 'night' ? [366, 229, 30] : [354, 223, 28];
    onlooker(p, sx, sy, ss, { coat: tint(hex('#4a3f6e')), legs: tint(hex('#d08a68')), hair: tint(hex('#2b2333')), hat: time === 'night' ? undefined : tint(hex('#d94f70')), tutu: tint(hex('#a07ad0')) }, 1 - sway, h.rim);
    if (time === 'night') spinner(p, sx, sy - ss + 12, m);
    // A wanderer in a silver jacket and a wide hat, looking out at it all.
    shadow(p, 432, 244, 10, 0.26);
    extra(p, 432, 244, { top: '#aebace', bottom: '#5a3aa0', skin: '#c08a64', hair: '#2b2333', hairStyle: 'long', arms: m.energy > 0.6 ? 'one' : 'down', shade: lit }, m.t, 0.4 * m.energy);
    // Nebulas down the trousers.
    for (let i = 0; i < 12; i++) p.set(427 + ((i * 7) % 11), 233 + ((i * 5) % 8), tint([hex('#ff7ac0'), hex('#7ad0ff'), hex('#fff4d0')][i % 3]), 0.8);
    const hx = 432 + (m.energy > 0.3 ? (mod(m.t, 2) < 1 ? 1 : -1) : 0);
    paint(p, blob([[hx - 6, 204], [hx - 5, 197], [hx + 5, 197], [hx + 6, 204]]), ramp(tint(hex('#3a2c30'))), { sh: 1, hi: 1 });
    paint(p, ell(hx, 205, 14, 2), ramp(tint(hex('#3a2c30'))), { sh: 0, hi: 1 });
    p.rect(hx - 5, 202, 11, 1, tint(pal.accent));
    p.line(hx + 5, 201, hx + 9, 194, tint(hex('#e8e2d6')));
  });

  if (time !== 'night') dustDevil(c, k.dust);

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

type Look = (typeof LOOK)[Time];
type Thrown = (pts: Iterable<Pt>, x: number, y: number, a?: number) => void;

function* inside(s: Shape): Generator<Pt> {
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (s.bits[j * s.w + i]) yield [s.x + i, s.y + j];
}

/** The Milky Way, up out of the gap: a glow with dark lanes through it, thick with stars. */
function milkyWay(p: Px, L: number, R: number, T: number, seed: number) {
  for (let y = T; y < HORIZON; y++) for (let x = L; x < R; x++) {
    const v = (y - T) / (HORIZON - T);
    const mid = 112 + v * 100;
    const d = Math.abs(x - mid) / (44 + 22 * noise(y / 30, 3, seed));
    if (d > 1.3) continue;
    const n = rough(x / 26, y / 26, seed + 9);
    const lane = Math.abs(rough((x - v * 90) / 20, y / 60, seed + 4) - 0.5) < 0.045 && d < 0.6;
    const a = Math.max(0, 1 - d / 1.3) * (0.3 + 1.1 * (n - 0.25)) * (lane ? 0.25 : 1);
    if (a > bayer(x, y) * 0.75) p.set(x, y, mix([92, 84, 170], [214, 160, 196], Math.max(0, 1 - d * 1.5) * n * 1.4), 0.34);
    if (speck(x, y, seed) < a * 0.09) p.set(x, y, speck(x, y, 7) < 0.3 ? [255, 220, 190] : [232, 230, 255], 0.35 + 0.65 * speck(y, x, 3));
  }
}

/** A deck of broken cloud, seen from under it: big overhead, thin streaks toward the horizon. */
function clouds(c: Ctx, k: Look) {
  const { bg, L, R, T, time, seed } = c;
  const [shade, body, bright] = k.cloud.map(hex);
  const tones = [shade, mix(shade, body, 0.55), body, mix(body, bright, 0.5), bright];
  // Lit from above by day; from underneath when the sun's down at the edge.
  const toSun = time === 'day' || time === 'night' ? -0.3 : 0.3;
  for (let y = T; y < HORIZON - 8; y++) {
    const far = 216 / (HORIZON - y + 40);
    for (let x = L; x < R; x++) {
      if (Math.hypot(x - k.sun[0], y - k.sun[1]) < k.r * (time === 'day' || time === 'night' ? 1 : 1.35) + 1) continue;
      const u = ((x - 240) * far) / 62 + 7;
      const v = far * 9;
      const n = rough(u, v, seed + 31, 5);
      // Whole regions of the sky are clearer, or thicker.
      const dense = n + (noise(u * 0.4, v * 0.35, seed + 77) - 0.5) * 0.34 - (0.62 - k.cover * 0.2);
      if (dense * 9 < bayer(x, y)) continue;
      const lit = (n - rough(u, v + toSun, seed + 31, 5)) * 3.2;
      const c1 = tone(tones, 0.5 + lit - dense * 1.1, x, y);
      bg.set(x, y, c1, Math.min(1, 0.55 + dense * 5));
    }
  }
}

/** The valley's walls: beds of rock, hard and soft, over slopes the weather has cut into spurs. */
function mountains(c: Ctx, k: Look, h: Hour) {
  const { bg, L, R, time, seed } = c;
  const [hi, mid, lo, foot, far] = [k.hi, k.mid, k.lo, k.foot, k.far].map(hex);
  const sky0 = hex(h.sky[h.sky.length - 1]);
  // Furthest first, each range a little less lost in the air.
  const ranges: [(x: number) => number, RGB, number][] = [
    [(x) => PLATEAUS(x * 0.7 + 130) + 3, mix(far, sky0, 0.5), 11],
    [PLATEAUS, far, 12],
  ];
  for (const [height, col, sd] of ranges) {
    const cols = [mix(col, lo, 0.42), mix(col, lo, 0.2), col, mix(col, hi, 0.22), mix(col, hi, 0.42)];
    for (let x = L; x < R; x++) {
      const top = Math.round(height(x) + 1.6 * (noise(x / 9, 1, seed + sd) - 0.5));
      for (let j = top; j < HORIZON + 2; j++) {
        const d = j - top;
        const rel = (rough((x + 2) / 11, j / 22, seed + sd, 3) - rough((x - 2) / 11, j / 22, seed + sd, 3)) * h.side;
        const v = d < 9 ? 0.55 + (d % 3 === 0 ? 0.22 : d % 3 === 2 ? -0.14 : 0) + rel : 0.46 + rel * 2.4;
        const w = d / (HORIZON - top);
        bg.set(x, j, bayer(x, j) < w * 0.8 - 0.25 ? mix(col, foot, 0.6) : tone(cols, v, x, j));
      }
    }
  }
  // The beds: some thick and hard, some thin and soft.
  const q = rng(seed + 60);
  const beds: { top: number; hard: number; n: number; last: boolean }[] = [];
  for (let y = 60, n = 0; y < 150; n++) {
    const thick = 2 + Math.floor(q() * q() * 8);
    const hard = q();
    for (let i = 0; i < thick; i++) beds[y + i] = { top: i, hard, n, last: i === thick - 1 };
    y += thick;
  }
  const cliff = [lo, mix(lo, mid, 0.55), mid, mix(mid, hi, 0.45), hi, mix(hi, h.rim, 0.35)];
  const slope = [mix(lo, INK, 0.12), lo, mix(lo, mid, 0.5), mid, mix(mid, hi, 0.38), mix(mid, hi, 0.72)];
  const height = (x: number) => WALLS(x) + 2.4 * (rough(x / 13, 2, seed + 14, 3) - 0.5) * 2;
  for (let x = L; x < R; x++) {
    const top = Math.round(height(x));
    const edge = LEDGES + 9 * (rough(x / 17, 5, seed + 15) - 0.5) * 2;
    for (let j = top; j < HORIZON + 2; j++) {
      const d = j - top;
      const w = Math.max(0, (j - LEDGES) / (HORIZON + 2 - LEDGES));
      const u = x + (x - 240) * 0.1 * w + 3 * Math.sin(j * 0.09 + x * 0.02);
      // Gullies cut the cliff back, and run on down as the hollows between spurs.
      const f = (a: number) => Math.sin(a * 0.085 + 1.9 * Math.sin(a * 0.031)) * 0.5 + (rough(a / 12, j / 34, seed + 16) - 0.5) * 3.4;
      const rel = (f(u + 1.6) - f(u - 1.6)) * h.side;
      const deep = f(u);
      let col: RGB;
      if (j < edge) {
        const bed = beds[Math.max(60, Math.min(149, j + Math.round(1.5 * (noise(x / 40, 9, seed) - 0.5))))];
        let v = 0.36 + bed.hard * 0.3 + rel * 0.32;
        // A lit lip on each bed, a shadow under it; joints down through the hard ones.
        if (bed.top === 0) v += 0.2;
        if (bed.last) v -= 0.3;
        if (bed.hard > 0.45 && !bed.last && speck(Math.floor(x / 2) + bed.n * 37, bed.n, seed) > 0.86) v -= 0.18;
        if (deep < -0.75) v -= 0.26;
        // Rubble spilt over the beds.
        if (rough(x / 9, j / 12, seed + 18, 3) > 0.55) v = v * 0.4 + 0.27;
        col = tone(cliff, v, x, j);
      } else {
        let v = 0.42 + rel * 0.55 + deep * 0.1 - w * 0.05;
        // The cliff's own shadow along its foot.
        if (j - edge < 3) v -= 0.16;
        col = tone(slope, v, x, j);
        const s = speck(x, j, seed + 3);
        // Fallen blocks, and scrub along the bottom.
        if (s > 0.985) col = mix(col, hi, 0.55);
        else if (speck(x, j - 1, seed + 3) > 0.985) col = lo;
        else if (w > 0.45 && s < 0.03 * w) col = mix(lo, hex('#4a5238'), 0.45);
        if (bayer(x, j) < w * 1.1 - 0.35) col = mix(col, foot, 0.55);
      }
      if (d < 1 && top < LEDGES + 14) col = mix(hi, h.rim, time === 'day' ? 0.45 : 0.3);
      bg.set(x, j, col);
    }
  }
}

/** The valley floor: gravel and dust in drifts, tyre tracks out to the camp, stones, scrub and dry grass. */
function ground(c: Ctx, time: Time) {
  const { fg, L, R, B, seed } = c;
  const e = ramp(time === 'day' ? '#a8977a' : '#9c7c68');
  const cols = [mix(e[1], e[0], 0.35), e[1], mix(e[1], e[2], 0.6), e[2], mix(e[2], e[3], 0.55), e[3], mix(e[3], e[4], 0.5)];
  for (let y = HORIZON; y < B; y++) {
    const z = y - HORIZON + 7;
    for (let x = L; x < R; x++) {
      const u = ((x - 240) * 70) / z;
      const v = 1500 / z;
      const drift = rough(u / 46, v / 7, seed + 40);
      const fine = rough(x / (2 + z * 0.09), y / (1 + z * 0.03), seed + 41, 2);
      fg.set(x, y, tone(cols, 0.5 + (drift - 0.5) * 1.3 + (fine - 0.5) * 0.62, x, y));
      // A little green where the last rain stood.
      const wet = noise(u / 90, v / 12, seed + 47);
      if (wet > 0.54) fg.set(x, y, mix(fg.get(x + fg.ox, y + fg.oy)!, hex('#7f8a4e'), Math.min(0.42, (wet - 0.54) * 1.6)));
      // Grit: each grain with a lit top and a shadow.
      const g = speck(x, y, seed + 42);
      if (g > 0.992) {
        fg.set(x, y, e[4]);
        fg.set(x, y + 1, e[0]);
      }
    }
  }
  // Tyre tracks, from by our feet to the camp.
  for (let y = HORIZON + 3; y < B; y++) {
    const t = (y - HORIZON) / 120;
    const mid = 262 + 186 * t + 16 * Math.sin(t * 4);
    for (const s of [-1, 1]) {
      const w = 0.6 + 4.4 * t;
      const x0 = mid + s * (1.5 + 15 * t);
      for (let i = -w; i <= w; i++) {
        const tread = mod(Math.floor(480 / (t + 0.12) + Math.abs(i) * 1.2), 3) === 0;
        if (speck(Math.round(x0 + i), y, 8) < 0.8) fg.set(x0 + i, y, tread ? cols[1] : cols[3], 0.75);
      }
      fg.set(x0 + w + 1, y, e[4], 0.5);
    }
  }
  // Footprints, off toward the thorns.
  for (let i = 0; i < 15; i++) {
    const x = 184 - i * 5;
    const y = 280 - i * 2.7 + (i % 2) * 2.5;
    fg.rect(x, y, i < 8 ? 3 : 2, 1, cols[0]);
    fg.rect(x, y + 1, 2, 1, e[4], 0.6);
  }
  const q = rng(seed + 4);
  const sage = [hex('#5f5a40'), hex('#85794f'), hex('#a8986a')];
  for (let i = 0; i < (R - L) * 0.5; i++) {
    const z = q() ** 0.9;
    const x = L + q() * (R - L);
    const y = HORIZON + 6 + z * (B - HORIZON - 8);
    if (i % 5 < 3) {
      // Stones, with a face to the light and a shadow.
      const w = 1 + Math.round(z * 3.4 * q());
      const hh = Math.max(1, Math.round(w * 0.6));
      fg.rect(x - w * 0.5, y + 1, w + 2, 1, cols[0]);
      fg.rect(x - w * 0.5, y - hh + 1, w + 1, hh, i % 2 ? hex('#8d7f7a') : hex('#a08c7c'));
      fg.rect(x - w * 0.5, y - hh, w, 1, hex('#c9b6a2'));
      if (w > 2) fg.rect(x + w * 0.5, y - hh + 1, 1, hh, hex('#665a5c'));
    } else {
      // Low scrub: a dark heart, pale tips.
      const s = 1.6 + z * 6;
      fg.rect(x - s * 0.8, y + 1, s * 2, 1, cols[0], 0.8);
      const n = 4 + Math.round(z * 9);
      for (let a = 0; a < n; a++) {
        const g = (a / (n - 1)) * 2 - 1;
        const up = s * (1.1 - g * g * 0.5) * (0.8 + q() * 0.4);
        fg.line(x + g * s * 0.35, y, x + g * s, y - up, sage[a % 2]);
        fg.set(x + g * s, y - up, sage[2]);
      }
    }
  }
  // Pale grass in clumps at the edges, where nobody's walked.
  const grass = [hex('#5f5038'), hex('#8a7550'), hex('#b0986a'), hex('#d8bf8a'), hex('#eedaa8')];
  const clumps = Array.from({ length: Math.round((R - L) / 13) }, (_, i) => {
    const x = i % 2 ? R - q() ** 1.4 * (R - 392) : L + q() ** 1.4 * (100 - L);
    return [x, B > 304 && q() < (B - 300) / (B - 270) ? 300 + q() * (B - 300) : 300 - q() * 25] as const;
  }).sort((a, b) => a[1] - b[1]);
  for (const [x, y] of clumps) {
    const s = 0.7 + (y - 270) / 60;
    for (let i = -8; i <= 8; i++) fg.set(x + i * s, y + 1, cols[0], 0.6);
    for (let a = 0; a < 26; a++) {
      const g = (q() - 0.5) * 2;
      const up = (9 + (1 - g * g) * 9 + q() * 4) * s;
      const x1 = x + g * 5 * s;
      const x2 = x1 + g * 8 * s + (q() - 0.5) * 2;
      // From the back forward: darker behind, brighter in front.
      const col = grass[Math.min(4, Math.floor((a / 26) * 4 + q()))];
      fg.line(x1, y, (x1 * 2 + x2) / 3, y - up * 0.55, mix(col, grass[0], 0.4));
      fg.line((x1 * 2 + x2) / 3, y - up * 0.55, x2, y - up, col);
      if (a % 6 === 0) fg.rect(x2, y - up - 1, 1, 2, grass[4]);
    }
  }
}

/** A straw fort: three round towers under thatch, posts through their crowns, an arch to go in by. */
function fort(c: Ctx, x: number, y: number, tint: (v: RGB) => RGB, dark: boolean, thrown: Thrown) {
  const { fg } = c;
  thrown(inside(box(x - 21, y - 18, 43, 18)), x, y, 0.26);
  const straw = ramp('#d0a45c');
  const thatch = ramp('#8f6f48');
  const round = (cx: number, half: number, up: number, peak: number) => {
    for (let i = -half; i <= half; i++) {
      const e = i / half;
      for (let j = 0; j < up; j++) {
        // Bales in courses, round the curve.
        const seam = j % 4 === 3 || mod(i + (Math.floor(j / 4) % 2) * 3, 6) === 0;
        fg.set(cx + i, y - j, tone([straw[1], straw[2], straw[2], straw[3], straw[4]], 0.5 - e * 0.45 * -c.figure.rim.side - (seam ? 0.2 : 0) + (speck(cx + i, j, 5) - 0.5) * 0.2, cx + i, y - j));
      }
    }
    for (let j = 0; j < peak; j++) {
      const w = (half + 3) * (1 - j / peak) + 0.5;
      for (let i = -Math.round(w); i <= w; i++) fg.set(cx + i, y - up - j + 2 + (j === 0 && speck(i, cx, 7) > 0.5 ? 1 : 0), thatch[Math.min(4, 1 + Math.floor(speck(i, j + cx, 6) * 2.4) + (i * c.figure.rim.side > w * 0.3 ? 1 : 0))]);
    }
    fg.rect(cx, y - up - peak - 4, 1, 7, hex('#c9a878'));
  };
  round(x - 14, 7, 11, 6);
  round(x + 14, 7, 11, 6);
  round(x, 8, 13, 9);
  for (let j = 0; j < 9; j++) for (let i = -3; i <= 3; i++) if (j < 6 || Math.abs(i) < 9 - j) fg.set(x + i, y - j, hex('#3a2a2c'));
  c.live.push((p, m) => {
    // Two flags, and firelight in the doorway.
    for (const [a, b] of [[-23, 0], [24, 1]] as const) {
      p.rect(x + a, y - 20, 1, 20, tint(hex('#6a5444')));
      for (let i = 0; i < 6; i++) p.rect(x + a + 1 + i, y - 20 + Math.round(Math.sin(i * 0.9 - m.clock * 5 + b) * 0.8), 1, 4, tint(b ? hex('#d8743a') : c.pal.accent));
    }
    if (!dark) return;
    p.rect(x - 2, y - 6, 5, 7, [255, 190, 90], 0.75 + 0.25 * m.pulse);
    glowAt(p, x, y - 3, 20, 12, [255, 170, 80], 0.4 + 0.15 * m.pulse);
  });
}

/** A great white head made of flat facets, looking at nothing. */
function face(c: Ctx, x: number, y: number, thrown: Thrown) {
  const { fg } = c;
  const head = poly([[x - 7, y], [x - 8, y - 12], [x - 5, y - 19], [x + 2, y - 21], [x + 8, y - 17], [x + 8, y - 6], [x + 6, y]]);
  thrown(inside(head), x, y, 0.3);
  const w = [hex('#8f94a4'), hex('#b9bdc8'), hex('#dcdee2'), hex('#f4f3ee')];
  const facets: [Pt[], number][] = [
    [[[x - 8, y - 12], [x - 5, y - 19], [x + 2, y - 21], [x, y - 14]], 3], [[[x + 2, y - 21], [x + 8, y - 17], [x + 8, y - 12], [x, y - 14]], 2],
    [[[x - 7, y], [x - 8, y - 12], [x - 3, y - 8], [x - 3, y]], 1], [[[x + 8, y - 12], [x + 8, y - 6], [x + 6, y], [x + 3, y - 5]], 1],
    [[[x - 8, y - 12], [x, y - 14], [x - 1, y - 7], [x - 3, y - 8]], 2], [[[x, y - 14], [x + 8, y - 12], [x + 3, y - 5], [x + 2, y - 7]], 2],
    [[[x - 3, y - 8], [x + 3, y - 5], [x + 6, y], [x - 3, y]], 3],
  ];
  paint(fg, head, [w[0], w[1], w[2], w[3], w[3]], { sh: 1, hi: 0, line: false });
  for (const [f, k] of facets) for (const [i, j] of inside(poly(f))) fg.set(i, j, w[c.figure.rim.side > 0 ? k : Math.max(0, k - (i > x ? 1 : 0))]);
  // Eyes shut in shadow, the edge of a nose, a mouth.
  fg.line(x - 6, y - 12, x - 2, y - 11, w[0]);
  fg.line(x + 2, y - 11, x + 6, y - 12, w[0]);
  fg.line(x, y - 13, x - 1, y - 7, w[3]);
  fg.line(x + 1, y - 12, x + 1, y - 7, w[0]);
  fg.line(x - 2, y - 4, x + 3, y - 4, w[0]);
}

/** A toadstool you could live in: a puckered red cap with white spots over a round wooden house. */
function mushroom(c: Ctx, x: number, y: number, tint: (v: RGB) => RGB, dark: boolean, thrown: Thrown) {
  const { fg } = c;
  const cap = blob([[x - 19, y - 17], [x - 18, y - 26], [x - 10, y - 35], [x, y - 38], [x + 10, y - 35], [x + 18, y - 26], [x + 19, y - 17], [x + 12, y - 15], [x + 5, y - 17], [x - 5, y - 17], [x - 12, y - 15]]);
  const house = poly([[x - 15, y - 1], [x - 15, y - 9], [x - 6, y - 17], [x + 6, y - 17], [x + 15, y - 9], [x + 15, y - 1], [x + 9, y + 1], [x - 9, y + 1]]);
  thrown(inside(cap.or(house)), x, y, 0.3);
  shadow(fg, x, y + 1, 20, 0.3);
  const wood = ramp('#d8c8ba');
  paint(fg, house, wood, { sh: 3, hi: 1 });
  // Eight sides, boarded.
  for (let j = y - 15; j < y + 1; j += 2) for (let i = x - 14; i < x + 15; i++) if (house.has(i, j) && house.has(i - 1, j) && house.has(i + 1, j)) fg.set(i, j, wood[1], 0.45);
  for (const [a, b] of [[-9, -3], [9, 3]]) {
    fg.line(x + a, y + 1, x + a, y - 9, wood[1]);
    fg.line(x + a, y - 9, x + b, y - 17, wood[1]);
  }
  fg.line(x - 15, y - 9, x + 15, y - 9, wood[1]);
  for (let j = 0; j < 8; j++) for (let i = -3; i <= 3; i++) if (j < 5 || Math.abs(i) < 8 - j) fg.set(x + i, y - j, j === 7 || Math.abs(i) === 3 || (j > 4 && Math.abs(i) === 7 - j) ? wood[0] : wood[3]);
  fg.set(x + 2, y - 3, hex('#c8323a'));
  const red = ramp('#c4242e');
  paint(fg, cap, red, { sh: 5, hi: 2 });
  // Cloth, gathered toward the crown, with a ragged hem.
  for (let k = -5; k <= 5; k++) for (let j = 0; j < 19; j++) {
    const v = j / 19;
    const i = Math.round(x + k * 3.6 * Math.sin(v * 1.5 + 0.15));
    if (cap.has(i, y - 37 + j) && cap.has(i, y - 38 + j)) fg.set(i, y - 37 + j, k % 2 ? red[1] : red[3], 0.55);
  }
  for (let i = -17; i <= 17; i += 3) fg.rect(x + i, y - 16 + (speck(i, 1, 4) > 0.5 ? 1 : 0), 2, 1, red[1]);
  for (const [a, b, s] of [[-11, -22, 2], [-3, -27, 2], [5, -31, 1], [12, -23, 2], [3, -20, 1], [-7, -32, 1], [15, -19, 1], [-15, -18, 1], [8, -25, 1]]) paint(fg, ell(x + a, y + b, s, s > 1 ? 1 : 1), ramp('#f4ede2'), { sh: 1, hi: 0, line: false });
  c.touch.push({ id: 'mushroom', kind: 'flip', x: x - 20, y: y - 38, w: 40, h: 40 });
  const home = c.is('mushroom', dark);
  if (home) c.lights.push({ x, y: y + 4, rx: 60, ry: 26, col: [255, 186, 110], a: dark ? 0.8 : 0.2 });
  c.live.push((p, m) => {
    if (!home) return;
    p.rect(x - 2, y - 5, 5, 6, [255, 214, 140]);
    p.rect(x - 1, y - 6, 3, 1, [255, 214, 140]);
    for (const e of [-12, 11]) p.rect(x + e, y - 6, 2, 3, [255, 214, 140]);
    // Fairy lights round the hem.
    for (let i = 0; i < 12; i++) p.set(x - 17 + i * 3, y - 15 + (i % 2), i % 2 === mod(Math.floor(m.t), 2) ? [255, 240, 200] : tint(hex('#d88a6a')));
    glowAt(p, x, y - 8, 26, 18, [255, 180, 110], (dark ? 0.35 : 0.12) + 0.12 * m.pulse);
  });
}

/** Fire on two chains, swung round in time. */
function spinner(p: Px, x: number, y: number, m: Music) {
  const turn = m.roll * Math.PI;
  for (const e of [-1, 1]) {
    p.line(x + e * 4, y, x + e * 11, y - 5, [208, 138, 104]);
    for (let k = 14; k >= 0; k--) {
      const a = turn * e - k * 0.13 * e + (e > 0 ? 0 : 1.2);
      const px = x + e * 13 + Math.cos(a) * 12;
      const py = y - 5 + Math.sin(a) * 12;
      if (k === 0) {
        p.line(x + e * 11, y - 5, px, py, [120, 90, 80], 0.6);
        p.rect(px - 1, py - 1, 3, 3, [255, 246, 200]);
        glowAt(p, px, py, 15, 14, [255, 160, 70], 0.8);
      } else p.rect(px, py, k < 6 ? 2 : 1, k < 6 ? 2 : 1, k < 5 ? [255, 214, 110] : [240, 110, 40], 1 - k / 15);
    }
  }
}

/** A field of little painted pyramids, row on row. A wave of light crosses it with the beat. */
function pyramids(c: Ctx, dark: boolean, thrown: Thrown) {
  const { fg } = c;
  const all: { x: number; y: number; s: number; k: number; r: number }[] = [];
  for (let r = 0; r < 5; r++) for (let k = 0; k < 9 - (r >> 1); k++) {
    const s = 3 + r * 0.55;
    all.push({ x: Math.round(143 + k * (7.6 + r * 0.75) - r * 3.4), y: 215 + r * 4, s, k, r });
  }
  for (const { x, y, s } of all) thrown(inside(poly([[x - s, y], [x, y - s * 1.3], [x + s, y]])), x, y, 0.24);
  const faces = [['#d8443a', '#8e2c3c'], ['#ef9a34', '#b8562e'], ['#d8443a', '#5a3f94'], ['#ef9a34', '#6a4a9c']].map((f) => f.map(hex));
  const face = (p: Px, a: (typeof all)[number], lit: number, light: (v: RGB) => RGB) => {
    const [f1, f2] = faces[mod(a.k * 3 + a.r * 5, 4)];
    const top = Math.round(a.s * 1.3);
    for (let j = 0; j <= top; j++) {
      const half = (a.s * j) / top;
      for (let i = -Math.round(half); i <= Math.round(half); i++) p.set(a.x + i, a.y - top + j, light(mix(i <= half * 0.3 - 0.4 ? f1 : f2, [255, 236, 190], lit)));
    }
  };
  for (const a of all) face(fg, a, 0, (v) => v);
  c.touch.push({ id: 'pyramids', kind: 'poke', x: 134, y: 211, w: 76, h: 24 });
  c.live.push((p, m) => {
    const s = m.since('pyramids');
    for (const a of all) {
      const wave = s < 2 ? Math.max(0, 1 - Math.abs(a.k + a.r - s * 8) / 1.5) : m.on && mod(a.k + a.r - Math.floor(m.t * 2), 6) === 0 ? 0.5 * (0.4 + 0.6 * m.energy) : 0;
      if (wave <= 0.05 && !dark) continue;
      const v = Math.max(wave, dark ? 0.12 : 0);
      face(p, a, v * 0.6, (q) => q.map((x, i) => x * Math.min(1, (c.ambient[i] / 255) + v)) as unknown as RGB);
      if (dark && wave > 0.2) glowAt(p, a.x, a.y - 2, 9, 7, [255, 190, 120], 0.6 * wave);
    }
  });
}

/** A worn carpet put down on the dust to play on, with a few things left at its corners. */
function rug(c: Ctx) {
  const { fg, pal } = c;
  const deep = mix(pal.primary, hex('#5a2432'), 0.55);
  const field = mix(pal.primary, hex('#8a3038'), 0.4);
  const cream = hex('#e2cfa8');
  for (let y = 266; y < 293; y++) {
    const v = (y - 266) / 26;
    const half = 50 + v * 13;
    for (let x = Math.ceil(240 - half - 3); x <= 240 + half + 3; x++) {
      const u = (x - 240) / half;
      const a = Math.abs(u);
      const b = Math.abs(v - 0.5) * 2;
      if (a > 1) {
        // Fringe.
        if (y % 2) fg.set(x, y, cream, 0.85);
        continue;
      }
      const cell = mod(Math.floor(u * 22), 3) + mod(Math.floor(v * 9), 2);
      const star = Math.abs(a * 1.9 - 0) + b * 0.85;
      let col = a > 0.95 || b > 0.93 ? deep : a > 0.86 || b > 0.76 ? (mod(Math.floor(u * 30) + Math.floor(v * 12), 2) ? pal.accent : cream) : a > 0.82 || b > 0.68 ? deep : star < 0.32 ? cream : star < 0.5 ? pal.accent : star < 0.62 ? deep : cell === 0 ? pal.secondary : field;
      // Worn, and dusty along one side.
      const wear = rough(x / 7, y / 4, c.seed + 51, 3);
      col = mix(col, hex('#b0917a'), wear > 0.56 ? 0.45 : 0.14);
      fg.set(x, y, (x + y) % 2 ? col : mix(col, INK, 0.12));
    }
  }
  for (let x = 180; x < 302; x++) if (speck(x, 1, 9) < 0.8) fg.set(x, 293, INK, 0.4);
  // Goggles, an enamel mug and a flask.
  paint(fg, ell(196, 271, 2), ramp('#d9853a'), { sh: 0, hi: 1 });
  paint(fg, ell(201, 271, 2), ramp('#d9853a'), { sh: 0, hi: 1 });
  fg.line(203, 271, 206, 273, INK);
  paint(fg, box(280, 266, 5, 5), ramp('#e8e4dc'), { sh: 1, hi: 0 });
  fg.rect(280, 266, 5, 1, hex('#3f6fae'));
  paint(fg, box(274, 262, 4, 8), ramp('#5f8f86'), { sh: 1, hi: 1 });
  fg.rect(275, 260, 2, 2, hex('#c9ced8'));
}

/** A bicycle left lying where its rider got off. */
function bicycle(c: Ctx, x: number, y: number, thrown: Thrown) {
  const { fg, pal } = c;
  const wheel = (cx: number, cy: number) => {
    for (let a = 0; a < 44; a++) {
      const [i, j] = [Math.cos(a * 0.143), Math.sin(a * 0.143)];
      fg.set(cx + i * 9, cy + j * 4 + 1, hex('#3a2c30'), 0.5);
      if (a % 4 === 0) fg.line(cx, cy, cx + i * 8, cy + j * 3.4, hex('#a9a4b0'), 0.55);
      fg.set(cx + i * 9, cy + j * 4, INK);
      fg.set(cx + i * 8, cy + j * 3.4, hex('#d8d4dc'), 0.6);
    }
    fg.rect(cx, cy, 2, 1, hex('#e8e2ea'));
  };
  thrown(inside(box(x - 18, y - 3, 38, 4)), x, y, 0.15);
  wheel(x - 13, y);
  wheel(x + 14, y - 1);
  const f = ramp(pal.secondary);
  for (const [a, b, d, e] of [[-13, 0, -4, -6], [-4, -6, 9, -7], [9, -7, 1, 1], [1, 1, -13, 0], [1, 1, -5, -8], [9, -8, 14, -1]]) {
    fg.line(x + a, y + b + 1, x + d, y + e + 1, f[0]);
    fg.line(x + a, y + b, x + d, y + e, f[3]);
  }
  fg.rect(x - 8, y - 9, 6, 2, INK);
  fg.line(x + 9, y - 8, x + 11, y - 12, INK);
  fg.line(x + 11, y - 12, x + 7, y - 13, INK);
  paint(fg, box(x + 11, y - 12, 8, 5), ramp('#b98a56'), { sh: 1, hi: 1 });
  for (let i = 0; i < 3; i++) fg.rect(x + 12 + i * 2, y - 14 - (i & 1), 2, 2, [pal.accent, hex('#f0c653'), hex('#f2a7c3')][i]);
}

/** Dust wound up into a column, wandering about the far side of the plain. */
function dustDevil(c: Ctx, dust: RGB) {
  const { L, R } = c;
  c.live.push((p, m) => {
    const x = L + mod(m.clock * 5 + 330, R - L + 80) - 40 + 6 * Math.sin(m.clock * 0.4);
    const tall = 34 + 8 * Math.sin(m.clock * 0.3);
    for (let j = 0; j < tall; j++) {
      const v = j / tall;
      const half = 1.5 + v * v * 7;
      const cx = x + 3 * Math.sin(v * 5 - m.clock * 2) * v;
      for (let i = -Math.ceil(half); i <= half; i++) {
        const turn = Math.sin(i * 1.1 + j * 0.7 - m.clock * 9);
        if ((1 - v * 0.75) * (0.55 + 0.45 * turn) > bayer(Math.round(cx) + i, j)) p.set(cx + i, 188 - j, dust, 0.42);
      }
    }
  });
}

interface Onlooker {
  coat: RGB;
  legs: RGB;
  hair: RGB;
  hat?: RGB;
  fur?: boolean;
  tutu?: RGB;
}
/** Someone with their back to us, `s` px tall, shifting from foot to foot. */
function onlooker(p: Px, x: number, y: number, s: number, l: Onlooker, sway: number, rim: RGB) {
  shadow(p, x, y, 6, 0.26);
  const head = y - s + 4;
  for (const e of [-1, 1]) p.rect(x + e * 2 - 1, y - 8, 2, 8, l.legs);
  for (const e of [-1, 1]) p.rect(x + e * 2 - 1, y - 1, 3, 2, INK);
  const coat = ramp(l.coat);
  paint(p, blob([[x - 3 + sway, y - s + 9], [x + 3 + sway, y - s + 9], [x + 5, y - 13], [x + 5, y - 7], [x - 5, y - 7], [x - 5, y - 13]]), coat, { sh: 2, hi: 1 });
  if (l.fur) for (let i = 0; i < 16; i++) p.set(x - 4 + ((i * 5) % 9), y - s + 10 + ((i * 7) % 11), i % 2 ? coat[4] : coat[1]);
  else p.line(x + sway, y - s + 10, x, y - 8, coat[1]);
  if (l.tutu) for (let j = 0; j < 6; j++) for (let i = -4 - j * 0.7; i <= 4 + j * 0.7; i++) if (speck(Math.round(i), j, 3) > 0.12) p.set(x + i, y - 14 + j, mix(l.tutu, [255, 255, 255], j > 3 ? 0.3 : 0));
  paint(p, ell(x + sway, head, 4), ramp(l.hair), { sh: 1, hi: 1 });
  p.rect(x - 3 + sway, head + 2, 7, 3, ramp(l.hair)[2]);
  if (l.hat) {
    p.rect(x - 6 + sway, head - 2, 13, 1, l.hat);
    p.rect(x - 3 + sway, head - 6, 7, 4, l.hat);
    p.rect(x - 3 + sway, head - 3, 7, 1, INK);
  }
  p.rect(x + 4 + sway, head - 1, 1, 3, rim, 0.7);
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

/** People crossing the plain: far off, so behind the thorns and the lattice. */
function passersBy(c: Ctx, tint: (v: RGB) => RGB, dust: RGB, dark: boolean) {
  const { L, R, pal } = c;
  c.live.push((p, m) => {
    // A couple out walking, one in black, one in a long white skirt.
    const x = Math.round(L + mod(m.clock * 2.4 + 170, R - L + 40) - 20);
    const step = Math.floor(m.clock * 3) % 2;
    walker(p, x, 204, 16, tint(hex('#2c2632')), tint(hex('#8a5a40')), step, null);
    walker(p, x + 6, 204, 15, tint(hex('#d8d4dc')), tint(hex('#d9a07a')), 1 - step, tint([250, 246, 240]));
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
  c.touch.push({ id: 'rider', kind: 'poke', x: 412, y: 202, w: 68, h: 20 });
  fishCar(c, tint, dark);
}

/** A lorry dressed as an anglerfish, a deck and flags on its back; all neon after dark. */
function fishCar(c: Ctx, tint: (v: RGB) => RGB, dark: boolean) {
  const { L, R } = c;
  c.touch.push({ id: 'fish', kind: 'poke', x: L, y: HORIZON - 12, w: R - L, h: 14 });
  c.live.push((p, m) => {
    const s = passing(m, 'fish', 71, 30, 50);
    if (s >= 30) return;
    const x = Math.round(L - 40 + (s / 30) * (R - L + 80));
    const y = 201 + (m.on && mod(m.t, 1) < 0.25 ? -1 : 0);
    const body = ramp(tint(hex('#2f7f8a')));
    shadow(p, x, 202, 22, 0.28);
    paint(p, poly([[x - 17, y - 9], [x - 27, y - 18], [x - 24, y - 8], [x - 28, y - 1], [x - 17, y - 5]]), ramp(tint(hex('#6a4a9c'))), { sh: 1, hi: 1 });
    paint(p, blob([[x - 19, y - 7], [x - 10, y - 15], [x + 6, y - 16], [x + 18, y - 10], [x + 22, y - 5], [x + 14, y - 2], [x - 12, y - 2]]), body, { sh: 3, hi: 1 });
    // A gape full of teeth, and an eye.
    paint(p, poly([[x + 7, y - 6], [x + 22, y - 9], [x + 20, y - 2], [x + 10, y - 2]]), ramp(tint(hex('#7a2440'))), { sh: 0, hi: 0 });
    for (let i = 0; i < 6; i++) p.set(x + 9 + i * 2, y - 6 + (i % 2) - (i >> 2), tint([246, 242, 230]));
    paint(p, ell(x + 7, y - 11, 2), ramp(tint(hex('#e8503a'))), { sh: 0, hi: 1 });
    // Its lure.
    for (let a = 0; a < 12; a++) p.set(x + 8 + a, y - 16 - Math.sin(a * 0.26) * 6, tint(hex('#4a4a5c')));
    p.rect(x + 19, y - 17, 2, 2, dark ? [255, 244, 180] : tint(hex('#f0d35c')));
    // The deck.
    p.rect(x - 14, y - 20, 18, 3, tint(hex('#4a3a5c')));
    for (let i = 0; i < 4; i++) {
      p.rect(x - 13 + i * 5, y - 25 - ((i + Math.floor(m.t)) % 2), 2, 5, tint([hex('#c8604a'), hex('#e0b04a'), hex('#5a7fb0'), hex('#8a5a9c')][i]));
      p.rect(x - 13 + i * 5, y - 27 - ((i + Math.floor(m.t)) % 2), 2, 2, tint(hex(['#8d5636', '#eec1a0', '#5e3a26', '#d9a07a'][i])));
    }
    for (const e of [-15, 4]) p.rect(x + e, y - 34, 1, 15, tint(hex('#4a4a5c')));
    p.rect(x - 16, y - 31, 22, 1, tint(hex('#6a5a7c')));
    for (const e of [-15, 4]) for (let i = 0; i < 6; i++) p.rect(x + e - i, y - 34 + Math.round(Math.sin(i - m.clock * 6)), 1, 3, tint(hex('#e0813a')));
    for (const e of [-11, 1, 13]) {
      paint(p, ell(x + e, y - 1, 2), ramp(tint(hex('#2c2630'))), { sh: 0, hi: 0 });
    }
    if (dark) {
      const pink: RGB = [255, 70, 190];
      const blue: RGB = [80, 210, 255];
      p.line(x + 7, y - 6, x + 22, y - 9, pink);
      p.line(x + 10, y - 2, x + 21, y - 2, pink);
      for (let i = 0; i < 12; i++) if (mod(i + Math.floor(m.t * 2), 3)) p.set(x - 18 + i * 2.4, y - 9 - Math.sin((i / 11) * Math.PI) * 7, blue);
      p.rect(x - 15, y - 17, 20, 1, blue);
      glowAt(p, x + 15, y - 5, 24, 16, pink, 0.6 + 0.3 * m.pulse);
      glowAt(p, x - 6, y - 14, 30, 18, blue, 0.35);
      glowAt(p, x + 20, y - 16, 8, 8, [255, 240, 170], 0.8);
    }
  });
}

/** The camp, a long way off: pale specks by day, a thread of coloured lights by night. */
function farCamp(c: Ctx, dark: boolean) {
  const { fg, L, R, pal } = c;
  const q = rng(c.seed + 21);
  const specks = Array.from({ length: Math.round((R - L) / 11) }, () => [Math.round(L + q() * (R - L)), HORIZON + 1 + Math.floor(q() * 3), Math.floor(q() * 12)] as const).filter(([x]) => Math.sin(x * 0.019 + 1) > -0.25);
  const cloth = [hex('#e9e4de'), hex('#cfc9c8'), hex('#8d8790'), hex('#b8a58e')];
  for (const [x, y, k] of specks) {
    const col = cloth[k % 4];
    if (k % 3 === 0) {
      // A tent.
      for (let j = 0; j < 4; j++) for (let i = -j; i <= j; i++) fg.set(x + i, y - 3 + j, i > 0 ? mix(col, INK, 0.3) : col);
      fg.set(x, y - 4, INK, 0.6);
    } else if (k % 3 === 1) {
      // A van or a car, with its windows.
      const w = 4 + (k % 4);
      fg.rect(x, y - 3, w, 3, col);
      fg.rect(x, y - 3, w, 1, mix(col, [255, 255, 255], 0.5));
      for (let i = 1; i < w - 1; i += 2) fg.set(x + i, y - 2, hex('#4a5666'));
      fg.rect(x + 1, y, 1, 1, INK);
      fg.rect(x + w - 2, y, 1, 1, INK);
    } else {
      // A shade cloth on poles, a flag beside it.
      fg.rect(x - 3, y - 4, 7, 1, col);
      fg.rect(x - 3, y - 3, 1, 3, INK, 0.7);
      fg.rect(x + 3, y - 3, 1, 3, INK, 0.7);
      fg.rect(x + 5, y - 9, 1, 9, INK, 0.6);
      fg.rect(x + 6, y - 9, 2, 2, [pal.accent, pal.primary, pal.secondary][k % 3]);
    }
  }
  // Stretch tents among it, pulled up into peaks.
  const tents: [number, number, string][] = [[334, 30, '#c42a3a'], [424, 24, '#b98a5a'], [150, 26, '#c42a3a'], [-60, 34, '#c42a3a'], [560, 34, '#c42a3a'], [640, 26, '#b98a5a']];
  for (const [x, w, col] of tents) {
    const t = ramp(col);
    for (let i = 0; i < w; i++) {
      const peak = Math.abs(((i / w) * 3) % 1 - 0.5) * 2;
      const up = 3 + (1 - peak) ** 1.6 * 5 * Math.sin(((i + 1) / (w + 1)) * Math.PI) + 1;
      for (let j = 0; j < up; j++) fg.set(x + i, HORIZON + 3 - j, j < 2 && i % 6 > 1 ? mix(t[0], INK, 0.4) : j > up - 1.5 ? t[3] : peak > 0.6 ? t[1] : t[2]);
    }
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
    // Lasers fan up from the biggest camp, opening and closing with the song.
    const open = 0.75 + 0.35 * Math.sin((Math.PI * m.roll) / 8);
    for (let i = 0; i < 11; i++) {
      const a = ((i - 5) / 5) * open;
      const len = 210 - Math.abs(i - 5) * 6;
      const bright = 0.16 + 0.3 * m.energy + (m.on && mod(i + Math.floor(m.t), 4) === 0 ? 0.4 * m.pulse : 0);
      for (let d = 0; d < len; d++) screen(p, 128 + Math.sin(a) * d, HORIZON - 3 - Math.cos(a) * d, [120, 190, 255], bright * (1 - d / len));
    }
  });
}

/** Great curved thorns, shingled in burnt planks and tipped with steel, leaning together. */
function thorns(c: Ctx, side: -1 | 1, dark: boolean, tint: (v: RGB) => RGB, thrown: Thrown) {
  const { fg, pal } = c;
  const all: [number, number, number, number][] = [[58, 224, 84, 6], [118, 226, 74, 6], [20, 230, 122, 9], [84, 231, 126, 9], [38, 237, 146, 11], [102, 238, 112, 9]];
  const ROW = 9;
  const solid: Pt[] = [];
  const wood = ramp('#4d454f');
  const steel = ramp('#b4b8c6');
  const at = (x: number, tall: number, u: number) => x + tall * (0.06 * u + 0.3 * u * u);
  for (const [x, y, tall] of all) thrown(Array.from({ length: tall * 9 }, (_, i): Pt => {
    const j = Math.floor(i / 9);
    const u = j / tall;
    return [at(x, tall, u) + ((i % 9) - 4) * 2 * (1 - u), y - j];
  }), x, y, 0.3);
  for (const [n, [x, y, tall, w]] of all.entries()) {
    shadow(fg, x + 4, y, w + 7, 0.34);
    for (let j = 0; j < tall; j++) {
      const u = j / tall;
      const cx = at(x, tall, u);
      const tip = u > 0.9;
      for (let i = -Math.ceil(w * 1.2); i <= w * 1.2; i++) {
        // Planks two or three px wide, each cut to its own length, so the courses hang ragged.
        const board = Math.floor((i + 40) / 2.6);
        const own = speck(board, n * 50 + Math.floor((j + 2) / ROW), 3);
        const row = Math.floor((j + own * 2.4) / ROW);
        const f = mod(j + own * 2.4, ROW) / ROW;
        const half = w * (1 - u) ** 0.85 * (tip ? 1 : 1.16 - 0.2 * f) + 0.4;
        if (Math.abs(i) > half) continue;
        const e = (i / Math.max(1, half)) * side;
        const gap = Math.floor((i + 40 - 1) / 2.6) !== board;
        // Near the top the planks part, and the sky shows between.
        if (!tip && u > 0.6 && gap && f > 0.3 && Math.abs(e) < 0.8) continue;
        const px = Math.round(cx + i);
        if (px < c.L || px >= c.R) continue;
        solid.push([px, y - j]);
        if (tip) {
          fg.set(px, y - j, u < 0.915 ? steel[0] : e > 0.3 ? steel[4] : e < -0.4 ? steel[1] : steel[3]);
          continue;
        }
        let v = 0.46 + e * 0.32 + (own - 0.5) * 0.34;
        if (f < 0.12) v = 0.02;
        else if (f > 0.86) v -= 0.22;
        else if (f < 0.26) v += 0.16;
        if (gap) v -= 0.26;
        // Charred here, silvered there; a nail at the head of each board.
        v += (noise(px / 3, (y - j) / 9, 12 + n) - 0.5) * 0.26;
        const nail = !gap && f > 0.6 && f < 0.72 && speck(board, row, 4) > 0.45;
        fg.set(px, y - j, nail ? steel[2] : tone([wood[0], wood[1], mix(wood[1], wood[2], 0.5), wood[2], wood[3], wood[4]], v, px, y - j));
      }
    }
    // Stones packed round the foot.
    for (let i = -w - 3; i <= w + 3; i += 3) {
      const s = speck(i, n, 6);
      paint(fg, ell(Math.round(x + i), Math.round(y + 1 + s * 2), 2, 1), ramp(s > 0.5 ? '#8d7f7a' : '#a08c7c'), { sh: 0, hi: 1 });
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
function arch(c: Ctx, tint: (v: RGB) => RGB, thrown: Thrown) {
  const { fg } = c;
  const [cx, y, RX, RY] = [241, 196, 15, 12];
  thrown(Array.from({ length: 240 }, (_, i): Pt => [cx - Math.cos((i / 239) * Math.PI) * RX, y - Math.sin((i / 239) * Math.PI) * RY]), cx, y, 0.3);
  for (let k = 0; k < 84; k++) {
    const a = Math.PI + (k / 83) * Math.PI;
    // The sticks poke out past the bow, some further than others.
    const out = speck(k, 2, 8) * 0.13;
    fg.set(cx + Math.cos(a) * RX * (1 + out), y + Math.sin(a) * RY * (1 + out), RAINBOW[0]);
    for (let r = 0; r < 7; r++) {
      const s = 1 - r * 0.05;
      fg.set(cx + Math.cos(a) * RX * s, y + Math.sin(a) * RY * s, k % 3 ? RAINBOW[Math.min(5, r)] : ramp(RAINBOW[Math.min(5, r)])[1]);
    }
  }
  c.touch.push({ id: 'swing', kind: 'poke', x: cx - 17, y: y - 15, w: 34, h: 17 });
  c.live.push((p, m) => {
    const s = m.since('swing');
    const a = (m.on ? 0.1 + 0.14 * m.energy : 0.06) * Math.cos((Math.PI * m.roll) / 2) + (s < 5 ? 0.7 * Math.sin(s * 3) * (1 - s / 5) : 0);
    const x = Math.round(cx + Math.sin(a) * 5);
    const yy = Math.round(y - 8 + Math.cos(a) * 5);
    for (const u of [-2, 2]) p.line(cx + u, y - 8, x + u, yy, tint(hex('#d8ccb8')));
    p.rect(x - 2, yy, 5, 1, tint(hex('#efe6d4')));
  });
}

/**
 * The great red lattice: an arch on two swelling legs, crowned with towers
 * that aren't all finished, and one more standing by itself beside it, every
 * panel cut through with stars. Touch it to light it; by night it's burning.
 */
function lattice(c: Ctx, tint: (v: RGB) => RGB, dark: boolean, thrown: Thrown) {
  const { fg } = c;
  const [x, y] = [302, 208];
  const arch = blob([[x - 8, y + 2], [x - 8, y - 14], [x - 5, y - 25], [x, y - 30], [x + 5, y - 25], [x + 8, y - 14], [x + 8, y + 2]]);
  const legs = blob([[x - 21, y], [x - 18, y - 14], [x - 13, y - 34], [x - 14, y - 48], [x - 19, y - 60], [x + 19, y - 60], [x + 14, y - 48], [x + 13, y - 34], [x + 18, y - 14], [x + 21, y]]).and((i, j) => !arch.has(i, j) && j <= y);
  const clad = [
    legs,
    // The crown: tall ones at the corners, a flared neck in the middle.
    poly([[x - 19, y - 58], [x - 18, y - 84], [x - 11, y - 84], [x - 10, y - 58]]),
    poly([[x + 10, y - 58], [x + 11, y - 92], [x + 19, y - 92], [x + 19, y - 58]]),
    poly([[x - 5, y - 58], [x - 4, y - 66], [x - 7, y - 73], [x + 6, y - 73], [x + 4, y - 66], [x + 5, y - 58]]),
    // The one that stands apart.
    box(x - 43, y - 52, 13, 53),
    box(x - 40, y - 82, 8, 30),
  ].reduce((a, b) => a.or(b));
  // Bare timber still to be covered.
  const timber: [number, number, number, number][] = [[x - 18, y - 97, 7, 13], [x + 3, y - 80, 6, 20], [x - 40, y - 90, 8, 8]];
  const everything = function* () {
    yield* inside(clad);
    for (const [a, b, w, h] of timber) yield* inside(box(a, b, w, h));
  };
  thrown(everything(), x, y, 0.34);
  shadow(fg, x, y, 26, 0.3);
  shadow(fg, x - 37, y, 11, 0.3);
  // Decking, offcuts, and the panels that power its lamps.
  const pine = [hex('#d8b47c'), hex('#b8925c'), hex('#8a6844')];
  fg.rect(x - 25, y + 1, 51, 2, pine[1]);
  fg.rect(x - 25, y + 1, 51, 1, pine[0]);
  for (let i = 0; i < 9; i++) fg.line(x - 27 + i * 3, y + 4 + (i % 3), x - 20 + i * 3, y + 2 + (i % 2), pine[i % 3]);
  for (let j = 0; j < 6; j++) for (let i = 0; i < 19; i++) fg.set(x + 6 + i + (5 - j) * 0.6, y + 1 + j, j % 3 === 2 || i % 5 === 4 ? hex('#8fa6c4') : j < 2 ? hex('#33507f') : hex('#22365e'));
  for (const [a, b, d, e] of [[x + 19, y - 60, x + 44, y + 4], [x - 43, y - 50, x - 60, y + 3]]) fg.line(a, b, d, e, hex('#c9b9a8'), 0.4);
  c.touch.push({ id: 'lattice', kind: 'flip', x: x - 44, y: y - 98, w: 66, h: 100 });
  const burning = c.is('lattice', c.time === 'night');
  if (burning) c.lights.push({ x: x - 8, y: y + 8, rx: 250, ry: 90, col: [255, 142, 62], a: dark ? 1.45 : 0.5 });
  c.live.push((p, m) => {
    if (burning) blaze(p, x - 8, y, m, 0);
    const red = ramp(burning ? hex('#a02a20') : tint(hex(c.time === 'dusk' ? '#a8242e' : '#d02c34')));
    const wood = ramp(burning ? hex('#6a3420') : tint(hex('#cfa468')));
    for (const [a, b, w, h] of timber) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const post = i === 0 || i === w - 1;
      if (post || j % 5 === 0 || mod(i + (Math.floor(j / 5) % 2 ? j : -j), 5) === 0) p.set(a + i, b + j, post ? wood[2] : wood[3]);
    }
    const side = c.figure.rim.side;
    for (let j = clad.y; j < clad.y + clad.h; j++) for (let i = clad.x; i < clad.x + clad.w; i++) {
      if (!clad.has(i, j)) continue;
      const edge = !clad.has(i - 1, j) || !clad.has(i + 1, j) || !clad.has(i, j - 1);
      // Panels five px square: four petals cut from each, a rail between every other.
      const a = mod(i - x, 5) - 2;
      const b = mod(j - y, 5) - 2;
      const petal = Math.abs(a) === 1 && Math.abs(b) === 1;
      const row = Math.floor((y - j) / 5);
      if (petal && !edge) {
        if (burning) p.set(i, j, [255, 206, 104]);
        else if (dark) p.set(i, j, mix(red[1], [255, 90, 60], 0.35 + 0.5 * m.pulse));
        // (By day whatever's behind shows through; in the thick of it, its own far side.)
        else if (bayer(i, j) < 0.6) p.set(i, j, red[0]);
        continue;
      }
      let v = 0.5 + (speck(Math.floor((i - x) / 5), row, 9) - 0.5) * 0.3 + (a === 2 || b === 2 ? -0.16 : 0);
      if (!clad.has(i + side * 3, j)) v += 0.26;
      if (!clad.has(i - side * 3, j)) v -= 0.24;
      if (arch.has(i, j + 4) || arch.has(i + 2, j) || arch.has(i - 2, j)) v -= 0.2;
      if (row === 12 && b === 2) v = 0.95;
      p.set(i, j, edge ? red[v > 0.6 ? 2 : 0] : tone(red, v, i, j));
    }
    // Rails where one stage meets the next.
    for (const [a, b, w] of [[x - 20, y - 60, 41], [x - 44, y - 53, 15]]) p.rect(a, b, w, 1, wood[3]);
    if (burning) blaze(p, x - 8, y, m, 1);
    else glowAt(p, x, y - 40, 24, 34, [255, 50, 44], (dark ? 0.3 : 0.05) + 0.16 * m.pulse);
  });
}

/** Fire going up through and round it: `front` 0 is the great body of it behind, 1 the licks in front. */
function blaze(p: Px, x: number, y: number, m: Music, front: 0 | 1) {
  const heat = 0.7 + 0.24 * m.energy + 0.16 * m.pulse * m.bass;
  const tall = (front ? 46 : 142) * heat;
  const cols: RGB[] = [[150, 36, 26], [214, 70, 30], [250, 128, 38], [255, 186, 66], [255, 232, 140], [255, 250, 214]];
  for (let i = -50; i <= 54; i++) {
    for (let j = 0; j < tall; j++) {
      const v = j / tall;
      // Leaning with the wind as it climbs.
      const at = (i - v * 16) / 42;
      const shape = 1.12 - at * at * (0.8 + v * 1.2) - v * 1.2;
      if (shape < -0.1) continue;
      const n = rough(i / 8 - v * 1.5, (j + m.clock * 58) / 15 + front * 40, 5, 3);
      const f = shape * 0.75 + (n - 0.5) * 2 - (front ? 0.5 : 0.06);
      if (f < 0.04) continue;
      p.set(x + i, y - j, tone(cols, Math.min(0.99, f * 1.25 + 0.05), x + i, y - j), f < 0.16 ? 0.7 : 1);
    }
  }
  if (!front) return;
  for (let k = 0; k < 54; k++) {
    const a = mod(m.clock * (0.15 + (k % 4) * 0.03) + k * 0.37, 1);
    p.set(x - 26 + ((k * 13) % 52) + Math.sin(a * 6 + k) * 9 + a * 44, y - 64 - a * 146, k % 3 ? [255, 176, 80] : [255, 236, 160], 1 - a);
  }
  glowAt(p, x, y - 40, 150, 104, [255, 126, 46], 0.3 + 0.16 * m.pulse * m.bass + 0.1 * m.energy);
}

/** A wheel of painted slats, every colour round, turning slowly. Touch it for a whole turn. */
function wheel(c: Ctx, tint: (v: RGB) => RGB, dark: boolean, thrown: Thrown) {
  const [cx, cy, R1, R0] = [176, 185, 25, 11];
  const SLATS = 36;
  const hues = Array.from({ length: SLATS / 2 }, (_, k) => {
    const a = (k / (SLATS / 2)) * RAINBOW.length;
    return mix(RAINBOW[Math.floor(a)], RAINBOW[(Math.floor(a) + 1) % RAINBOW.length], a % 1);
  });
  const disc = ell(cx, cy, R1);
  thrown((function* () {
    for (const [i, j] of inside(disc)) if (Math.hypot(i - cx, j - cy) > R0) yield [i, j] as Pt;
  })(), cx, 212, 0.3);
  shadow(c.fg, cx, 212, 22, 0.24);
  // An A-frame either side, braced, held down with sandbags.
  const steel = ramp('#5a5060');
  for (const s of [-1, 1]) {
    paint(c.fg, limb([[cx + s * 8, cy + 4], [cx + s * 19, 212]], [1.3, 1.3]), steel, { sh: 0 });
    c.fg.line(cx + s * 26, 212, cx + s * 16, 203, steel[1]);
    for (const u of [0, 5]) paint(c.fg, ell(cx + s * (19 + u), 212, 3, 1), ramp('#b09a78'), { sh: 0, hi: 1 });
  }
  c.fg.rect(cx - 17, 208, 35, 1, steel[3]);
  c.touch.push({ id: 'wheel', kind: 'poke', x: cx - 26, y: cy - 26, w: 52, h: 54 });
  c.live.push((p, m) => {
    const s = m.since('wheel');
    const turn = m.roll * 0.06 + (s < 6 ? Math.PI * 2 * (1 - (1 - s / 6) ** 2) : 0);
    for (let j = -R1; j <= R1; j++) for (let i = -R1; i <= R1; i++) {
      const d = Math.hypot(i, j);
      if (d > R1 + 0.3 || d < R0) continue;
      const along = mod((Math.atan2(j, i) - turn) / (Math.PI * 2), 1) * SLATS;
      const n = Math.floor(along) % SLATS;
      let col = tint(n % 2 ? [244, 240, 234] : hues[n >> 1]);
      // After dark it's lit, a few slats at a time.
      if (dark) col = mix(col, n % 2 ? [255, 250, 236] : vivid(hues[n >> 1]), mod(n - Math.floor(m.t * 2), 7) < 2 ? 0.75 : 0.22);
      // Each slat has a thickness; hoops hold them at the rim, the middle and the hub.
      if (along % 1 > 0.74) col = mix(col, INK, 0.2);
      if (d > R1 - 0.7 || d < R0 + 0.8) col = mix(col, INK, 0.45);
      else if (Math.abs(d - (R0 + R1) / 2) < 0.6) col = mix(col, INK, 0.24);
      p.set(cx + i, cy + j, col);
    }
    // A pennant hung in the hole.
    const f = Math.round(Math.sin(m.clock * 2.2));
    p.rect(cx - 9, cy - 3, 19, 1, tint(hex('#d8d4dc')));
    for (let j = 0; j < 9; j++) p.rect(cx + 5 - (j >> 2) + (j > 4 ? f : 0), cy - 2 + j, 1 + (j >> 2), 1, tint(hex('#f4f0ea')));
    if (dark) glowAt(p, cx, cy, 40, 38, [255, 236, 214], 0.16 + 0.16 * m.pulse);
  });
}
