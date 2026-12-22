/** Band Class art — on the way somewhere: the train, the subway, the harbour, the lighthouse and the desert road. */

import { hex, mix, rng, type RGB } from '../pixel';
import { bayer, vivid } from './canvas';
import { INK, blob, boards, box, ell, extra, flat, floor3d, glowAt, limb, mod, paint, passing, poly, ramp, screen, shadow, type Ctx, type Pt } from './stage';
import { HOURS, bigText, birds, daylight, hills, indoorLight, isDark, ripples, sky, snooze, steam, water, window_ } from './scenery';

const tintOf = (c: Ctx) => (v: RGB) => v.map((q, i) => (q * Math.min(255, c.figure.ambient[i])) / 255) as unknown as RGB;

export function train(c: Ctx) {
  const { fg, L, R, T, B, pal, time } = c;
  indoorLight(c, { dawn: [196, 172, 190], day: [244, 240, 234], dusk: [168, 126, 144], night: [138, 128, 156] }, { side: -1 });
  c.floor = [[176, 284], [62, 292], [372, 288], [420, 294]];
  c.wall = [[240, 24]];
  const h = HOURS[time];
  const far = hex(h.far);
  const xs: number[] = [];
  for (let x = 28 - Math.ceil((28 - L) / 148) * 148; x < R; x += 148) xs.push(x);
  sky(c, L, 40, R - L, 110, { sun: [392, 76], r: 9, clouds: 4 });
  // The land going by: far hills slowly, fields, then trees and poles in a rush.
  c.liveBg.push((p, m) => {
    const go = m.clock + 0.5 * m.ran.energy;
    for (let x = L; x < R; x++) {
      const a = x + go * 9;
      const y1 = Math.round(112 - 9 * Math.sin(a * 0.018) - 5 * Math.sin(a * 0.047));
      p.rect(x, y1, 1, 40, mix(far, hex('#5f8a72'), 0.25));
      p.rect(x, y1, 1, 2, mix(far, [255, 255, 255], 0.2));
      const b = x + go * 34;
      const y2 = Math.round(126 - 4 * Math.sin(b * 0.03));
      const field = [hex('#7fa65a'), hex('#c9b45a'), hex('#5f9a5a')][mod(Math.floor(b / 70), 3)];
      const g = mix(field, far, time === 'day' ? 0.1 : time === 'night' ? 0.72 : 0.42);
      p.rect(x, y2, 1, 34, g);
      if (mod(b, 9) < 1) p.rect(x, y2 + 4, 1, 22, mix(g, INK, 0.15));
    }
    for (let k = 0; k < 9; k++) {
      const x = R + 30 - mod(go * 88 + k * 93, R - L + 60);
      const col = mix(hex(k % 3 ? '#3f7a4c' : '#5f9a4c'), far, time === 'day' ? 0 : 0.5);
      if (k % 4 === 0) {
        p.rect(x, 84, 2, 70, INK);
        p.rect(x - 7, 88, 16, 2, INK);
      } else paint(p, ell(Math.round(x), 136, 12, 14), ramp(col), { sh: 4, hi: 1 });
    }
    // A farmhouse now and then; lit windows at night.
    const fx = Math.round(R + 60 - mod(go * 34, R - L + 420));
    paint(p, box(fx, 112, 22, 14), ramp(mix(hex('#c8483f'), far, 0.35)), { sh: 3 });
    paint(p, poly([[fx - 3, 113], [fx + 11, 102], [fx + 25, 113]]), ramp(mix(hex('#6a5a68'), far, 0.3)), { sh: 2 });
    p.rect(fx + 5, 117, 4, 4, isDark(time) ? [255, 214, 130] : [220, 236, 246]);
  });
  // The carriage: panels, luggage racks, a route map, adverts.
  const wall = mix(pal.secondary, hex('#e4e2ea'), 0.66);
  const wr = ramp(wall);
  fg.rect(L, T, R - L, 216 - T, wall);
  fg.rect(L, 160, R - L, 56, wr[1]);
  for (let x = Math.floor(L / 37) * 37; x < R; x += 37) fg.rect(x, 162, 1, 52, wr[0], 0.35);
  paint(fg, box(L - 2, 156, R - L + 4, 5), ramp(pal.primary), { sh: 1, hi: 1 });
  fg.rect(L, T, R - L, 12 - T, wr[3]);
  for (const x of xs) window_(c, x, 48, 124, 96, hex('#b9bfd0'), { bars: [0, 0] });
  for (const x of xs) {
    fg.rect(x, 48, 124, 1, INK, 0.5);
    for (let u = 0; u < 124; u++) fg.set(x + u, 66, hex('#b9bfd0'));
    c.live.push((p) => {
      for (const [a, w] of [[18, 10], [34, 4], [88, 14]]) for (let y = 50; y < 142; y++) p.rect(x + a + (142 - y) * 0.3, y, w, 1, [255, 255, 255], 0.06);
    });
  }
  // Rack overhead, with bags on it.
  for (let x = Math.floor(L / 8) * 8; x < R; x += 8) fg.rect(x, 33, 5, 1, hex('#8a90a4'));
  paint(fg, box(L - 2, 35, R - L + 4, 3), ramp('#c9ced8'), { sh: 1, hi: 1 });
  for (let k = 0; k * 74 + L < R; k++) {
    const x = L + 14 + k * 74 + ((k * 23) % 20);
    const col = ramp([pal.accent, hex('#6a5a4a'), pal.primary, hex('#4f7a8a'), hex('#c9a06a')][k % 5]);
    if (k % 2) paint(fg, blob([[x, 33], [x + 1, 22], [x + 10, 18], [x + 26, 19], [x + 30, 33]]), col, { sh: 2, hi: 1 });
    else {
      paint(fg, box(x, 17, 34, 16), col, { sh: 2, hi: 1 });
      fg.rect(x + 13, 14, 8, 2, INK);
      fg.rect(x + 6, 18, 2, 14, col[1]);
      fg.rect(x + 26, 18, 2, 14, col[1]);
    }
  }
  // Seats, backs to the wall, with people in some.
  boards(c, 216, 128, hex('#7d7a90'), 22);
  fg.rect(L, 214, R - L, 3, INK, 0.4);
  const seat = ramp(mix(pal.primary, hex('#5a4a6a'), 0.2));
  const people: { x: number; look: Parameters<typeof extra>[3] }[] = [
    { x: 62, look: { top: '#5f8f9a', skin: '#eec1a0', hair: '#4a2f22', hairStyle: 'long', arms: 'glass' } },
    { x: 140, look: { top: '#c8483f', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'cap', arms: 'fold' } },
    { x: 364, look: { top: '#d9a13f', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: 'glass' } },
    { x: 430, look: { top: '#6a5a8a', skin: '#f0c8a8', hair: '#a3a3ab', hairStyle: 'short', arms: 'fold' } },
  ];
  const riding = time === 'day' ? people : time === 'dusk' ? people.slice(0, 3) : time === 'dawn' ? [people[1], people[2]] : [people[3]];
  for (let x = Math.floor(L / 78) * 78 + 22; x < R; x += 78) {
    if (x > 176 && x < 300) continue;
    paint(fg, blob([[x, 210], [x, 172], [x + 6, 164], [x + 62, 164], [x + 68, 172], [x + 68, 210]]), seat, { sh: 5, hi: 2 });
    fg.rect(x + 33, 168, 2, 40, seat[0], 0.6);
    for (const u of [4, 38]) paint(fg, box(x + u, 165, 26, 9), ramp(mix(seat[2], [255, 255, 255], 0.55)), { sh: 1, hi: 0 });
    for (let y = 178; y < 206; y += 6) for (let u = 6; u < 64; u += 6) fg.rect(x + u + ((y / 6) & 1) * 3, y, 2, 2, mix(seat[2], pal.accent, 0.6));
  }
  const t = tintOf(c);
  c.live.push((p, m) => {
    const sh = { ambient: c.figure.ambient, rim: h.rim, a: 0.4, side: -1 as const };
    // The carriage rocks: everyone leans together.
    for (const q of riding) extra(p, q.x + Math.round(Math.sin(m.clock * 1.3) * 1), 223, { ...q.look, shade: sh }, m.t, 0.35 * m.energy);
    const cs = ramp(t(seat[2]));
    for (let x = Math.floor(L / 78) * 78 + 22; x < R; x += 78) {
      if (x > 176 && x < 300) continue;
      paint(p, blob([[x - 2, 232], [x - 2, 216], [x + 4, 211], [x + 64, 211], [x + 70, 216], [x + 70, 232]]), cs, { sh: 4, hi: 2 });
      p.rect(x + 33, 214, 2, 16, cs[0], 0.5);
      paint(p, box(x + 2, 232, 64, 8), ramp(t(hex('#6a6880'))), { sh: 2 });
    }
    if (time === 'night') snooze(p, 438, 176, m.clock);
  });
  // The door in the middle: a map of the line above it, its stops lighting up in turn.
  paint(fg, box(186, 44, 108, 172), ramp('#c3c8d6'), { sh: 3, hi: 1 });
  for (const x of [192, 242]) {
    paint(fg, box(x, 52, 46, 162), ramp('#d3d8e4'), { sh: 3, hi: 1 });
    window_(c, x + 9, 66, 28, 66, hex('#aab0c4'), { bars: [0, 0], sill: false });
  }
  fg.rect(239, 52, 3, 162, INK, 0.6);
  for (const x of [231, 246]) paint(fg, box(x, 150, 4, 22), ramp(pal.accent), { sh: 1, hi: 1 });
  paint(fg, box(186, 14, 108, 26), ramp('#f4f1ea'), { sh: 1, hi: 0 });
  c.live.push((p, m) => {
    p.rect(194, 27, 92, 2, t(pal.primary));
    for (let k = 0; k < 8; k++) {
      const on = mod(Math.floor(m.t / 2), 8) === k;
      p.rect(194 + k * 12, 25, 5, 5, on ? [255, 214, 90] : t(hex('#7a7488')));
      p.rect(193 + k * 12 + (k % 2), 32, 7, 1, t(hex('#b0a9b8')));
      p.rect(193 + k * 12, 20, 8, 1, t(hex('#b0a9b8')));
    }
  });
  // Straps swing with the beat (give them a push).
  c.touch.push({ id: 'straps', kind: 'poke', x: L, y: 38, w: R - L, h: 26 });
  c.live.push((p, m) => {
    const push = m.since('straps') < 3 ? Math.sin(m.since('straps') * 9) * 7 * (1 - m.since('straps') / 3) : 0;
    const s = (m.on ? 3.5 * Math.cos(Math.PI * m.t) * (0.3 + 0.7 * m.energy) : Math.sin(m.clock * 1.3) * 1.2) + push;
    p.rect(L, 41, R - L, 2, t(hex('#b9bfd0')));
    for (let x = Math.floor(L / 36) * 36 + 9; x < R; x += 36) {
      p.line(x, 43, x + s, 54, t(mix(pal.primary, INK, 0.2)));
      for (const [i, j] of [[-3, 0], [-3, 1], [-3, 2], [3, 0], [3, 1], [3, 2], [-2, 3], [-1, 4], [0, 4], [1, 4], [2, 3], [-2, -1], [2, -1], [0, -1], [-1, -1], [1, -1]]) p.set(x + s + i, 56 + j, [240, 238, 246]);
    }
  });
  // Ceiling lights; a newspaper left behind.
  c.touch.push({ id: 'carriage-lights', kind: 'flip', x: L, y: 0, w: R - L, h: 12 });
  if (c.is('carriage-lights')) {
    for (const x of xs) c.lights.push({ x: x + 62, y: 90, rx: 150, ry: 170, col: [255, 244, 220], a: isDark(time) ? 0.6 : 0.15 });
    c.live.push((p, m) => {
      for (const x of xs) {
        p.rect(x + 16, 5, 92, 3, [255, 252, 238]);
        glowAt(p, x + 62, 8, 88, 22, [255, 248, 226], (isDark(time) ? 0.4 : 0.2) + 0.15 * m.pulse);
      }
    });
  }
  paint(fg, poly([[118, 268], [146, 264], [150, 274], [122, 279]]), ramp('#e6e1d6'), { sh: 1, hi: 0 });
  for (let k = 0; k < 4; k++) fg.line(122, 269 + k * 2, 143, 266 + k * 2, hex('#a9a3a4'));
  if (B > 300) fg.rect(L, B - 1, R - L, 1, INK);
}

