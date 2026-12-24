/** Band Class art — Times Square, and a castle in its moat; and how cities look at each hour, for those that are elsewhere (places.ts, overlooks.ts, newyork.ts, tokyo.ts). */
import { hex, mix, rng } from '../pixel';
import { noise, rough, speck, tone, vivid } from './canvas';
import { swing } from './dance';
import { facade } from './lights';
import { distance, moved, laid, INK, blob, box, ell, extra, flat, glowAt, limb, mod, paint, poly, ramp, shadow, within } from './stage';
import { bigText, daylight, isDark, ripples, sky, steam } from './scenery';
import { block, boulder, clouds, dye, fir, folk, leafy, mirror, skyline, soil, tinter, tones } from './land';
export const CITY = {
    dawn: { wall: tones('#5f5482', '#84709a', '#aa8ea8', '#dcb4b0'), on: hex('#ffe0a8'), off: hex('#54487a'), lit: 0.12, haze: hex('#f0b8a8'), mist: 0.6 },
    day: { wall: tones('#56678a', '#7a8ca8', '#a2b2c6', '#d0dae2'), on: hex('#d4e8f2'), off: hex('#3e5070'), lit: 0.16, haze: hex('#bcd4e4'), mist: 0.5 },
    dusk: { wall: tones('#382450', '#563464', '#7e4c74', '#c07c80'), on: hex('#ffd27e'), off: hex('#2a1c42'), lit: 0.36, haze: hex('#e8937c'), mist: 0.5 },
    night: { wall: tones('#0e1130', '#181c44', '#252b5c', '#3a4280'), on: hex('#ffd27a'), off: hex('#0b0d26'), lit: 0.5, haze: hex('#34387a'), mist: 0.4 },
};
/** Sunset over the river: rose, then peach. */
const ROSE = {
    dawn: { sky: ['#6a78b4', '#a894c0', '#e4a8b4', '#ffc8a4', '#ffe4bc'] },
    dusk: { sky: ['#4a4088', '#94589c', '#dc7090', '#ff9a68', '#ffcc84'], cloud: '#b8588c' },
};
export const DECK = {
    dawn: ['#8a80aa', '#d09ab0', '#ffd8bc'], day: ['#a8b8cc', '#dfe6ec', '#ffffff'], dusk: ['#7a4478', '#d0607c', '#ffb87a'], night: ['#12153a', '#20244e', '#363a70'],
};
export const low = (t) => t === 'dawn' || t === 'dusk';
/** What the towers that play are lit in: the student's colours, or an old meter's. */
export const showLights = (pal) => [
    [hex('#28d890'), hex('#f4dc4a'), hex('#ff4a5e')],
    [vivid(pal.primary, 0.55), vivid(pal.accent, 0.62), [255, 244, 214]],
    [hex('#3a7aff'), hex('#b65cff'), hex('#ff8ae0')],
];
/** The pixels of a layer as they are now. */
export const painted = (p) => new Uint32Array(p.data.buffer).slice();
/**
 * What's been painted on the background since it was `was`, upside down in the
 * water below `y0`: like `mirror`, but only that, so a reflection goes by with
 * what it's of and not with what's further away.
 */
