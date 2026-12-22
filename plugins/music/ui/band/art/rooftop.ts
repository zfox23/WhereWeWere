/** Band Class art — the city rooftop: ink-blue nights, neon and string lights; laundry and pigeons by day. */

import { Px, hex, mix, rng, type RGB } from '../pixel';
import { beam, bayer, ditherSky, vivid } from './canvas';
import { INK, blob, boards, box, bricks, ell, extra, flat, glowAt, limb, mod, paint, plant, poly, ramp, wire, type Ctx, type Music, type Pt, type Time } from './stage';
import { steam } from './scenery';

const LOOK: Record<Time, { sky: string[]; far: string; mid: string; near: string; win: RGB; lit: number; amb: RGB; fig: RGB; rim: RGB; rimA: number; side: -1 | 1 }> = {
  dawn: { sky: ['#3f3c78', '#7d5a9c', '#d47c98', '#f8b089', '#ffe3ad'], far: '#c98aa4', mid: '#8a6796', near: '#5a4a78', win: [255, 214, 150], lit: 0.12, amb: [206, 178, 196], fig: [240, 218, 222], rim: [255, 196, 130], rimA: 0.55, side: -1 },
  day: { sky: ['#2f78d0', '#5aa5e8', '#97cff2', '#d8f0f6'], far: '#a9cbe0', mid: '#7f9fc4', near: '#6a7ba6', win: [214, 240, 252], lit: 0, amb: [255, 250, 242], fig: [255, 252, 246], rim: [255, 250, 225], rimA: 0.35, side: 1 },
  dusk: { sky: ['#241f55', '#5b3585', '#b94a84', '#f27a5e', '#ffc76e'], far: '#b45a7c', mid: '#6e3f74', near: '#40305f', win: [255, 200, 110], lit: 0.42, amb: [176, 128, 152], fig: [226, 184, 190], rim: [255, 150, 84], rimA: 0.7, side: 1 },
  night: { sky: ['#060920', '#0d1238', '#1a2058', '#352f7c', '#5a3f92'], far: '#2b2b66', mid: '#1c1d4a', near: '#131435', win: [255, 208, 118], lit: 0.5, amb: [84, 86, 140], fig: [178, 172, 214], rim: [255, 120, 190], rimA: 0.65, side: 1 },
};