export function subway(c: Ctx) {
  const { fg, L, R, T, B, pal, time } = c;
  indoorLight(c, { dawn: [170, 160, 176], day: [222, 220, 220], dusk: [196, 176, 186], night: [120, 118, 150] }, { side: 1, rim: { dawn: [220, 240, 255], day: [240, 250, 255], dusk: [255, 220, 190], night: [150, 230, 255] } });
  c.dark = true;
  c.floor = [[172, 268], [70, 268], [378, 268], [416, 268]];
  c.wall = [[60, 92], [420, 92], [148, 92]];
  // Tiled wall with a mosaic name, posters, a mural in their colours.
  const tile = ramp('#ece8e2');
  fg.rect(L, T, R - L, 214 - T, hex('#b9b4b6'));
  for (let y = Math.floor(T / 8) * 8, row = 0; y < 206; y += 8, row++) for (let x = Math.floor(L / 16) * 16 - (row % 2) * 8; x < R; x += 16) {
    const k = mod(x * 3 + row * 7, 13);
    fg.rect(x, y, 15, 7, k === 0 ? tile[1] : k < 3 ? tile[4] : tile[2]);
    fg.rect(x, y, 15, 1, tile[4]);
  }
  for (const y of [62, 150]) {
    fg.rect(L, y, R - L, 10, mix(pal.primary, INK, 0.25));
    for (let x = Math.floor(L / 10) * 10; x < R; x += 10) paint(fg, poly([[x, y + 5], [x + 5, y + 1], [x + 10, y + 5], [x + 5, y + 9]]), ramp((x / 10) % 2 ? pal.primary : pal.accent), { sh: 0, hi: 1, line: false });
  }
  paint(fg, box(164, 78, 152, 40), ramp('#2f3a5a'), { sh: 2, hi: 1 });
  bigText(fg, 175, 88, 'DOWNTOWN', hex('#f6efe0'), 4);
  c.touch.push({ id: 'board', kind: 'poke', x: 188, y: 14, w: 104, h: 28 });
  // Departure board.
  for (const x of [204, 276]) fg.line(x, T, x, 14, INK);
  paint(fg, box(188, 14, 104, 28), ramp('#2a2636'), { sh: 1, hi: 1 });
  const lines = ['A HOME', 'B THE PAST', 'C NOWHERE', 'D ENCORE'];
  c.live.push((p, m) => {
    const flip = m.since('board') < 1.2 ? Math.floor(m.clock * 14) : 0;
    for (let r = 0; r < 2; r++) {
      const s = lines[mod(Math.floor(m.clock / 7) + r + flip, 4)];
      p.text(194, 20 + r * 10, s, [255, 190, 80]);
      p.text(270, 20 + r * 10, `${r * 3 + 1 + (Math.floor(m.clock / 5) % 2)} M`, [255, 190, 80]);
    }
    glowAt(p, 240, 28, 72, 26, [255, 180, 80], 0.2);
  });
  // Posters, some torn; tags in the corner.
  for (const [x, k] of [[24, 0], [96, 1], [350, 2], [404, 3], [-54, 1], [510, 0], [570, 2], [-110, 3]] as const) {
    if (x < L - 30 || x > R) continue;
    const a = [pal.primary, hex('#2f3a5a'), pal.accent, hex('#e8dcc4')][k];
    paint(fg, box(x, 88, 40, 54), ramp(a), { sh: 0, hi: 0 });
    fg.rect(x + 3, 91, 34, 34, ramp(a)[1]);
    if (k === 0) paint(fg, ell(x + 20, 108, 12), ramp(pal.accent), { sh: 4, hi: 2 });
    if (k === 1) for (let q = 0; q < 6; q++) fg.rect(x + 6 + q * 5, 122 - ((q * 7) % 22) - 4, 3, ((q * 7) % 22) + 4, [255, 214, 100]);
    if (k === 2) paint(fg, poly([[x + 6, 122], [x + 20, 96], [x + 34, 122]]), ramp(pal.secondary), { sh: 3, hi: 1 });
    if (k === 3) paint(fg, blob([[x + 20, 122], [x + 8, 108], [x + 13, 98], [x + 20, 103], [x + 27, 98], [x + 32, 108]]), ramp('#d8344e'), { sh: 3, hi: 1 });
    fg.rect(x + 6, 129, 28, 2, [250, 244, 232]);
    fg.rect(x + 10, 134, 20, 2, [250, 244, 232], 0.7);
  }
  for (const [x, col] of [[122, pal.accent], [330, vivid(pal.primary)]] as [number, RGB][]) for (let q = 0; q < 26; q++) fg.rect(x + q, 180 + Math.sin(q * 0.8) * 7, 2, 3, col, 0.85);
  // Columns, benches, a busker's hat, a vending machine, people waiting.
  paint(fg, box(438, 118, 40, 94), ramp('#b8343f'), { sh: 4, hi: 2 });
  c.touch.push({ id: 'vending', kind: 'poke', x: 438, y: 118, w: 40, h: 94 });
  c.emit.push((p) => {
    p.rect(442, 124, 22, 56, hex('#f4f1e4'));
    for (let r = 0; r < 5; r++) for (let q = 0; q < 4; q++) p.rect(444 + q * 5, 127 + r * 11, 3, 7, hex(['#3f86d8', '#e2574c', '#3fae7a', '#f0c653'][(q + r) % 4]));
    p.rect(467, 134, 7, 10, hex('#2a2636'));
    p.rect(442, 188, 22, 9, hex('#2a2636'));
  });
  c.live.push((p, m) => {
    glowAt(p, 453, 152, 40, 50, [255, 250, 226], 0.28 + 0.1 * m.highs);
    const s = m.since('vending');
    if (s < 2) p.rect(450, Math.min(190, 140 + s * 90), 5, 7, hex('#3f86d8'));
  });
  for (let x = 10 - Math.ceil((10 - L) / 420) * 420; x < R; x += 420) {
    paint(fg, box(x - 7, T, 16, 216 - T), ramp(mix(pal.primary, hex('#5a6a7a'), 0.4)), { sh: 5, hi: 2 });
    for (let y = 20; y < 210; y += 14) for (const u of [-4, 4]) fg.rect(x + u, y, 2, 2, ramp(mix(pal.primary, hex('#5a6a7a'), 0.4))[4]);
  }
  floor3d(c, fg, 214, 110, (u, v) => {
    const s = (Math.floor(u / 16) * 5 + Math.floor(v / 8) * 3) % 7;
    return mod(u, 16) < 0.9 || mod(v, 8) < 0.5 ? hex('#7f7a86') : s === 0 ? hex('#a29caa') : hex('#aca6b2');
  });
  // The platform's edge, and the tracks below it.
  const edge = 289;
  if (B > edge) {
    fg.rect(L, edge - 12, R - L, 7, hex('#f0c23c'));
    for (let x = Math.floor(L / 6) * 6; x < R; x += 6) for (const y of [edge - 11, edge - 8]) fg.rect(x + (y & 1) * 3, y, 2, 2, hex('#b98f26'));
  }
  const waiting: [number, number, Parameters<typeof extra>[3]][] = [
    [58, 226, { top: '#4f7a9a', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'short', arms: 'fold' }],
    [104, 230, { top: '#d9a13f', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'bun', arms: 'glass' }],
    [350, 228, { top: '#7a4f8f', skin: '#f0c8a8', hair: '#c8662c', hairStyle: 'long', arms: 'down' }],
    [394, 226, { top: '#3f7a5a', skin: '#8d5636', hair: '#a3a3ab', hairStyle: 'cap', arms: 'fold' }],
    [146, 226, { top: '#c8483f', skin: '#eec1a0', hair: '#e0bd6a', hairStyle: 'short', arms: 'glass' }],
  ];
  const there = { dawn: [0, 3], day: [0, 1, 2, 3], dusk: [0, 1, 2, 3, 4], night: [2] }[time];
  c.live.push((p, m) => {
    const sh = { ambient: c.figure.ambient, rim: c.figure.rim.col, a: 0.4, side: 1 as const };
    for (const k of there) {
      const [x, y, l] = waiting[k];
      shadow(p, x, y, 9, 0.25);
      extra(p, x, y, { ...l, shade: sh }, m.t + k * 0.5, 0.55 * m.energy);
    }
  });
  // A train comes through, its wind and lights: every so often, or when the timetable's touched.
  c.live.push((p, m) => {
    const at = passing(m, 'board', 34, 8);
    if (at > 8) return;
    const len = 620;
    const speed = at < 2.4 ? 1 - (1 - at / 2.4) ** 2 : at < 5.4 ? 1 : 1 + ((at - 5.4) / 2.6) ** 2 * 1.9;
    const x0 = L - len + speed * (len * 0.5 + (R - L) * 0.5 + 60);
    const body = ramp(tintOf(c)(mix(pal.secondary, hex('#cfd4e0'), 0.55)));
    const top = edge + 1;
    if (top + 3 >= B) return;
    for (let y = top; y < B; y++) p.rect(x0, y, len, 1, y - top < 3 ? body[3] : y - top < 6 ? tintOf(c)(pal.primary) : body[2]);
    for (let x = x0 + 14, k = 0; x < x0 + len - 20; x += 46, k++) {
      p.rect(x, top + 9, 34, Math.max(0, Math.min(18, B - top - 10)), [255, 240, 200]);
      if (k % 3) p.rect(x + 10, top + 14, 9, Math.max(0, Math.min(13, B - top - 15)), tintOf(c)(hex('#4a4460')));
    }
    glowAt(p, x0 + len, top + 14, 90, 30, [255, 250, 220], 0.7);
  });
  if (B > edge) {
    fg.rect(L, edge - 5, R - L, 6, hex('#6f6a78'));
    fg.rect(L, edge + 1, R - L, B - edge, hex('#2a2632'));
    for (let x = Math.floor(L / 20) * 20; x < R; x += 20) fg.rect(x, edge + 12, 12, B - edge, hex('#3f3540'));
    for (const y of [edge + 10, edge + 22]) paint(fg, box(L - 2, y, R - L + 4, 3), ramp('#9a96aa'), { sh: 1, hi: 1 });
  }
  // Strip lights, one with a flicker; a mouse down on the tracks at night.
  c.touch.push({ id: 'strip', kind: 'flip', x: L, y: 0, w: R - L, h: 13 });
  const on = c.is('strip');
  for (let x = 60 - Math.ceil((60 - L) / 120) * 120; x < R; x += 120) {
    if (on) c.lights.push({ x, y: 60, rx: 130, ry: 190, col: [232, 246, 255], a: isDark(time) ? 0.55 : 0.2 });
    c.live.push((p, m) => {
      const bad = x === 420 && time === 'night' && mod(Math.floor(m.clock * 9), 13) < 3;
      const a = !on || bad ? 0 : 1;
      p.rect(x - 38, 6, 76, 4, a ? [250, 254, 255] : [120, 118, 132]);
      if (a) glowAt(p, x, 10, 80, 30, [226, 244, 255], 0.35 + 0.2 * m.pulse);
    });
  }
  if (time === 'night' && B > 288) c.live.push((p, m) => {
    const x = L + mod(m.clock * 26, R - L + 200);
    p.rect(x, edge + 18, 6, 3, [90, 84, 100]);
    p.rect(x + 6, edge + 17, 2, 2, [90, 84, 100]);
    p.line(x, edge + 20, x - 5, edge + 19, [130, 110, 120]);
  });
}