export function reflect(c, was, o) {
    const p = c.bg;
    const now = painted(p);
    for (let y = o.y0; y < o.y1; y++) {
        const d = y - o.y0;
        const sy = Math.round(o.y0 - 1 - d * o.squash + p.oy);
        if (sy < 0)
            break;
        for (let x = c.L; x < c.R; x++) {
            const sx = Math.round(x + (noise(x / 14, y / 1.6, c.seed + 5) - 0.5) * o.wob * (0.5 + d / 40) + p.ox);
            const v = now[sy * p.w + sx];
            if (sx < 0 || sx >= p.w || v === was[sy * p.w + sx])
                continue;
            const streak = rough(x / 30, y / 1.4, c.seed + 6, 2);
            p.set(x, y, mix([v & 255, (v >> 8) & 255, (v >> 16) & 255], o.tint, Math.min(1, o.a + d * 0.003 + (streak > 0.6 ? 0.16 : 0))));
        }
    }
}
// --- what a city does by day, each thing with its own part of the song ------------------------------
/** How strong one part of the song is; with nothing playing, about as much as a breath of wind. */
export const hears = (m, part, idle = 0.2) => (m.on ? m[part] : idle + 0.08 * Math.sin(m.clock * 0.6));
/** Cloth on a pole at (x, y), `len` long and `hh` deep. It hangs when `v` is low, and streams out in deep waves when it's strong. */
export function cloth(p, m, o) {
    const v = Math.max(0, Math.min(1, o.v));
    for (let i = 0; i < o.len; i++) {
        const u = i / o.len;
        const turn = u * 5.2 - m.clock * 2.6 + (o.k ?? 0) * 1.7;
        const dy = u * (0.6 + o.hh * 0.34 * v) * (o.wave ?? 1) * Math.sin(turn) + u * u * o.hh * 0.75 * (1 - v);
        const lit = Math.cos(turn) * (0.35 + 0.65 * v);
        const wide = o.shape?.(u) ?? 1;
        for (let j = 0; j < o.hh; j++) {
            if (Math.abs((j + 0.5) / o.hh - 0.5) > wide / 2)
                continue;
            const c = o.col(u, j / o.hh);
            p.set(o.x + (o.d ?? 1) * (i * (0.72 + 0.28 * v)), o.y + dy + j, o.light(lit > 0.3 ? mix(c, [255, 255, 255], 0.16) : lit < -0.4 ? mix(c, INK, 0.2) : c));
        }
    }
}
/** Glass that catches the sun: each of `spots` comes and goes in its own time, more of them and brighter with the highs. */
export function glints(p, m, c, spots, a = 1, col = [255, 255, 250]) {
    const h = hears(m, 'highs', 0.14) * a;
    if (h < 0.04)
        return;
    for (let k = 0; k < spots.length; k++) {
        const [x, y] = spots[k];
        if (x < c.from || x > c.to)
            continue;
        const s = Math.sin(m.clock * (1 + speck(k, 1, 71) * 0.7) + k * 2.4);
        if (s < 0.3)
            continue;
        const v = h * s ** 3;
        if (v < 0.07)
            continue;
        p.set(x, y, col, Math.min(1, v * 1.6));
        if (v > 0.34)
            for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]])
                p.set(x + i, y + j, col, v * 0.6);
    }
}
/** Sun (or the lights of the town) broken up on water, from `y0` to `y1`: it glitters with the highs. */
export function glitter(p, m, c, o) {
    const h = hears(m, 'highs', 0.12) * (o.a ?? 1);
    if (h < 0.04)
        return;
    const [x0, x1] = [o.x0 ?? c.L, o.x1 ?? c.R];
    for (let k = 0; k < o.n; k++) {
        const s = Math.sin(m.clock * (1.2 + speck(k, 3, o.seed)) + k * 1.9);
        if (s < 0.1)
            continue;
        const x = Math.round(x0 + speck(k, 1, o.seed) * (x1 - x0));
        if (x < c.from || x > c.to)
            continue;
        const u = speck(k, 2, o.seed) ** 1.3;
        const y = Math.round(o.y0 + u * (o.y1 - o.y0));
        if (o.at && !o.at(x, y))
            continue;
        p.rect(x, y, 2 + Math.round(u * 3), 1, o.col, Math.min(1, h * s * 1.3));
    }
}
/** A note of music, drifting: `k` picks a crotchet or a pair of quavers. */
export function note(p, x, y, k, col, a) {
    [x, y] = [Math.round(x), Math.round(y)];
    p.rect(x, y + 4, 2, 2, col, a);
    p.rect(x + 2, y, 1, 6, col, a);
    if (k % 2) {
        p.rect(x + 3, y, 3, 1, col, a);
        p.rect(x + 4, y + 3, 2, 2, col, a);
        p.rect(x + 6, y, 1, 5, col, a);
    }
    else
        p.rect(x + 3, y + 1, 1, 2, col, a);
}
const WORDS = ['ENCORE', 'LOUD', 'ON AIR', 'HITS', 'PLAY', 'LIVE'];
/** A billboard that never stops: `k` picks what it's showing. */
export function billboard(p, x, y, w, h, k, m, cols, dim) {
    const kind = mod(k + Math.floor(m.t / 16), 6);
    // (Each screen brightens with its own part of the song, and none of them all at once.)
    const lift = 0.2 * [m.bass, m.mids, m.highs][mod(k, 3)] * (0.45 + 0.55 * m.pulse);
    const [a, b, d] = [cols[mod(k, cols.length)], cols[mod(k + 1, cols.length)], cols[mod(k + 2, cols.length)]];
    // (There are thousands of these a frame: no colours made on the way.)
    const up = kind === 4 ? 0 : lift;
    const [k0, k1, k2, kc, kw] = [18 * (1 - dim), 16 * (1 - dim), 34 * (1 - dim), dim * (1 - up), 255 * up * dim];
    const dot = [0, 0, 0];
    const put = (i, j, c) => {
        dot[0] = k0 + c[0] * kc + kw;
        dot[1] = k1 + c[1] * kc + kw;
        dot[2] = k2 + c[2] * kc + kw;
        p.set(x + i, y + j, dot);
    };
    const [bDark, dDark, bPale] = [mix(b, INK, 0.35), mix(d, INK, 0.75), mix(b, [255, 255, 255], 0.3)];
    for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
            const [u, v] = [i / w, j / h];
            let c;
            if (kind === 0)
                c = mix(a, b, 0.5 + 0.5 * Math.sin((u + v) * 5 - m.roll * 0.8));
            else if (kind === 1) {
                const n = Math.floor(u * 9);
                const band = n < 3 ? m.bass : n < 6 ? m.mids : m.highs;
                c = 1 - v < 0.12 + band * (0.5 + 0.4 * Math.sin(n * 2.3 + m.t * 2)) && (i % Math.max(3, Math.ceil(w / 9))) > 0 ? mix(a, [255, 255, 255], (1 - v) * 0.6) : dDark;
            }
            else if (kind === 2) {
                const r = Math.hypot((u - 0.5) * w, (v - 0.5) * h);
                c = Math.cos(r * 0.55 - mod(m.t, 1) * 6.28) > 0.2 ? a : bDark;
            }
            else if (kind === 3)
                c = mod(Math.floor(u * 6) + Math.floor(v * 5) + Math.floor(m.t), 3) === 0 ? a : mod(Math.floor(u * 6) + Math.floor(v * 5), 2) ? b : bPale;
            else if (kind === 4) {
                // Someone singing, very large.
                const r = Math.hypot((u - 0.5) * 2.2, (v - 0.42) * 2.6);
                const mouth = Math.hypot((u - 0.5) * 6, (v - 0.56 - 0.03 * m.pulse) * (14 - 6 * m.pulse)) < 0.7;
                c = mouth ? hex('#7a1c30') : r < 0.62 ? (Math.abs(v - 0.36) < 0.05 && Math.abs(Math.abs(u - 0.5) - 0.12) < 0.06 ? INK : hex('#d98a68')) : r < 0.86 && v < 0.6 ? hex('#2b2333') : v > 0.76 && Math.abs(u - 0.5) < 0.42 ? a : mix(b, [255, 255, 255], 0.15 * v);
            }
            else
                c = mix(a, INK, 0.1 + 0.25 * Math.abs(Math.sin(v * 9 + m.roll * 0.5)));
            put(i, j, c);
        }
    if (kind === 5 || kind === 0) {
        const s = WORDS[mod(k, WORDS.length)];
        const z = Math.max(1, Math.floor((w - 4) / (s.length * 4)));
        if (s.length * 4 * z <= w && h > z * 6)
            bigText(p, Math.round(x + (w - (s.length * 4 - 1) * z) / 2), Math.round(y + (h - 5 * z) / 2), s, [255, 255, 255], z, dim);
    }
}
export function square(c) {
    const { bg, fg, near, L, R, T, B, pal, time } = c;
    const h = daylight(c, { ...ROSE[time], ...(time === 'day' ? { sky: ['#8fa4b8', '#b0c0cc', '#d0d8dc', '#e8e8e4'], amb: [222, 226, 232] } : {}) });
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[158, 288], [338, 288], [26, 290], [508, 290]];
    c.wall = [];
    c.gear = [302, 284];
    const look = { ...CITY[time], lit: Math.max(0.2, CITY[time].lit) };
    const sun = [240, time === 'day' ? 26 : 96];
    sky(c, L, T, R - L, 200 - T, { sun, r: 9, hour: h, clouds: 0, arc: { x0: 130, x1: 350, hz: 120, top: 90 } });
    clouds(c, { cols: DECK[time], cover: 0.6, to: 150, low: low(time), hole: { x: sun[0], y: sun[1], r: 10 } });
    // The avenue narrows to a point; its buildings stand nearer and taller to either side.
    const away = (far) => ({ ...look, wall: look.wall.map((v) => mix(v, look.haze, far)), lit: look.lit * (1 - far) });
    const row = (x0, wide, base, lows, more, l, seed, plays = []) => {
        // (Clear of the middle, as far as this row comes in.)
        for (const e of [-1, 1])
            for (let x = e < 0 ? 240 - x0 - wide : 240 + x0, k = 0; e < 0 ? x > L - wide : x < R; x += e * (wide + 1), k++) {
                const hh = lows + speck(k, e + 2, seed) * more;
                const top = ['flat', 'step', 'flat', 'slant', 'tank', 'spire'][Math.floor(speck(k, e + 5, seed) * 6)];
                block(bg, base, Math.round(x), wide, hh, top, l, h.side, seed * 50 + k * 2 + (e > 0 ? 1 : 0));
                const n = k * 2 + (e > 0 ? 1 : 0);
                if (dark && plays.includes(n))
                    within(c, (p, m) => facade(p, m, { x: Math.round(x), w: wide, base, top: Math.round(base - (top === 'step' ? hh * 0.68 : top === 'slant' ? hh - wide * 0.6 : hh)), cols: showLights(pal)[n % 3], seed: n }));
            }
    };
    row(10, 14, 206, 56, 44, away(0.42), 6);
    distance(c, 0.12);
    row(40, 21, 206, 86, 40, away(0.18), 7, [0, 3]);
    distance(c, 0.25);
    // The tower down the middle, a stack of screens, on its island in the traffic.
    c.rate = 0.42;
    row(104, 34, 206, 118, 46, { ...look, mist: 0.24 }, 8, [0, 1]);
    // (The road between the buildings, going away.)
    const road = dye(tones('#2c2a36', '#3e3c48', '#525060'), h.amb, look.haze, 0.16);
    const kerb = dye([hex('#8a8490')], h.amb, look.haze, 0.2)[0];
    for (let x = L; x < R; x++)
        for (let y = 205; y < 215; y++)
            bg.set(x, y, y === 205 ? kerb : tone(road, rough(x / 8, y / 2, 81), x, y));
    block(bg, 206, 226, 28, 150, 'spire', { ...look, mist: 0.2 }, h.side, 310);
    paint(bg, box(221, 203, 38, 7), ramp(dye([hex('#8a8490')], h.amb)[0]), { sh: 1, hi: 1 });
    const on = c.is('screens');
    const neon = [vivid(pal.accent), hex('#2f7fe8'), vivid(pal.primary, 0.58), hex('#f0c22c'), hex('#e8303c'), hex('#22b8a0'), vivid(pal.secondary)];
    c.liveBg.push((p, m) => {
        [[60, 20], [84, 26], [114, 18], [136, 22], [162, 18]].forEach(([y, hh], k) => billboard(p, 229, y, 23, hh, k + 1, m, neon, on ? 1 : 0.2));
        if (on)
            for (let a = 0; a < 3; a++)
                glowAt(p, 240, 46, 12 + a * 6, 12 + a * 6, [255, 250, 230], 0.3 + 0.3 * m.pulse);
        paint(p, ell(240, 47, 4), ramp(on ? [250, 246, 255] : [120, 120, 140]), { sh: 1, hi: 1 });
        // Traffic coming down either side of it, all headlamps; tail lamps going.
        for (let k = 0; k < 8; k++) {
            const e = k % 2 ? 1 : -1;
            const a = mod((e > 0 ? 1 : -1) * m.clock * 0.05 + k * 0.137, 1);
            const x = Math.round(240 + e * (22 + a * a * 86));
            const y = Math.round(207 + a * a * 6);
            const w = Math.round(3 + a * 7);
            p.rect(x - w / 2, y - w * 0.7, w, w * 0.7, t(hex(['#f0b41e', '#e8e4ea', '#3a4a6a', '#a83a3a'][k % 4])));
            p.rect(x - w / 2, y - w * 0.7, w, Math.max(1, w * 0.25), t(hex('#4a5a70')));
            for (const s of [-1, 1])
                p.rect(x + s * (w / 2 - 1), y - 2, 1, 1, e < 0 ? [255, 250, 220] : [255, 70, 60]);
            if (dark)
                glowAt(p, x, y - 1, 7 + a * 7, 5 + a * 4, e < 0 ? [255, 244, 200] : [255, 70, 60], 0.5);
        }
    });
    // --- the square itself, opened out: buildings in from either side, their screens at different heights ---
    const [LEFT, RIGHT] = [92, 388];
    const walls = { ...look, mist: 0 };
    for (let x = LEFT, k = 0; x > L - 60; x -= 62, k++)
        block(fg, 214, x - 62, 62, 150 + ((k * 47 + 20) % 66), 'flat', walls, h.side, 320 + k);
    for (let x = RIGHT, k = 0; x < R; x += 62, k++)
        block(fg, 214, x, 62, 156 + ((k * 41 + 8) % 62), 'flat', walls, h.side, 340 + k);
    // Screens, and more screens: big ones with some wall round them.
    const boardsAt = [
        [40, 66, 46, 62], [36, 136, 52, 26], [-24, 40, 44, 52], [-26, 104, 48, 50], [-88, 62, 52, 38], [-84, 112, 44, 44],
        [394, 52, 50, 42], [396, 104, 46, 56], [456, 34, 48, 70], [458, 118, 44, 34],
    ];
    for (let x = -150, k = 0; x > L - 50; x -= 62, k++) {
        if (k % 3 === 1)
            boardsAt.push([x + 4, 54, 44, 94]);
        else
            boardsAt.push([x, 44 + ((k * 29) % 34), 50, 44], [x + 4, 118, 42, 36]);
    }
    for (let x = 518, k = 0; x < R; x += 62, k++) {
        if (k % 3 === 0)
            boardsAt.push([x + 2, 50, 46, 60]);
        else
            boardsAt.push([x, 40 + ((k * 23) % 34), 50, 44]);
        // (The theatre's in the way of some.)
        if (k % 3 && (x < 560 || x > 710))
            boardsAt.push([x + 4, 112, 42, 34]);
    }
    for (const [x, y, w, hh] of boardsAt)
        paint(fg, box(x - 2, y - 2, w + 4, hh + 4), ramp('#2a2636'), { sh: 1, hi: 1 });
    c.touch.push({ id: 'screens', kind: 'flip', x: L, y: 28, w: LEFT + 2 - L, h: 134 }, { id: 'screens', kind: 'flip', x: RIGHT + 2, y: 28, w: R - RIGHT - 2, h: 104 });
    if (on)
        for (const [x, k] of [[-150, 3], [40, 0], [440, 1], [640, 5]])
            c.lights.push({ x, y: 214, rx: 170, ry: 96, col: neon[k], a: dark ? 0.9 : 0.18 });
    if (on)
        c.lights.push({ x: 240, y: 262, rx: 220, ry: 64, col: [255, 220, 240], a: dark ? 0.75 : 0 });
    c.live.push((p, m) => {
        for (const [i, [x, y, w, hh]] of boardsAt.entries()) {
            if (x + w < c.from || x > c.to)
                continue;
            billboard(p, x, y, w, hh, i * 5 + 1, m, neon, on ? (dark ? 1 : 0.92) : 0.16);
            if (on && dark && i % 2 === 0)
                glowAt(p, x + w / 2, y + hh / 2, w, hh, neon[(i * 5 + 1) % 7], 0.2 + 0.14 * m.pulse);
        }
    });
    // Shopfronts along the bottom, lit all night.
    for (const [a, b] of [[L, LEFT], [RIGHT, R]])
        for (let x = a; x < b; x += 31) {
            const w = Math.min(30, b - x);
            const k = Math.floor((x - a) / 31);
            // (Where the theatre goes.)
            if (x > 600 && x < 690)
                continue;
            fg.rect(x, 170, w, 44, hex('#2c2838'));
            c.emit.push((p) => {
                p.rect(x + 2, 180, w - 4, 30, mix(hex('#ffdc9a'), hex('#8a6a70'), dark ? 0 : 0.45));
                if (k % 3 === 1) {
                    // Frocks in this one.
                    for (let i = 6; i < w - 7; i += 8) {
                        const col = hex(['#8a4a5c', '#4a5a8a', '#5a7a5a'][(i + k) % 3]);
                        p.rect(x + i + 1, 186, 3, 4, hex('#c8a088'));
                        p.rect(x + i, 190, 5, 7, col);
                        p.rect(x + i - 1, 197, 7, 8, col);
                    }
                }
                else
                    for (let i = 3; i < w - 4; i += 4)
                        p.rect(x + i, 192 + ((i * 7) % 9), 3, 210 - 192 - ((i * 7) % 9), hex(['#8a4a5c', '#4a5a8a', '#5a7a5a'][(i + Math.abs(x)) % 3]));
                if (k % 3 === 2)
                    p.rect(x + w / 2 - 5, 184, 10, 26, hex('#6a5058'));
            });
            paint(fg, box(x, 171, w, 8), ramp([pal.accent, hex('#2f5fa8'), hex('#c8303c'), hex('#3a7a5a')][mod(k, 4)]), { sh: 1, hi: 1 });
        }
    // A theatre among them: its canopy out over the pavement, bulbs running round it.
    const show = c.is('marquee');
    const MX = 601;
    c.touch.push({ id: 'marquee', kind: 'flip', x: MX, y: 134, w: 96, h: 80 });
    fg.rect(MX + 4, 164, 92, 50, hex('#4a1c28'));
    for (const x of [MX + 11, MX + 38, MX + 65]) {
        paint(fg, box(x, 180, 22, 34), ramp('#c89a48'), { sh: 1, hi: 1 });
        c.emit.push((p) => {
            p.rect(x + 2, 183, 8, 26, show ? hex('#ffe0a0') : dye([hex('#6a4a48')], h.amb)[0]);
            p.rect(x + 12, 183, 8, 26, show ? hex('#ffe0a0') : dye([hex('#6a4a48')], h.amb)[0]);
        });
    }
    paint(fg, poly([[MX - 4, 142], [MX + 96, 142], [MX + 92, 170], [MX, 170]]), ramp('#a82436'), { sh: 2, hi: 2 });
    if (show)
        c.lights.push({ x: MX + 46, y: 210, rx: 100, ry: 50, col: [255, 214, 130], a: dark ? 1.1 : 0.2 });
    c.live.push((p, m) => {
        p.rect(MX + 6, 148, 80, 16, show ? [255, 246, 222] : t(hex('#a89c94')));
        bigText(p, MX + 13, 151, 'TONITE', INK, 2, 0.9);
        p.text(MX + 66, 150, 'TWO', hex('#b02438'));
        p.text(MX + 63, 157, 'SHOWS', hex('#b02438'));
        for (let i = 0; i < 48; i++) {
            const u = (i / 48) * 236;
            const [x, y] = u < 92 ? [MX + u, 144] : u < 118 ? [MX + 91, 144 + (u - 92)] : u < 210 ? [MX + 210 - u, 168] : [MX + 1, 168 - (u - 210) * 0.92];
            const lit = show && mod(i - Math.floor(m.t * 2), 4) < 2;
            p.rect(x, y, 2, 2, lit ? [255, 246, 196] : t(hex('#b08a50')));
            if (lit && i % 4 === 0)
                glowAt(p, x, y, 8, 8, [255, 220, 130], 0.5);
        }
    });
    // The street: wet-looking tar, lanes, a crossing under the student's feet.
    soil(fg, c, { y0: () => 212, cols: tones('#2c2a36', '#3a3844', '#484652', '#5a5862', '#74727c'), horizon: 172, seed: 80, grit: 0.004 });
    paint(fg, box(L - 2, 211, LEFT + 8 - L, 4), ramp('#9a96a4'), { sh: 1, hi: 1 });
    paint(fg, box(RIGHT - 6, 211, R - RIGHT + 8, 4), ramp('#9a96a4'), { sh: 1, hi: 1 });
    for (let y = 256; y < Math.min(B, 292); y++) {
        const z = (y - 172) / 100;
        for (let x = L; x < R; x++) {
            const u = (x - 240) / z;
            // (Across the avenue, not round the whole square.)
            if (Math.abs(u) < 246 && mod(u, 34) < 18 && rough(x / 5, y / 3, 12, 3) > 0.36)
                fg.set(x, y, tone(tones('#a8a4a8', '#ccc8c8', '#e8e4e0'), rough(x / 9, y / 4, 6), x, y));
        }
    }
    for (const e of [-1, 1])
        for (let y = 214; y < 254; y++)
            if (mod(y, 9) < 5)
                fg.rect(240 + e * (y - 172) * 0.34, y, 1 + (y - 200) / 30, 1, hex('#d8d4d0'));
    c.live.push((p, m) => {
        // What the screens throw on the road.
        if (on && dark)
            for (let i = 0; i < 80; i++) {
                const x = L + ((i * 97) % (R - L));
                const y = 216 + ((i * 37) % 70);
                p.rect(x + Math.sin(m.clock + i) * 2, y, 5 + (i % 9), 1, neon[mod(i + Math.floor(m.t), 7)], 0.2 + 0.16 * m.pulse);
            }
        // Cabs across the junction, and everybody else walking.
        for (let k = 0; k < 14; k++) {
            const d = k % 2 ? 1 : -1;
            const x = L + mod(d * m.clock * (7 + (k % 4) * 2) + k * 71, R - L + 40) - 20;
            folk(p, Math.round(x), 220 + (k % 4) * 2, 22 + (k % 3), k, 1 + (Math.floor(m.clock * 4 + k) % 2), t);
        }
        for (const [k, y] of [[0, 236], [1, 246]]) {
            const d = k ? 1 : -1;
            const x = Math.round(L + mod(d * m.clock * 34 + k * 230, R - L + 160) - 80);
            const car = ramp(t(k === 0 ? hex('#f0b41e') : mod(Math.floor((m.clock * 34 + 230) / (R - L + 160)), 3) ? hex('#f0b41e') : hex('#3f9ad8')));
            shadow(p, x, y + 1, 30, 0.34);
            paint(p, blob([[x - 30, y - 2], [x - 30, y - 10], [x - 18, y - 12], [x - 11, y - 21], [x + 9, y - 21], [x + 17, y - 12], [x + 30, y - 9], [x + 30, y - 2]]), car, { sh: 4, hi: 2 });
            paint(p, poly([[x - 14, y - 12], [x - 9, y - 19], [x - 2, y - 19], [x - 2, y - 12]]), ramp(t(hex('#8fb0c4'))), { sh: 1, hi: 1 });
            paint(p, poly([[x + 1, y - 12], [x + 1, y - 19], [x + 7, y - 19], [x + 13, y - 12]]), ramp(t(hex('#8fb0c4'))), { sh: 1, hi: 1 });
            p.rect(x - 4, y - 24, 9, 3, [255, 246, 200]);
            for (let i = -22; i < 22; i += 4)
                p.rect(x + i, y - 8, 2, 2, INK);
            for (const e of [-18, 18]) {
                paint(p, ell(x + e, y - 2, 5), ramp(t(hex('#26242e'))), { sh: 1, hi: 0 });
                p.rect(x + e - 1, y - 3, 3, 3, t(hex('#a8a8b8')));
            }
            if (dark) {
                glowAt(p, x + d * 32, y - 6, 24, 9, [255, 246, 210], 0.8);
                p.rect(x - d * 30, y - 8, 2, 3, [255, 60, 50]);
            }
        }
        // Steam out of the road.
        // (The trains below push it up: more with the bass.)
        const low = hears(m, 'bass', 0.3);
        steam(p, 74, 250, m, 0.28 + 0.6 * low);
        steam(p, 78, 246, m, 0.2 + 0.6 * low);
        if (low > 0.45)
            steam(p, 70, 240, m, low - 0.35);
        p.rect(66, 250, 17, 2, t(hex('#22202a')));
    });
    // Red steps to sit on, to the right.
    moved(c, 122, () => {
        for (let k = 0; k < 7; k++)
            paint(near, box(338 + k * 5, 230 - k * 5, 112 - k * 8, 6), ramp('#c8303c'), { sh: 1, hi: 2 });
        shadow(near, 394, 236, 58, 0.2);
        c.emitNear.push((p) => {
            if (on)
                for (let k = 0; k < 7; k++)
                    p.rect(340 + k * 5, 230 - k * 5, 108 - k * 8, 1, hex('#ff8a80'));
        });
        c.front.push((p, m) => {
            for (let k = 0; k < 10; k++) {
                const up = Math.floor(k / 4);
                folk(p, 362 + (k % 4) * 17 + up * 6 + Math.floor(speck(k, 2, 6) * 5), 231 - up * 10 + (m.on && mod(k + m.near, 2) ? m.dip : 0), 17, k + 3, 0, t);
            }
        });
    });
    // The way down to the trains, to the left: railings, green globes, a breath of warm air.
    const globes = c.is('globes', dark);
    c.touch.push({ id: 'globes', kind: 'flip', x: -206, y: 176, w: 76, h: 74 });
    shadow(near, -168, 248, 40, 0.24);
    const rail = ramp('#2f5a4a');
    paint(near, box(-198, 222, 62, 27), ramp('#1c1a24'), { sh: 0, hi: 0 });
    for (let k = 0; k < 5; k++)
        near.rect(-196 + k * 5, 224 + k * 5, 58 - k * 5, 2, hex(['#8a8894', '#6e6c7a', '#545262', '#3c3a4a', '#2a2836'][k]));
    for (let x = -200; x <= -134; x += 6)
        near.rect(x, 210, 1, 14, rail[2]);
    for (const y of [209, 222])
        near.rect(-201, y, 68, 2, rail[y > 210 ? 1 : 3]);
    for (const x of [-202, -134]) {
        paint(near, box(x - 1, 190, 4, 60), rail, { sh: 1, hi: 1 });
        paint(near, box(x - 3, 246, 8, 4), rail, { sh: 1, hi: 1 });
    }
    paint(near, box(-192, 197, 50, 12), ramp('#20242c'), { sh: 0, hi: 1 });
    bigText(near, -188, 200, 'SUBWAY', [244, 244, 240], 1);
    for (const [k, col] of ['#c8303a', '#2f6fc0', '#e8b83a'].entries())
        flat(near, ell(-159 + k * 6, 202, 2), hex(col));
    c.emitNear.push((p) => {
        for (const x of [-202, -134]) {
            const s = ell(x + 1, 185, 6);
            paint(p, s, ramp(globes ? hex('#7ae0a0') : dye([hex('#4f8a6c')], h.amb)[0]), { sh: 2, hi: 2 });
        }
    });
    if (globes)
        c.lights.push({ x: -168, y: 236, rx: 90, ry: 40, col: [140, 240, 180], a: dark ? 0.8 : 0.1 });
    c.front.push((p, m) => {
        if (globes)
            for (const x of [-201, -133])
                glowAt(p, x, 185, 24, 22, [120, 240, 170], 0.45 + 0.25 * m.pulse);
        steam(p, -164, 236, m, 0.3);
    });
    // Pretzels and hot dogs, under a striped umbrella.
    moved(c, -64, () => {
        c.touch.push({ id: 'cart', kind: 'poke', x: -14, y: 186, w: 62, h: 66 });
        if (dark)
            c.lights.push({ x: 16, y: 244, rx: 60, ry: 36, col: [255, 214, 140], a: 0.8 });
        c.live.push((p) => extra(p, 38, 246, { top: '#e8e4ea', skin: '#b97a52', hair: '#2b2333', hairStyle: 'cap', arms: 'glass', shade: { ambient: h.fig, rim: [255, 210, 140], a: 0.4, side: -1 } }, 0, 0));
        shadow(near, 14, 251, 28, 0.24);
        near.rect(13, 190, 2, 34, hex('#c8c4cc'));
        for (let i = -32; i <= 32; i++) {
            const top = 186 + (i / 32) ** 2 * 11;
            for (let y = Math.round(top); y < 200 - Math.abs(Math.sin((i / 32) * Math.PI * 2.5)) * 2; y++)
                near.set(14 + i, y, tone(mod(Math.floor((i + 32) / 13), 2) ? tones('#a8842c', '#d8ac3c', '#f0cc5c') : tones('#2a5a9a', '#3a78c0', '#5c9ae0'), 0.7 - (y - top) * 0.05 - (i * h.side < 0 ? 0.2 : 0), 14 + i, y));
        }
        paint(near, box(-10, 222, 48, 22), ramp('#b8bcc8'), { sh: 3, hi: 2 });
        paint(near, box(-12, 219, 52, 4), ramp('#d8dce4'), { sh: 1, hi: 1 });
        near.rect(-8, 227, 44, 11, hex('#c8303a'));
        bigText(near, -4, 230, 'HOT DOGS', [255, 240, 200], 1);
        for (const x of [-2, 28])
            paint(near, ell(x, 246, 5), ramp('#2c2a38'), { sh: 1, hi: 1 });
        // Pretzels on their pegs.
        for (let k = 0; k < 4; k++)
            for (const [a, b] of [[-2, 0], [2, 0], [0, 2]])
                near.rect(-6 + k * 7 + a, 212 + b, 2, 3, hex('#a8622c'));
        near.rect(-10, 210, 30, 1, hex('#8a8490'));
        c.front.push((p, m) => {
            const hot = m.since('cart') < 3 ? 0.9 : 0.35;
            steam(p, 26, 217, m, hot);
            if (hot > 0.5)
                steam(p, 4, 217, m, hot);
        });
    });
    // Someone on buckets, with a crowd's worth of noise.
    moved(c, 636, () => {
        c.touch.push({ id: 'buckets', kind: 'poke', x: -22, y: 214, w: 52, h: 50 });
        c.live.push((p, m) => {
            const s = m.since('buckets');
            const quick = s < 3 ? 4 : 2;
            const hit = m.on || s < 3 ? mod(Math.floor((s < 3 ? m.clock * 3 : m.t) * quick), 2) : 0;
            const sh = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
            extra(p, 4, 256, { top: '#3f7a8a', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'cap', arms: 'glass', shade: sh }, m.t, 0.5 * m.energy, m.pace);
            for (const [k, x, col] of [[0, -12, '#e8e4ea'], [1, 4, '#f0b41e'], [2, 20, '#e8e4ea']]) {
                // Three buckets: the big one's the bass, and so on up.
                const v = m.on ? [m.bass, m.mids, m.highs][k] : 0;
                const down = v * m.dip > 0.4 ? 1 : 0;
                if (v > 0.25)
                    for (const q of [-1, 0, 1])
                        p.rect(x + q * 5, 244 - Math.round(v * 5) - Math.abs(q ? 0 : 1), 1, 2, [255, 246, 214], v * 0.8);
                shadow(p, x, 262, 9, 0.24);
                paint(p, poly([[x - 6, 248 + down], [x + 6, 248 + down], [x + 8, 262], [x - 8, 262]]), ramp(t(hex(col))), { sh: 2, hi: 1 });
                p.rect(x - 6, 248 + down, 13, 1, t(hex('#8a8490')));
            }
            for (const e of [-1, 1]) {
                const up = (e > 0 ? hit : 1 - hit) * 9;
                p.line(4 + e * 5, 239, 4 + e * 13, 247 - up, t(hex('#e8c890')));
                if (!up && (m.on || s < 3))
                    for (const q of [-2, 0, 2])
                        p.set(4 + e * 13 + q * 2, 243 - Math.abs(q), [255, 250, 220], 0.8);
            }
        });
    });
    // Close by: a traffic light and a bin on the corner; one of the striped chimneys they stand over a leaking steam pipe.
    const { l, r } = c.edge;
    paint(c.close, box(l + 16, 214, 5, B - 214), ramp('#4a5a54'), { sh: 1, hi: 1 });
    paint(c.close, box(l + 8, 176, 21, 46), ramp('#c89a2c'), { sh: 3, hi: 2 });
    for (const [k, col] of ['#e84038', '#7a6a3c', '#3c6a4a'].entries())
        paint(c.close, ell(l + 18, 184 + k * 14, 4), ramp(col), { sh: 1, hi: 1 });
    paint(c.close, poly([[l + 38, B - 44], [l + 74, B - 44], [l + 70, B + 4], [l + 42, B + 4]]), ramp('#4f6a5c'), { sh: 4, hi: 2 });
    for (let x = l + 43; x < l + 70; x += 5)
        c.close.rect(x, B - 38, 1, 40, hex('#2c4238'));
    paint(c.close, box(l + 35, B - 48, 42, 6), ramp('#5c7a6a'), { sh: 1, hi: 1 });
    for (let j = 0; j < 104; j++) {
        const half = 13 + (j > 84 ? (j - 84) * 0.5 : 0);
        const y = B - 104 + j;
        for (let i = -Math.round(half); i <= half; i++)
            c.close.set(r - 26 + i, y, tone(mod(Math.floor(j / 17), 2) ? tones('#a8a09c', '#dcd6d0', '#f6f2ec') : tones('#a83c1c', '#e0602c', '#f88a4c'), 0.6 + (i / half) * h.side * 0.4, Math.round(r - 26 + i), Math.round(y)));
    }
    paint(c.close, ell(r - 26, B - 104, 13, 3), ramp('#4a3a3c'), { sh: 1, hi: 1 });
}
export function castle(c) {
    const { bg, fg, near, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'night' ? { sky: ['#0a1236', '#12205a', '#1f357c', '#3a529c'] } : ROSE[time]);
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[160, 286], [330, 286], [34, 290], [534, 290]];
    c.wall = [];
    const sun = time === 'day' ? [392, 40] : time === 'night' ? [60, 44] : [330, 128];
    sky(c, L, T, R - L, 188 - T, { sun, r: 12, hour: h, clouds: 0, arc: { x1: 380, hz: 176, top: 138 } });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0 : 0.35, to: 160, low: low(time), hole: { x: sun[0], y: sun[1], r: 17 } });
    const WATER = 190;
    const look = CITY[time];
    skyline(bg, c, { base: 188, look: { ...look, wall: look.wall.map((v) => mix(v, look.haze, 0.3)) }, side: h.side, seed: 44, low: 10, high: 32, wide: 12 });
    block(bg, 188, 294, 22, 64, 'flat', look, h.side, 501);
    block(bg, 188, 326, 14, 40, 'spire', look, h.side, 502);
    block(bg, 188, -14, 17, 50, 'step', look, h.side, 503);
    if (dark)
        for (const [k, [x, w, hh]] of [[294, 22, 64], [-14, 17, 33]].entries())
            within(c, (p, m) => facade(p, m, { x, w, base: 188, top: 188 - hh, cols: showLights(pal)[k], seed: k }));
    const tint = dark ? hex('#081028') : mix(hex('#4a7a78'), hex(h.sky[1]), 0.3);
    const still = { y0: WATER, y1: 268, tint, a: dark ? 0.3 : 0.4, squash: 1.9, wob: 3 };
    mirror(bg, c, still);
    distance(c, 0.06);
    const far = painted(bg);
    // The keep, up on its stone foot.
    const flood = c.is('castle', time !== 'day');
    c.touch.push({ id: 'castle', kind: 'flip', x: 110, y: 40, w: 112, h: 130, far: true });
    const own = dark && flood ? [255, 246, 226] : h.amb;
    const white = dye(tones('#a8a4a8', '#cfcac8', '#ebe6e0', '#fffaf0'), own);
    const tile = dye(tones('#2c3a40', '#43555a', '#617478', '#8a9c9c'), dark && flood ? [210, 220, 220] : h.amb);
    const stone = dye(tones('#4c4a4c', '#6c6866', '#8c8680', '#b0a89e'), own);
    const cx = 166;
    /** Its stone foot, from `top` down to the water, `half` wide each way at the top. */
    const foot = (x0, top, half0, flare) => {
        for (let y = top; y < WATER; y++) {
            const half = half0 + (y - top) ** 1.35 * flare;
            for (let i = -Math.round(half); i <= half; i++) {
                const row = Math.floor(y / 5);
                const edge = y % 5 === 0 || mod(i + row * 7 + Math.floor(speck(row, Math.floor((i + 90) / 9), 2) * 4), 9) === 0;
                bg.set(x0 + i, y, tone(stone, 0.55 + (i / half) * h.side * 0.3 + (speck(Math.floor((i + row * 7) / 9), row, 6) - 0.5) * 0.5 - (edge ? 0.35 : 0), x0 + i, y));
            }
        }
    };
    /** Storey on storey from `y` up, each with its roof; returns where the last one ends. */
    const storeys = (x0, y, all) => {
        for (const [half, wall, roof] of all) {
            for (let j = 0; j < wall; j++)
                for (let i = -half; i <= half; i++) {
                    const win = j > wall * 0.35 && j < wall * 0.8 && mod(i, 8) < 4 && Math.abs(i) < half - 2;
                    bg.set(x0 + i, y - j, win ? (mod(i, 2) ? tile[0] : white[1]) : j === 1 || j === wall - 1 ? white[0] : tone(white, 0.62 + (i / half) * h.side * 0.36 + (speck(i, j, half) - 0.5) * 0.16, x0 + i, y - j));
                }
            y -= wall;
            // Eaves that sweep out and turn up at the corners.
            for (let j = 0; j < roof; j++) {
                const w = half + 7 - (j / roof) * 12 + (j < 1 ? 1 : 0);
                for (let i = -Math.round(w); i <= w; i++) {
                    const up = Math.max(0, Math.abs(i) - half - 1) * 0.55;
                    bg.set(x0 + i, y - j - up, tone(tile, (mod(i, 3) === 0 ? 0.7 : 0.42) + (i / w) * h.side * 0.26 - (j === 0 ? 0.35 : 0), x0 + i, y - j));
                }
            }
            // A gable in every other roof.
            if (roof !== 8)
                for (let j = 0; j < 9; j++)
                    for (let i = -9 + j; i <= 9 - j; i++)
                        bg.set(x0 + i, y - j - 2, Math.abs(i) > 7 - j ? tile[1] : white[2]);
            y -= roof - 2;
        }
        return y;
    };
    foot(cx, 138, 40, 0.22);
    const top = storeys(cx, 140, [[36, 15, 9], [30, 12, 9], [24, 11, 8], [18, 10, 8], [12, 10, 11]]);
    for (const e of [-1, 1])
        bg.rect(cx + e * 7, top - 3, 1, 4, hex('#d8b04a'));
    // A turret at the corner of the wall, further round.
    foot(394, 168, 25, 0.24);
    storeys(394, 169, [[22, 12, 8], [14, 10, 8]]);
    // Trees crowd its foot, lit green after dark; a low stone bank along the water.
    const green = tones('#163018', '#24501f', '#3a742a', '#62a23c', '#a0cc58');
    const q = rng(c.seed + 9);
    for (let r = 0; r < 2; r++)
        for (let x = Math.min(L, 0) - 10; x < 268; x += 17 + r * 4) {
            if (r === 0 && Math.abs(x - cx) < 34)
                continue;
            const s = 30 + q() * 20 - (Math.abs(x - cx) < 46 ? 12 : 0);
            leafy(bg, Math.round(x + q() * 6), 184 + r * 3, s, dye(green, dark && flood ? [225, 255, 190] : h.amb, look.haze, 0.06), h.side, 600 + r * 90 + Math.round(x), { full: 0.6 });
        }
    for (let x = 436; x < R + 20; x += 19)
        leafy(bg, x, 185, 22 + q() * 14, dye(green, h.amb, look.haze, 0.3), h.side, 700 + x, { full: 0.6 });
    for (let j = 184; j < WATER; j++)
        for (let x = L; x < R; x++)
            bg.set(x, j, tone(stone, 0.5 + (speck(Math.floor(x / 6 + (j % 2) * 0.5), Math.floor(j / 3), 3) - 0.5) * 0.7 - (j % 3 === 0 ? 0.2 : 0), x, j));
    // Carp on a pole by the water, as they fly them in spring: the black one's the bass, the red the middle, the small blue one the highs.
    const POLE = 282;
    bg.rect(POLE, 116, 2, 72, dye([hex('#c8b89a')], h.amb)[0]);
    bg.rect(POLE - 1, 113, 4, 3, dye([hex('#e8bc4c')], h.amb)[0]);
    within(c, (p, m) => {
        const all = [['#34343e', '#f4f0e6', 42, 11, 'bass'], ['#d8402e', '#ffe0c8', 33, 9, 'mids'], ['#3a78c8', '#e0f0fc', 25, 7, 'highs']];
        for (const [k, [col, pale, len, hh, part]] of all.entries()) {
            const [a, b] = [hex(col), hex(pale)];
            cloth(p, m, {
                x: POLE + 2, y: 116 + [0, 18, 33][k], len, hh, v: 0.12 + 0.88 * hears(m, part, 0.3), k, wave: 0.55,
                light: dark && flood ? (q) => q.map((s) => s * 0.86) : t,
                // Round-mouthed, drawing in to the tail, and the tail spread.
                shape: (u) => (u < 0.78 ? 1 - u * 0.62 : 0.52 + (u - 0.78) * 2.2),
                col: (u, v) => (u < 0.06 ? b : u > 0.1 && u < 0.18 && Math.abs(v - 0.42) < 0.2 ? (u < 0.15 ? INK : [255, 255, 255]) : u > 0.8 ? (mod(Math.floor(v * hh), 2) ? a : mix(a, b, 0.4)) : v > 0.64 ? b : u > 0.22 && mod(Math.floor(u * len) + (Math.floor(v * hh) % 2) * 2, 4) === 0 ? mix(a, b, 0.55) : a),
            });
        }
    });
    if (dark && flood)
        for (const x of [96, 166, 236, 394])
            glowAt(bg, x, 172, 54, 38, [190, 255, 130], 0.3);
    reflect(c, far, still);
    c.liveBg.push((p, m) => {
        if (dark && flood && m.on)
            glowAt(p, cx, 96, 74, 74, [255, 236, 190], 0.16 * m.pulse);
    });
    distance(c, 0.15);
    c.rate = 0.45;
    // Nearer, to the right: a red bridge from a rock with a pine on it over to the gardens.
    const EDGE = 225;
    const was = painted(bg);
    const [BX, HALF] = [500, 66];
    const pine = dye(tones('#12281c', '#1f4028', '#335c34', '#54803f'), h.amb);
    const rocks = dye(tones('#38363a', '#5a5654', '#807a72', '#a8a094'), h.amb);
    const lawn = dye(tones('#2c4a22', '#46702c', '#6a9a3e', '#94bc58'), h.amb);
    const blossom = dye(tones('#a85a7c', '#d0809c', '#eca6ba', '#fbcad6', '#fff0f2'), h.amb);
    const side = (x) => 211 - Math.min(7, Math.max(0, x - 566) * 0.12) + Math.max(0, 566 - x) ** 2 * 0.07 + (rough(x / 9, 3, 91, 2) - 0.5) * 3;
    for (let x = 552; x < R; x++)
        for (let y = Math.round(side(x)); y < EDGE; y++)
            bg.set(x, y, y > 217 ? tone(rocks, rough(x / 5, y / 3, 92) + (y > 222 ? -0.2 : 0.08), x, y) : tone(lawn, rough(x / 7, y / 3, 93) + 0.1, x, y));
    for (let x = 598, k = 0; x < R + 30; x += 34, k++) {
        if (k % 3 === 1)
            leafy(bg, x, 209, 46 + q() * 8, blossom, h.side, 740 + k, { trunk: dye([hex('#5a3f3c')], h.amb)[0] });
        else
            fir(bg, x, 210, 58 + q() * 26, pine, h.side, 760 + k);
    }
    for (const [x, w, hh] of [[426, 17, 13], [442, 9, 7], [412, 8, 6]])
        boulder(bg, x, EDGE - 1, w, hh, rocks, h.side, x);
    const bark = ramp(dye([hex('#6a4a3a')], h.amb)[0]);
    paint(bg, limb([[422, 214], [418, 198], [426, 186], [419, 174]], [3, 2.6, 2.2, 1.4]), bark, { sh: 1, hi: 1, line: false });
    paint(bg, limb([[419, 196], [406, 190]], [1.6, 1]), bark, { sh: 0, hi: 0, line: false });
    for (const [x, y, w] of [[419, 170, 17], [434, 184, 13], [404, 188, 14]])
        for (let j = -6; j <= 3; j++)
            for (let i = -w; i <= w; i++)
                if ((i / w) ** 2 + (j / 6) ** 2 + (rough((x + i) / 3, (y + j) / 2, 94, 2) - 0.5) < 0.95)
                    bg.set(x + i, y + j, tone(pine, 0.62 - j * 0.09 + (i / w) * h.side * 0.14 + (speck(x + i, y + j, 95) - 0.5) * 0.4, x + i, y + j));
    const deck = (x) => 211 - 23 * (1 - ((x - BX) / HALF) ** 2);
    const red = dye(tones('#6a1a1c', '#a42a26', '#d8442e', '#f47a4c'), h.amb);
    const gold = dye([hex('#e8bc4c')], h.amb)[0];
    for (const x of [BX - 38, BX - 13, BX + 13, BX + 38])
        for (let y = Math.round(deck(x)); y < EDGE + 1; y++)
            for (let i = -1; i <= 1; i++)
                bg.set(x + i, y, red[i * h.side > 0 ? 2 : i ? 0 : 1]);
    bg.rect(BX - 40, 216, 80, 2, red[0]);
    for (let x = BX - HALF; x <= BX + HALF; x++) {
        const y = Math.round(deck(x));
        for (const [j, v] of [[0, 3], [1, 2], [2, 1], [3, 1], [4, 0], [-4, 1], [-9, 3], [-8, 1]])
            bg.set(x, y + j, red[v]);
        if (mod(x - BX, 11) < 2)
            for (let j = -12; j < 0; j++)
                bg.set(x, y + j, j < -10 ? gold : red[mod(x - BX, 11) ? 1 : 2]);
    }
    // (All of that, upside down in the water.)
    reflect(c, was, { y0: EDGE, y1: 266, tint, a: 0.42, squash: 1.4, wob: 3 });
    // To the left: lotus, thick near our side.
    const pads = dye(tones('#1f4a34', '#2f6a42', '#4c8c50', '#7ab068'), h.amb);
    const lotus = [];
    for (let k = 0; k < 46; k++) {
        const x = -150 + q() * 210;
        const y = 238 + q() * 24;
        const w = 4 + (y - 232) * 0.2 + q() * 2;
        if (Math.abs(x + 96) < 13 && y > 246)
            continue;
        for (let j = -2; j <= 2; j++)
            for (let i = -Math.round(w); i <= w; i++)
                if ((i / w) ** 2 + (j / 2.4) ** 2 <= 1 && !(j < 0 && Math.abs(i - 1) < 1))
                    bg.set(x + i, y + j, tone(pads, 0.6 - j * 0.12 + (speck(Math.round(x + i), Math.round(y + j), 97) - 0.5) * 0.3, Math.round(x + i), Math.round(y + j)));
        for (let i = -Math.round(w) + 1; i < w; i++)
            bg.set(x + i, y + 3, mix(tint, INK, 0.3), 0.6);
        if (k % 5 === 0)
            lotus.push([Math.round(x), Math.round(y)]);
    }
    for (const [x, y] of lotus) {
        for (const [i, j, v] of [[-3, -3, 2], [3, -3, 2], [-2, -5, 3], [2, -5, 3], [0, -6, 4], [0, -4, 3], [-1, -3, 1], [1, -3, 1]])
            bg.rect(x + i - 1, y + j, 2, 3, blossom[v]);
        bg.rect(x - 1, y - 3, 2, 1, gold);
    }
    const shut = (x, y) => x > 392 && y < EDGE + 2;
    c.liveBg.push((p, m) => {
        ripples(p, L, R - L, WATER, 268, m, mix(hex(h.sky[h.sky.length - 1]), [255, 255, 255], 0.35), null, (x, y) => !shut(x, y) && !(x < 70 && y > 234));
        glitter(p, m, c, { y0: WATER + 3, y1: 262, n: 190, col: dark ? [255, 226, 170] : [255, 255, 255], seed: 98, a: dark ? 0.7 : 0.9, at: (x, y) => !shut(x, y) && !(x < 70 && y > 234) });
        // Rings spread on the beat, here and there: something heavy in the water.
        for (let k = 0; k < 4; k++) {
            const n = Math.floor(m.roll / 2 + k * 0.25);
            const a = mod(m.roll / 2 + k * 0.25, 1);
            const x = Math.max(L, -120) + speck(n, k, 5) * Math.min(R - L, 740);
            const yy = 204 + speck(n, k, 6) * 44;
            if (shut(x - 24, yy - 8) || shut(x + 24, yy - 8))
                continue;
            for (let g = 0; g < 40; g++)
                p.set(x + Math.cos(g * 0.157) * a * 24, yy + Math.sin(g * 0.157) * a * 7, [230, 240, 255], 0.6 * (1 - a) * (0.25 + 0.75 * hears(m, 'bass', 0.5)));
        }
        // Over the bridge, under paper umbrellas.
        for (let k = 0; k < 4; k++) {
            const a = mod(m.clock * (0.014 + k * 0.003) * (k % 2 ? 1 : -1) + k * 0.29, 1);
            const x = Math.round(BX - HALF + 6 + a * (HALF * 2 - 12));
            const y = Math.round(deck(x));
            folk(p, x, y, 16, k + 4, 1 + (Math.floor(m.clock * 2.6 + k) % 2), t);
            if (k % 2)
                for (let i = -7; i <= 7; i++)
                    p.rect(x + i, y - 21 + Math.abs(i) * 0.5, 1, 2, t(i % 3 ? [pal.accent, hex('#e8bc4c')][k >> 1] : [250, 240, 226]));
            for (let i = -7; i <= 7; i++) {
                const j = Math.round(deck(x + i));
                p.set(x + i, j - 9, red[3]);
                p.set(x + i, j - 8, red[1]);
                p.set(x + i, j - 4, red[1]);
            }
        }
        // Paper boats with a candle each, drifting by; koi when you touch the water.
        if (dark)
            for (let k = 0; k < 9; k++) {
                const x = L + mod(k * 97 + m.clock * (2.4 + (k % 3)), R - L + 30) - 15;
                const yy = 232 + ((k * 29) % 24) + Math.sin(m.clock + k) * 0.8;
                p.rect(x - 3, yy, 7, 2, [200, 120, 70]);
                p.rect(x - 2, yy - 5, 5, 5, [255, 214, 140]);
                glowAt(p, x, yy - 2, 14, 10, [255, 180, 90], 0.35 + 0.5 * hears(m, 'mids', 0.4));
                p.rect(x - 1, yy + 3, 3, 5, [255, 190, 100], 0.35);
            }
        const s = m.since('koi');
        for (let k = 0; k < 5; k++) {
            const a = m.clock * (0.3 + k * 0.05) + k * 1.3;
            const close = s < 5 ? Math.min(1, s, 5 - s) : 0;
            const x = 330 + Math.cos(a) * (60 - close * 34);
            const yy = 242 + Math.sin(a) * (12 - close * 5);
            const d = Math.sin(a) > 0 ? -1 : 1;
            for (let i = 0; i < 15; i++)
                p.rect(x - d * i, yy + Math.sin(i * 0.5 + m.clock * 6) * 0.9 - (i > 1 && i < 8 ? 1 : 0), 1, i > 1 && i < 8 ? 4 : i < 11 ? 2 : 3, i % 6 < 3 ? t(hex('#f0703a')) : t([250, 244, 236]), 0.85);
        }
        // An egret among the lotus, very still; disturbed, it stabs at something.
        const e = m.since('egret');
        const dip = e < 0.5 ? Math.sin((e / 0.5) * Math.PI) : mod(m.clock, 19) < 0.5 ? Math.sin(mod(m.clock, 19) * 2 * Math.PI) : 0;
        const plume = ramp(t(hex('#f6f4ee')));
        const [ex, ey] = [-96, 256];
        for (const i of [-2, 2])
            p.rect(ex + i, ey - 13, 1, 13, t(hex('#3a3634')));
        p.rect(ex - 5, ey, 11, 1, [236, 244, 250], 0.6);
        paint(p, blob([[ex - 12, ey - 13], [ex - 4, ey - 21], [ex + 6, ey - 21], [ex + 7, ey - 14], [ex, ey - 11]]), plume, { sh: 2, hi: 1 });
        const [hx, hy] = [ex + 8 + dip * 9, ey - 35 + dip * 28 + (m.pulse > 0.6 ? 1 : 0)];
        paint(p, limb([[ex + 5, ey - 18], [ex + 11 + dip * 2, ey - 25 + dip * 10], [hx - 2, hy + 3], [hx, hy]], [2.2, 1.6, 1.4, 2]), plume, { sh: 1, hi: 0 });
        p.rect(hx + 2, hy, 7, 1, t(hex('#e0a83a')));
        p.set(hx + 1, hy - 1, INK);
    });
    c.touch.push({ id: 'koi', kind: 'poke', x: 270, y: 226, w: 120, h: 36, far: true }, { id: 'egret', kind: 'poke', x: -112, y: 216, w: 36, h: 42, far: true });
    // Our bank: a gravel walk behind a kerb of stones.
    const bank = (x) => 262 + 2 * Math.sin(x * 0.03);
    soil(fg, c, { y0: bank, cols: tones('#6a5f58', '#847870', '#9e9288', '#b8aca0', '#d2c8bc'), horizon: 200, seed: 84, grit: 0.02 });
    for (let x = L; x < R; x += 11)
        boulder(fg, x + (speck(x, 1) - 0.5) * 4, bank(x) + 4, 6 + speck(x, 2) * 2, 6 + speck(x, 3) * 3, tones('#4a4648', '#6a6464', '#8c8480', '#b0a8a0', '#d0c8be'), h.side, Math.round(x) + 900);
    laid(c, 193, bank);
    // A stone lamp, somebody stopping by it.
    moved(c, 6, () => {
        const lampOn = c.is('stone-lamp', dark);
        c.touch.push({ id: 'stone-lamp', kind: 'flip', x: 374, y: 214, w: 30, h: 52 });
        const st = ramp('#9a948e');
        for (const s of [box(382, 246, 14, 18), box(377, 262, 24, 5), box(379, 240, 20, 6), box(381, 226, 16, 14)])
            paint(fg, s, st, { sh: 2, hi: 1 });
        paint(fg, poly([[373, 227], [380, 217], [398, 217], [405, 227]]), st, { sh: 2, hi: 1 });
        paint(fg, ell(389, 214, 3), st, { sh: 1, hi: 1 });
        c.emit.push((p) => p.rect(385, 230, 8, 7, lampOn ? [255, 220, 140] : hex('#3a3438')));
        if (lampOn) {
            c.lights.push({ x: 389, y: 262, rx: 100, ry: 40, col: [255, 196, 110], a: dark ? 1.1 : 0.2 });
            c.live.push((p, m) => glowAt(p, 389, 233, 34, 30, [255, 200, 120], 0.5 + 0.2 * m.pulse));
        }
        c.live.push((p, m) => {
            if (time === 'night')
                return;
            extra(p, 440, 282, { top: hexOf(pal.accent), bottom: '#5a4a6a', skin: '#eec1a0', hair: '#2b2333', hairStyle: 'bun', arms: 'glass', shade: { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side } }, m.t, 0.3 * m.energy, m.pace);
        });
    });
    // The cherry, over to the left, and a party under it.
    const bloom = tones('#a85a7c', '#d0809c', '#eca6ba', '#fbcad6', '#fff0f2');
    moved(c, -168, () => {
        const wood = ramp('#5a3f3c');
        paint(fg, limb([[14, 296], [22, 250], [44, 196], [74, 160]], [11, 8, 5, 2.5]), wood, { sh: 4, hi: 1 });
        paint(fg, limb([[30, 226], [6, 176], [-10, 150]], [5, 3.4, 2]), wood, { sh: 2, hi: 1 });
        paint(fg, limb([[42, 200], [82, 184], [116, 180]], [3.4, 2.2, 1]), wood, { sh: 1, hi: 1 });
        for (const [x, yy, s] of [[-12, 168, 70], [36, 150, 66], [80, 172, 48], [112, 188, 30], [60, 190, 34]])
            leafy(fg, x, yy + s * 0.5, s, bloom, h.side, 800 + x, { trunk: hex('#5a3f3c'), tall: 0.5 });
    });
    const party = c.is('party', dark);
    const hangs = [[-126, 206], [-96, 204], [-62, 204]];
    c.touch.push({ id: 'party', kind: 'flip', x: -136, y: 188, w: 84, h: 36 });
    if (party)
        c.lights.push({ x: -84, y: 262, rx: 110, ry: 56, col: [255, 160, 130], a: dark ? 1 : 0.12 });
    c.live.push((p, m) => {
        for (const [k, [x, y]] of hangs.entries()) {
            const sway = Math.round(m.on ? swing(m.t + k, 2) * (0.5 + 2.6 * m.bass) : Math.sin(m.clock + k));
            p.line(x, y - 16, x + sway, y - 6, t(INK));
            const s = ell(x + sway, y + 1, 5, 7);
            paint(p, s, ramp(party ? (k === 1 ? [255, 236, 200] : [255, 150, 160]) : t(hex(k === 1 ? '#f0e8dc' : '#e08a9c'))), { sh: 2, hi: 1 });
            for (const j of [-3, 1, 5])
                p.rect(x + sway - 4, y + j, 9, 1, party ? [240, 120, 120] : t(hex('#b8687c')), 0.5);
            if (party)
                glowAt(p, x + sway, y, 24, 22, [255, 170, 140], (dark ? 0.5 : 0.2) + 0.2 * m.pulse);
        }
    });
    flat(fg, poly([[-124, 272], [-34, 272], [-24, 292], [-136, 292]]), hex('#3f78b8'));
    for (let y = 273; y < 292; y += 6)
        fg.rect(-126 - (y - 272) * 0.6, y, 94 + (y - 272) * 1.1, 1, hex('#5c94d0'));
    c.live.push((p, m) => {
        const sh = { ambient: party && dark ? [246, 206, 200] : h.fig, rim: party && dark ? [255, 190, 160] : h.rim, a: 0.45 };
        extra(p, -102, 284, { top: '#e8a040', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'short', arms: m.energy > 0.55 ? 'one' : 'glass', shade: { ...sh, side: 1 } }, m.t, 0.4 * m.energy, m.pace);
        extra(p, -56, 284, { top: '#5a8ab8', skin: '#eec1a0', hair: '#4a2f22', hairStyle: 'long', arms: 'glass', shade: { ...sh, side: -1 } }, m.t + 1, 0.4 * m.energy, m.pace);
    });
    paint(near, box(-108, 273, 58, 5), ramp('#8a4a34'), { sh: 1, hi: 1 });
    for (const x of [-105, -56])
        paint(near, box(x, 278, 4, 9), ramp('#6a3628'), { sh: 1, hi: 0 });
    // Rice balls, three-coloured dumplings, a bottle.
    paint(near, box(-100, 268, 18, 6), ramp('#2a2030'), { sh: 1, hi: 1 });
    for (let k = 0; k < 3; k++)
        paint(near, poly([[-98 + k * 5, 270], [-96 + k * 5, 265], [-94 + k * 5, 270]]), ramp('#f6f2ea'), { sh: 1, hi: 0, line: false });
    for (let k = 0; k < 3; k++)
        for (const [j, col] of ['#f0a0b4', '#f6f2ea', '#8ab86a'].entries())
            near.rect(-75 + k * 4, 263 + j * 3, 3, 3, hex(col));
    paint(near, box(-60, 262, 5, 11), ramp('#e8e4dc'), { sh: 1, hi: 1 });
    near.rect(-59, 259, 3, 3, hex('#c8303a'));
    // Tea, to the right: a bench in red cloth under a great paper umbrella.
    moved(c, 46, () => {
        const open = c.is('umbrella');
        const [UX, UY] = [612, 194];
        c.touch.push({ id: 'umbrella', kind: 'flip', x: UX - 50, y: UY - 8, w: 100, h: 34 });
        c.live.push((p, m) => {
            extra(p, 632, 278, { top: '#6a5aa8', bottom: '#6a5aa8', skin: '#eec1a0', hair: '#2b2333', hairStyle: 'bun', arms: 'glass', shade: { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side } }, m.t, 0.25 * m.energy, m.pace);
        });
        paint(near, limb([[UX, 280], [UX, UY]], [1.8, 1.4]), ramp('#4a3230'), { sh: 1 });
        const paper = tones('#8a1c28', '#b82c34', '#dc4844', '#f07060', '#ffa08a');
        if (open)
            for (let i = -48; i <= 48; i++) {
                const u = i / 48;
                const y0 = UY - 2 + 19 * Math.abs(u) ** 1.25;
                const y1 = UY + 21 + Math.abs(u) * 2 - 3 * Math.abs(Math.sin(u * Math.PI * 4));
                for (let y = Math.round(y0); y < y1; y++) {
                    const v = (y - UY) / 22;
                    const rib = Math.abs(mod(u / Math.max(0.2, v + 0.12) * 4, 1) - 0.5) < 0.09;
                    near.set(UX + i, y, v > 0.62 && v < 0.76 ? hex('#f6ead8') : tone(paper, 0.66 + u * h.side * 0.3 - (rib ? 0.24 : 0) + (y < y0 + 1.5 ? 0.24 : 0) - v * 0.1, UX + i, y));
                }
            }
        else
            paint(near, poly([[UX, UY - 6], [UX + 5, UY + 6], [UX + 4, UY + 46], [UX - 4, UY + 46], [UX - 5, UY + 6]]), paper, { sh: 2, hi: 1 });
        paint(near, ell(UX, UY - 4, 3, 2), ramp('#3a2a2c'), { sh: 1, hi: 1 });
        shadow(near, 622, 284, 40, 0.2);
        for (const x of [588, 652])
            paint(near, box(x, 274, 4, 11), ramp('#5a3a30'), { sh: 1, hi: 0 });
        paint(near, box(582, 266, 80, 6), ramp('#d83a3a'), { sh: 1, hi: 2 });
        for (let x = 583; x < 661; x++)
            for (let j = 0; j < 5 + (x % 9 < 4 ? 1 : 0); j++)
                near.set(x, 272 + j, ramp('#d83a3a')[j > 3 ? 0 : 1]);
        // The kettle, a cup, sweets on a plate.
        paint(near, blob([[586, 265], [588, 256], [598, 256], [600, 265]]), ramp('#3a3a46'), { sh: 2, hi: 1 });
        near.line(588, 255, 592, 250, INK);
        near.line(592, 250, 597, 255, INK);
        near.line(600, 260, 604, 257, INK);
        paint(near, box(606, 260, 6, 6), ramp('#7aa080'), { sh: 1, hi: 1 });
        near.rect(644, 264, 12, 2, hex('#e8e2d8'));
        for (const [k, col] of ['#f0a0b4', '#8ab86a', '#f6f2ea'].entries())
            paint(near, ell(647 + k * 3, 262, 2), ramp(col), { sh: 1, hi: 0, line: false });
        c.front.push((p, m) => steam(p, 604, 256, m, 0.35));
    });
    c.front.push((p, m) => {
        for (let k = 0; k < 34; k++) {
            const yy = 130 + mod(k * 31.7 + m.clock * (9 + (k % 4) * 3) + m.ran.mids * 5, B - 130);
            // (The highs set them fluttering.)
            const x = L + mod(k * 57.3 + m.clock * 7, R - L) + Math.sin(m.clock * 1.4 + k) * 7 + Math.sin(m.clock * 5 + k * 2) * 3 * hears(m, 'highs', 0);
            p.rect(x, yy, Math.floor(m.clock * 4 + k) % 2 ? 2 : 1, 1, t(k % 3 ? hex('#f8c4d2') : hex('#fff0f2')));
        }
    });
    // Close by: azaleas, and another cherry reaching in over our heads.
    const { l, r } = c.edge;
    for (const [x, s] of [[l + 62, 40], [l + 18, 62]])
        leafy(c.close, x, B + s * 0.35, s * 1.2, tones('#1c3a24', '#2e5a34', '#4a7c44', '#74a05a'), h.side, 870 + s, { full: 0.8 });
    for (let k = 0; k < 13; k++) {
        const x = l + 2 + q() * 66;
        const y = B - 4 - q() * (46 - Math.max(0, x - l - 30) * 0.7);
        paint(c.close, ell(Math.round(x), Math.round(y), 3, 2), ramp('#e85a94'), { sh: 1, hi: 1, line: false });
        c.close.rect(x, y, 1, 1, hex('#fff0b0'));
    }
    const boughs = [[[r + 20, T + 2], [r - 34, T + 22], [r - 98, T + 18]], [[r - 24, T + 18], [r - 50, T + 42], [r - 72, T + 50]]];
    for (const pts of boughs)
        paint(c.close, limb(pts, [4, 2.4, 0.8]), ramp('#5a3f3c'), { sh: 1, hi: 1, line: false });
    for (let k = 0; k < 90; k++) {
        const pts = boughs[k % 5 < 3 ? 0 : 1];
        const [a, b] = q() > 0.5 ? [pts[0], pts[1]] : [pts[1], pts[2]];
        const u = q();
        const x = Math.round(a[0] + (b[0] - a[0]) * u + (q() - 0.5) * 18);
        const y = Math.round(a[1] + (b[1] - a[1]) * u + (q() - 0.45) * 18);
        for (const [i, j] of [[-2, 0], [2, 0], [0, -2], [-1, 2], [1, 2]])
            c.close.rect(x + i - 1, y + j - 1, 2, 2, bloom[1 + (k % 4)]);
        c.close.rect(x, y, 1, 1, hex('#c8506a'));
    }
}
const hexOf = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