export function rooftop(c: Ctx) {
  const { bg, fg, L, R, T, time, pal } = c;
  const k = LOOK[time];
  const dark = time === 'night' || time === 'dusk';
  c.ambient = k.amb;
  c.figure = { ambient: k.fig, rim: { col: k.rim, a: k.rimA, side: k.side } };
  c.outdoors = true;
  c.floor = [[178, 262], [366, 264], [208, 292], [348, 294]];
  c.wall = [];

  // --- sky ---
  ditherSky(bg, L, T, R - L, 206 - T, k.sky.map(hex), 16);
  const r = rng(c.seed + 5);
  if (time !== 'day') {
    const n = time === 'night' ? 190 : 50;
    for (let i = 0; i < n; i++) {
      const x = L + r() * (R - L);
      const y = T + r() ** 1.4 * (150 - T);
      const a = (time === 'night' ? 1 : 0.55) * (1 - y / 170);
      bg.set(x, y, i % 9 ? [226, 226, 255] : [255, 226, 180], a);
      if (i % 23 === 0 && time === 'night') for (const [a1, b1] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) bg.set(x + a1, y + b1, [190, 190, 255], 0.4);
    }
  }
  const sun: Pt = time === 'dawn' ? [165, 104] : time === 'day' ? [352, 44] : [334, 112];
  if (time === 'night') {
    glowAt(bg, 330, 52, 62, 62, [120, 130, 220], 0.6);
    paint(bg, ell(330, 52, 15), ramp('#efe8d2'), { sh: 5, hi: 0, line: false });
    for (const [a, b, q] of [[-5, -3, 3], [4, 5, 2], [3, -7, 1], [-6, 6, 1]]) flat(bg, ell(330 + a, 52 + b, q), hex('#cfc5b4'));
  } else {
    glowAt(bg, sun[0], sun[1], time === 'day' ? 70 : 150, time === 'day' ? 70 : 100, time === 'day' ? [255, 244, 200] : k.rim, time === 'day' ? 0.8 : 0.95);
    flat(bg, ell(sun[0], sun[1], time === 'day' ? 11 : 19), time === 'dusk' ? hex('#fff0b8') : hex('#fffbe6'));
  }
  const at: Pt = time === 'night' ? [330, 52] : sun;
  c.touch.push({ id: 'sky', kind: 'sky', x: at[0] - 24, y: at[1] - 24, w: 48, h: 48 });
  // Clouds: heaped discs, lit from the sun's side.
  const cloud = (x: number, y: number, s: number, seed: number) => {
    const q = rng(seed);
    const parts = Array.from({ length: 6 }, (_, i) => ell(Math.round(x + (i - 2.5) * s * 0.75), Math.round(y - q() * s * 0.45 - (i > 0 && i < 5 ? s * 0.3 : 0)), s * (0.42 + q() * 0.4)));
    const all = parts.reduce((a, b) => a.or(b)).and((_, yy) => yy <= y + s * 0.18);
    const base = time === 'day' ? '#f4f8fb' : time === 'dawn' ? '#f0a7a6' : time === 'dusk' ? '#a8487e' : '#2c2c66';
    paint(bg, all, ramp(base), { sh: Math.round(s * 0.4), hi: 1, line: false, dx: 0.3 * -k.side, dy: time === 'dusk' || time === 'dawn' ? -0.8 : 0.9 });
  };
  cloud(70, 62, 17, 3);
  cloud(250, 38, 11, 8);
  cloud(436, 92, 14, 12);
  if (L < -40) cloud(L + 40, 88, 15, 21);
  if (R > 520) cloud(R - 50, 50, 15, 25);

  // --- the city, three deep ---
  const windows: { x: number; y: number; on: number }[] = [];
  const far = hex(k.far);
  for (let x = L - 4, i = 0; x < R; i++) {
    const q = rng(i * 31 + 9);
    const w = 10 + Math.floor(q() * 14);
    const h = 34 + Math.floor(q() * 46);
    bg.rect(x, 206 - h, w, h, far);
    if (q() > 0.6) bg.rect(x + w / 2, 206 - h - 9, 1, 9, far);
    for (let j = 206 - h + 3; j < 200; j += 4) for (let u = x + 2; u < x + w - 2; u += 3) if (q() < k.lit * 0.6) bg.set(u, j, k.win, 0.7);
    x += w;
  }
  const mid = hex(k.mid);
  const tower = (x: number, w: number, h: number, i: number) => {
    const q = rng(i * 77 + 3);
    const y = 206 - h;
    const m = ramp(mid);
    bg.rect(x, y, w, h, mid);
    // The sunlit side.
    const lx = k.side > 0 ? x + w - 4 : x;
    if (time !== 'night') bg.rect(lx, y, 4, h, mix(mid, k.rim, 0.45));
    else bg.rect(x + w - 3, y, 3, h, m[1]);
    bg.rect(x, y, w, 1, m[3]);
    if (i % 3 === 0) {
      bg.rect(x + 4, y - 6, w - 8, 6, mid);
      bg.rect(x + w / 2, y - 24, 1, 18, m[1]);
    } else if (i % 3 === 1) for (let s = 1; s < 5; s++) bg.rect(x + s * 3, y - s * 4, w - s * 6, 4, s % 2 ? mid : m[3]);
    for (let j = y + 5; j < 200; j += 6) {
      for (let u = x + 4; u < x + w - 5; u += 5) {
        const on = q() < k.lit;
        bg.rect(u, j, 3, 4, on ? mix(k.win, [255, 150, 90], q() * 0.35) : mix(mid, time === 'day' ? k.win : INK, time === 'day' ? 0.5 : 0.35));
        if (on) bg.rect(u, j + 3, 3, 1, mix(k.win, mid, 0.4));
        else windows.push({ x: u, y: j, on: q() });
      }
    }
  };
  let i = 0;
  for (let x = -6; x > L - 50; i++) tower((x -= 38 + ((i * 13) % 14)), 34 + ((i * 7) % 12), 80 + ((i * 41) % 60), i + 20);
  tower(-6, 30, 118, 1);
  tower(104, 40, 146, 4);
  tower(150, 30, 92, 5);
  tower(288, 34, 112, 7);
  tower(328, 40, 74, 8);
  tower(446, 40, 134, 3);
  i = 0;
  for (let x = 490; x < R; i++) {
    const w = 32 + ((i * 11) % 16);
    tower(x, w, 76 + ((i * 53) % 70), i + 40);
    x += w + 4;
  }

  // The neighbours' building, one street over.
  const nb = ramp(k.near);
  bg.rect(292, 146, 82, 60, nb[2]);
  bg.rect(k.side > 0 ? 368 : 292, 146, 6, 60, time === 'night' ? nb[1] : mix(nb[2], k.rim, 0.5));
  bg.rect(289, 142, 88, 5, nb[3]);
  bg.rect(289, 146, 88, 1, nb[0]);
  for (let u = 0; u < 5; u++) for (let j = 0; j < 3; j++) {
    const on = dark && (u * 3 + j * 5) % 7 < 4;
    bg.rect(298 + u * 15, 153 + j * 18, 9, 12, nb[0]);
    bg.rect(299 + u * 15, 154 + j * 18, 7, 10, on ? k.win : mix(nb[1], time === 'day' ? k.win : k.rim, time === 'day' ? 0.6 : 0.15));
    bg.rect(302 + u * 15, 154 + j * 18, 1, 10, nb[0]);
    if (on) bg.rect(299 + u * 15, 154 + j * 18, 3, 6, mix(k.win, hex('#c0506a'), 0.45));
  }

  // Cranes at work beyond, and a blimp with the student's colours.
  bg.line(262, 60, 262, 82, mix(mid, INK, 0.3));
  bg.line(238, 62, 282, 62, mix(mid, INK, 0.3));
  bg.line(262, 56, 240, 62, mix(mid, INK, 0.3));
  bg.line(262, 56, 280, 62, mix(mid, INK, 0.3));
  c.liveBg.push((p, m) => {
    const x = Math.round(L + mod(m.clock * 3.2 + 90, R - L + 90) - 45);
    const y = Math.round(84 + Math.sin(m.clock * 0.4) * 3);
    const hull = ramp(mix(pal.primary, k.sky.length ? hex(k.sky[1]) : mid, 0.3));
    paint(p, ell(Math.round(x), Math.round(y), 19, 7), hull, { sh: 3, hi: 1 });
    paint(p, poly([[x - 18, y], [x - 26, y - 7], [x - 25, y + 7]]), hull, { sh: 1 });
    p.rect(x - 5, y + 7, 10, 3, INK);
    p.rect(x - 9, y - 1, 18, 2, dark ? mix(pal.accent, [255, 255, 255], 0.3 + 0.5 * m.pulse) : pal.accent);
  });

  // One tower's windows are an equaliser.
  const EX = 186;
  bg.rect(EX, 82, 96, 124, mix(mid, INK, 0.25));
  bg.rect(EX, 82, 96, 2, ramp(mid)[3]);
  if (time !== 'night') bg.rect(k.side > 0 ? EX + 92 : EX, 84, 4, 122, mix(mid, k.rim, 0.45));
  for (let col = 0; col < 14; col++) for (let row = 0; row < 18; row++) bg.rect(EX + 7 + col * 6, 90 + row * 6, 4, 4, mix(mid, time === 'day' ? k.win : INK, 0.45));
  c.liveBg.push((p, m) => {
    for (let col = 0; col < 14; col++) {
      const band = col < 5 ? m.bass : col < 10 ? m.mids : m.highs;
      const wob = 0.62 + 0.38 * Math.sin(col * 2.3 + m.t * 2.1);
      const lit = Math.round((dark ? 17 : 11) * (m.on ? band * wob : 0.12 + 0.08 * Math.sin(col + m.clock)));
      for (let row = 0; row < lit; row++) {
        const hot = row / 17;
        const col1 = hot < 0.5 ? mix(k.win, pal.accent, 0.25) : mix(pal.accent, pal.primary, hot);
        p.rect(EX + 7 + col * 6, 90 + (17 - row) * 6, 4, 4, col1, dark ? 1 : 0.6);
      }
    }
    // Other windows blink on with the high notes.
    if (m.on && dark) for (const w of windows) if (w.on < m.highs * 0.14 && mod(Math.floor(m.t * 2) + Math.floor(w.on * 900), 3) === 0) p.rect(w.x, w.y, 3, 4, mix(k.win, pal.accent, 0.4), 0.9);
    // Aircraft lights, or a plane's trail by day.
    const px = L + mod(m.clock * 7 + 200, R - L + 120) - 60;
    if (time === 'day') {
      for (let q = 0; q < 70; q++) if (bayer(Math.round(px) - q, 28) > q / 70) p.set(px - q, 28 + q * 0.06, [255, 255, 255], 0.8);
      p.rect(px, 27, 5, 2, [246, 248, 252]);
    } else if (Math.floor(m.clock * 2) % 2) {
      p.set(px, 34, [255, 90, 90]);
      p.set(px + 3, 34, [255, 255, 255]);
    }
  });
  if (time === 'dawn') for (let y = 150; y < 206; y++) for (let x = L; x < R; x++) if (((y - 150) / 75) * (0.75 + 0.25 * Math.sin(x * 0.03 + y * 0.09)) > bayer(x, y)) bg.set(x, y, [255, 214, 190], 0.5);

  // --- our roof ---
  boards(c, 224, 150, hex('#9b6f55'), 13);
  bricks(fg, L, 203, R - L, 21, hex('#a65848'), 10, 4);
  paint(fg, box(L - 2, 198, R - L + 4, 6), ramp('#b9aeb4'), { sh: 2, hi: 1 });
  fg.rect(L, 224, R - L, 2, INK, 0.5);

  // The stair hut, with a poster of the student's own colours.
  bricks(fg, 6, 104, 92, 118, hex('#8d5a63'), 10, 4);
  paint(fg, box(0, 96, 104, 9), ramp('#756a80'), { sh: 3, hi: 1 });
  fg.rect(6, 105, 92, 3, INK, 0.35);
  const door = ramp('#3f7a78');
  paint(fg, box(20, 140, 34, 82), ramp('#5a5064'), { sh: 1 });
  paint(fg, box(23, 143, 28, 79), door, { sh: 3, hi: 1 });
  paint(fg, box(28, 150, 18, 20), [door[0], door[0], hex(dark ? '#ffcf7a' : '#a9d3dd'), hex('#dff2f0'), [255, 255, 255]], { sh: 0, hi: 2 });
  fg.rect(44, 186, 4, 3, hex('#e8c06a'));
  paint(fg, box(62, 126, 28, 38), ramp(pal.primary), { sh: 2, hi: 0 });
  paint(fg, ell(76, 141, 8), ramp(pal.accent), { sh: 3, hi: 1 });
  flat(fg, ell(76, 141, 3), pal.secondary);
  fg.text(65, 154, 'LIVE!', [250, 244, 230]);
  // Stickers, a tag, a drainpipe.
  fg.rect(66, 172, 9, 6, hex('#f0d35c'));
  fg.rect(78, 176, 7, 7, hex('#6fd0c0'));
  paint(fg, limb([[93, 104], [93, 214], [100, 218]], [2, 2, 2]), ramp('#7e7a90'), { sh: 1 });
  // A dish and vents on top of the hut.
  paint(fg, blob([[62, 96], [58, 84], [66, 76], [80, 78], [76, 92]]), ramp('#d6d3e0'), { sh: 3 });
  fg.line(70, 86, 82, 82, INK);
  paint(fg, box(16, 78, 12, 18), ramp('#8f8ba2'), { sh: 3 });
  paint(fg, poly([[12, 79], [22, 70], [32, 79]]), ramp('#a29db4'), { sh: 2 });

  // The water tower.
  const tw = ramp('#8f5a3c');
  for (const x of [380, 402, 424, 444]) paint(fg, limb([[x, 128], [x + (x < 412 ? -5 : 5), 222]], [1.8, 1.8]), ramp('#4c4058'), { sh: 1, hi: 1 });
  fg.line(378, 140, 446, 190, hex('#4c4058'));
  fg.line(446, 140, 378, 190, hex('#4c4058'));
  const tank = box(372, 66, 80, 62);
  paint(fg, tank, tw, { sh: 12, hi: 3 });
  for (let x = 377; x < 450; x += 6) fg.rect(x, 67, 1, 60, tw[0], 0.55);
  for (const y of [74, 96, 118]) fg.rect(372, y, 80, 2, ramp('#5b5468')[1]);
  paint(fg, poly([[366, 67], [412, 38], [458, 67]]), ramp('#5a4a63'), { sh: 6, hi: 2 });
  paint(fg, box(368, 127, 88, 5), ramp('#4c4058'), { sh: 1 });
  fg.line(452, 66, 452, 222, hex('#6d6480'));
  fg.line(457, 66, 457, 222, hex('#6d6480'));
  for (let y = 70; y < 222; y += 5) fg.rect(452, y, 6, 1, hex('#6d6480'));

  // A neon sign on the tank.
  const sign = (p: Px, on: number) => {
    const col = mix(hex('#4a3a58'), vivid(pal.accent), on);
    const rows = ['PLAY', 'LOUD'];
    rows.forEach((s, j) => {
      for (let q = 0; q < s.length; q++) {
        const tiny = new Px(3, 5);
        tiny.text(0, 0, s[q], [1, 1, 1]);
        for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if (tiny.data[(y * 3 + x) * 4 + 3]) p.rect(384 + q * 15 + x * 3, 78 + j * 21 + y * 3, 3, 3, j ? col : mix(hex('#4a3a58'), vivid(pal.primary, 0.7), on));
      }
    });
  };
  c.live.push((p, m) => {
    const on = !c.is('sign', time !== 'day') ? 0.12 : time === 'dawn' ? 0.6 : 0.78 + 0.22 * m.pulse;
    sign(p, on);
    if (dark && on > 0.2) glowAt(p, 412, 96, 84, 58, mix(pal.accent, [255, 90, 160], 0.4), 0.3 + 0.35 * m.pulse * m.energy);
  });

  c.touch.push({ id: 'sign', kind: 'flip', x: 372, y: 66, w: 80, h: 62 });

  // AC unit with a fan.
  paint(fg, box(112, 192, 44, 30), ramp('#a8a6b8'), { sh: 4, hi: 1 });
  flat(fg, ell(128, 207, 11), hex('#3a3548'));
  for (let y = 196; y < 218; y += 3) fg.rect(144, y, 9, 1, hex('#5d5870'));
  c.live.push((p, m) => {
    const a = m.clock * 2 + m.ran.energy * 9 + (m.since('fan') < 2 ? Math.PI * 6 * (1 - (1 - m.since('fan') / 2) ** 2) : 0);
    for (let q = 0; q < 3; q++) for (let d = 2; d < 10; d++) {
      const g = a + (q * Math.PI * 2) / 3 + d * 0.06;
      p.set(128 + Math.cos(g) * d, 207 + Math.sin(g) * d, mix(hex('#8d89a6'), k.amb, 0.2), dark ? 0.6 : 1);
      p.set(128 + Math.cos(g + 0.16) * d, 207 + Math.sin(g + 0.16) * d, hex('#8d89a6'), dark ? 0.5 : 0.9);
    }
    p.rect(127, 206, 3, 3, INK);
  });

  c.touch.push({ id: 'fan', kind: 'poke', x: 112, y: 192, w: 44, h: 30 });
  // A herb trough, a watering can, a satellite of empty mugs, a boom box on the ledge.
  paint(fg, box(214, 212, 46, 12), ramp('#8f5a3c'), { sh: 2, hi: 1 });
  for (let x = 217; x < 258; x += 4) for (let q = 0; q < 3; q++) fg.line(x + q, 212, x + q * 2 - 2, 206 - ((x * 3 + q * 5) % 5), hex(['#5fa35a', '#7cb95f', '#4a8a5c'][(x + q) % 3]));
  paint(fg, box(290, 183, 24, 15), ramp('#5a5068'), { sh: 2, hi: 1 });
  for (const x of [296, 308]) paint(fg, ell(x, 191, 4), ramp('#38304a'), { sh: 1, hi: 0 });
  fg.rect(293, 184, 18, 2, pal.accent);
  c.live.push((p, m) => {
    for (const x of [296, 308]) flat(p, ell(x, 191, 1 + Math.round(2 * m.bass)), hex('#8a82a6'));
  });

  // Plants along the wall, a lounger, a crate with a drink.
  plant(fg, 172, 224, 24, hex('#c96f4a'), hex('#4f9a62'), 3);
  plant(fg, 322, 224, 18, pal.secondary, hex('#6cae5a'), 5);
  plant(fg, 346, 226, 28, hex('#d9c7a6'), hex('#3f8a66'), 8);
  for (let x = L + 6; x < R; x += 118) if (x < 0 || x > 470) plant(fg, x, 224, 22, hex('#c96f4a'), hex('#4f9a62'), 3 + Math.abs(x));
  const ch = ramp(pal.primary);
  paint(fg, poly([[58, 252], [98, 262], [96, 268], [54, 258]]), ch, { sh: 2 });
  paint(fg, poly([[34, 224], [44, 222], [66, 256], [56, 260]]), ch, { sh: 3 });
  for (let q = 0; q < 4; q++) fg.line(39 + q * 6, 229 + q * 8, 48 + q * 5, 227 + q * 8, ch[4]);
  for (const [x0, y0, x1, y1] of [[42, 244, 32, 280], [62, 260, 74, 282], [94, 266, 98, 284], [40, 262, 92, 272]]) paint(fg, limb([[x0, y0], [x1, y1]], [1.4, 1.4]), ramp('#d9b48a'), { sh: 1 });
  const cr = ramp('#b98a56');
  paint(fg, box(118, 252, 30, 24), cr, { sh: 3 });
  for (const y of [258, 266]) fg.rect(119, y, 28, 1, cr[0]);
  paint(fg, poly([[128, 240], [137, 240], [136, 252], [129, 252]]), ramp('#f0b45a'), { sh: 2 });
  fg.line(134, 241, 139, 232, hex('#e85a6b'));
  // A skylight at the front corner.
  paint(fg, poly([[392, 250], [452, 250], [470, 284], [380, 284]]), ramp('#8d8798'), { sh: 2 });
  const glass = poly([[397, 253], [447, 253], [462, 280], [388, 280]]);
  c.emit.push((p) => {
    flat(p, glass, dark && c.is('skylight') ? hex('#ffca78') : dark ? hex('#2f2a50') : time === 'dawn' ? hex('#9c86ac') : hex('#a7dcec'));
    for (let q = 0; q < 4; q++) p.line(409 + q * 12, 253, 404 + q * 15, 280, INK);
    p.line(393, 266, 455, 266, INK);
    if (!dark) for (let q = 0; q < 12; q++) p.line(402 + q, 276, 412 + q, 256, [255, 255, 255], 0.35);
  });
  c.touch.push({ id: 'skylight', kind: dark ? 'flip' : 'poke', x: 384, y: 250, w: 84, h: 34 });
  if (dark && c.is('skylight')) {
    c.lights.push({ x: 424, y: 268, rx: 90, ry: 50, col: [255, 190, 100], a: 0.9 });
    c.live.push((p, m) => {
      beam(p, [[397, 253], [447, 253], [462, 176], [382, 176]].map(([x, y]) => [x, y] as Pt), [255, 200, 120], 0.12 + 0.1 * m.bass, 0.2);
      // Someone's party goes on downstairs.
      const s = Math.sin(Math.PI * m.t) * 5;
      p.rect(414 + s, 262, 6, 12, hex('#c07a3c'), 0.7);
      p.rect(436 - s, 259, 6, 14, hex('#c07a3c'), 0.7);
    });
  }

  // --- what changes with the hour ---
  const lampOn = c.is('hut-lamp', time !== 'day');
  const strung = c.is('bulbs', time !== 'day');
  c.touch.push({ id: 'hut-lamp', kind: 'flip', x: 24, y: 120, w: 28, h: 18 }, { id: 'bulbs', kind: 'flip', x: 236, y: 100, w: 10, h: 100 }, { id: 'door', kind: 'poke', x: 20, y: 140, w: 34, h: 82 });
  // Knock, and someone looks out of the door's window.
  c.live.push((p, m) => {
    const s = m.since('door');
    if (s > 0.3 && s < 3.5) {
      paint(p, ell(37, 162, 6, 7), ramp('#c98f68'), { sh: 2 });
      paint(p, blob([[30, 160], [32, 153], [42, 153], [44, 160], [37, 157]]), ramp('#3a2630'), { sh: 1 });
      p.rect(34, 162, 1, 2, INK);
      p.rect(39, 162, 1, 2, INK);
    }
  });
  paint(fg, poly([[30, 132], [46, 132], [43, 126], [33, 126]]), ramp('#4c4058'), { sh: 1 });
  if (lampOn) {
    c.lights.push({ x: 38, y: 148, rx: 74, ry: 90, col: [255, 196, 110], a: dark ? 1.35 : 0.4 });
    c.emit.push((p) => p.rect(34, 132, 9, 2, [255, 244, 200]));
  }
  // String lights: hut to tower.
  const bulbs = [...wire(fg, [100, 98], [240, 112], 18, 13), ...wire(fg, [240, 112], [372, 84], 20, 13)];
  paint(fg, limb([[240, 112], [240, 200]], [1.4, 1.4]), ramp('#5b5064'), { sh: 1 });
  const cols = [hex('#ffd884'), mix(pal.accent, [255, 255, 255], 0.35), hex('#ffd884'), mix(pal.primary, [255, 255, 255], 0.4)];
  if (dark && strung) for (const [x, y] of bulbs.filter((_, q) => q % 3 === 1)) c.lights.push({ x, y: y + 40, rx: 60, ry: 110, col: [255, 200, 130], a: 0.42 });
  c.live.push((p, m) => {
    bulbs.forEach(([x, y], q) => {
      const col = cols[q % 4];
      const on = !strung ? 0 : !m.on ? 0.75 : mod(q + Math.floor(m.t), 2) ? 0.55 + 0.45 * m.highs : 0.55 + 0.45 * m.pulse;
      p.rect(x - 1, y, 3, 3, mix(hex('#8c8494'), col, on));
      p.set(x, y + 1, mix(hex('#c9c2ce'), [255, 255, 245], on));
      if (on > 0) glowAt(p, x, y + 1, 13, 13, col, 0.6 * on);
    });
  });

  if (time === 'day' || time === 'dawn') {
    // Laundry between the pole and the tower.
    const ln = wire(fg, [242, 142], [378, 138], 6, 1000);
    void ln;
    c.live.push((p, m) => {
      const w = Math.sin(m.clock * 1.3) * 1.5 + (m.on ? Math.sin(Math.PI * m.t) * 2 * m.energy : 0);
      const items: [number, string, 'shirt' | 'sheet' | 'sock'][] = [[256, '#f2efe6', 'sheet'], [296, '#e2657a', 'shirt'], [322, '#5a9ad0', 'shirt'], [346, '#f0c653', 'sock'], [356, '#f0c653', 'sock']];
      for (const [x, col, kind] of items) {
        const tn = (x - 242) / 136;
        const y = 142 - 4 * tn + 24 * tn * (1 - tn);
        const rr = ramp(mix(hex(col), [255, 190, 170], time === 'dawn' ? 0.3 : 0));
        if (kind === 'sheet') paint(p, poly([[x, y], [x + 30, y + 2], [x + 30 + w, y + 32], [x + w, y + 30]]), rr, { sh: 4, hi: 1 });
        else if (kind === 'shirt') paint(p, poly([[x, y], [x + 15, y], [x + 20 + w * 0.5, y + 7], [x + 16 + w * 0.5, y + 10], [x + 15 + w, y + 24], [x + w, y + 24], [x - 1 + w * 0.5, y + 10], [x - 5 + w * 0.5, y + 7]]), rr, { sh: 3, hi: 1 });
        else paint(p, poly([[x, y], [x + 5, y], [x + 5 + w, y + 11], [x + 9 + w, y + 14], [x + w, y + 14]]), rr, { sh: 1, hi: 1 });
        p.rect(x + 1, y - 2, 1, 4, hex('#8a5a33'));
      }
    });
    // Pigeons bob along the wall.
    c.touch.push({ id: 'pigeons', kind: 'poke', x: 186, y: 184, w: 36, h: 16 });
    c.live.push((p, m) => {
      const flew = m.since('pigeons');
      const perches = [62, 196, 212, 270, 432];
      if (flew < 9) {
        // Shooed: off they go, each from its perch, and back to it.
        const off = flew < 5 ? flew : 9 - flew;
        for (let q = 0; q < 5; q++) {
          const fx = perches[q] + off * (70 + q * 18) * (q % 2 ? 1 : -1);
          const fy = (perches[q] < 100 ? 90 : 192) - off * (80 + q * 12);
          const f = Math.floor(m.clock * 12 + q) % 2;
          p.line(fx - 5, fy - (f ? 4 : -2), fx, fy, [110, 118, 150]);
          p.line(fx, fy, fx + 5, fy - (f ? 4 : -2), [110, 118, 150]);
        }
        return;
      }
      perches.forEach((x, q) => {
        const peck = m.on ? (mod(Math.floor(m.t) + q, 2) ? 2 * m.pulse : 0) : Math.sin(m.clock * 2 + q * 3) > 0.8 ? 3 : 0;
        const d = q % 2 ? 1 : -1;
        const y = x < 100 ? 95 : 197;
        const g = ramp(q === 2 ? '#e6dfe4' : '#8089a6');
        paint(p, blob([[x - 6 * d, y - 3], [x, y - 7], [x + 5 * d, y - 5], [x + 4 * d, y - 1], [x - 3 * d, y]]), g, { sh: 2 });
        paint(p, ell(Math.round(x + 5 * d), Math.round(y - 9 + peck), 2.2), q === 2 ? g : ramp('#5f7f8c'), { sh: 1 });
        p.set(x + 8 * d, y - 9 + peck, hex('#e8a13a'));
        p.set(x + 6 * d, y - 10 + peck, INK);
        p.rect(x, y, 1, 2, hex('#d9606a'));
      });
    });
  }
  if (dark) {
    // A black cat on the wall keeps time with its tail.
    c.touch.push({ id: 'roof-cat', kind: 'poke', x: 262, y: 168, w: 28, h: 34 });
    c.live.push((p, m) => {
      const x = 278;
      const hop = m.since('roof-cat');
      const y = 198 - (hop < 0.45 ? Math.round(13 * Math.sin((hop / 0.45) * Math.PI)) : 0);
      const cat = ramp('#2a2440');
      const tail = Math.sin(Math.PI * m.t) * (m.on ? 5 : 2);
      paint(p, limb([[x - 6, y - 2], [x - 13, y + 4], [x - 12 + tail, y + 14]], [1.8, 1.6, 1.2]), cat, { sh: 1 });
      paint(p, blob([[x - 8, y], [x - 7, y - 9], [x, y - 14], [x + 7, y - 9], [x + 7, y]]), cat, { sh: 2, hi: 1 });
      paint(p, ell(x + 2, y - 16, 6, 5), cat, { sh: 2, hi: 1 });
      paint(p, poly([[x - 3, y - 18], [x - 3, y - 26], [x + 2, y - 20]]), cat, { sh: 0 });
      paint(p, poly([[x + 2, y - 20], [x + 7, y - 26], [x + 7, y - 18]]), cat, { sh: 0 });
      const blink = mod(m.clock, 5) < 0.2;
      for (const q of [0, 5]) p.rect(x + q - 1, y - 17, 2, blink ? 1 : 2, blink ? INK : hex('#ffe26b'));
      p.set(x + 2, y - 14, hex('#e2788e'));
    });
    // Neighbours on the next roof are listening too.
    c.liveBg.push((p, m) => {
      const amb: RGB = time === 'night' ? [70, 66, 118] : [150, 100, 130];
      [[318, 'up'], [344, 'one']].forEach(([x, a], q) => extra(p, x as number, 143, { top: q ? '#e0a04a' : '#4aa0b0', arms: m.energy > 0.4 ? (a as 'up') : 'down', hairStyle: q ? 'bun' : 'short', skin: q ? '#8d5636' : '#d9a07a', shade: { ambient: amb, rim: k.rim, a: 0.6, side: 1 } }, m.t + q * 0.5, m.energy));
      if (time === 'night') {
        // Searchlights when it gets loud.
        const s = Math.max(0, m.energy - 0.45) * 1.6;
        if (s > 0) for (const [x, d] of [[128, 1], [466, -1]] as const) {
          const a = d * (0.25 + 0.22 * Math.sin(m.t * 0.5 * Math.PI));
          beam(p, [[x - 2, 60], [x + 2, 60], [x + a * 260 + 22, T], [x + a * 260 - 22, T]], mix(pal.accent, [255, 255, 255], 0.5), 0.3 * s, 0);
        }
      }
    });
  }
  // Steam from the hut's vent.
  c.live.push((p, m) => steam(p, 22, 68, m, time === 'day' ? 0.35 : 0.3));
}