export function harbor(c: Ctx) {
  const { bg, fg, L, R, T, B, pal, time } = c;
  const h = daylight(c);
  c.outdoors = true;
  c.floor = [[176, 262], [338, 286], [116, 288], [388, 266]];
  c.wall = [];
  const far = hex(h.far);
  sky(c, L, T, R - L, 142 - T, { sun: time === 'day' ? [118, 44] : [300, 112], r: 14 });
  hills(bg, L, R, 128, 146, 12, mix(far, hex(h.sky[2]), 0.3), 4, h.side);
  // The town across the water, in rows of painted houses.
  const cols = ['#d9655a', '#e9b45a', '#6f9ac0', '#e8dcc4', '#8fb58a', '#c98aa0'];
  for (let x = Math.floor(L / 17) * 17, k = 0; x < R; x += 17, k++) {
    const q = mod(k * 7, 11);
    if (q > 8) continue;
    const y = 146 - 12 - q * 1.6;
    const col = mix(hex(cols[mod(k * 5, 6)]), far, time === 'day' ? 0.15 : 0.55);
    paint(bg, box(x, Math.round(y), 15, 146 - Math.round(y) + 2), ramp(col), { sh: 2 });
    paint(bg, poly([[x - 1, y + 1], [x + 7, y - 7], [x + 16, y + 1]]), ramp(mix(hex('#8a4f48'), far, 0.4)), { sh: 1 });
    for (const u of [3, 9]) bg.rect(x + u, y + 5, 3, 4, isDark(time) && (k + u) % 3 ? hex('#ffd27a') : mix(col, [40, 40, 70], 0.4));
  }
  const near = mix(hex('#2f7a94'), hex(h.sky[0]), time === 'day' ? 0.1 : 0.45);
  const wf = mix(hex('#7fb8c4'), hex(h.sky[h.sky.length - 1]), time === 'day' ? 0.2 : 0.5);
  water(bg, L, R - L, 146, 236, near, wf);
  c.liveBg.push((p, m) => {
    ripples(p, L, R - L, 146, 236, m, mix(wf, [255, 255, 255], 0.4), time === 'day' ? null : { x: 300, col: h.rim });
    if (isDark(time)) for (let k = 0; k < 24; k++) p.rect(L + mod(k * 41, R - L), 149 + (k % 5) * 3 + Math.sin(m.clock * 2 + k), 5, 1, [255, 214, 130], 0.6);
  });
  birds(c, 60, 5);
  const t = tintOf(c);
  const rock = (m: { on: boolean; t: number; clock: number }, k: number) => (m.on ? Math.sin(Math.PI * m.t * 0.5 + k) * 2 : Math.sin(m.clock * 1.1 + k) * 1.4);
  c.liveBg.push((p, m) => {
    // Far sails, a ferry, then the fishing boat and the yacht at their moorings.
    for (let k = 0; k < 3; k++) {
      const x = Math.round(L + mod(k * 190 + m.clock * 2.2, R - L + 40) - 20);
      const s = ramp(t(k % 2 ? hex('#f4efe6') : pal.secondary));
      paint(p, poly([[x, 132], [x + 11, 154], [x, 154]]), s, { sh: 2, hi: 0 });
      paint(p, poly([[x - 2, 137], [x - 9, 154], [x - 2, 154]]), s, { sh: 1, hi: 0 });
      p.rect(x - 8, 155, 18, 2, t(hex('#6a4a44')));
    }
    const y = Math.round(rock(m, 0));
    const hull = ramp(t(pal.primary));
    paint(p, poly([[34, 196 + y], [158, 190 + y], [146, 220 + y], [50, 220 + y]]), hull, { sh: 5, hi: 2 });
    p.line(38, 200 + y, 154, 195 + y, t([246, 240, 230]));
    paint(p, box(58, 164 + y, 42, 30), ramp(t(hex('#f0ebe2'))), { sh: 4, hi: 2 });
    paint(p, box(54, 159 + y, 50, 6), ramp(t(pal.accent)), { sh: 2, hi: 1 });
    for (const x of [63, 77]) p.rect(x, 169 + y, 10, 9, isDark(time) ? [255, 220, 140] : t(hex('#a9d3e4')));
    paint(p, box(92, 170 + y, 6, 24), ramp(t(hex('#8a5a40'))), { sh: 1 });
    p.rect(124, 128 + y, 2, 66, t(hex('#7a5a48')));
    p.line(125, 130 + y, 102, 160 + y, t(INK));
    p.line(125, 130 + y, 152, 192 + y, t(INK));
    for (let k = 0; k < 6; k++) p.rect(128 + k * 4, 137 + k * 9 + y, 4, 4, t([pal.accent, pal.secondary, hex('#f0c653')][k % 3]));
    for (let k = 0; k < 4; k++) paint(p, box(106 + k * 10, 184 - (k % 2) * 3 + y, 9, 9), ramp(t(hex('#c98a4a'))), { sh: 2 });
    // Its horn, on a touch.
    if (m.since('boat') < 1.4) for (let k = 0; k < 3; k++) {
      const a = m.since('boat') * 26 + k * 8;
      for (let q = -6; q <= 6; q++) p.set(56 - Math.cos(q * 0.12) * a, 160 + y + Math.sin(q * 0.12) * a, [255, 255, 255], 0.8);
    }
    const y2 = Math.round(rock(m, 2));
    paint(p, poly([[326, 200 + y2], [452, 200 + y2], [436, 220 + y2], [344, 220 + y2]]), ramp(t(hex('#f0ebe2'))), { sh: 5, hi: 2 });
    p.rect(330, 206 + y2, 116, 3, t(pal.secondary));
    paint(p, blob([[356, 200 + y2], [364, 188 + y2], [404, 188 + y2], [414, 200 + y2]]), ramp(t(hex('#d8dce6'))), { sh: 3, hi: 1 });
    for (const x of [368, 380, 392]) p.rect(x, 192 + y2, 6, 4, isDark(time) ? [255, 220, 140] : t(hex('#5a6a8a')));
    p.rect(386, 84 + y2, 2, 104, t(hex('#c9ced8')));
    paint(p, poly([[390, 92 + y2], [434, 182 + y2], [390, 182 + y2]]), ramp(t(mix(pal.secondary, [255, 255, 255], 0.55))), { sh: 7, hi: 1 });
    paint(p, poly([[383, 100 + y2], [348, 182 + y2], [383, 182 + y2]]), ramp(t(mix(pal.accent, [255, 255, 255], 0.35))), { sh: 5, hi: 1 });
    const fl = Math.sin(m.clock * 5) > 0 ? 1 : 0;
    p.rect(388, 84 + y2, 9, 3 + fl, t(pal.accent));
  });
  c.touch.push({ id: 'boat', kind: 'poke', x: 34, y: 158, w: 124, h: 62 });
  // The quay: worn stone, rope, bollards, crates, pots, a lamp and a café table.
  floor3d(c, fg, 230, 160, (u, v) => {
    const s = Math.floor(v / 11);
    const g = mod(u + s * 13, 28);
    return g < 1.3 || mod(v, 11) < 0.8 ? hex('#7a737a') : (Math.floor((u + s * 13) / 28) * 3 + s) % 4 === 0 ? hex('#a79fa2') : hex('#b3aaa9');
  });
  paint(fg, box(L - 2, 224, R - L + 4, 10), ramp('#c3b9b4'), { sh: 4, hi: 2 });
  for (let x = Math.floor(L / 44) * 44; x < R; x += 44) fg.rect(x, 226, 1, 7, hex('#7a737a'));
  for (const x of [92, 392]) {
    paint(fg, blob([[x - 7, 240], [x - 5, 224], [x - 8, 219], [x + 8, 219], [x + 5, 224], [x + 7, 240]]), ramp('#4f4a5c'), { sh: 3, hi: 2 });
    for (let q = 0; q < 3; q++) fg.line(x - 7, 226 + q * 2, x + 7, 227 + q * 2, hex('#d9b98a'));
  }
  for (const [x, y, w] of [[416, 250, 34], [428, 228, 28]] as const) {
    paint(fg, box(x, y - 4, w, 24), ramp('#b9854f'), { sh: 4, hi: 1 });
    for (let q = 5; q < 22; q += 7) fg.rect(x + 1, y - 4 + q, w - 2, 1, ramp('#b9854f')[0]);
  }
  for (const [x, y] of [[36, 258], [58, 262], [46, 244]]) {
    paint(fg, blob([[x - 13, y], [x - 12, y - 11], [x, y - 17], [x + 12, y - 11], [x + 13, y]]), ramp(mix(pal.accent, hex('#c98a4a'), 0.5)), { sh: 3, hi: 1 });
    for (let q = -10; q < 11; q += 4) fg.line(x + q, y - 2, x + q * 0.6, y - 13, INK);
    for (const q of [4, 9]) fg.line(x - 11, y - q, x + 11, y - q, INK);
  }
  for (let q = 0; q < 34; q++) fg.rect(146 + Math.cos(q * 0.55) * (12 - q * 0.2), 250 + Math.sin(q * 0.55) * (4 - q * 0.05), 2, 1, hex('#d9b98a'));
  c.touch.push({ id: 'quay-lamp', kind: 'flip', x: 268, y: 128, w: 24, h: 104 });
  const on = c.is('quay-lamp', time !== 'day');
  paint(fg, limb([[280, 236], [280, 150]], [2.2, 1.6]), ramp('#4c4a60'), { sh: 1, hi: 1 });
  paint(fg, box(274, 232, 13, 5), ramp('#4c4a60'), { sh: 1 });
  paint(fg, poly([[272, 150], [288, 150], [285, 134], [275, 134]]), ramp(on ? '#ffe6a8' : '#a9b8c4'), { sh: 1, hi: 1 });
  paint(fg, poly([[271, 134], [289, 134], [280, 127]]), ramp('#4c4a60'), { sh: 1 });
  if (on) {
    c.lights.push({ x: 280, y: 200, rx: 150, ry: 110, col: [255, 204, 130], a: isDark(time) ? 1.1 : 0.3 });
    c.live.push((p, m) => glowAt(p, 280, 143, 46, 44, [255, 214, 140], 0.6 + 0.15 * m.pulse));
  }
  c.live.push((p, m) => {
    const sh = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
    if (time !== 'night') extra(p, 372, 246, { top: '#f0c653', bottom: '#4a5a7a', skin: '#d9a07a', hair: '#a3a3ab', hairStyle: 'cap', arms: 'glass', shade: sh }, m.t, 0.35 * m.energy);
    if (isDark(time)) {
      extra(p, 118, 244, { top: '#a05a7a', skin: '#8d5636', hair: '#2b2333', hairStyle: 'long', arms: 'down', shade: sh }, m.t, 0.4 * m.energy);
      extra(p, 134, 244, { top: '#4f7a9a', skin: '#eec1a0', hair: '#7a4b2c', hairStyle: 'short', arms: 'down', shade: sh }, m.t, 0.4 * m.energy);
    }
    if (time !== 'night') {
      // A gull on the bollard, unimpressed (until touched).
      const s = m.since('gull');
      // Up and away to the right, then back down to it from the left.
      const away = s < 3 ? s / 3 : s < 5 ? 1 : s < 8 ? ((8 - s) / 3) ** 2 : 0;
      const up = Math.round(away * (240 - T));
      const g = ramp(t(hex('#f4f2f0')));
      const x = Math.round(92 + away * (s < 4 ? 160 : -160));
      const y = 218 - up;
      paint(p, blob([[x - 9, y - 4], [x - 2, y - 9], [x + 6, y - 8], [x + 7, y - 3], [x, y]]), g, { sh: 2, hi: 1 });
      if (up) p.line(x - 2, y - 8, x - 9, y - 16 + (Math.floor(m.clock * 10) % 2) * 12, t(hex('#8a90a8')));
      paint(p, ell(Math.round(x + 7), Math.round(y - 11 + (m.on ? 2 * m.pulse : 0)), 3), g, { sh: 1, hi: 0 });
      p.rect(x + 10, y - 11, 4, 1, hex('#e8a13a'));
      p.set(x + 8, y - 12, INK);
      if (!up) p.rect(x, y, 1, 2, hex('#e8a13a'));
    }
  });
  c.touch.push({ id: 'gull', kind: 'poke', x: 80, y: 200, w: 26, h: 22 });
  void B;
}

