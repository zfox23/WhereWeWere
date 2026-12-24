/**
 * Band Class art — places out in space: a deck facing a black hole, another
 * by a star in a cage, a balcony on the way up from the Earth, and the yard
 * where a starship is being built. There's no day out here, so each has its
 * own: the disk's fire swells and sinks, a shutter closes over the star, the
 * sunrise crosses the Earth.
 */
import { hex, mix } from '../pixel';
import { bayer, noise, rough, screen, speck, tone, vivid } from './canvas';
import { deck, deep, edgeLight, globe, mast, railing, twinkle } from './future';
import { bar } from './lights';
import { dye, folk, tinter, tones } from './land';
import { isDark } from './scenery';
import { INK, blob, box, distance, ell, extra, glowAt, limb, mod, paint, passing, poly, ramp, shadow, within } from './stage';
const { abs, atan2, ceil, cos, floor, hypot, max, min, round, sin, sqrt, PI } = Math;
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Out here: no weather, no daylight but what the room says. */
function aboard(c, o) {
    c.dark = true;
    // (What's outside is painted as wide as the ground: it can stay as still as it likes.)
    c.beyond = 400;
    c.ambient = o.amb;
    c.figure = { ambient: o.fig, rim: { col: o.rim, a: o.rimA, side: o.side } };
    return { ambient: o.fig, rim: o.rim, a: o.rimA, side: o.side };
}
/** The rim of a great clear window, wider than anything to be seen through it: nothing crosses the view. */
function porthole(c, o) {
    const { fg } = c;
    const r = ramp(o.metal);
    for (let k = 0; k <= 1500; k++) {
        const a = PI * (0.98 + 1.04 * (k / 1500));
        for (let q = 0; q < 13; q++) {
            const [x, y] = [240 + cos(a) * (o.rx + q), o.y + sin(a) * (o.ry + q)];
            fg.rect(x, y, 2, 2, q === 0 ? mix(r[4], o.glow, 0.5) : q < 3 ? r[3] : q === 6 ? r[1] : q > 10 ? r[0] : r[2]);
        }
        if (k % 60 === 0)
            paint(fg, ell(round(240 + cos(a) * (o.rx + 7)), round(o.y + sin(a) * (o.ry + 7)), 2), r, { sh: 1, hi: 1 });
    }
}
// --- the black hole ---------------------------------------------------------------------------------
const HOLE = { x: 240, y: 104, r: 42 };
/** How far out its disk begins and ends (in its own radii), and how flat we see it. */
const [IN, OUT, FLAT] = [2.1, 5.7, 0.155];
let fire = null;
/** Every point of the disk's image: which ring of it is seen there, how far round, and how bright. Light from the far side is bent up over the hole, and some under it. */
function fireOf() {
    if (fire)
        return fire;
    const got = [];
    const r = HOLE.r;
    for (let j = -102; j <= 70; j++)
        for (let i = -round(OUT * r); i <= OUT * r; i++) {
            const d = hypot(i, j) / r;
            const a = atan2(j, i);
            const s = abs(sin(a)) ** 0.55;
            const put = (inner, outer, k, turn) => {
                const u = (d - inner) / (outer - inner);
                if (u < 0 || u > 1)
                    return false;
                // (Soft at its rim, and hard at its inner edge.)
                got.push([i, j, u * 63, mod(turn / (2 * PI), 1) * 255, k * min(1, u * 9) * (1 - u) ** 0.75]);
                return true;
            };
            const flatD = hypot(i, j / FLAT) / r;
            // The near side goes by in front of the hole.
            if (j >= 0 && flatD >= IN && flatD <= OUT) {
                const u = (flatD - IN) / (OUT - IN);
                got.push([i, j, u * 63, mod(atan2(j / FLAT, i) / (2 * PI), 1) * 255, min(1, u * 9) * (1 - u) ** 0.75]);
                continue;
            }
            if (d < 1)
                continue;
            if (j < 0 && put(IN + (1.1 - IN) * s, OUT + (2.35 - OUT) * s, 1, a))
                continue;
            if (j >= 0)
                put(IN + (1.06 - IN) * s, OUT + (1.42 - OUT) * s, 0.55, a);
        }
    const n = got.length;
    fire = { x: new Int16Array(n), y: new Int16Array(n), ring: new Uint8Array(n), turn: new Uint8Array(n), much: new Float32Array(n) };
    got.forEach(([x, y, q, t, k], i) => {
        fire.x[i] = x;
        fire.y[i] = y;
        fire.ring[i] = q;
        fire.turn[i] = t;
        fire.much[i] = k;
    });
    return fire;
}
let swirl = null;
/** Knots and streaks in the fire: 64 rings of 256, each meeting its own end. */
function swirlOf() {
    if (swirl)
        return swirl;
    swirl = new Float32Array(64 * 256);
    for (let q = 0; q < 64; q++)
        for (let k = 0; k < 256; k++) {
            const a = (k / 256) * PI * 2;
            const n = noise(cos(a) * 3 + 9, sin(a) * 3 + 9 + q * 0.16, 7) * 0.5 + noise(cos(a) * 9 + 20, sin(a) * 9 + 20 + q * 0.5, 8) * 0.3 + noise(q * 0.7, 3, 9) * 0.35;
            swirl[q * 256 + k] = 0.25 + 1.15 * max(0, n - 0.2);
        }
    return swirl;
}
/** `p.set`, for whole coordinates and a great many of them. */
function dot(p, x, y, c, a) {
    if (a < 1)
        return p.set(x, y, c, a);
    const [i, j] = [x + p.ox, y + p.oy];
    if (i < 0 || j < 0 || i >= p.w || j >= p.h)
        return;
    const k = (j * p.w + i) * 4;
    p.data[k] = c[0];
    p.data[k + 1] = c[1];
    p.data[k + 2] = c[2];
    p.data[k + 3] = 255;
}
export function blackhole(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    // The hole feeds, and then it doesn't: the fire comes up, blazes, dies back, and all but goes out.
    const HOT = {
        dawn: { cols: tones('#3a0c1c', '#8a2430', '#d85a38', '#ff9c56', '#ffd49a', '#fff6e2'), a: 0.95, amb: [176, 146, 164], fig: [232, 210, 216], rim: [255, 180, 120], gas: [hex('#1a1230'), hex('#4a2c58')], stars: 7 },
        day: { cols: tones('#5a2410', '#c0601c', '#ffa63a', '#ffd884', '#fff2cc', '#ffffff'), a: 1.3, amb: [236, 214, 190], fig: [255, 244, 228], rim: [255, 226, 160], gas: [hex('#1c1628'), hex('#57405a')], stars: 5 },
        dusk: { cols: tones('#2c0a20', '#701838', '#b83440', '#ee6a40', '#ffa868', '#ffe2ba'), a: 0.85, amb: [166, 118, 136], fig: [228, 192, 200], rim: [255, 130, 90], gas: [hex('#1c0e2c'), hex('#5a2450')], stars: 8 },
        night: { cols: tones('#14081e', '#3a1034', '#6e1e42', '#a83a48', '#dc6e54', '#ffb888'), a: 0.76, amb: [104, 96, 142], fig: [190, 184, 220], rim: [150, 176, 255], gas: [hex('#0e1232'), hex('#2c3a78')], stars: 12 },
    };
    const now = HOT[time];
    const dark = isDark(time);
    const shade = aboard(c, { amb: now.amb, fig: now.fig, rim: now.rim, rimA: 0.6, side: 1 });
    const t = tinter(c);
    c.floor = [[150, 282], [336, 284], [92, 284], [398, 284]];
    c.gear = [304, 283];
    const { x: X, y: Y, r } = HOLE;
    deep(c, { base: [5, 5, 13], gas: now.gas, a: 0.55, stars: now.stars, seed: 5, band: { y: (x) => 96 - (x - 240) * 0.2, wide: 46 }, to: B });
    // Everything behind it is seen round it: the light's bent, and what's right behind makes a ring.
    {
        const was = new Uint32Array(bg.data.buffer).slice();
        const now32 = new Uint32Array(bg.data.buffer);
        const E = r * 1.62;
        for (let j = -r * 7; j <= r * 7; j++)
            for (let i = -r * 7; i <= r * 7; i++) {
                const d = hypot(i, j);
                if (d < 1 || d > r * 7)
                    continue;
                const from = d - ((E * E) / d) * min(1, (r * 7 - d) / (r * 3));
                const [sx, sy] = [round(X + (i / d) * from + bg.ox), round(Y + (j / d) * from + bg.oy)];
                const [px, py] = [round(X + i + bg.ox), round(Y + j + bg.oy)];
                if (px < 0 || py < 0 || px >= bg.w || py >= bg.h)
                    continue;
                now32[py * bg.w + px] = was[max(0, min(bg.h - 1, sy)) * bg.w + max(0, min(bg.w - 1, sx))];
            }
        bg.circle(X, Y, r, [2, 2, 6]);
    }
    c.touch.push({ id: 'sky', kind: 'sky', x: X - 40, y: Y - 40, w: 80, h: 74, far: true });
    const f = fireOf();
    const tex = swirlOf();
    within(c, (p, m) => {
        // Its rings are the spectrum: highs at the brink, where it's hottest, and the bass far out.
        const gain = new Float32Array(64);
        const turn = new Float32Array(64);
        for (let q = 0; q < 64; q++) {
            const v = m.on ? bar(m, 10 - floor(q / 6), 11) : 0.42 + 0.08 * sin(m.clock * 0.5 + q * 0.1);
            gain[q] = now.a * (0.42 + 0.95 * v);
            turn[q] = m.clock * 60 * (1 + q * 0.05) ** -1.5 + 1000;
        }
        for (let q = 1; q < 63; q++)
            gain[q] = (gain[q - 1] + gain[q] * 2 + gain[q + 1]) / 4;
        glowAt(p, X, Y + 6, 170, 62, now.cols[3], (0.24 + 0.26 * m.bass) * now.a);
        p.circle(X, Y, r, [2, 2, 6]);
        const [from, to] = [c.from - X, c.to - X];
        const n = now.cols.length;
        for (let i = 0; i < f.x.length; i++) {
            const x = f.x[i];
            if (x < from || x > to)
                continue;
            const q = f.ring[i];
            // The side that's coming toward us is the brighter.
            const v = f.much[i] * tex[q * 256 + ((f.turn[i] + turn[q]) & 255)] * gain[q] * (1.12 - x / 320);
            if (v < 0.06)
                continue;
            const y = f.y[i];
            const k = v * (n - 0.6) + bayer(x + 400, y + 400) * 0.8 - 0.4;
            dot(p, X + x, Y + y, now.cols[k < 0 ? 0 : k > n - 1 ? n - 1 : k | 0], v > 0.4 ? 1 : v * 2.3);
        }
        // The last light that gets away: a thin ring, close round it.
        for (let k = 0; k < 230; k++) {
            const a = (k / 230) * PI * 2;
            if (sin(a) > 0.1 && sin(a) < 0.5)
                continue;
            p.set(X + cos(a) * (r + 1), Y + sin(a) * (r + 1), now.cols[n - 1], 0.45 + 0.35 * m.highs + 0.2 * m.pulse);
        }
        // And from its poles, two jets: each beat of the bass sends a knot out along them.
        for (const e of [-1, 1])
            for (let d = r + 4; d < 160; d++) {
                const y = Y + e * d;
                if (e > 0 && d < 64)
                    continue;
                const u = (d - r) / 118;
                const knot = m.on ? max(0, 1 - mod(m.t - u * 3, 1) / 0.5) ** 2 * m.bass : 0;
                const w = 1 + u * 7;
                for (let i = -round(w); i <= w; i++)
                    screen(p, X + i - e * d * 0.09, y, [130, 170, 255], (1 - abs(i) / (w + 1)) * (1 - u) * (0.16 + 0.75 * knot));
            }
    });
    within(c, (p, m) => twinkle(p, m, { from: c.from, to: c.to, y0: T + 4, y1: 200, n: 70, seed: 32, span: [L, R], at: (x, y) => hypot(x - X, (y - Y) * 1.6) > r * 5 }));
    distance(c, 0.02);
    // A world that goes round it, all sea; and another ring of people, a long way off.
    globe(bg, c, { x: -42, y: 46, r: 21, sun: [0.8, 0.3, 0.3], dark: [8, 10, 26], air: [130, 200, 255], halo: 4, face: (u, v, x, y) => tone(tones('#1c4a7a', '#2a6a9c', '#4c94bc', '#9accdc', '#f0f8fa'), 0.35 + (noise(u * 4, v * 9, 61) - 0.4) * 1.3, x, y) });
    globe(bg, c, { x: 22, y: 26, r: 7, sun: [-0.8, 0.3, 0.3], dark: [10, 9, 20], face: (u, v, x, y) => tone(tones('#5a4438', '#8a6a54', '#b89478'), 0.5 + (noise(u * 6, v * 6, 62) - 0.5), x, y) });
    const far = dye(tones('#2a2e44', '#474d68', '#737a96', '#aeb4c8'), now.amb, [8, 8, 20], 0.15);
    const RING = [536, 52];
    for (let k = 0; k < 400; k++) {
        const a = (k / 400) * PI * 2;
        const [x, y] = [RING[0] + cos(a) * 34, RING[1] + sin(a) * 11 + cos(a) * 5];
        bg.rect(x, y, 2, sin(a) > 0 ? 4 : 3, far[sin(a) > 0 ? 2 : 1]);
        bg.set(x, y, far[3]);
    }
    for (const a of [0.4, 1.9, 3.5, 5])
        bg.line(RING[0], RING[1], RING[0] + cos(a) * 33, RING[1] + sin(a) * 11 + cos(a) * 5, far[1]);
    paint(bg, box(RING[0] - 4, RING[1] - 9, 9, 19), [far[0], far[1], far[2], far[3], far[3]], { sh: 2, hi: 1 });
    within(c, (p, m) => {
        for (let k = 0; k < 22; k++) {
            const a = (k / 22) * PI * 2 + m.clock * 0.05;
            if (sin(a) < -0.1)
                continue;
            const v = 0.4 + 0.6 * (m.on ? bar(m, k % 11, 11) : 0.5);
            p.rect(RING[0] + cos(a) * 34, RING[1] + 1 + sin(a) * 11 + cos(a) * 5, 2, 1, k % 3 ? [255, 222, 150] : [140, 230, 255], v);
        }
    });
    c.touch.push({ id: 'probe', kind: 'poke', x: 350, y: 70, w: 120, h: 60, far: true });
    within(c, (p, m) => {
        // A probe goes in: round and round, slower and slower and redder and redder, drawn out into a thread. From here it never quite gets there.
        const s = passing(m, 'probe', 44, 26, 20);
        if (s >= 26)
            return;
        const u = s / 26;
        const d = r * (1.02 + 5 * (1 - u) ** 2.4);
        const a = -0.5 + 5.6 * (1 - (1 - u) ** 1.6);
        const [x, y] = [X + cos(a) * d, Y + sin(a) * d * 0.5];
        // (Behind it, it's out of sight.)
        if (sin(a) < 0 && hypot(x - X, y - Y) < r)
            return;
        const long = 2 + 15 * u ** 3;
        const [dx, dy] = [cos(a), sin(a) * 0.5];
        const col = mix([236, 244, 255], [255, 50, 40], u ** 1.6);
        for (let k = -long; k <= long; k++)
            p.set(x + dx * k, y + dy * k, col, (1 - abs(k) / (long + 1)) * (1 - max(0, u - 0.85) * 6.6));
        if (u < 0.7)
            p.rect(x - 1, y - 1, 3, 2, col);
        if (mod(m.clock, 1 + u * 3) < 0.14)
            glowAt(p, x, y, 7, 6, col, 0.9 * (1 - u));
    });
    distance(c, 0.05);
    // --- the rest of the station, behind the deck ---
    const steel = dye(tones('#262a3c', '#40465e', '#666e88', '#9aa2b8', '#ccd2e0'), now.amb);
    const truss = (y, h, every) => {
        for (let x = L; x < R; x++) {
            bg.rect(x, y, 1, 3, steel[mod(x, every) < 2 ? 1 : 3]);
            bg.set(x, y + 2, steel[1]);
            bg.rect(x, y + h, 1, 3, steel[mod(x, every) < 2 ? 0 : 2]);
            const u = mod(x, every * 2) / every;
            const k = u < 1 ? u : 2 - u;
            bg.rect(x, y + 3 + k * (h - 4), 1, 2, steel[u < 1 ? 2 : 1]);
            if (mod(x, every) < 2)
                bg.rect(x, y + 3, 1, h - 3, steel[2]);
        }
    };
    truss(206, 17, 24);
    // Radiators, and dishes turned to the thing.
    for (const x of [-170, -30, 470, 610])
        for (let k = 0; k < 4; k++) {
            paint(bg, box(x + k * 17, 180, 15, 26), [steel[0], steel[1], steel[k % 2 ? 2 : 3], steel[4], steel[4]], { sh: 2, hi: 1 });
            for (let j = 184; j < 204; j += 4)
                bg.rect(x + k * 17 + 2, j, 11, 1, steel[1]);
        }
    for (const [x, s] of [[70, 1], [404, -1]]) {
        bg.rect(x, 190, 3, 18, steel[2]);
        paint(bg, blob([[x - 15 * s, 172], [x + 2, 174], [x + 15 * s, 192], [x + 2 * s, 196], [x - 11 * s, 186]]), [steel[0], steel[1], steel[3], steel[4], steel[4]], { sh: 4, hi: 1 });
        bg.line(x, 184, x + 17 * s, 172, steel[1]);
    }
    for (let y = 246; y < B; y += 1)
        for (const x of [-60, 540])
            bg.rect(x, y, 12, 1, steel[mod(y, 16) < 2 ? 3 : 1]);
    c.rate = 0.42;
    c.liveBg.push((p, m) => {
        for (const [k, x] of [87, 387].entries()) {
            const v = m.on ? m.mids : 0.3 + 0.2 * sin(m.clock + k);
            p.rect(x, 171, 2, 2, [255, 120, 100], 0.4 + 0.6 * v);
            glowAt(p, x, 172, 9, 8, [255, 110, 90], 0.7 * v);
        }
    });
    // --- the deck ---
    const D = { y0: 236, y1: 295, half: 204, hz: 156, cols: tones('#2e3246', '#474d66', '#646c86', '#8890a6', '#b6bccc'), trim: mix(now.cols[3], hex('#8a90a8'), 0.45), glass: 0.5, seed: 90, way: [261, 286] };
    // (So wide that its rim is clear of the fire however far one looks along.)
    porthole(c, { rx: 474, ry: 270, y: 250, metal: hex('#8a92aa'), glow: now.cols[4] });
    deck(c, D);
    railing(fg, 106, 374, 239, 16, hex('#a8b0c4'), [200, 220, 255], 34);
    for (const [a, b] of [[L, 44], [436, R]])
        railing(fg, a, b, 262, 12, hex('#a8b0c4'), [200, 220, 255], 30);
    const lamps = c.is('lamps', dark);
    c.touch.push({ id: 'lamps', kind: 'flip', x: 98, y: 190, w: 24, h: 56 }, { id: 'lamps', kind: 'flip', x: 358, y: 190, w: 24, h: 56 });
    for (const x of [110, 370])
        mast(c, x, 246, 50, hex('#8a92aa'), [170, 210, 255], lamps);
    c.lights.push({ x: 240, y: 236, rx: 230, ry: 70, col: now.cols[3], a: 0.35 * now.a });
    c.live.push(edgeLight(c, D, mix(now.cols[4], vivid(pal.accent, 0.66), 0.3)));
    // Instruments: what it sounds like, drawn.
    const desk = ramp('#5c6480');
    for (const [x, w] of [[66, 44], [372, 48]]) {
        shadow(fg, x + w / 2, 261, w * 0.56, 0.3);
        paint(fg, poly([[x, 244], [x + w, 244], [x + w - 3, 260], [x + 3, 260]]), desk, { sh: 3, hi: 1 });
        paint(fg, poly([[x - 3, 245], [x + w + 3, 245], [x + w - 2, 234], [x + 2, 234]]), ramp('#7c86a4'), { sh: 2, hi: 1 });
    }
    c.touch.push({ id: 'listen', kind: 'poke', x: 62, y: 206, w: 52, h: 52 });
    c.live.push((p, m) => {
        // Its hum on one screen, all of the song on the other.
        const s = m.since('listen');
        p.rect(68, 214, 40, 19, [8, 18, 30]);
        p.rect(376, 212, 42, 21, [8, 18, 30]);
        for (let i = 0; i < 38; i++) {
            const v = (m.on ? m.bass * 6 : 1.6) * sin(i * 0.5 - m.clock * 6) + (s < 3 ? sin(i * 1.7 + m.clock * 22) * 3 * (1 - s / 3) : 0) + 2 * m.highs * sin(i * 2.3 + m.clock * 9);
            p.set(69 + i, 223 + v, [120, 255, 200]);
        }
        for (let k = 0; k < 13; k++) {
            const v = bar(m, k, 13);
            for (let j = 0; j < 8; j++)
                p.rect(378 + k * 3, 230 - j * 2, 2, 1, j < v * 8 ? (j > 5 ? now.cols[5] : now.cols[3]) : [30, 40, 58]);
        }
        for (const [x, w] of [[67, 42], [375, 44]])
            for (const [a, b, ww, hh] of [[x, 212, w, 1], [x, 234, w, 1], [x, 212, 1, 22], [x + w, 212, 1, 23]])
                p.rect(a, b, ww, hh, t(hex('#98a2bc')));
        glowAt(p, 88, 226, 34, 22, [100, 255, 200], 0.28);
        glowAt(p, 397, 226, 36, 22, now.cols[3], 0.3);
        for (let k = 0; k < 12; k++)
            p.rect(68 + (k % 6) * 7, 238 + floor(k / 6) * 3, 3, 1, mod(k * 5 + floor(m.t), 4) ? [70, 84, 110] : [255, 210, 120]);
        extra(p, 142, 252, { top: '#e8e4ee', bottom: '#3c4260', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'bun', arms: 'glass', shade }, m.t, 0.5 * m.energy, m.pace);
        extra(p, 344, 253, { top: '#4f6fa8', bottom: '#2c3048', skin: '#f0c8a8', hair: '#d8d4dc', hairStyle: 'short', arms: m.energy > 0.55 ? 'one' : 'fold', shade }, m.t + 1, 0.5 * m.energy, m.pace);
    });
    // Two clocks: here, and at home, where years go by.
    paint(fg, box(-104, 196, 62, 36), ramp('#454c68'), { sh: 3, hi: 2 });
    for (const x of [-98, -50])
        fg.rect(x, 232, 3, 30, hex('#5c6480'));
    c.touch.push({ id: 'clocks', kind: 'poke', x: -106, y: 194, w: 66, h: 40 });
    c.live.push((p, m) => {
        const s = m.since('clocks');
        const run = m.clock * 0.35 + (s < 5 ? 40 * s : 0);
        p.rect(-101, 199, 56, 13, [14, 16, 30]);
        p.rect(-101, 215, 56, 13, [14, 16, 30]);
        const two = (v) => String(floor(v)).padStart(2, '0');
        p.text(-98, 203, `HERE  ${two(mod(m.clock / 60 + 21, 24))}:${two(mod(m.clock, 60))}`, [255, 200, 120]);
        p.text(-98, 219, `HOME  ${2300 + floor(mod(run, 700))}`, [130, 230, 255]);
        glowAt(p, -73, 213, 42, 26, [150, 190, 255], 0.22);
    });
    // A great telescope on the right, and somebody on a stool with an eye to it.
    shadow(fg, 548, 264, 44, 0.3);
    paint(fg, poly([[530, 264], [540, 236], [556, 236], [566, 264]]), ramp('#5c6480'), { sh: 4, hi: 1 });
    paint(fg, limb([[584, 246], [548, 224], [500, 194]], [6, 9, 12]), ramp('#c8cede'), { sh: 6, hi: 2 });
    paint(fg, limb([[504, 190], [494, 204]], [4, 4]), ramp(pal.accent), { sh: 2, hi: 1 });
    paint(fg, limb([[584, 246], [594, 252]], [3, 2.4]), ramp('#3c4260'), { sh: 1, hi: 1 });
    paint(fg, ell(548, 228, 8), ramp(pal.accent), { sh: 2, hi: 1 });
    c.touch.push({ id: 'scope', kind: 'poke', x: 488, y: 182, w: 104, h: 80 });
    c.live.push((p, m) => {
        const s = m.since('scope');
        extra(p, 604, 266, { top: '#b85a7a', bottom: '#3c4260', skin: '#c98f68', hair: '#c8662c', hairStyle: 'long', arms: s < 3 ? 'up' : 'fold', shade }, m.t, 0.5 * m.energy, m.pace);
        if (s < 2)
            for (let k = 0; k < 40; k++)
                screen(p, 498 - k * 2.2, 196 - k * 1.5, [255, 240, 200], (1 - s / 2) * (1 - k / 40));
        p.set(548, 228, [255, 250, 226], 0.4 + 0.6 * m.pulse);
    });
    closeRails(c, hex('#6a7290'), now.cols[3]);
}
/** Close to: a post and its cable, on either side. */
function closeRails(c, metal, lamp) {
    const { close, edge, B } = c;
    const r = ramp(metal);
    for (const e of [-1, 1]) {
        const x = e < 0 ? edge.l : edge.r;
        paint(close, limb([[x - e * 8, B + 4], [x - e * 14, B - 62], [x - e * 14, B - 78]], [6, 5, 4]), r, { sh: 3, hi: 1 });
        paint(close, limb([[x - e * 14, B - 72], [x - e * 50, B - 46], [x - e * 96, B - 40]], [2, 2, 2]), r, { sh: 1, hi: 1, line: false });
        paint(close, limb([[x + e * 20, B - 60], [x - e * 14, B - 72]], [2, 2]), r, { sh: 1, hi: 1, line: false });
        paint(close, ell(round(x - e * 14), round(B - 82), 6, 5), ramp(lamp), { sh: 1, hi: 2 });
        paint(close, box(round(x - e * 98) - 4, round(B - 44), 8, 48), r, { sh: 2, hi: 1 });
    }
}
// --- the star in its cage --------------------------------------------------------------------------
const STAR = { x: 240, y: 98, r: 60 };
export function dyson(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    // The shutter's the clock: wide open at noon, a crack at night.
    const hours = {
        dawn: { open: 88, amb: [226, 176, 142], fig: [250, 220, 196], rim: [255, 196, 110], heat: 0.8 },
        day: { open: 132, amb: [255, 228, 188], fig: [255, 244, 222], rim: [255, 236, 170], heat: 1 },
        dusk: { open: 62, amb: [190, 122, 112], fig: [238, 194, 178], rim: [255, 150, 80], heat: 0.66 },
        night: { open: 27, amb: [104, 88, 132], fig: [196, 180, 212], rim: [255, 170, 90], heat: 0.42 },
    };
    const now = hours[time];
    const dark = isDark(time);
    const shade = aboard(c, { amb: now.amb, fig: now.fig, rim: now.rim, rimA: 0.65, side: 1 });
    const t = tinter(c);
    c.floor = [[150, 282], [336, 284], [92, 284], [398, 284]];
    c.gear = [304, 283];
    const { x: X, y: Y, r } = STAR;
    deep(c, { base: [15, 9, 32], gas: [hex('#2e1a50'), hex('#8a3c58')], a: 0.75, stars: 5, seed: 11, to: B });
    // Light in the dust all round it.
    for (let y = T; y < min(B, 300); y++)
        for (let x = L; x < R; x++) {
            const d = hypot(x - X, y - Y) / 300;
            if (d < 1)
                screen(bg, x, y, [255, 150, 60], floor((1 - d) ** 2.2 * 10 * now.heat + bayer(x, y)) / 10 * 0.85);
        }
    c.touch.push({ id: 'sky', kind: 'sky', x: X - 44, y: Y - 44, w: 88, h: 88, far: true });
    const FIRE = tones('#c8380c', '#f0681c', '#ff9a30', '#ffc454', '#ffe490', '#fffbe0');
    c.touch.push({ id: 'flare', kind: 'poke', x: X + 44, y: Y - 44, w: 60, h: 88, far: true });
    within(c, (p, m) => {
        // The star: grains of fire rising and sinking with the middle of the song.
        glowAt(p, X, Y, 124, 112, [255, 196, 104], 0.6 * now.heat + 0.2 * m.pulse + 0.1);
        for (let j = -r; j <= r; j += 1)
            for (let i = -r; i <= r; i += 1) {
                const d = (i * i + j * j) / (r * r);
                if (d > 1)
                    continue;
                const cell = GRAIN[((j + 64 + floor(m.clock * 1.3)) & 127) * 128 + ((i + 64 + (((j >> 3) & 1) ? 1 : -1) * floor(m.clock * 1.7)) & 127)];
                const v = 0.92 - d * d * 0.62 + (cell - 0.5) * (0.5 + 0.7 * m.mids);
                dot(p, X + i, Y + j, tone(FIRE, v, X + i, Y + j), 1);
            }
        // Loops of fire stand up at its edge: the bass lifts them.
        const s = m.since('flare');
        for (let k = 0; k < 7; k++) {
            const a = k * 0.9 + 0.35 + sin(m.clock * 0.05 + k) * 0.1;
            const v = (m.on ? 0.25 + 0.75 * bar(m, k % 3, 9) : 0.35 + 0.15 * sin(m.clock * 0.6 + k * 2)) + (k === 0 && s < 4 ? 1.8 * sin((s / 4) * PI) : 0);
            const tall = 7 + 17 * v;
            const wide = 0.13 + 0.04 * (k % 3);
            for (let q = 0; q <= 46; q++) {
                const u = (q / 46) * PI;
                const rr = r - 1 + sin(u) * tall;
                const at = a - cos(u) * wide;
                const [x, y] = [X + cos(at) * rr, Y + sin(at) * rr];
                p.rect(x, y, 2, 2, mix([255, 110, 50], [255, 220, 140], sin(u)), 0.75);
                if (q % 9 === 0)
                    glowAt(p, x, y, 7, 7, [255, 120, 50], 0.45 * v);
            }
        }
    });
    distance(c, 0.02);
    // --- the far wall of the cage: hexagons, each a plate as big as a world, bright where it faces the fire ---
    const PLATE = tones('#241638', '#4a2a5a', '#8a4660', '#d07848', '#f6b452', '#ffe696');
    const hexes = [];
    const size = 21;
    for (let row = -9; row < 16; row++)
        for (let col = -20; col < 24; col++) {
            const [gx, gy] = [(col + (row & 1) / 2) * size, row * size * 0.86];
            // We're inside it: further from the middle, it curves round toward us.
            const g = hypot(gx, gy);
            const k = 1 + (g / 330) ** 2 * 0.7;
            const [x, y] = [X + gx * k, Y + gy * k];
            if (x < L - 40 || x > R + 40 || y < T - 40 || y > 290)
                continue;
            const built = noise(col * 0.35 + 9, row * 0.4 + 9, 13);
            if (built < 0.4 && g > 90)
                continue;
            if (g < 100)
                continue;
            hexes.push({ x, y, d: g, a: k });
            const s = (size * 0.5 - 1.2) * k;
            for (let j = -ceil(s * 1.16); j <= s * 1.16; j++)
                for (let i = -ceil(s); i <= s; i++) {
                    if (abs(j) > s * 1.16 - abs(i) * 0.58)
                        continue;
                    const rim = abs(i) > s - 1.6 || abs(j) > s * 1.16 - abs(i) * 0.58 - 1.6;
                    const away = clamp(g / 380);
                    // Lit on the side toward the star, and by it.
                    const lean = -(i * gx + j * gy) / (g * s);
                    const v = (1 - away) * 0.85 * now.heat + lean * 0.16 + (rim ? 0.16 : 0) + (speck(col, row, 14) - 0.5) * 0.14 + (mod(round(i), 5) === 0 || mod(round(j), 5) === 0 ? -0.1 : 0);
                    bg.set(x + i, y + j, tone(PLATE, v, round(x + i), round(y + j)));
                }
        }
    within(c, (p, m) => {
        // Each plate drinks the light: they fill, ring by ring, from the low notes near the star to the highs at the edge.
        for (const [k, q] of hexes.entries()) {
            if (q.x < c.from - 6 || q.x > c.to + 6)
                continue;
            const band = min(8, floor((q.d - 90) / 34));
            const v = m.on ? bar(m, band, 9) * (0.5 + 0.5 * speck(k, floor(m.t / 2), 15)) : 0.18 + 0.14 * sin(m.clock * 0.7 + k);
            if (v < 0.2)
                continue;
            const col = k % 5 === 0 ? vivid(pal.accent, 0.66) : [255, 222, 130];
            p.rect(q.x - 2, q.y - 2, 4, 4, mix(col, [255, 255, 255], 0.35), v);
            if (k % 2 === 0 && v > 0.45)
                glowAt(p, q.x, q.y, 12, 12, col, v * 0.55);
        }
    });
    distance(c, 0.03);
    // --- the shutter: eight blades that slide in over it ---
    const blade = tones('#1a1030', '#30204a', '#543458', '#8c5054', '#d08a48', '#ffd282');
    const [near, wide] = [now.open, 262];
    for (let y = floor(Y - wide); y < Y + wide; y++)
        for (let x = floor(X - wide * 1.25); x < X + wide * 1.25; x++) {
            const [i, j] = [(x - X) / 1.18, y - Y];
            const d = hypot(i, j);
            const a = atan2(j, i);
            // (Each blade's inner edge is straight, and leans.)
            const n = 8;
            const turn = now.open * 0.006;
            const u = mod(a + turn, (2 * PI) / n) - PI / n;
            const edge = near / max(0.2, cos(u - 0.24));
            if (d < edge || d > near + 58)
                continue;
            const id = floor(mod(a + turn, 2 * PI) / ((2 * PI) / n));
            const ang = u / (PI / n);
            const rim = d - edge;
            const v = rim < 2.4 ? 1 : clamp(0.62 - rim / 46) * now.heat + (abs(ang) > 0.95 ? 0.26 : ang > 0.8 ? -0.14 : 0) + (mod(rim, 13) < 1.2 ? 0.14 : 0) + (speck(id, floor(rim / 13), 16) - 0.5) * 0.12 + 0.08;
            bg.set(x, y, tone(blade, v, x, y));
        }
    // And the ring they slide in.
    for (let k = 0; k < 1500; k++) {
        const a = (k / 1500) * PI * 2;
        for (let q = 0; q < 6; q++) {
            const rr = near + 57 + q;
            bg.set(X + cos(a) * rr * 1.18, Y + sin(a) * rr, blade[q === 0 ? 4 : q < 4 ? (k % 24 < 2 ? 1 : 3) : 1]);
        }
    }
    within(c, (p, m) => {
        // Lamps round the ring: a lap of it to eight beats.
        for (let k = 0; k < 32; k++) {
            const a = (k / 32) * PI * 2;
            const rr = near + 60;
            const run = max(0, 1 - mod(k - m.roll * 4, 32) / 9);
            const [x, y] = [X + cos(a) * rr * 1.18, Y + sin(a) * rr];
            p.rect(x - 1, y - 1, 2, 2, mix([255, 150, 70], [255, 250, 226], run), 0.35 + 0.65 * run);
            if (run > 0.3)
                glowAt(p, x, y, 9, 9, [255, 190, 100], run * 0.8);
        }
        // Hundreds of ships at work. They keep their own hours.
        for (let k = 0; k < 90; k++) {
            const a = speck(k, 1, 17) * PI * 2 + m.clock * (0.012 + 0.02 * speck(k, 2, 17)) * (k % 2 ? 1 : -1);
            const rr = near + 20 + speck(k, 3, 17) * 150;
            const [x, y] = [X + cos(a) * rr * 1.3, Y + sin(a) * rr * 0.75];
            if (y > 236)
                continue;
            p.rect(x, y, k % 6 ? 1 : 2, 1, k % 3 ? [255, 244, 214] : [120, 220, 255], 0.85);
        }
        // One of them with a new plate in tow.
        const s = mod(m.clock * 6, R - L + 160);
        const [x, y] = [L - 60 + s, 40 + s * 0.05];
        paint(p, poly([[x - 9, y - 3], [x + 6, y - 3], [x + 12, y], [x + 6, y + 4], [x - 9, y + 4]]), ramp(t(hex('#d8ccc4'))), { sh: 2, hi: 1 });
        p.line(x - 9, y, x - 24, y, [255, 230, 180], 0.7);
        paint(p, poly([[x - 32, y - 8], [x - 24, y - 4], [x - 24, y + 4], [x - 32, y + 8], [x - 40, y + 4], [x - 40, y - 4]]), ramp(t(hex('#e8a848'))), { sh: 2, hi: 1 });
        glowAt(p, x - 10, y, 7, 6, [120, 200, 255], 0.7);
    });
    distance(c, 0.05);
    // --- the girders this deck hangs from, in the light ---
    const steel = dye(tones('#2a1c24', '#4c343a', '#7a5650', '#b48a6c', '#ecc898'), now.amb);
    const beam = (a, b, w, lit) => {
        const n = ceil(hypot(b[0] - a[0], b[1] - a[1]));
        const [dx, dy] = [(b[0] - a[0]) / n, (b[1] - a[1]) / n];
        for (let k = 0; k < n; k++)
            for (let e = -w; e <= w; e += 0.5) {
                const edge = abs(e) > w - 1.4;
                const lace = abs(mod(k, w * 4) / (w * 2) - 1) * 2 - 1;
                if (!edge && abs(e / w - lace) > 0.3)
                    continue;
                bg.set(a[0] + dx * k - dy * e, a[1] + dy * k + dx * e, steel[edge ? (e * lit > 0 ? 4 : 1) : 2]);
            }
    };
    beam([-150, B], [-60, -30], 9, 1);
    beam([-60, 120], [70, 236], 6, -1);
    beam([628, B], [548, -30], 9, -1);
    beam([548, 120], [410, 236], 6, -1);
    for (let x = L; x < R; x++) {
        const y = 214 + ((x - 240) / 300) ** 2 * 16;
        bg.rect(x, y, 1, 4, steel[mod(x, 30) < 3 ? 1 : 3]);
        bg.rect(x, y, 1, 1, steel[4]);
        bg.rect(x, y + 18, 1, 4, steel[mod(x, 30) < 3 ? 0 : 2]);
        const u = abs(mod(x, 36) / 18 - 1);
        bg.rect(x, y + 4 + u * 13, 1, 2, steel[2]);
    }
    for (const [k, x] of [-120, -22, 62, 420, 502, 596].entries()) {
        // Collectors, their faces turned up to it.
        bg.rect(x, 196, 3, 22, steel[2]);
        paint(bg, poly([[x - 20, 194 - (k < 3 ? 8 : 0)], [x + 20, 194 - (k < 3 ? 0 : 8)], [x + 20, 199 - (k < 3 ? 0 : 8)], [x - 20, 199 - (k < 3 ? 8 : 0)]]), [steel[0], steel[1], hex('#e8a040'), hex('#ffd070'), hex('#fff0b0')], { sh: 1, hi: 1 });
    }
    for (let y = 246; y < B; y++)
        for (const x of [90, 380])
            bg.rect(x, y, 10, 1, steel[mod(y, 14) < 2 ? 4 : 2]);
    c.rate = 0.4;
    // --- the deck ---
    const D = { y0: 236, y1: 295, half: 206, hz: 156, cols: tones('#4a3434', '#6e504a', '#977262', '#bd9880', '#e0c2a4'), trim: hex('#e0963c'), seed: 91, way: [261, 286] };
    D.plate = (u, v, x, y) => (abs(mod(u + v * 1.6, 68) - 34) < 1.1 && v > 62 ? null : v > 72 || v < 44.6 ? (mod(u + v * 3, 20) < 10 ? mix(hex('#e8b040'), INK, 0.08) : hex('#3c2c30')) : hypot(u * 0.7, (v - 57) * 3) < 9 && speck(x, y, 92) > 0.15 ? mix(pal.accent, D.cols[2], 0.4) : null);
    deck(c, D);
    // Two posts hold up a shield of air between them, or nobody could look: a shimmer, and nothing in the way.
    const shield = c.is('shield', time === 'day' || time === 'dawn');
    for (const x of [98, 378]) {
        paint(fg, poly([[x - 5, 244], [x - 3, 176], [x + 3, 176], [x + 5, 244]]), ramp('#a8805c'), { sh: 3, hi: 1 });
        paint(fg, ell(x, 172, 6), ramp(shield ? '#9ae8ff' : '#6a5048'), { sh: 2, hi: 2 });
    }
    c.touch.push({ id: 'shield', kind: 'flip', x: 86, y: 162, w: 24, h: 84 }, { id: 'shield', kind: 'flip', x: 366, y: 162, w: 24, h: 84 });
    if (shield)
        c.live.push((p, m) => {
            for (const x of [98, 378])
                glowAt(p, x, 172, 22, 20, [120, 226, 255], 0.5 + 0.4 * m.pulse);
            for (let x = max(100, c.from); x < min(377, c.to); x++) {
                const y = 172 - 5 * sin(((x - 98) / 280) * PI) + 1.6 * sin(x * 0.11 + m.clock * 3) * (0.4 + m.highs);
                screen(p, x, y, [150, 236, 255], 0.55);
                screen(p, x, y + 1, [120, 200, 255], 0.3);
                for (let j = 6; j < 62; j += 7)
                    if (mod(x + j * 3 - floor(m.clock * 16), 46) < 7)
                        screen(p, x, y + j, [130, 220, 255], 0.2);
            }
        });
    railing(fg, 104, 376, 239, 15, hex('#c8a078'), [255, 210, 140], 34);
    for (const [a, b] of [[L, 44], [436, R]])
        railing(fg, a, b, 262, 12, hex('#c8a078'), [255, 210, 140], 30);
    c.lights.push({ x: 240, y: 238, rx: 240, ry: 70, col: [255, 180, 90], a: 0.5 * now.heat });
    c.live.push(edgeLight(c, D, [255, 190, 90]));
    // A dial for how much of the star they've caught, and who reads it.
    shadow(fg, -72, 263, 40, 0.3);
    paint(fg, blob([[-106, 262], [-106, 214], [-98, 204], [-46, 204], [-38, 214], [-38, 262]], 4), ramp('#7a5a50'), { sh: 5, hi: 2 });
    c.touch.push({ id: 'dial', kind: 'poke', x: -108, y: 202, w: 72, h: 60 });
    const batteries = [[446, 252], [470, 252], [494, 252]];
    for (const [x, y] of batteries) {
        shadow(fg, x + 9, y + 10, 13, 0.3);
        paint(fg, blob([[x, y + 9], [x, y - 32], [x + 4, y - 37], [x + 14, y - 37], [x + 18, y - 32], [x + 18, y + 9]], 4), ramp('#8a6a5c'), { sh: 3, hi: 2 });
        fg.rect(x + 4, y - 30, 10, 34, hex('#2a1a20'));
    }
    c.touch.push({ id: 'cells', kind: 'poke', x: 444, y: 212, w: 72, h: 50 });
    c.live.push((p, m) => {
        const s = m.since('dial');
        p.circle(-72, 228, 18, [30, 18, 26]);
        const v = s < 3 ? 1 - s / 3 : m.on ? m.energy : 0.35 + 0.1 * sin(m.clock * 0.6);
        for (let k = 0; k <= 26; k++) {
            const a = PI * (0.85 + 1.3 * (k / 26));
            p.rect(-72 + cos(a) * 15, 228 + sin(a) * 15, 2, 2, k / 26 < v ? mix([255, 170, 60], [255, 250, 220], k / 26) : [84, 54, 50]);
        }
        const a = PI * (0.85 + 1.3 * v);
        p.line(-72, 228, -72 + cos(a) * 12, 228 + sin(a) * 12, [255, 90, 60]);
        p.text(-81, 250, '61.8', [255, 210, 130]);
        glowAt(p, -72, 228, 32, 30, [255, 180, 80], 0.25 + 0.3 * v);
        // The cells fill: one for the lows, one for the middle, one for the highs.
        const full = [m.bass, m.mids, m.highs];
        const e = m.since('cells');
        batteries.forEach(([x, y], k) => {
            const u = e < 2 ? 1 : m.on ? full[k] : 0.3 + 0.1 * sin(m.clock + k);
            const col = [vivid(hex('#ff6a3a'), 0.6), [255, 210, 90], [140, 236, 255]][k];
            for (let j = 0; j < 8; j++)
                p.rect(x + 5, y + 1 - j * 4, 8, 3, j < u * 8 ? mix(col, [255, 255, 255], j / 14) : [70, 44, 46]);
            glowAt(p, x + 9, y - 14, 22, 26, col, 0.15 + 0.5 * u);
        });
        extra(p, -20, 262, { top: '#e8a040', bottom: '#4a3a44', skin: '#8d5636', hair: '#2b2333', hairStyle: 'cap', arms: 'glass', shade }, m.t, 0.5 * m.energy, m.pace);
        extra(p, 142, 252, { top: '#f0ece4', bottom: '#5a4450', skin: '#eec1a0', hair: '#5a2e24', hairStyle: 'long', arms: m.energy > 0.55 ? 'up' : 'down', shade }, m.t + 1, 0.6 * m.energy, m.pace);
        extra(p, 540, 263, { top: '#c8503a', bottom: '#3a3040', skin: '#c98f68', hair: '#a3a3ab', hairStyle: 'short', arms: 'fold', shade }, m.t, 0.5 * m.energy, m.pace);
    });
    // A lifter, resting between plates.
    c.touch.push({ id: 'lifter', kind: 'poke', x: 562, y: 196, w: 70, h: 68 });
    shadow(fg, 596, 265, 34, 0.32);
    c.live.push((p, m) => {
        const s = m.since('lifter');
        const up = s < 3 ? sin((s / 3) * PI) * 16 : (m.on ? 2 * m.dip * m.bass : 0);
        const y = 244 - up;
        const body = ramp(t(hex('#e8a83c')));
        for (const e of [-1, 1]) {
            paint(p, limb([[596 + e * 14, y], [596 + e * 24, y + 10], [596 + e * 20, 264]], [4, 3.4, 3]), ramp(t(hex('#6a5058'))), { sh: 1, hi: 1 });
            paint(p, limb([[596 + e * 16, y - 18], [596 + e * 31, y - 14], [596 + e * 30, y + 4]], [4, 3.4, 3]), body, { sh: 1, hi: 1 });
        }
        paint(p, blob([[578, y + 4], [576, y - 22], [586, y - 34], [606, y - 34], [616, y - 22], [614, y + 4]], 4), body, { sh: 5, hi: 2 });
        paint(p, box(585, round(y - 27), 22, 11), ramp(hex('#2a2230')), { sh: 0, hi: 0 });
        for (const e of [-5, 4])
            p.rect(596 + e, y - 24, 3, mod(m.clock + 2, 5) < 0.2 ? 1 : 5, [255, 214, 110]);
        glowAt(p, 596, y - 22, 20, 14, [255, 200, 90], 0.4);
        if (up > 3)
            for (const e of [-1, 1])
                glowAt(p, 596 + e * 20, 266, 14, 8, [130, 210, 255], 0.7);
    });
    closeRails(c, hex('#9a7058'), [255, 206, 120]);
    void dark;
}
/** Grain for the face of a star, 128 by 128, meeting its own edges. */
const GRAIN = (() => {
    const g = new Float32Array(128 * 128);
    const wrap = (x, y, n, s) => {
        const [u, v] = [(x / 128) * n, (y / 128) * n];
        const [i, j] = [floor(u), floor(v)];
        const e = (q) => q * q * (3 - 2 * q);
        const at = (a, b) => speck(mod(a, n), mod(b, n), s);
        const [fu, fv] = [e(u - i), e(v - j)];
        return (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv;
    };
    for (let y = 0; y < 128; y++)
        for (let x = 0; x < 128; x++)
            g[y * 128 + x] = 0.2 * wrap(x, y, 8, 1) + 0.5 * wrap(x, y, 24, 2) + 0.3 * wrap(x, y, 54, 3);
    return g;
})();
// --- on the way up ------------------------------------------------------------------------------------
export function elevator(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    // Sunrise goes across the Earth under us, then the whole of it is day, then the cities come on.
    const hours = {
        dawn: { sun: [-0.86, -0.5, 0.12], amb: [206, 176, 186], fig: [244, 222, 222], rim: [255, 200, 140], side: -1, sky: [hex('#0a0c24'), hex('#3a2c58')], stars: 6 },
        day: { sun: [0.1, -0.5, 0.85], amb: [240, 244, 252], fig: [250, 250, 255], rim: [220, 240, 255], side: 1, sky: [hex('#060a20'), hex('#1c3a70')], stars: 2.5 },
        dusk: { sun: [0.86, -0.48, 0.1], amb: [190, 146, 166], fig: [236, 200, 206], rim: [255, 160, 110], side: 1, sky: [hex('#0a0820'), hex('#4c2650')], stars: 6 },
        night: { sun: [0.3, 0.3, -1], amb: [100, 108, 158], fig: [184, 190, 230], rim: [130, 200, 255], side: 1, sky: [hex('#04050f'), hex('#141c48')], stars: 12 },
    };
    const now = hours[time];
    const dark = isDark(time);
    const shade = aboard(c, { amb: now.amb, fig: now.fig, rim: now.rim, rimA: 0.55, side: now.side });
    const t = tinter(c);
    c.floor = [[150, 282], [330, 284], [92, 284], [398, 286]];
    c.gear = [302, 283];
    deep(c, { base: now.sky[0], gas: now.sky, a: 0.3, stars: now.stars, seed: 21, band: dark ? { y: (x) => 50 + (x - 240) * 0.24, wide: 40 } : undefined, to: B });
    // The Moon, and it's nearer than it was.
    globe(bg, c, { x: 86, y: 46, r: 19, sun: time === 'night' ? [0.3, -0.1, 1] : now.sun[0] > 0.5 ? [1, -0.2, 0.3] : [-1, -0.2, 0.45], dark: mix(now.sky[0], [40, 44, 70], 0.4), face: (u, v, x, y) => tone(tones('#8a8a94', '#b4b2b6', '#d8d4d0', '#f4f0e8'), 0.62 - max(0, noise(u * 3.2 + 4, v * 3.2 + 1, 22) - 0.5) * 1.6 + (noise(u * 11, v * 11, 23) - 0.5) * 0.4, x, y) });
    within(c, (p, m) => twinkle(p, m, { from: c.from, to: c.to, y0: T + 4, y1: 120, n: 60, seed: 33, span: [L, R] }));
    distance(c, 0.02);
    // --- the Earth ---
    const E = { x: 226, y: 146 + 640, r: 640 };
    const seaC = tones('#0c2a5c', '#14407c', '#1e5a9c', '#3880b8', '#6cb0d0');
    const land = tones('#1e4a2c', '#357038', '#5c9448', '#98ac58', '#d8c488');
    const lights = [];
    const glints = [];
    const len = hypot(...now.sun);
    const [sx, sy, sz] = now.sun.map((v) => v / len);
    const limb0 = (x) => E.y - sqrt(max(0, E.r ** 2 - (x - E.x) ** 2));
    for (let x = L; x < R; x++) {
        const top = floor(limb0(x));
        for (let y = top; y < B; y++) {
            const [i, j] = [(x - E.x) / E.r, (y - E.y) / E.r];
            const z = sqrt(max(0, 1 - i * i - j * j));
            // Where that is on the ground: things crowd together toward the edge.
            const [u, v] = [i * 9, z * 11];
            const n = rough(u * 0.55 + 3.2, v * 0.55 + 1.4, 24, 6);
            const cl = rough(u * 1.1 + 2 * noise(u, v, 26), v * 1.7 + 9, 25, 6);
            const isLand = n > 0.55;
            let col = isLand ? tone(land, 0.5 + (n - 0.6) * 4.4 + (noise(u * 6, v * 9, 27) - 0.5) * 0.7, x, y) : tone(seaC, 0.42 + (0.55 - n) * -3 + (noise(u * 3, v * 8, 28) - 0.5) * 0.3 + 0.25, x, y);
            const cover = clamp((cl - 0.52) * 7);
            if (cover > bayer(x, y) * 0.9)
                col = mix(col, tone(tones('#a8bcd4', '#d0dcea', '#f0f6fa', '#ffffff'), 0.35 + cover * 0.6, x, y), 0.5 + cover * 0.5);
            const lit = clamp((i * sx + j * sy + z * sz) * 2.6 + (time === 'night' ? 0 : 0.18));
            const k = floor(lit * 9 + bayer(x, y)) / 9;
            const night = mix([5, 9, 28], col, 0.12);
            // By the edge of the light, it's sunset down there.
            const low = max(0, 1 - abs(lit - 0.16) / 0.16);
            col = mix(mix(night, col, min(1, k)), [255, 130, 80], low * 0.34);
            if (k < 0.3 && isLand && noise(u * 3.4, v * 4.2, 29) > 0.52 && speck(x, y, 30) < 0.11 && cover < 0.6) {
                lights.push([x, y, noise(u, v, 31)]);
                col = [255, 206, 124];
            }
            if (!isLand && cover < 0.3 && k > 0.5 && y < 262 && speck(x, y, 37) < 0.006)
                glints.push([x, y]);
            const d = E.r - hypot(x - E.x, y - E.y);
            col = mix(col, mix([110, 180, 255], [255, 170, 120], low * 0.6), max(0, 1 - d / 26) ** 1.6 * (0.22 + 0.68 * min(1, lit * 1.5)));
            bg.set(x, y, col);
        }
        // Its air, thinner and thinner.
        const lit = clamp((((x - E.x) / E.r) * sx - 0.96 * sy) * 2.6 + 0.34 + (time === 'day' ? 0.5 : 0));
        for (let g = 1; g < 24; g++)
            screen(bg, x, top - g, mix([90, 170, 255], [255, 150, 90], time === 'dawn' || time === 'dusk' ? max(0, 0.7 - g / 14) : 0), (1 - g / 24) ** 2.2 * (0.12 + 0.75 * lit));
    }
    c.touch.push({ id: 'sky', kind: 'sky', x: 130, y: 150, w: 190, h: 50, far: true });
    if (time === 'dawn' || time === 'dusk')
        within(c, (p, m) => {
            const x = time === 'dawn' ? 26 : 452;
            const y = limb0(x) - 3;
            const v = 0.85 + 0.15 * m.pulse;
            glowAt(p, x, y, 150, 74, time === 'dawn' ? [255, 206, 150] : [255, 140, 90], 0.8 * v);
            glowAt(p, x, y, 40, 34, [255, 250, 230], 0.95);
            p.circle(x, y, 5, [255, 254, 244]);
            for (const e of [-1, 1])
                for (let d = 5; d < 110; d++)
                    screen(p, x + e * d, y - d * 0.02 * e, [255, 220, 170], 0.7 * v * (1 - d / 110) ** 2);
        });
    within(c, (p, m) => {
        // Northern lights along its edge play the middle of the song; storms answer the lows; and the cities, the beat.
        const aur = time === 'day' ? 0 : time === 'night' ? 1 : 0.5;
        if (aur)
            for (let x = max(c.from, 250); x < min(c.to, 620); x++) {
                const k = (x - 250) / 41;
                const f = k - floor(k);
                const v = m.on ? bar(m, 2 + floor(k) % 6, 9) * (1 - f) + bar(m, 2 + (floor(k) + 1) % 6, 9) * f : 0.3;
                const y = limb0(x) - 5 + 2.4 * sin(x * 0.05 + m.clock * 0.3);
                const pleat = 0.65 + 0.35 * sin(x * 0.5 + 2 * sin(x * 0.06 + m.clock * 0.4));
                const fade = min(1, (x - 250) / 60) * min(1, (620 - x) / 60);
                const tall = 7 + 17 * v;
                for (let j = 0; j < tall; j++)
                    screen(p, x, y - j, j < tall * 0.6 ? [90, 255, 170] : [170, 110, 255], aur * fade * pleat * (0.25 + 0.6 * v) * (1 - j / tall));
            }
        for (const [k, [x, y]] of [[70, 206], [160, 178], [330, 190], [470, 214], [-60, 232], [560, 236]].entries()) {
            const v = m.on ? (mod(floor(m.t / 2), 6) === k ? max(0, 1 - mod(m.t, 2) / 1.5) ** 2 * m.bass : 0) : max(0, sin(m.clock * 0.8 + k * 1.7)) ** 16;
            if (v > 0.04)
                glowAt(p, x, y, 20, 8, [214, 226, 255], v * (time === 'day' ? 0.4 : 0.9));
        }
        // By day the sea has the highs: the sun on it, here and there and gone.
        for (const [k, [x, y]] of glints.entries()) {
            const v = m.on ? m.highs * (mod(k + m.near, 4) === 0 ? 0.4 + 0.6 * m.dip : 0.22) : max(0, sin(m.clock + k * 1.9)) ** 8 * 0.5;
            if (v > 0.06)
                p.rect(x - 1, y, 3, 1, [255, 255, 255], v);
        }
        for (const [k, [x, y, q]] of lights.entries()) {
            if (x < c.from || x > c.to)
                continue;
            const v = m.on ? max(0, 1 - mod(m.t - q * 5, 4) / 1.4) * (0.3 + 0.7 * m.energy) : 0;
            if (v > 0.1)
                p.set(x, y, [255, 246, 214], v);
            if (k % 17 === 0)
                glowAt(p, x, y, 6, 4, [255, 190, 100], 0.25 + 0.6 * v);
        }
    });
    // Other cables, going down to other seas.
    for (const [x, foot, w] of [[-64, 190, 1], [560, 184, 1], [168, 160, 0.5]])
        for (let y = T; y < foot; y++) {
            const q = (foot - y) / foot;
            bg.set(x + (1 - q) * (240 - x) * 0.05, y, mix([190, 206, 236], [255, 255, 255], q), 0.35 + 0.4 * q * w);
        }
    within(c, (p, m) => {
        for (const [k, x, foot] of [[0, -64, 190], [1, 560, 184], [2, 168, 160]])
            for (let e = 0; e < 3; e++) {
                const y = mod(m.clock * (k === 1 ? 4 : -4) + e * 80 + k * 30, foot - T) + T;
                p.rect(x + (y / foot) * (240 - x) * 0.05 - 1, y, 2, 3, [255, 226, 150]);
            }
        // A satellite, and the weather one after it.
        const s = L - 30 + mod(m.clock * 11, R - L + 700);
        const y = 96 - ((s - 240) / 300) ** 2 * -18;
        p.rect(s - 1, y - 1, 3, 3, [240, 236, 226]);
        for (const e of [-1, 1])
            p.rect(s + (e > 0 ? 3 : -8), y, 6, 2, [90, 130, 220]);
        if (mod(m.clock, 2) < 0.2)
            glowAt(p, s, y, 7, 7, [255, 120, 100], 0.8);
    });
    distance(c, 0.04);
    // --- the station it hangs from, overhead; and the next stop up ---
    const steel = dye(tones('#2c3450', '#4c5878', '#7c8aa8', '#b4c0d4', '#eef2f8'), now.amb);
    {
        const [x, y] = [424, 18];
        for (let k = 0; k < 700; k++) {
            const a = (k / 700) * PI * 2;
            const [u, v] = [x + cos(a) * 58, y + sin(a) * 13];
            bg.rect(u, v, 2, sin(a) > 0 ? 6 : 3, steel[sin(a) > 0 ? (k % 12 < 2 ? 1 : 3) : 1]);
            bg.set(u, v, steel[4]);
        }
        for (const a of [0.3, 1.3, 2.6, 3.6, 4.6, 5.6])
            bg.line(x, y, x + cos(a) * 57, y + sin(a) * 13, steel[2]);
        paint(bg, blob([[x - 9, y - 12], [x + 9, y - 12], [x + 12, y + 4], [x, y + 14], [x - 12, y + 4]]), [steel[0], steel[1], steel[2], steel[3], steel[4]], { sh: 4, hi: 2 });
        within(c, (p, m) => {
            for (let k = 0; k < 30; k++) {
                const a = (k / 30) * PI + 0.05;
                const v = 0.35 + 0.65 * (m.on ? bar(m, k % 10, 10) : 0.4);
                p.rect(x + cos(a) * 57, y + 2 + sin(a) * 13, 2, 2, k % 4 ? [255, 226, 160] : vivid(pal.accent, 0.68), v);
            }
            glowAt(p, x, y + 13, 12, 10, [150, 220, 255], 0.4 + 0.4 * m.pulse);
        });
    }
    c.rate = 0.12;
    // --- the cable itself, behind the balcony; and what climbs it ---
    const [CX, W] = [424, 17];
    for (let y = T; y < B; y++)
        for (let x = CX - W; x <= CX + W; x++) {
            const e = (x - CX) / W;
            const rail = abs(abs(e) - 0.62) < 0.1;
            const lace = abs(abs(mod(y, 44) / 22 - 1) * 1.24 - 0.62 - e) < 0.09;
            if (abs(e) > 0.62 && !rail && abs(e) < 0.94)
                continue;
            if (!rail && !lace && abs(e) < 0.6 && abs(e) > 0.14)
                continue;
            const r = ramp(rail ? '#9aa6be' : lace ? '#6c7894' : abs(e) <= 0.14 ? '#2e3650' : '#c0c8d8');
            fg.set(x, y, r[abs(e) <= 0.14 ? (mod(x, 2) ? 2 : 3) : e > 0 === now.side > 0 ? 3 : 1]);
            if (mod(y, 44) < 3)
                fg.set(x, y, ramp('#7c88a4')[mod(y, 44) ? 2 : 4]);
        }
    c.touch.push({ id: 'climber', kind: 'poke', x: CX - 28, y: T, w: 56, h: 210 });
    c.live.push((p, m) => {
        const s = passing(m, 'climber', 31, 13, 24);
        for (let k = 0; k < 9; k++) {
            // Lights run up it, a rung for each beat.
            const y = 250 - mod(k * 44 + m.roll * 11, 396);
            p.rect(CX - 1, y, 3, 6, vivid(pal.accent, 0.72), 0.9);
            glowAt(p, CX, y + 3, 10, 12, vivid(pal.accent, 0.6), 0.4 + 0.3 * m.bass);
        }
        if (s >= 13)
            return;
        const down = mod(floor((m.clock + 24) / 31), 2) === 1;
        const u = s / 13;
        const y = round(down ? -70 + u * 400 : 330 - u * 400);
        const body = ramp(t(mix(pal.primary, hex('#e8ecf4'), 0.62)));
        paint(p, blob([[CX - 22, y + 20], [CX - 24, y - 14], [CX - 14, y - 28], [CX + 14, y - 28], [CX + 24, y - 14], [CX + 22, y + 20], [CX, y + 27]], 5), body, { sh: 6, hi: 2 });
        p.rect(CX - 23, y + 12, 47, 3, t(pal.accent));
        paint(p, box(CX - 18, y - 14, 37, 20), ramp(dark ? hex('#ffd890') : hex('#9cc8e0')), { sh: 2, hi: 1 });
        for (let k = 0; k < 4; k++) {
            const x = CX - 13 + k * 9;
            p.rect(x - 2, y - 4, 5, 10, t(['#c8503a', '#3f6f8a', '#7a4f8f', '#5a8a5c'].map(hex)[k]));
            p.rect(x - 1, y - 10, 4, 5, t(['#eec1a0', '#8d5636', '#d9a07a', '#5e3a26'].map(hex)[k]));
            // (They wave, going by.)
            if (y > 100 && y < 250 && mod(floor(m.clock * 4) + k, 2))
                p.rect(x + 3, y - 11, 1, 5, t(hex('#d9a07a')));
        }
        glowAt(p, CX, y + (down ? -30 : 28), 26, 16, [130, 220, 255], 0.6);
    });
    // --- the balcony: glass underfoot ---
    const D = { y0: 236, y1: 295, half: 206, hz: 156, cols: tones('#3c4662', '#5c6884', '#8a96ae', '#b8c2d2', '#e4eaf2'), trim: mix(vivid(pal.primary, 0.6), hex('#b8c4dc'), 0.55), glass: 0.3, seed: 93, way: [261, 286] };
    deck(c, D);
    railing(fg, 104, 400, 239, 17, hex('#c4cede'), [190, 226, 255], 36);
    railing(fg, L, 44, 262, 13, hex('#c4cede'), [190, 226, 255], 30);
    railing(fg, 450, R, 262, 13, hex('#c4cede'), [190, 226, 255], 30);
    const lamps = c.is('lamps', dark);
    c.touch.push({ id: 'lamps', kind: 'flip', x: 98, y: 188, w: 24, h: 60 }, { id: 'lamps', kind: 'flip', x: 338, y: 188, w: 24, h: 60 });
    for (const x of [110, 350])
        mast(c, x, 246, 54, hex('#a8b4ca'), [255, 226, 180], lamps);
    c.live.push(edgeLight(c, D, vivid(pal.primary, 0.68), dark ? 1 : 0.6));
    // How high we are, and it's going up.
    shadow(fg, -72, 263, 38, 0.3);
    paint(fg, poly([[-104, 262], [-100, 196], [-44, 196], [-40, 262]]), ramp('#8e9ab4'), { sh: 5, hi: 2 });
    paint(fg, box(-96, 202, 48, 38), ramp('#1c2440'), { sh: 0, hi: 0 });
    c.touch.push({ id: 'height', kind: 'poke', x: -106, y: 194, w: 68, h: 66 });
    // A little garden that's never been on the ground.
    for (const [x, k] of [[472, 0], [500, 1], [528, 2]]) {
        shadow(fg, x, 262, 13, 0.28);
        paint(fg, poly([[x - 12, 246], [x + 12, 246], [x + 9, 262], [x - 9, 262]]), ramp(['#d8dce8', '#c87a5a', '#8ea6c0'][k]), { sh: 3, hi: 1 });
        for (let i = 0; i < 16; i++) {
            const a = -PI * (0.12 + 0.76 * (i / 15));
            const l = 15 + speck(i, k, 34) * 13;
            paint(fg, limb([[x, 246], [x + cos(a) * l * 0.5, 246 + sin(a) * l * 0.8], [x + cos(a) * l, 246 + sin(a) * l]], [1.2, 2, 0.6]), ramp(i % 3 ? '#4c9a5c' : '#7cba5c'), { sh: 1, hi: 1, line: false });
        }
        for (let i = 0; i < 5; i++)
            paint(fg, ell(round(x - 9 + i * 4.6), 229 - round(speck(i, k, 35) * 9), 2), ramp(['#f0708a', '#f4c84a', '#c890e8'][k]), { sh: 0, hi: 1, line: false });
    }
    // A telescope for a coin.
    shadow(fg, 392, 262, 12, 0.3);
    fg.rect(391, 238, 4, 24, hex('#8e9ab4'));
    paint(fg, limb([[380, 226], [406, 236]], [6, 5]), ramp(pal.accent), { sh: 3, hi: 1 });
    c.live.push((p, m) => {
        const s = m.since('height');
        p.text(-92, 206, 'ALTITUDE', [130, 200, 255]);
        p.text(-92, 214, `${(35786 * (0.42 + 0.02 * sin(m.clock * 0.01))).toFixed(0)} KM`, [255, 236, 190]);
        // Us, on the line from the sea to the top.
        p.rect(-92, 230, 40, 1, [90, 110, 160]);
        const at = s < 4 ? mod(0.42 + s / 4, 1) : 0.42;
        p.rect(-93 + at * 40, 228, 3, 5, vivid(pal.accent, 0.7));
        for (let k = 0; k < 13; k++)
            p.rect(-92 + k * 3, 226 - round(bar(m, k, 13) * 5), 2, round(bar(m, k, 13) * 5), [90, 220, 255], 0.7);
        glowAt(p, -72, 220, 40, 28, [110, 190, 255], 0.28);
        extra(p, 140, 253, { top: '#e2734a', bottom: '#3c4668', skin: '#c98f68', hair: '#3a2630', hairStyle: 'long', arms: m.energy > 0.55 ? 'up' : 'fold', shade }, m.t, 0.6 * m.energy, m.pace);
        extra(p, 172, 252, { top: '#f0c653', bottom: '#5a4a6a', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: 'one', shade }, m.t + 1, 0.6 * m.energy, m.pace);
        extra(p, 4, 264, { top: '#5a9a7a', bottom: '#3a3f5c', skin: '#eec1a0', hair: '#d8d4dc', hairStyle: 'short', arms: 'glass', shade }, m.t, 0.4 * m.energy, m.pace);
        extra(p, 568, 264, { top: '#a86ad0', bottom: '#2c3048', skin: '#f0c8a8', hair: '#c8662c', hairStyle: 'cap', arms: m.highs > 0.5 ? 'one' : 'down', shade }, m.t, 0.5 * m.energy, m.pace);
    });
    closeRails(c, hex('#8a98b4'), [190, 230, 255]);
}
// --- the yard ----------------------------------------------------------------------------------------------
export function shipyard(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const hours = {
        dawn: { sun: [-0.9, -0.35, 0.25], amb: [214, 180, 176], hull: [236, 190, 172], fig: [246, 222, 216], rim: [255, 200, 140], side: -1 },
        day: { sun: [-0.4, -0.75, 0.6], amb: [244, 244, 248], hull: [255, 252, 246], fig: [252, 250, 252], rim: [255, 250, 230], side: -1 },
        dusk: { sun: [0.92, -0.2, 0.2], amb: [182, 140, 160], hull: [206, 140, 144], fig: [236, 200, 206], rim: [255, 160, 100], side: 1 },
        night: { sun: [0.5, 0.2, -0.9], amb: [110, 116, 160], hull: [96, 104, 152], fig: [190, 194, 230], rim: [255, 214, 150], side: 1 },
    };
    const now = hours[time];
    const dark = isDark(time);
    const shade = aboard(c, { amb: now.amb, fig: now.fig, rim: now.rim, rimA: 0.55, side: now.side });
    const t = tinter(c);
    c.floor = [[150, 282], [336, 284], [92, 284], [398, 284]];
    c.gear = [304, 283];
    deep(c, { base: [6, 8, 20], gas: [hex('#101a3c'), hex('#2c4a78')], a: 0.5, stars: dark ? 9 : 5, seed: 41, to: B });
    within(c, (p, m) => twinkle(p, m, { from: c.from, to: c.to, y0: T + 4, y1: 90, n: 50, seed: 34, span: [L, R] }));
    distance(c, 0.02);
    // A blue world, big and low.
    globe(bg, c, {
        x: 452, y: 210, r: 168, sun: now.sun, dark: [7, 11, 32], air: [110, 190, 255], halo: 14,
        face: (u, v, x, y) => {
            const n = rough(u * 3 + 2, v * 3.4 + 5, 42, 5);
            const cl = rough(u * 5 + noise(u * 3, v * 3, 44) * 2, v * 9, 43, 5);
            const col = n > 0.55 ? tone(tones('#3c5a34', '#5e7c44', '#94945c', '#c4ae78'), 0.5 + (n - 0.58) * 4, x, y) : tone(tones('#10386c', '#1c5290', '#2e74b0', '#5ca0c8'), 0.5 + (0.5 - n) * -2, x, y);
            return cl > 0.54 ? mix(col, [246, 250, 255], clamp((cl - 0.52) * 8)) : col;
        },
        after: (u, v, x, y) => (rough(u * 3 + 2, v * 3.4 + 5, 42, 5) > 0.55 && noise(u * 9, v * 9, 45) > 0.55 && speck(x, y, 46) < 0.13 ? [255, 206, 124] : null),
    });
    c.touch.push({ id: 'sky', kind: 'sky', x: 480, y: 80, w: 110, h: 60, far: true }, { id: 'sky', kind: 'sky', x: 400, y: 50, w: 80, h: 34, far: true });
    distance(c, 0.035);
    // --- other slips, a long way off, with other ships in them ---
    const steel = dye(tones('#2a3048', '#4a5474', '#7884a2', '#b0bacc', '#e6eaf2'), now.amb);
    const faint = steel.map((v) => mix(v, [20, 28, 56], 0.45));
    for (const [x, y, s] of [[34, 34, 1], [180, 22, 0.6], [-86, 60, 0.8], [560, 26, 0.7]]) {
        for (let k = 0; k < 7; k++) {
            const u = x + (k - 3) * 15 * s;
            bg.rect(u, y - 13 * s, 1, 26 * s, faint[2]);
            bg.rect(u, y - 13 * s, 7 * s, 1, faint[3]);
            bg.rect(u, y + 13 * s, 7 * s, 1, faint[1]);
        }
        bg.rect(x - 48 * s, y - 14 * s, 96 * s, 1, faint[3]);
        bg.rect(x - 48 * s, y + 13 * s, 96 * s, 1, faint[1]);
        paint(bg, blob([[x - 36 * s, y - 4 * s], [x + 12 * s, y - 6 * s], [x + 38 * s, y], [x + 12 * s, y + 6 * s], [x - 36 * s, y + 4 * s]]), [faint[0], faint[1], faint[2], faint[3], faint[4]], { sh: 2, hi: 1, line: false });
    }
    within(c, (p, m) => {
        for (const [k, [x, y]] of [[20, 36], [58, 30], [172, 24], [-96, 62], [566, 28]].entries())
            if (speck(k, floor(m.clock * 5), 47) > 0.55)
                glowAt(p, x, y, 8, 8, [190, 226, 255], 0.85);
        // Tugs and buses, to and fro.
        for (let k = 0; k < 9; k++) {
            const d = k % 2 ? 1 : -1;
            const x = L - 20 + mod(d * m.clock * (7 + k) + k * 131, R - L + 40);
            const y = 16 + mod(k * 47, 60);
            p.rect(x, y, 4, 2, t(hex(k % 3 ? '#e8e4dc' : '#f0b040')));
            p.set(x + (d > 0 ? 4 : -1), y, [255, 250, 220]);
            for (let j = 1; j < 6; j++)
                p.set(x - d * j - (d > 0 ? 0 : -3), y + 1, [130, 210, 255], 0.8 - j * 0.14);
        }
    });
    distance(c, 0.06);
    // --- the ship ---
    // Whole from her engines forward to here; and from there on, still ribs.
    const [X0, SKIN, X1, MID] = [-92, 262, 548, 128];
    const half = (x) => (x < -40 ? 30 + ((x - X0) / 52) * 22 : x < 330 ? 52 + 9 * sin(((x + 40) / 370) * PI) : 52 * sqrt(max(0, 1 - ((x - 330) / (X1 - 330)) ** 2)) ** 0.9);
    const HULL = dye(tones('#4a5064', '#79809a', '#aeb4c6', '#d6dae4', '#f6f8fc'), now.hull);
    const RIB = dye(tones('#4a3c3c', '#80604c', '#b88858', '#e4b878', '#ffe4ac'), now.hull);
    const stripe = dye([pal.primary, pal.accent], now.hull);
    /** The edge the plating has got to: not straight. */
    const skin = (y) => SKIN + 18 * (speck(floor(y / 13), 1, 48) - 0.4) * 2;
    for (let x = SKIN - 30; x < X1; x++) {
        // Inside her: decks, with lights on.
        const h = half(x);
        for (let y = round(MID - h); y <= MID + h; y++) {
            const e = (y - MID) / h;
            const floorAt = mod(y - MID, 17);
            const wall = mod(x, 26);
            let col = mix([20, 22, 40], [54, 50, 74], 0.5 + 0.3 * -e);
            if (floorAt < 2)
                col = floorAt ? RIB[1] : RIB[3];
            else if (wall < 1.5)
                col = RIB[1];
            else if (speck(floor(x / 26), floor((y - MID) / 17), 49) > 0.45)
                col = mix(col, [255, 206, 130], 0.26 + 0.3 * max(0, 1 - floorAt / 10));
            // (It thins out toward her nose: only the frame's up there.)
            if (x > 430 && speck(floor(x / 26), floor((y - MID) / 17), 50) < (x - 400) / 150 && floorAt >= 2 && wall >= 1.5)
                continue;
            bg.set(x, y, col);
        }
    }
    for (let k = 0; k < 24; k++) {
        // Ribs, round her.
        const x = SKIN - 16 + k * 13;
        if (x > X1 - 5)
            break;
        const h = half(x);
        for (let q = 0; q <= 200; q++) {
            const a = (q / 200) * PI - PI / 2;
            const [px, py] = [x + cos(a) * h * 0.16, MID + sin(a) * h];
            bg.rect(px, py, 3, 2, RIB[sin(a) < -0.3 ? 4 : sin(a) < 0.4 ? 3 : 1]);
            bg.set(px + 2, py + 1, RIB[0]);
        }
    }
    for (const e of [-0.96, -0.6, -0.2, 0.22, 0.62, 0.95])
        for (let x = SKIN - 20; x < X1 - 2; x++) {
            const y = MID + half(x) * e;
            bg.rect(x, y, 1, 2, RIB[e < -0.3 ? 4 : e < 0.3 ? 2 : 1]);
        }
    for (let x = X0; x < SKIN + 40; x++) {
        const h = half(x);
        for (let y = round(MID - h); y <= MID + h; y++) {
            if (x > skin(y)) {
                if (x < skin(y) + 2)
                    bg.set(x, y, HULL[4]);
                // A plate or two that's gone on ahead of the rest.
                if (speck(floor(x / 17), floor(y / 13), 51) < 0.78)
                    continue;
            }
            const e = (y - MID) / h;
            const px = mod(x + floor(y / 13) * 7, 34);
            const py = mod(y - MID + 130, 13);
            let v = 0.62 - e * 0.55 + (speck(floor((x + floor(y / 13) * 7) / 34), floor(y / 13), 52) - 0.5) * 0.14 + (py === 0 || px < 1 ? -0.2 : py === 1 ? 0.1 : 0);
            v += (now.side < 0 ? (120 - x) : x - 120) / 900;
            let col = tone(HULL, v, x, y);
            if (e > 0.18 && e < 0.36)
                col = mix(stripe[0], INK, clamp(e * 0.7));
            if (e > 0.4 && e < 0.45)
                col = mix(stripe[1], INK, 0.2);
            bg.set(x, y, col);
        }
    }
    // Her engines, a fin, a bridge; her name.
    for (const [y, s] of [[-30, 13], [0, 17], [30, 13]]) {
        paint(bg, poly([[X0 + 6, MID + y - s * 0.7], [X0 - 20, MID + y - s], [X0 - 24, MID + y + s], [X0 + 6, MID + y + s * 0.7]]), [HULL[0], HULL[0], HULL[1], HULL[2], HULL[3]], { sh: 4, hi: 1 });
        for (let j = -s + 2; j < s - 1; j++)
            bg.rect(X0 - 24, MID + y + j, 3, 1, [30, 24, 44]);
    }
    paint(bg, poly([[-66, 80], [-88, 38], [-54, 38], [6, 70]]), [HULL[0], HULL[1], HULL[2], HULL[3], HULL[4]], { sh: 5, hi: 2 });
    bg.rect(-82, 44, 28, 5, stripe[1]);
    paint(bg, blob([[96, 72], [108, 58], [168, 56], [196, 70]]), [HULL[0], HULL[1], HULL[2], HULL[3], HULL[4]], { sh: 4, hi: 2 });
    {
        const name = 'SECOND WIND';
        const word = [...name];
        // (Twice the size of the small font.)
        word.forEach((ch, k) => {
            const tmp = new bg.constructor(3, 5);
            tmp.text(0, 0, ch, [1, 1, 1]);
            for (let j = 0; j < 5; j++)
                for (let i = 0; i < 3; i++)
                    if (tmp.data[(j * 3 + i) * 4 + 3])
                        bg.rect(-18 + k * 9 + i * 2, 97 + j * 2, 2, 2, dye([hex('#343c58')], now.hull)[0]);
        });
    }
    const floods = c.is('floods', dark);
    // Windows that are lit, row on row: she's an equalizer from end to end.
    const cols = [[255, 214, 130], [255, 234, 190], vivid(pal.accent, 0.7)];
    c.touch.push({ id: 'engines', kind: 'poke', x: -120, y: 80, w: 70, h: 96, far: true });
    within(c, (p, m) => {
        const n = 26;
        for (let k = 0; k < n; k++) {
            const x = -52 + k * 11.6;
            if (x < c.from - 8 || x > c.to + 8)
                continue;
            const v = m.on ? bar(m, k, n) : 0.35 + 0.15 * sin(m.clock * 0.8 + k * 0.7);
            for (let j = 0; j < 5; j++) {
                const y = 116 + j * -0.2 + (4 - j) * 5;
                if (x > skin(y) - 6 || (y > 134 && y < 147))
                    continue;
                const on = clamp(v * 5.4 - j);
                p.rect(x, y, 6, 2, mix(dark ? [40, 44, 72] : [96, 108, 136], cols[k % 9 === 4 ? 2 : j % 2], on));
            }
            if (v > 0.5 && dark)
                glowAt(p, x + 3, 126, 11, 13, cols[0], 0.4 * v);
        }
        for (let k = 0; k < 9; k++)
            p.rect(112 + k * 8, 64, 5, 3, mix([60, 80, 120], [170, 236, 255], 0.4 + 0.6 * m.mids));
        // Along her keel, lamps that thump with it; and
        // engines being run up: they burn with the bass.
        for (let k = 0; k < 22; k++) {
            const x = -40 + k * 14;
            const y = MID + half(x) - 3;
            const v = m.on ? m.bass * (mod(k + m.near, 2) === 0 ? 0.55 + 0.45 * m.dip : 0.45) : 0.2;
            p.rect(x, y, 3, 2, mix([120, 60, 40], [255, 176, 90], v), 0.9);
            glowAt(p, x + 1, y, 10, 8, [255, 150, 70], 0.75 * v);
        }
        const s = m.since('engines');
        const v = s < 4 ? sin((s / 4) * PI) : m.on ? m.bass * 0.8 : 0.15;
        for (const [y, r] of [[-30, 11], [0, 15], [30, 11]]) {
            p.rect(X0 - 24, MID + y - r + 1, 4, r * 2 - 2, mix([60, 60, 110], [180, 226, 255], v));
            const long = 10 + 46 * v;
            for (let q = 0; q < long; q++)
                for (let j = -round(r * (1 - q / long) * 0.8); j <= r * (1 - q / long) * 0.8; j++)
                    screen(p, X0 - 25 - q, MID + y + j, mix([190, 230, 255], [90, 110, 255], q / long), (1 - q / long) * v * 0.8);
            glowAt(p, X0 - 28, MID + y, 34, 26, [120, 180, 255], 0.75 * v);
        }
    });
    // --- the slip she lies in: gantries over and under her, and arms that reach in ---
    for (const y of [40, 203])
        for (let x = L; x < R; x++) {
            bg.rect(x, y, 1, 3, steel[mod(x, 22) < 2 ? 1 : 3]);
            bg.rect(x, y + 12, 1, 3, steel[mod(x, 22) < 2 ? 0 : 2]);
            const u = abs(mod(x, 44) / 22 - 1);
            bg.rect(x, y + 3 + u * 8, 1, 2, steel[u > 0.5 ? 2 : 1]);
        }
    for (const x of [-124, 40, 226, 400, 566]) {
        for (let y = 54; y < 204; y++) {
            const h = half(x + 4);
            if (abs(y - MID) < h - 2 && x < X1 && x > X0)
                continue;
            bg.rect(x, y, 2, 1, steel[3]);
            bg.rect(x + 8, y, 2, 1, steel[1]);
            const u = abs(mod(y, 20) / 10 - 1);
            bg.rect(x + 2 + u * 5, y, 2, 1, steel[2]);
        }
        for (const e of [-1, 1])
            paint(bg, box(x - 3, round(MID + e * (half(x + 4) + 3)) - 2, 16, 5), [steel[0], hex('#a86a1c'), hex('#e8a030'), hex('#ffd070'), hex('#ffe8a8')], { sh: 1, hi: 1 });
    }
    c.touch.push({ id: 'floods', kind: 'flip', x: 60, y: 30, w: 300, h: 26, far: true });
    // Where they're welding, and who.
    const JOBS = [[274, 96, 0], [306, 132, 1], [352, 160, 2], [388, 88, 3], [452, 126, 4], [246, 168, 5]];
    c.touch.push({ id: 'weld', kind: 'poke', x: 262, y: 80, w: 150, h: 96, far: true });
    within(c, (p, m) => {
        if (floods)
            for (const [k, x] of [84, 170, 262, 350].entries()) {
                // Floodlights on her, that swell with the middle of the song.
                const v = 0.42 + 0.35 * (m.on ? m.mids : 0.3);
                glowAt(p, x, 92, 64, 62, [255, 240, 210], v * (dark ? 0.75 : 0.3));
                p.rect(x - 5, 54, 11, 3, [255, 250, 230]);
                for (let j = 0; j < 34; j++)
                    for (let i = -round(5 + j * 0.8); i <= 5 + j * 0.8; i++)
                        if (bayer(x + i, 57 + j) < (1 - j / 34) * 0.42)
                            screen(p, x + i, 57 + j, [255, 240, 210], 0.2 + 0.1 * k * 0.2);
            }
        // Sparks fly with the highs.
        const s = m.since('weld');
        for (const [x, y, k] of JOBS) {
            const v = s < 3 ? 1 : m.on ? clamp(m.highs * 1.35 * (0.55 + 0.45 * speck(k, floor(m.t / 2), 53)) + 0.1) : max(0, sin(m.clock * 0.9 + k * 1.7)) ** 2 * 0.8;
            if (v > 0.12) {
                glowAt(p, x, y, 10 + 16 * v, 10 + 14 * v, [170, 214, 255], 0.85 * v);
                p.rect(x - 1, y - 1, 3, 3, [255, 255, 255], v);
                for (let q = 0; q < 22 * v; q++) {
                    const a = mod(m.clock * (1 + 0.5 * speck(q, k, 54)) + q * 0.37, 1);
                    const dir = speck(q, k, 55) * PI * 2;
                    // (There's nothing to pull them down: they go straight on.)
                    p.set(x + cos(dir) * a * 30, y + sin(dir) * a * 26, mix([255, 250, 220], [255, 130, 50], a), (1 - a) * min(1, v * 1.5));
                }
            }
            folk(p, x - 7, y + 6, 13, k, 0, t);
            p.rect(x - 5, y - 1, 4, 1, t(hex('#8a94ac')));
            p.line(x - 7, y - 6, x - 20 - k * 2, y - 26, [230, 236, 250], 0.4);
        }
    });
    // A crane along the top, bringing the next plate; and drones that never stop.
    c.liveBg.push((p, m) => {
        const x = 340 + 110 * sin(m.clock * 0.09);
        const y = 74 + 10 * sin(m.clock * 0.17);
        paint(p, box(round(x) - 12, 37, 25, 9), ramp(t(hex('#e8a030'))), { sh: 2, hi: 1 });
        for (const e of [-9, 9])
            p.line(x + e, 46, x + e * 1.4, y, t(hex('#c0c8d8')), 0.8);
        paint(p, poly([[x - 17, y], [x + 15, y - 2], [x + 18, y + 11], [x - 14, y + 13]]), ramp(t(hex('#d4d8e4'))), { sh: 3, hi: 1 });
        p.rect(x - 14, y + 7, 30, 2, t(pal.primary));
        for (let k = 0; k < 7; k++) {
            const a = m.clock * (0.16 + k * 0.03) + k * 1.9;
            const [u, v] = [round(180 + cos(a) * (150 + k * 22)), round(MID + sin(a * 1.6 + k) * 66)];
            p.rect(u - 2, v, 5, 2, t(hex('#e6eaf2')));
            p.rect(u - 3, v - 1, 1, 1, t(hex('#8a94ac')));
            p.rect(u + 3, v - 1, 1, 1, t(hex('#8a94ac')));
            p.set(u, v + 2, m.on && mod(m.near + k, 2) === 0 ? mix([255, 90, 80], [255, 255, 255], m.dip) : [255, 90, 80]);
            glowAt(p, u, v + 2, 5, 5, [255, 100, 80], 0.5);
        }
        // Two painters let down on a line, doing her stripe.
        const px = round(150 + 18 * sin(m.clock * 0.05));
        for (const e of [-13, 13])
            p.line(px + e, 56, px + e, 156, [230, 236, 250], 0.55);
        p.rect(px - 16, 156, 33, 2, t(hex('#b88858')));
        for (const [e, k] of [[-7, 3], [8, 6]]) {
            folk(p, px + e, 156, 14, k, 0, t);
            p.line(px + e + 2, 147, px + e + 5, 143 + round(m.on ? 2 * m.dip : sin(m.clock * 2 + k)), t(hex('#e8e4ee')));
        }
    });
    for (let y = 246; y < B; y++)
        for (const x of [-30, 500])
            bg.rect(x, y, 11, 1, steel[mod(y, 16) < 2 ? 4 : 2]);
    c.rate = 0.14;
    // --- the gantry we're on ---
    const D = { y0: 236, y1: 295, half: 206, hz: 156, cols: tones('#3a3e50', '#5a5f74', '#7e8498', '#a6acbc', '#d2d6e0'), trim: hex('#e8a030'), seed: 94, way: [261, 286] };
    D.plate = (u, v, x, y) => {
        if (v > 72.5 || v < 44.6)
            return mod(u + v * 3, 20) < 10 ? mix(hex('#f0b43c'), INK, 0.05) : hex('#34323e');
        // Grating down the middle.
        if (abs(u) < 46 && v > 48 && v < 66)
            return mod(x + y, 3) === 0 || mod(x - y, 3) === 0 ? D.cols[mod(u, 23) < 1.4 ? 4 : 2] : hex('#262a3a');
        if (abs(abs(u) - 47) < 1 && v > 47.6 && v < 66.6)
            return D.cols[4];
        return null;
    };
    deck(c, D);
    railing(fg, 104, 376, 239, 15, hex('#e0a840'), [200, 220, 255], 34);
    for (const [a, b] of [[L, 44], [436, R]])
        railing(fg, a, b, 262, 12, hex('#e0a840'), [200, 220, 255], 30);
    const lamps = c.is('lamps', dark);
    c.touch.push({ id: 'lamps', kind: 'flip', x: 98, y: 190, w: 24, h: 56 }, { id: 'lamps', kind: 'flip', x: 358, y: 190, w: 24, h: 56 });
    for (const x of [110, 370])
        mast(c, x, 246, 50, hex('#8a90a4'), [255, 226, 170], lamps);
    c.live.push(edgeLight(c, D, [255, 200, 90]));
    // Her plans, spread on a table; plates, pipes and paint.
    shadow(fg, 72, 261, 26, 0.3);
    for (const e of [52, 90])
        fg.rect(e, 240, 3, 20, hex('#5a5f74'));
    paint(fg, poly([[46, 240], [98, 240], [94, 233], [50, 233]]), ramp('#2c5a9a'), { sh: 1, hi: 1 });
    for (let k = 0; k < 26; k++)
        fg.set(58 + k, 236 - round(1.6 * sin((k / 26) * PI)), [190, 220, 255]);
    for (let k = 0; k < 26; k++)
        fg.set(58 + k, 237 + round(1.6 * sin((k / 26) * PI)), [190, 220, 255]);
    for (const [k, col] of ['#c8cede', '#aeb6c8', '#d8dce8'].entries()) {
        paint(fg, poly([[394 + k * 3, 262 - k * 6], [434 + k * 2, 262 - k * 6], [430 + k * 2, 256 - k * 6], [398 + k * 3, 256 - k * 6]]), ramp(col), { sh: 1, hi: 1 });
    }
    for (const [x, col] of [[-20, pal.primary], [-6, pal.accent], [-13, hex('#e8e4dc')]])
        paint(fg, box(x, x === -13 ? 241 : 251, 12, 11), ramp(col), { sh: 3, hi: 1 });
    // The foreman's hut, with a kettle on.
    shadow(fg, -80, 264, 40, 0.32);
    paint(fg, box(-114, 206, 68, 57), ramp('#c89040'), { sh: 5, hi: 2 });
    paint(fg, box(-118, 201, 76, 7), ramp('#8a90a4'), { sh: 2, hi: 1 });
    fg.rect(-106, 216, 34, 22, hex('#22283c'));
    paint(fg, box(-66, 222, 15, 41), ramp('#7a5a34'), { sh: 2, hi: 1 });
    fg.text(-104, 246, 'DAYS TO GO', hex('#3a2a18'));
    c.touch.push({ id: 'hut', kind: 'poke', x: -114, y: 204, w: 68, h: 58 });
    // Her bell: it's to be rung when she goes.
    shadow(fg, 556, 264, 26, 0.3);
    for (const e of [-22, 20])
        paint(fg, box(556 + e, 200, 4, 64), ramp('#8a90a4'), { sh: 1, hi: 1 });
    paint(fg, box(530, 196, 54, 6), ramp('#a8aec0'), { sh: 2, hi: 1 });
    c.touch.push({ id: 'bell', kind: 'poke', x: 534, y: 200, w: 46, h: 50 });
    c.live.push((p, m) => {
        const lit = [255, 214, 140];
        p.rect(-106, 216, 34, 22, lit);
        p.rect(-90, 216, 2, 22, t(hex('#c89040')));
        const mug = m.since('hut') < 4;
        p.rect(-100, 227 - (mug ? 3 : 0), 7, 11, t(hex('#4f6f8a')));
        p.rect(-99, 221 - (mug ? 3 : 0), 5, 6, t(hex('#8d5636')));
        for (let k = 0; k < 6; k++) {
            const a = mod(m.clock * 0.4 + k / 6, 1);
            p.set(-80 + sin(a * 6 + k) * 2, 230 - a * 12, [255, 255, 255], 0.7 * (1 - a));
        }
        glowAt(p, -89, 228, 34, 26, lit, 0.35);
        p.rect(-104, 253, 18, 7, [24, 22, 34]);
        p.text(-101, 254, String(99 - mod(floor(m.clock / 60), 90)).padStart(3, '0'), [255, 120, 80]);
        // The bell swings on the bass, and when it's struck.
        const s = m.since('bell');
        const a = s < 4 ? sin(s * 5) * 0.5 * (1 - s / 4) : m.on ? sin(PI * m.t / 2 + PI / 2) * 0.16 * m.bass : 0;
        const at = (x, y) => [557 + x * cos(a) - y * sin(a), 202 + x * sin(a) + y * cos(a)];
        paint(p, limb([at(0, 26), at(a * -6, 33)], [1.6, 3]), ramp(t(hex('#8a6a34'))), { sh: 1, hi: 1 });
        paint(p, blob([at(-4, 3), at(4, 3), at(9, 12), at(11, 25), at(15, 30), at(-15, 30), at(-11, 25), at(-9, 12)], 4), ramp(t(hex('#e8b84a'))), { sh: 4, hi: 2 });
        if (s < 1.5)
            for (let q = 0; q < 50; q++)
                p.set(557 + cos(q * 0.126) * (18 + s * 40), 222 + sin(q * 0.126) * (16 + s * 30), [255, 236, 180], 0.5 * (1 - s / 1.5));
        extra(p, 142, 252, { top: '#e8a030', bottom: '#4a5a7a', skin: '#8d5636', hair: '#f0c040', hairStyle: 'cap', arms: 'fold', shade }, m.t, 0.5 * m.energy, m.pace);
        extra(p, 340, 252, { top: '#5a86b8', bottom: '#3a4058', skin: '#eec1a0', hair: '#f0c040', hairStyle: 'cap', arms: m.energy > 0.55 ? 'up' : 'one', shade }, m.t + 1, 0.6 * m.energy, m.pace);
        extra(p, 604, 265, { top: '#c8584a', bottom: '#3a4058', skin: '#c98f68', hair: '#2b2333', hairStyle: 'bun', arms: 'fold', shade }, m.t, 0.4 * m.energy, m.pace);
    });
    closeRails(c, hex('#a87c34'), [255, 214, 130]);
}