export function lighthouse(c: Ctx) {
  const { bg, fg, L, R, T, B, pal, time } = c;
  const h = daylight(c);
  c.outdoors = true;
  c.floor = [[176, 280], [322, 262], [110, 288], [404, 292]];
  c.wall = [];
  const far = hex(h.far);
  sky(c, L, T, R - L, 160 - T, { sun: time === 'day' ? [96, 40] : [110, 126], r: 15 });
  const near = mix(hex('#23618a'), hex(h.sky[0]), time === 'day' ? 0.1 : 0.5);
  const wf = mix(hex('#6fb0c4'), hex(h.sky[h.sky.length - 1]), time === 'day' ? 0.15 : 0.5);
  water(bg, L, R - L, 160, 270, near, wf);
  for (const [x, w, y] of [[20, 46, 6], [230, 30, 4], [R - 70, 60, 7]]) paint(bg, blob([[x, 163], [x + w * 0.3, 163 - y], [x + w * 0.7, 162 - y * 1.4], [x + w, 163]]), ramp(mix(far, hex('#5a6a7a'), 0.3)), { sh: 2, hi: 1, line: false });
  birds(c, 86, 6);
  c.liveBg.push((p, m) => {
    ripples(p, L, R - L, 160, 270, m, mix(wf, [255, 255, 255], 0.5), time === 'day' ? null : { x: 110, col: h.rim });
    // A ship on the horizon, lit at night.
    const x = L + mod(m.clock * 3 + 60, R - L + 80) - 40;
    p.rect(x, 154, 34, 5, mix(far, INK, 0.45));
    p.rect(x + 20, 146, 9, 8, mix(far, INK, 0.3));
    if (isDark(time)) for (const u of [4, 12, 22, 26]) p.rect(x + u, u > 20 ? 149 : 156, 2, 1, [255, 220, 140]);
  });
  // Cliff, grass on top, a path to the door.
  const rockc = ramp('#7d7480');
  const cliff = blob([[250, 306], [262, 246], [292, 224], [340, 212], [R + 30, 206], [R + 40, Math.max(B, 300) + 20], [250, Math.max(B, 300) + 20]]);
  paint(fg, cliff, rockc, { sh: 8, hi: 2 });
  const land = (y0: number) => (x: number) => y0 + 4 * Math.sin(x * 0.03) + 2 * Math.sin(x * 0.11);
  const top = land(232);
  const g = ramp('#6f9a55');
  for (let x = L; x < R; x++) {
    const y = Math.round(x > 270 ? Math.min(top(x), 236 - (x - 270) * 0.11) : top(x) + Math.max(0, (130 - x) * 0.16));
    for (let j = y; j < B; j++) {
      const d = j - y;
      fg.set(x, j, d < 2 ? g[4] : bayer(x, j) < 0.2 + 0.15 * Math.sin(x * 0.05 + j * 0.1) ? g[3] : bayer(x + 2, j) < 0.12 ? g[1] : g[2]);
    }
  }
  const q = rng(c.seed + 9);
  for (let k = 0; k < 150; k++) {
    const x = L + q() * (R - L);
    const y = 246 + q() ** 0.8 * (B - 250);
    fg.line(x, y, x + (q() - 0.5) * 3, y - 4 - q() * 3, q() > 0.5 ? g[4] : g[1]);
    if (k % 6 === 0) {
      fg.rect(x, y - 7, 3, 2, [pal.accent, hex('#f6efe0'), hex('#e9a0c0')][k % 3]);
      fg.set(x + 1, y - 6, hex('#e3ab3a'));
    }
  }
  for (let y = 236; y < B; y++) {
    const s = (y - 236) / 60;
    fg.rect(368 - s * 150 + Math.sin(y * 0.09) * 6, y, 12 + s * 40, 1, (y * 7) % 5 ? hex('#cdb48f') : hex('#b99e78'));
  }
  // The keeper's cottage and the tower.
  paint(fg, box(414, 184, 64, 44), ramp('#efe8dc'), { sh: 5, hi: 1 });
  paint(fg, poly([[408, 186], [424, 160], [470, 160], [486, 186]]), ramp(pal.primary), { sh: 5, hi: 2 });
  for (let y = 166; y < 184; y += 5) fg.line(420, y, 474, y, ramp(pal.primary)[1]);
  paint(fg, box(462, 148, 9, 16), ramp('#a9655a'), { sh: 2 });
  paint(fg, box(436, 200, 13, 27), ramp(pal.accent), { sh: 2, hi: 1 });
  c.touch.push({ id: 'cottage', kind: 'flip', x: 414, y: 160, w: 64, h: 68 });
  const home = c.is('cottage', time !== 'day');
  for (const x of [420, 456]) {
    paint(fg, box(x, 198, 12, 13), ramp('#6a5a5c'), { sh: 0, hi: 0 });
    c.emit.push((p) => {
      p.rect(x + 1, 199, 10, 11, home ? hex('#ffd88a') : hex('#a9c4d4'));
      p.rect(x + 6, 199, 1, 11, hex('#6a5a5c'));
      p.rect(x + 1, 204, 10, 1, hex('#6a5a5c'));
    });
  }
  if (home) {
    c.lights.push({ x: 444, y: 214, rx: 90, ry: 50, col: [255, 200, 120], a: 0.9 });
    c.live.push((p, m) => steam(p, 466, 146, m, 0.4));
  }
  const tx = 372;
  const half = (y: number) => 14 + (y - 78) * 0.062;
  const stripe = [ramp('#d8404a'), ramp('#f6f1ea')];
  for (let y = 78; y < 236; y++) {
    const w = half(y);
    const r = stripe[Math.floor((y - 78) / 26) % 2];
    for (let x = Math.round(tx - w); x <= tx + w; x++) {
      const u = (x - tx) / w;
      fg.set(x, y, Math.abs(u) > 0.94 ? r[0] : u * h.side > 0.62 ? r[3] : u * h.side < -0.3 ? (u * h.side < -0.7 || bayer(x, y) < 0.5 ? r[1] : r[2]) : r[2]);
    }
  }
  for (const y of [100, 146, 190]) paint(fg, box(tx - 4, y, 9, 13), ramp(isDark(time) ? '#ffd88a' : '#5a6a84'), { sh: 1, hi: 0 });
  paint(fg, blob([[tx - 8, 236], [tx - 8, 220], [tx, 213], [tx + 8, 220], [tx + 8, 236]]), ramp('#6a4438'), { sh: 2, hi: 1 });
  paint(fg, box(tx - 21, 72, 43, 6), ramp('#4a4460'), { sh: 2, hi: 1 });
  for (let x = tx - 20; x <= tx + 20; x += 5) fg.rect(x, 62, 1, 10, hex('#4a4460'));
  fg.rect(tx - 20, 61, 41, 1, hex('#4a4460'));
  paint(fg, box(tx - 11, 46, 23, 26), ramp('#c9e2ec'), { sh: 4, hi: 2 });
  for (const x of [tx - 11, tx - 4, tx + 4, tx + 11]) fg.rect(x, 46, 1, 26, hex('#4a4460'));
  paint(fg, blob([[tx - 15, 47], [tx - 10, 37], [tx, 31], [tx + 10, 37], [tx + 15, 47]]), ramp('#d8404a'), { sh: 3, hi: 2 });
  fg.rect(tx, 22, 1, 10, INK);
  // The lamp and its beams, round once every eight beats.
  c.touch.push({ id: 'beam', kind: 'flip', x: tx - 22, y: 28, w: 44, h: 50 });
  c.live.push((p, m) => {
    if (!c.is('beam', time !== 'day')) return;
    flat(p, ell(tx, 58, 5), [255, 250, 214]);
    glowAt(p, tx, 58, 50, 42, [255, 240, 170], 0.7 + 0.2 * m.pulse);
    const a = (Math.PI * m.roll) / 4;
    const k = isDark(time) ? 0.42 + 0.2 * m.energy : 0.16;
    for (const s of [0, Math.PI]) {
      const dx = Math.cos(a + s);
      const w = 10 + 26 * Math.abs(dx);
      const len = dx * 460;
      if (Math.abs(dx) > 0.08) {
        // (Beams are widest away from the lamp: drawn as a wedge.)
        for (let q = 0; q < Math.abs(len); q++) {
          const x = tx + Math.sign(len) * q;
          if (x < L || x >= R) break;
          const hh = 3 + (w * q) / 460 * 1.5;
          const f = k * (1 - q / 520) * Math.min(1, Math.abs(dx) * 2);
          for (let y = Math.round(58 - hh); y <= 58 + hh; y++) if (f > bayer(x, y) * 0.7) screen(p, x, y, [255, 244, 190], 0.42);
        }
      }
      // Swelling as it comes round to face us.
      const facing = (Math.sin(a + s) - 0.8) / 0.2;
      if (facing > 0) glowAt(p, tx, 58, 160, 110, [255, 246, 200], 0.55 * k * facing);
    }
  });
  // Surf at the foot of the cliffs; a fence, a bench, sheep or a seal.
  c.liveBg.push((p, m) => {
    const s = m.on ? m.pulse : 0.5 + 0.5 * Math.sin(m.clock);
    for (let k = 0; k < 40; k++) p.rect(232 + k * 1.3 + Math.sin(k * 3) * 8, 232 - (k % 7) * 2 * (0.5 + s) - k * 0.2, 4, 2, [246, 250, 255], 0.7);
  });
  for (let x = Math.floor(L / 26) * 26; x < 236; x += 26) {
    const y = Math.round(top(x) + Math.max(0, (130 - x) * 0.16));
    paint(fg, box(x, y - 17, 4, 21), ramp('#c9b08a'), { sh: 1, hi: 1 });
    const y2 = Math.round(top(x + 26) + Math.max(0, (104 - x) * 0.16));
    for (const d of [13, 6]) if (x + 26 < 240) paint(fg, limb([[x + 2, y - d], [x + 28, y2 - d]], [1, 1]), ramp('#c9b08a'), { sh: 0, hi: 0 });
  }
  const t = tintOf(c);
  c.live.push((p, m) => {
    const sheep = (x: number, y: number, k: number) => {
      const s = m.since(`sheep-${k}`);
      const hop = s < 0.5 ? Math.round(8 * Math.sin((s / 0.5) * Math.PI)) : 0;
      const nib = time !== 'night' && Math.sin(m.clock * 1.2 + k * 2) > 0 ? 4 : 0;
      const w = ramp(t(hex('#f2ece4')));
      for (const u of [-6, -2, 4, 8]) p.rect(x + u, y - 5 - hop, 2, 5, t(hex('#4a4048')));
      paint(p, blob([[x - 11, y - 6 - hop], [x - 9, y - 14 - hop], [x, y - 17 - hop], [x + 10, y - 14 - hop], [x + 12, y - 6 - hop], [x, y - 3 - hop]]), w, { sh: 3, hi: 1 });
      paint(p, ell(x - 13, y - 11 + nib - hop, 4, 4), ramp(t(hex('#4a4048'))), { sh: 1, hi: 0 });
      p.set(x - 15, y - 12 + nib - hop, [255, 255, 255]);
    };
    sheep(70, 266, 0);
    sheep(128, 256, 1);
    if (time !== 'day') extra(p, 412, 252, { top: '#4f6a8a', skin: '#d9a07a', hair: '#e8e2da', hairStyle: 'cap', arms: 'fold', shade: { ambient: h.fig, rim: [255, 210, 140], a: 0.5, side: 1 } }, m.t, 0.35 * m.energy);
  });
  c.touch.push({ id: 'sheep-0', kind: 'poke', x: 52, y: 246, w: 34, h: 22 }, { id: 'sheep-1', kind: 'poke', x: 110, y: 236, w: 34, h: 22 });
}

export function desert(c: Ctx) {
  const { bg, fg, L, R, T, B, pal, time } = c;
  const h = daylight(c, time === 'day' ? { sky: ['#3f8fd0', '#7fc0e4', '#cfe6e0', '#f6e6c4'] } : {});
  c.outdoors = true;
  c.floor = [[160, 284], [376, 280], [98, 292], [420, 294]];
  c.wall = [];
  const far = hex(h.far);
  sky(c, L, T, R - L, 170 - T, { sun: time === 'day' ? [250, 34] : [240, 140], r: 18, stars: 1.6, clouds: 2 });
  // Buttes, striped by the ages, in two distances.
  const butte = (x: number, w: number, y: number, col: RGB) => {
    const r = ramp(col);
    const s = poly([[x - w * 0.62, 172], [x - w * 0.5, y + 30], [x - w * 0.42, y + 4], [x - w * 0.36, y], [x + w * 0.38, y], [x + w * 0.42, y + 6], [x + w * 0.52, y + 32], [x + w * 0.66, 172]]);
    paint(bg, s, r, { sh: Math.round(w * 0.16), hi: 2, line: false, dx: h.side > 0 ? -0.9 : 0.9, dy: 0.2 });
    for (let j = y + 6; j < 172; j += 7) for (let i = s.x; i < s.x + s.w; i++) if (s.has(i, j) && s.has(i - 1, j) && (i * 3 + j) % 11 > 2) bg.set(i, j + Math.round(Math.sin(i * 0.11)), mix(r[1], r[2], 0.35));
    for (let k = 0; k < w / 7; k++) {
      const i = Math.round(x - w * 0.36 + k * 7);
      for (let j = y + 2; j < y + 24 + ((k * 7) % 14); j++) if (s.has(i, j)) bg.set(i, j, r[1]);
    }
  };
  for (let x = L - 20, k = 0; x < R + 60; x += 76, k++) butte(x + ((k * 23) % 30), 46 + ((k * 17) % 26), 138 - ((k * 13) % 14), mix(hex('#c98a6a'), far, 0.62));
  const red = mix(hex('#c4603e'), far, time === 'day' ? 0.08 : time === 'night' ? 0.66 : 0.32);
  butte(72, 104, 92, red);
  butte(412, 120, 104, red);
  butte(356, 34, 118, red);
  for (let x = R + 40; x > 540; x -= 150) butte(x, 90, 100, red);
  for (let x = L - 30; x < -40; x += 150) butte(x, 90, 108, red);
  // Sand, scrub, the road running at us.
  const sand = ramp('#dba468');
  floor3d(c, fg, 170, 158, (u, v, x, y) => {
    const n = Math.sin(u * 0.13 + v * 0.5) + Math.sin(u * 0.05 - v * 0.21);
    return bayer(x, y) < 0.22 + 0.14 * n ? sand[3] : bayer(x + 1, y + 2) < 0.12 - 0.08 * n ? sand[1] : sand[2];
  });
  for (let y = 170; y < B; y++) {
    const k = (y - 158) / 100;
    const w = 14 + 150 * k;
    for (let x = Math.round(240 - w); x < 240 + w; x++) fg.set(x, y, (x * 13 + y * 7) % 23 === 0 ? hex('#6a6272') : hex('#5a5262'));
    for (const s of [-1, 1]) fg.rect(240 + s * (w - 6 * k - 1), y, Math.max(1, 5 * k), 1, hex('#ece2cc'));
  }
  c.touch.push({ id: 'road', kind: 'poke', x: 190, y: 172, w: 100, h: 30 });
  c.live.push((p, m) => {
    // The centre line comes on, a dash a beat.
    const roll = mod(m.roll * 0.5, 1);
    for (let k = 0; k < 9; k++) {
      const z = (k - roll + 1) / 1.2;
      const y1 = 158 + 130 / z / 1.05;
      const y2 = 158 + 130 / (z + 0.42) / 1.05;
      for (let y = Math.round(y2); y < Math.min(B, y1); y++) if (y > 172) p.rect(240 - (y - 158) * 0.018, y, Math.max(1, (y - 158) * 0.036), 1, mix(hex('#f2cf5a'), INK, time === 'night' ? 0.45 : 0));
    }
    // Headlights now and then (or when the road's touched).
    const s = passing(m, 'road', 26, 7, 9);
    if (s < 7) {
      // All the way past us, growing as it comes.
      const z = s / 7;
      const near = z ** 3 * (B - 171) * 1.4;
      const y = 172 + near;
      const w = 1 + near * 0.225;
      const x = 244 + near;
      paint(p, box(Math.round(x - w), Math.round(y - w * 1.1), Math.round(w * 2), Math.max(2, Math.round(w * 1.1))), ramp(mix(pal.accent, INK, time === 'night' ? 0.5 : 0.1)), { sh: 1, hi: 1, line: w > 4 });
      for (const q of [-0.7, 0.7]) glowAt(p, x + w * q, y - w * 0.3, 6 + 22 * z, 5 + 14 * z, [255, 246, 206], 0.9);
    }
    if (time === 'day') for (let y = 171; y < 178; y++) for (let x = L; x < R; x += 1) if (Math.sin(x * 0.09 + m.clock * 3 + y) > 0.82) screen(p, x, y, [255, 255, 255], 0.25);
  });
  // A motel sign and gas pump on the right, telegraph poles on the left.
  for (const [x, s] of [[24, 1], [104, 0.62], [148, 0.4], [174, 0.26]] as const) {
    const y = 172 + 74 * s * s + 6;
    paint(fg, box(Math.round(x), Math.round(y - 150 * s), Math.max(1, Math.round(5 * s)), Math.round(150 * s)), ramp('#7a5644'), { sh: 1 });
    fg.rect(x - 17 * s, y - 140 * s, 39 * s, Math.max(1, 3 * s), hex('#7a5644'));
  }
  for (const [a, b] of [[24, 104], [104, 148], [148, 174]]) {
    const at = (x: number) => ({ 24: 44, 104: 118, 148: 131, 174: 145 })[x]!;
    for (let k = 0; k <= 40; k++) {
      const u = k / 40;
      bg.set(a + (b - a) * u, at(a) + (at(b) - at(a)) * u + 14 * 4 * u * (1 - u) * ((b - a) / 80), INK);
    }
  }
  paint(fg, box(424, 116, 5, 122), ramp('#8a8296'), { sh: 1, hi: 1 });
  paint(fg, box(394, 104, 70, 42), ramp(mix(pal.primary, hex('#5a3a4a'), 0.2)), { sh: 3, hi: 2 });
  c.touch.push({ id: 'motel', kind: 'flip', x: 394, y: 90, w: 78, h: 56 });
  c.live.push((p, m) => {
    const on = c.is('motel', time !== 'day');
    const a = on ? (m.on ? 0.7 + 0.3 * m.pulse : 0.9) : 0.2;
    bigText(p, 400, 110, 'MOTEL', mix(hex('#8a7a84'), [255, 236, 190], a), 3);
    p.rect(400, 129, 58, 12, mix(hex('#4a3a48'), pal.accent, a));
    bigText(p, 406, 131, 'VACANCY', [255, 250, 240], 1, a);
    bigText(p, 436, 131, ' YES', [255, 250, 240], 1, a);
    const st: Pt[] = [];
    for (let k = 0; k < 10; k++) st.push([467 + Math.sin((k * Math.PI) / 5) * (k % 2 ? 4 : 10), 98 - Math.cos((k * Math.PI) / 5) * (k % 2 ? 4 : 10)]);
    paint(p, poly(st), ramp(mix(hex('#a08a6a'), hex('#ffd84a'), a)), { sh: 1, hi: 1 });
    for (let k = 0; k < 16; k++) if (on && mod(k - Math.floor(m.t * 2), 3) === 0) p.rect(394 + (k % 8) * 10, k < 8 ? 102 : 146, 2, 2, [255, 240, 170]);
    if (on && time !== 'day') glowAt(p, 430, 124, 90, 54, mix(pal.accent, [255, 150, 120], 0.5), 0.4 * a);
  });
  // A camper parked up, with a chair and someone out front.
  const van = ramp(mix(pal.secondary, hex('#f0e6d6'), 0.25));
  paint(fg, blob([[34, 236], [32, 200], [38, 190], [120, 190], [134, 208], [136, 236]]), van, { sh: 5, hi: 2 });
  fg.rect(33, 212, 102, 4, pal.primary);
  paint(fg, box(44, 195, 22, 13), ramp('#7fa6b8'), { sh: 1, hi: 1 });
  paint(fg, box(74, 195, 18, 13), ramp('#7fa6b8'), { sh: 1, hi: 1 });
  paint(fg, poly([[102, 195], [118, 195], [128, 209], [102, 209]]), ramp('#7fa6b8'), { sh: 1, hi: 1 });
  for (const x of [54, 114]) {
    paint(fg, ell(x, 237, 9), ramp('#3a3444'), { sh: 2 });
    paint(fg, ell(x, 237, 4), ramp('#c9ced8'), { sh: 1 });
  }
  paint(fg, poly([[40, 189], [96, 189], [110, 176], [26, 176]]), ramp(pal.accent), { sh: 2, hi: 1 });
  c.touch.push({ id: 'camper', kind: 'flip', x: 32, y: 176, w: 106, h: 68 });
  if (c.is('camper', isDark(time))) {
    c.lights.push({ x: 74, y: 226, rx: 110, ry: 60, col: [255, 196, 110], a: 1 });
    c.emit.push((p) => {
      for (const [x, w] of [[45, 20], [75, 16]]) p.rect(x, 196, w, 11, [255, 224, 150]);
    });
  }
  // Cactuses, scrub, a skull, tumbleweed.
  const cactus = (x: number, y: number, s: number) => {
    const g = ramp('#4f8f5a');
    paint(fg, limb([[x, y], [x, y - 46 * s]], [6 * s, 5.4 * s]), g, { sh: 3, hi: 1 });
    paint(fg, limb([[x + 5 * s, y - 18 * s], [x + 15 * s, y - 19 * s], [x + 16 * s, y - 34 * s]], [3 * s, 3.2 * s, 2.8 * s]), g, { sh: 2, hi: 1 });
    paint(fg, limb([[x - 5 * s, y - 25 * s], [x - 13 * s, y - 26 * s], [x - 13 * s, y - 38 * s]], [2.8 * s, 3 * s, 2.6 * s]), g, { sh: 2, hi: 1 });
    for (let j = 6; j < 44 * s; j += 5) for (const u of [-2, 2]) fg.set(x + u, y - j, [240, 244, 214]);
    fg.rect(x - 2, y - 47 * s, 4, 2, pal.accent);
  };
  cactus(352, 236, 0.9);
  cactus(454, 268, 1.25);
  for (let x = R - 40; x > 520; x -= 120) cactus(x, 250, 1.1);
  for (let x = L + 30; x < -30; x += 120) cactus(x, 256, 1);
  const q = rng(c.seed + 4);
  for (let k = 0; k < 46; k++) {
    const y = 180 + q() ** 0.7 * (B - 184);
    const x = L + q() * (R - L);
    const w = 14 + (y - 158) * 1.5;
    if (Math.abs(x - 240) < w + 6) continue;
    const z = (y - 150) / 90;
    for (let j = -3; j <= 3; j++) fg.line(x, y, x + j * 2.4 * z, y - (7 - Math.abs(j)) * z, j % 2 ? hex('#8f9a5a') : hex('#a9a86a'));
  }
  c.live.push((p, m) => {
    const t = tintOf(c);
    if (time !== 'night') extra(p, 146, 244, { top: '#f0c653', bottom: '#5a6a94', skin: '#b97a52', hair: '#4a2f22', hairStyle: 'long', arms: m.energy > 0.6 ? 'one' : 'glass', shade: { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side } }, m.t, 0.5 * m.energy);
    else {
      // A campfire at night.
      const y = 262;
      for (const s of [-1, 1]) paint(p, limb([[148 - 9 * s, y], [148 + 9 * s, y - 3]], [2, 2]), ramp('#6a4030'), { sh: 1 });
      for (let k = -6; k <= 6; k++) {
        const hh = (13 - Math.abs(k) * 1.6) * (0.6 + 0.3 * Math.sin(m.clock * 7 + k) + 0.5 * m.bass * m.pulse);
        for (let j = 0; j < hh; j++) p.set(148 + k, y - 3 - j, j < hh * 0.35 ? [255, 240, 170] : j < hh * 0.7 ? [255, 170, 60] : [230, 90, 40]);
      }
      glowAt(p, 148, y - 6, 76, 50, [255, 150, 70], 0.5 + 0.2 * m.pulse);
    }
    const tx = L + mod(m.clock * 24 + 100, R - L + 60) - 30;
    const hop = m.on ? 9 * Math.abs(Math.sin(Math.PI * m.t)) : 5 * Math.abs(Math.sin(m.clock * 3));
    shadow(p, tx, 294, 8, 0.2);
    const w = t(hex('#b08a54'));
    for (let k = 0; k < 9; k++) {
      const a = k * 0.7 + m.clock * 4;
      p.line(tx + Math.cos(a) * 8, 285 - hop + Math.sin(a) * 8, tx + Math.cos(a + 2.2) * 8, 285 - hop + Math.sin(a + 2.2) * 8, k % 2 ? w : mix(w, INK, 0.3));
    }
    if (time === 'day') {
      // A hawk, turning.
      const hx = 170 + Math.cos(m.clock * 0.5) * 50;
      const hy = 62 + Math.sin(m.clock * 0.5) * 14;
      p.line(hx - 8, hy - 2, hx, hy, [80, 60, 60]);
      p.line(hx, hy, hx + 8, hy - 2, [80, 60, 60]);
    }
  });
}
