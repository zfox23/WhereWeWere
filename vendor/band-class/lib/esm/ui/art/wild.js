/** Band Class art — out of town: a river in autumn, a ridge under the Milky Way, pink fields below Fuji, falls in Iceland, olive hills, old stones in the clouds, a cave of blue ice. */
import { Px, hex, mix, rng } from '../pixel';
import { patch, bayer, noise, rough, speck, tone, vivid } from './canvas';
import { dip, swing } from './dance';
import { bar, curtain, fireflies, heard, laser, starlight, way } from './lights';
import { distance, growing, laid, moved, INK, blob, box, ell, extra, glowAt, limb, mod, motes, paint, passing, poly, ramp, screen, shadow, within } from './stage';
import { birds, daylight, isDark, ripples, sky, steam } from './scenery';
import { along, balloon, boulder, campfire, clouds, dye, falls, fir, folk, leafy, milkyWay, mirror, onlooker, range, sea, soil, tinter, tones, tuft } from './land';
const DECK = {
    dawn: ['#8a80aa', '#d09ab0', '#ffd8bc'], day: ['#a8b8cc', '#dfe6ec', '#ffffff'], dusk: ['#7a4478', '#d0607c', '#ffb87a'], night: ['#12153a', '#20244e', '#363a70'],
};
const low = (t) => t === 'dawn' || t === 'dusk';
const PINE = tones('#10241c', '#1c3a28', '#2c5438', '#43724a', '#64965c');
const STONE = tones('#5a5450', '#857c74', '#aea498', '#d2c8ba', '#f0e8da');
/** Grass close to us at one edge of the picture, thickest and tallest right at it. */
const verge = (c, side, cols, n = 40, tall = 60) => {
    const q = rng(c.seed + 51 + side);
    for (let k = 0; k < n; k++) {
        const v = q();
        const x = (side < 0 ? c.edge.l : c.edge.r) - side * v * v * 104;
        const up = tall * (0.3 + q() * 0.7) * (1.1 - v * 0.7);
        const bend = (q() - 0.5) * 30;
        paint(c.close, limb([[x, c.B + 4], [x + bend * 0.3, c.B - up * 0.6], [x + bend, c.B - up]], [1.6, 1.2, 0.5]), ramp(cols[k % cols.length]), { sh: 1, hi: 1, line: false });
    }
};
/** A fern's frond, arching over from (x, y), `len` long, toward `lean`. */
const frond = (p, x, y, len, lean, col) => {
    const g = ramp(col);
    for (let k = 0; k < len; k++) {
        const u = k / len;
        const [a, b] = [x + lean * u * len, y - Math.sin(u * 2.1) * len * 0.72];
        p.rect(a, b, 2, 2, g[1]);
        const w = len * 0.2 * Math.sin(Math.min(1, u * 1.15 + 0.12) * Math.PI) + 1;
        if (k % 3 === 0)
            for (const e of [-1, 1])
                paint(p, limb([[a, b], [a + lean * w * 0.5, b + e * w]], [1.3, 0.6]), g, { sh: 0, hi: e < 0 ? 1 : 0, line: false });
    }
};
/** Something on four legs, facing `d`, `z` times life size, its head down (0) or up (1). Says where its head is. */
const beast = (p, x, y, d, z, col, up) => {
    const at = (a, b) => [x + a * d * z, y + b * z];
    shadow(p, x, y, Math.round(16 * z), 0.3);
    for (const u of [-12, -8, 7, 11]) {
        paint(p, limb([at(u, -14), at(u, -1)], [2.3 * z, 1.4 * z]), col, { sh: 1, hi: 0 });
        p.rect(x + u * d * z - 1, y - 2, 3, 2, INK);
    }
    paint(p, blob([at(-16, -13), at(-15, -24), at(0, -24), at(14, -25), at(16, -14), at(0, -10)]), col, { sh: 3, hi: 1 });
    const hd = at(23 - up * 3, -6 - 28 * up);
    paint(p, limb([at(12, -20), hd], [5 * z, 3.4 * z]), col, { sh: 2, hi: 1 });
    paint(p, limb([hd, [hd[0] + 7 * d * z, hd[1] + (up > 0.5 ? 3 : 2) * z]], [3.4 * z, 2.2 * z]), col, { sh: 1, hi: 1 });
    p.rect(hd[0] + 2 * d, hd[1] - 1, 1, 2, INK);
    return hd;
};
/** Whether there's ground at (x, y) with nothing standing on it. */
const bare = (c, x, y) => {
    const g = c.ground ?? c.floorboards;
    const [i, j] = [Math.round(x) + c.fg.ox, Math.round(y) + c.fg.oy];
    return !g || i < 0 || j < 0 || i >= c.fg.w || j >= c.fg.h || g.at[j * c.fg.w + i] === 2;
};
/** Glints on small waves, on leaves, on glass a long way off: the highs, each coming and going at its own pace, wider the nearer it is. */
export function glitter(p, m, o) {
    const v = m.on ? m.highs : 0.12;
    if (v < 0.04)
        return;
    for (let k = 0; k < o.n; k++) {
        const x = o.x0 + speck(k, 1, o.seed) * (o.x1 - o.x0);
        if (x < o.from || x > o.to)
            continue;
        const g = Math.sin(m.clock * (0.9 + speck(k, 3, o.seed) * 1.3) + k * 2.4);
        if (g < 0.2)
            continue;
        const u = speck(k, 2, o.seed);
        const y = o.y0 + u * (o.y1 - o.y0);
        if (o.at && !o.at(x, y))
            continue;
        const b = Math.min(1, v * 1.25) * g * g * (o.a ?? 0.9);
        const w = 1 + Math.round(u * 2.4 * g);
        p.rect(x - w, y, w * 2, 1, o.col, b);
        if (b > 0.5 && k % 3 === 0)
            for (const e of [-1, 1])
                p.set(x, y + e, o.col, b * 0.6);
    }
}
/** Long low swells coming in, crest and trough: the bass lifts them. */
export function swells(p, m, o) {
    const v = m.on ? m.bass : 0.14;
    if (v < 0.04)
        return;
    const beat = m.on ? m.roll : m.clock * 0.5;
    const [x0, x1] = [Math.max(o.x0, o.from), Math.min(o.x1, o.to)];
    for (let k = 0; k < o.rows; k++) {
        const a = mod(beat * 0.045 + k / o.rows, 1);
        const y0 = o.y0 + a * a * (o.y1 - o.y0);
        const much = v * Math.sin(a * Math.PI) ** 0.6 * (o.a ?? 1);
        const deep = 1 + Math.round(a * 3 * (0.5 + v));
        for (let x = Math.ceil(x0 / 2) * 2; x < x1; x += 2) {
            const n = noise(x / 46 + k * 9, beat * 0.06, o.seed) - 0.34;
            if (n < 0)
                continue;
            const y = Math.round(y0 + 3 * Math.sin(x * 0.014 + k * 2) + Math.sin(x * 0.045 + k));
            if (o.at && !o.at(x, y))
                continue;
            const b = much * Math.min(1, n * 5);
            p.rect(x, y, 2, 1, o.crest, 0.6 * b);
            p.rect(x, y + 1, 2, deep, o.trough, 0.42 * b);
        }
    }
}
/** Grass that the wind gets into: the middle of the song leans it over and back, a bank of it at a time. `foot(x)`: where the ground is; it grows `deep` px on down from there. */
export function blades(p, m, o) {
    for (let k = 0; k < o.n; k++) {
        const x = o.x0 + speck(k, 1, o.seed) * (o.x1 - o.x0);
        if (x < o.from - 12 || x > o.to + 12)
            continue;
        const u = speck(k, 2, o.seed);
        const y = o.foot(x) + 2 + u * o.deep;
        if (Math.abs(x - 240) < 46 || o.not?.(x, y) || (o.on && !bare(o.on, x, y)))
            continue;
        const up = o.tall * (0.55 + 0.45 * u) * (0.7 + 0.6 * speck(k, 3, o.seed));
        const own = (speck(k, 4, o.seed) - 0.5) * up * 0.5;
        const wind = Math.sin(m.clock * 0.9 + x * 0.03) * 1.1 + (m.on ? up * 0.62 * m.mids * swing(m.t - Math.floor(x / 80), 2) : 0);
        const col = o.cols[k % o.cols.length];
        const [mx, my] = [x + (own + wind) * 0.35, y - up * 0.6];
        p.line(x, y, mx, my, mix(col, INK, 0.24));
        p.line(mx, my, x + own + wind, y - up * (1 - Math.min(0.24, Math.abs(own + wind) / up * 0.2)), col);
    }
}
/** A height along x, worked out once for each px from `L` to `R`: for asking of every pixel of every frame. */
export function known(L, R, f) {
    const at = Float32Array.from({ length: Math.ceil(R - L) + 1 }, (_, i) => f(L + i));
    return (x) => at[Math.max(0, Math.min(at.length - 1, Math.round(x) - L))];
}
/** Cloud shadow, or sun, going over the land in great slow patches, as strong as `v`. */
export function passingOver(p, m, o) {
    const [x0, x1] = [Math.max(o.from, o.x0 ?? -Infinity), Math.min(o.to, o.x1 ?? Infinity)];
    if (x1 <= x0 || o.v < 0.04)
        return;
    const s = o.size ?? 1;
    const over = patch((x, y) => noise((x - m.clock * 5) / (64 * s), y / (24 * s), o.seed) * 0.8 + noise((x - m.clock * 5) / (20 * s), y / (9 * s), o.seed + 1) * 0.2, x0, x1, 8, 4);
    const a = o.v * (o.a ?? 0.5);
    for (let y = o.y0; y < o.y1; y++) {
        const row = over(y);
        for (let i = 0; i < row.length; i++) {
            const n = (row[i] - 0.5) * 4;
            if (n > 0.03 && n > bayer(x0 + i, y) && o.at(x0 + i, y))
                p.set(x0 + i, y, o.col, a);
        }
    }
}
/** Seeds, midges, grit with the sun on it: specks on the air, that show with the highs. */
export function chaff(p, m, o) {
    const v = m.on ? m.highs : 0.16;
    if (v < 0.04)
        return;
    for (let k = 0; k < o.n; k++) {
        const x = o.x0 + mod(speck(k, 1, o.seed) * (o.x1 - o.x0) + m.clock * (3 + (k % 4) * 1.6), o.x1 - o.x0) + Math.sin(m.clock * 1.1 + k) * 5;
        if (x < o.from || x > o.to)
            continue;
        const y = o.y0 + speck(k, 2, o.seed) * (o.y1 - o.y0) + Math.sin(m.clock * 0.8 + k * 2.1) * 5;
        const b = Math.min(1, v * 1.3) * (0.35 + 0.65 * Math.max(0, Math.sin(m.clock * 0.7 + k * 1.7))) * (o.a ?? 0.9);
        p.rect(x, y, k % 3 ? 2 : 1, k % 5 ? 1 : 2, o.col, b);
    }
}
/** Grit on the ground, that a heavy bass has off it between the beats. */
export function grit(p, m, o) {
    const v = m.on ? m.bass : 0;
    if (v < 0.12)
        return;
    for (let k = 0; k < o.n; k++) {
        const x = o.x0 + speck(k, 1, o.seed) * (o.x1 - o.x0);
        if (x < o.from || x > o.to)
            continue;
        const y = o.y0 + speck(k, 2, o.seed) * (o.y1 - o.y0);
        const up = Math.round((1 - dip(m.t + (k & 1))) * v * (2 + 5 * speck(k, 3, o.seed)));
        if (up < 1 || (o.on && !bare(o.on, x, y)))
            continue;
        p.rect(x, y, 2, 1, INK, 0.3);
        p.rect(x, y - up, k % 3 ? 1 : 2, 1, o.col, o.a ?? 0.9);
    }
}
const lit = (c) => ({ ambient: c.figure.ambient, rim: c.figure.rim.col, a: c.figure.rim.a, side: c.figure.rim.side });
export function forest(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'night' ? { amb: [78, 90, 142] } : time === 'day' ? { amb: [244, 242, 230] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[146, 284], [352, 288], [44, 292], [494, 290]];
    c.wall = [];
    c.gear = [302, 284];
    const sun = time === 'day' ? [304, 34] : time === 'night' ? [300, 44] : [216, 104];
    sky(c, L, T, R - L, 190 - T, { sun, r: 13, hour: h, clouds: 0, arc: { x0: 80, x1: 400, hz: 150, top: 114 } });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.1 : 0.55, to: 150, low: low(time), hole: { x: sun[0], y: sun[1], r: 18 } });
    const hz = mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.55);
    range(bg, c, { top: along([[-300, 120], [60, 124], [130, 112], [186, 92], [226, 84], [262, 92], [320, 112], [420, 124], [900, 120]]), to: 198, cols: dye(tones('#26405a', '#3a5c74', '#54788a', '#7c9aa0'), h.amb, hz, 0.34), side: h.side, seed: 4, haze: hz, mist: 0.7 });
    // Its cap of cloud.
    for (let y = 74; y < 100; y++)
        for (let x = 170; x < 290; x++)
            if (rough(x / 20, y / 6, 5, 4) - Math.hypot((x - 226) / 60, (y - 86) / 14) ** 2 * 0.34 > bayer(x, y) * 0.34 + 0.16)
                bg.set(x, y, mix(hex(DECK[time][2]), hz, 0.25), 0.85);
    distance(c, 0.05);
    // Rank behind rank of trees, turning: green firs, gold birch, red maple.
    const FALL = [tones('#6a2414', '#a83c1c', '#dc6428', '#f6943c', '#ffc868'), tones('#7a4a10', '#b87a18', '#e8ac2c', '#fcd454', '#fff2a0'), tones('#5a1a1c', '#8e2828', '#c43c34', '#e8644c', '#ff9c78'), tones('#3a4a1c', '#5c742a', '#8aa03a', '#bccc58', '#e4ec90')];
    const leaves = FALL.map((v) => dye(v, h.amb, hz, 0.1)[4]);
    const q = rng(c.seed + 11);
    for (const [y, s, step, far] of [[176, 30, 9, 0.5], [184, 44, 13, 0.3], [194, 62, 19, 0.12]]) {
        for (let x = L - 16; x < R + 20; x += step * (0.7 + q() * 0.6)) {
            const gap = Math.abs(x - 226) < 26 + (194 - y) * 0.6;
            const z = s * (0.75 + q() * 0.5) * (gap ? 0.55 : 1);
            if (q() < 0.38)
                fir(bg, Math.round(x), y + Math.round(q() * 4), z * 1.35, dye(PINE, h.amb, hz, far), h.side, Math.round(x * 3 + y));
            else
                leafy(bg, Math.round(x), y + Math.round(q() * 4), z, dye(FALL[Math.floor(q() * 4)], h.amb, hz, far), h.side, Math.round(x * 5 + y), { trunk: dye([hex('#8a7a70')], h.amb, hz, far)[0] });
        }
        if (y === 184)
            distance(c, 0.2);
        if (y === 194)
            within(c, (p, m) => {
                // The wind goes through the leaves, and turns them to the light.
                const v = m.on ? m.mids : 0.12;
                for (let k = 0; k < 420; k++) {
                    const x = L + speck(k, 1, 177) * (R - L);
                    if (x < c.from || x > c.to || Math.abs(x - 226) < 24)
                        continue;
                    const g = Math.sin(m.clock * 1.4 + x * 0.045 + speck(k, 3, 177) * 2);
                    if (g > 0.1)
                        p.rect(x, 154 + speck(k, 2, 177) * 30, 2, 1, leaves[k % 4], Math.min(0.9, v * g * 1.2));
                }
            });
    }
    // --- the river: wide, shallow, white between the stones ---
    const wet = mix(mix(hex('#6f98a4'), hex(h.sky[1]), 0.35), [255, 255, 255], time === 'day' ? 0.16 : 0);
    const near = (x) => 262 + 5 * Math.sin(x * 0.016 + 1) + (rough(x / 9, 1, 12, 3) - 0.5) * 7;
    sea(bg, c, { y0: 194, y1: 276, far: mix(wet, hz, 0.35), near: dye([hex('#4c7c86')], h.amb)[0], rough: 0.9 });
    const stones = [];
    const pale = dye(STONE, h.amb);
    for (let k = 0; k < Math.round((R - L) / 4.4); k++) {
        const v = q() ** 1.25;
        const y = 197 + v * 62;
        const x = L + q() * (R - L);
        const w = (2 + v * 13) * (0.4 + q() * 0.8);
        stones.push([x, y, w]);
    }
    stones.push([334, 246, 33], [112, 238, 26], [-64, 248, 30], [458, 250, 22], [650, 244, 30], [-190, 240, 24]);
    stones.sort((a, b) => a[1] - b[1]);
    // (Those close to the bank go by quicker than the water behind them.)
    const NEAR = 232;
    const lay = (at) => {
        for (const [i, [x, y, w]] of stones.entries())
            if (at(y))
                boulder(bg, x, y, w, w * (0.5 + speck(i, 2) * 0.3), i % 5 === 0 ? dye(tones('#6a4a38', '#946a4c', '#bc9068', '#dab890', '#f2dcbc'), h.amb) : pale, h.side, i + 20);
    };
    const white = mix([255, 255, 255], hex(h.sky[1]), dark ? 0.35 : 0.06);
    // Foam below every stone that has no other in front of it.
    const open = stones.map(([x, y], i) => !stones.some(([a, b, w], j) => j > i && Math.abs(x - a) < w && y > b - w * 0.5 && y < b));
    const foam = (p, m, at) => {
        for (const [i, [x, y, w]] of stones.entries()) {
            if (!open[i] || !at(y) || x + w < c.from || x - w > c.to)
                continue;
            for (let j = -w - 2; j <= w + 2; j += 1.4)
                if (noise(j / 2.4 + i * 9, m.roll * 0.9 + m.clock * 0.6, 4) > 0.4)
                    p.rect(x + j, y + Math.abs(Math.sin(j * 0.6 + i)) * 1.6, 2, w > 8 ? 2 : 1, white, 0.9);
        }
    };
    lay((y) => y < NEAR);
    // A cabin over on the far bank, its stove lit.
    const logs = dye(tones('#3a261c', '#5e3e2a', '#84593a', '#a87a50'), h.amb, hz, 0.06);
    const [hx, hy] = [-44, 198];
    for (let j = 0; j < 17; j++)
        for (let i = -19; i < 20; i++)
            bg.set(hx + i, hy - j, tone(logs, 0.5 + (j % 4 === 3 ? 0.24 : j % 4 === 0 ? -0.3 : 0) + (i / 19) * h.side * 0.16, hx + i, hy - j));
    for (let j = 0; j < 14; j++)
        for (let i = -24 + j * 0.9; i <= 24 - j * 0.9; i++)
            bg.set(hx + i, hy - 16 - j, tone(dye(tones('#2c3a30', '#46543c', '#6a7648', '#94985a'), h.amb, hz, 0.06), 0.5 + (rough((hx + i) / 4, j / 2, 13, 2) - 0.5) + (j > 12 ? 0.3 : 0), hx + i, j));
    bg.rect(hx + 9, hy - 36, 5, 12, dye([hex('#6e6660')], h.amb, hz, 0.06)[0]);
    bg.rect(hx - 3, hy - 11, 7, 12, logs[0]);
    for (const e of [-14, 9]) {
        bg.rect(hx + e - 1, hy - 12, 8, 7, logs[0]);
        bg.rect(hx + e, hy - 11, 6, 5, time === 'day' ? dye([hex('#8fb0b8')], h.amb)[0] : [255, 206, 120]);
        bg.rect(hx + e + 3, hy - 11, 1, 5, logs[0]);
    }
    for (let i = 0; i < 26; i++)
        for (let j = 0; j < 2; j++)
            bg.set(hx - 2 + i, hy + 2 + j + i * 0.12, logs[j ? 0 : 3]);
    for (const e of [6, 14, 22])
        bg.rect(hx - 2 + e, hy + 4, 1, 5, logs[0]);
    within(c, (p, m) => {
        // Quick water, always on its way down to us. (Behind the stones by the bank.) The bass is the weight of it.
        swells(p, m, { x0: L, x1: R, y0: 200, y1: 262, rows: 6, from: c.from, to: c.to, crest: white, trough: mix(wet, INK, 0.55), seed: 175 });
        for (let k = 0; k < Math.round((R - L) * 0.62); k++) {
            const a = mod(k * 0.6180339 + (m.roll * 0.05 + m.clock * 0.03) * (0.7 + speck(k, 3) * 0.6), 1);
            const y = 196 + a * a * 66;
            const x = 240 + (speck(k, 1) - 0.5) * (R - L) * (0.62 + a * 0.5) + 6 * Math.sin(y * 0.2 + k);
            p.rect(x, y, 2 + a * 7, 1, white, 0.3 + 0.4 * speck(k, 2) + 0.2 * m.highs);
        }
        glitter(p, m, { x0: L, x1: R, y0: 198, y1: 258, n: 260, seed: 176, from: c.from, to: c.to, col: dark ? [206, 220, 255] : [255, 255, 246] });
        foam(p, m, (y) => y < NEAR);
        steam(p, hx + 11, hy - 38, m, 0.4);
        if (dark)
            glowAt(p, hx, hy - 8, 44, 24, [255, 190, 100], 0.4);
    });
    distance(c, 0.34);
    c.rate = 0.6;
    lay((y) => y >= NEAR);
    c.liveBg.push((p, m) => foam(p, m, (y) => y >= NEAR));
    // Someone with a pack sits out on the big one.
    c.touch.push({ id: 'hiker', kind: 'poke', x: 318, y: 196, w: 32, h: 34, far: true });
    c.liveBg.push((p, m) => {
        const y = 226 - (m.since('hiker') < 0.6 ? Math.round(5 * Math.sin((m.since('hiker') / 0.6) * Math.PI)) : 0);
        const nod = m.dip > 0.3 ? 1 : 0;
        paint(p, limb([[330, y], [340, y + 1], [343, y + 9]], [3, 2.8, 2.2]), ramp(t(hex('#3a4458'))), { sh: 1, hi: 1 });
        paint(p, blob([[325, y + 2], [326, y - 12], [334, y - 13], [336, y + 1]]), ramp(t(hex('#2c3040'))), { sh: 2, hi: 1 });
        paint(p, blob([[319, y + 1], [319, y - 9], [325, y - 12], [328, y - 4], [327, y + 2]]), ramp(t(hex('#4a6a3c'))), { sh: 2, hi: 1 });
        p.rect(320, y - 5, 5, 2, t(hex('#e0a030')));
        paint(p, ell(331, y - 18 + nod, 5), ramp(t(hex('#5a3a2a'))), { sh: 2, hi: 1 });
        p.rect(326, y - 21 + nod, 10, 3, t(pal.accent));
    });
    // A heron in the shallows. Touch it, and it has a fish.
    c.touch.push({ id: 'heron', kind: 'poke', x: 530, y: 194, w: 40, h: 56, far: true });
    c.liveBg.push((p, m) => {
        const [x, y] = [554, 250];
        const s = m.since('heron');
        const stab = s < 0.7 ? Math.sin((s / 0.7) * Math.PI) : 0;
        const g = ramp(t(hex('#8c9cb0')));
        for (const e of [-2, 3])
            p.line(x + e, y - 18, x + e + (e > 0 ? 1 : -1), y, t(hex('#4a4038')));
        p.rect(x - 7, y, 15, 1, white, 0.7);
        const nod = m.on ? Math.round(1.5 * m.pulse) : 0;
        const hd = [x - 11 - stab * 9, y - 47 + nod + stab * 38];
        paint(p, limb([[x - 4, y - 25], [x - 10 - stab * 3, y - 31 + stab * 8], [x - 5 - stab * 8, y - 39 + stab * 18], hd], [3, 2, 1.8, 1.8]), ramp(t(hex('#dce2ea'))), { sh: 1, hi: 1 });
        paint(p, blob([[x - 7, y - 25], [x + 1, y - 29], [x + 9, y - 24], [x + 16, y - 16], [x + 4, y - 17], [x - 5, y - 19]]), g, { sh: 3, hi: 1 });
        p.line(x + 5, y - 20, x + 15, y - 16, INK);
        paint(p, ell(Math.round(hd[0]), Math.round(hd[1]), 3, 2), ramp(t(hex('#e8ecf0'))), { sh: 1, hi: 0 });
        p.line(hd[0], hd[1] - 2, hd[0] + 8, hd[1] - 1, INK);
        p.line(hd[0] - 3, hd[1], hd[0] - 12, hd[1] + 2 + stab * 6, t(hex('#e0a83c')));
        p.set(hd[0] - 1, hd[1], INK);
        if (s > 0.4 && s < 3.5)
            paint(p, ell(Math.round(hd[0] - 11), Math.round(hd[1] + 3), 4, 2), ramp(t(hex('#d8e4ec'))), { sh: 1, hi: 1 });
    });
    // --- our bank: shingle and leaves ---
    soil(fg, c, { y0: near, cols: tones('#4c443e', '#6e6258', '#908272', '#b0a08c', '#d0c2ac'), horizon: 196, seed: 90, grit: 0.03 });
    for (let k = 0; k < Math.round((R - L) / 6); k++) {
        const x = L + q() * (R - L);
        const y = near(x) + 3 + q() * (B - near(x) - 4);
        if (Math.abs(x - 240) < 34 && y > 268)
            continue;
        boulder(fg, x, y, 2 + q() * 6, 2 + q() * 4, STONE, h.side, k + 300);
    }
    for (const [x, y, w, hh] of [[-246, 292, 30, 22], [430, 278, 17, 11], [502, 272, 15, 10], [700, 292, 40, 28]]) {
        shadow(fg, x, y + 1, w, 0.3);
        boulder(fg, x, y, w, hh, STONE, h.side, x + 400);
        for (let i = -w; i < w; i++)
            for (let j = 0; j < 5; j++) {
                const top = hh * Math.sqrt(Math.max(0, 1 - (i / w) ** 2)) ** 0.75;
                if (rough((x + i) / 6, j / 4, 9, 2) > 0.5)
                    fg.set(x + i, y - top + 1 + j, [hex('#4a6a34'), hex('#6a8a3c'), hex('#8aac50')][Math.floor(speck(i, j) * 3)]);
            }
    }
    const leaf = [hex('#d85428'), hex('#f0a030'), hex('#b83430'), hex('#e8c848'), hex('#8a4420')];
    for (let k = 0; k < (R - L) * 1.1; k++) {
        const x = L + q() * (R - L);
        const y = near(x) + 2 + q() * (B - near(x));
        fg.rect(x, y, 2, 1, leaf[Math.floor(q() * 5)]);
        if (q() > 0.6)
            fg.set(x + (q() > 0.5 ? 1 : 0), y - 1, leaf[Math.floor(q() * 5)]);
    }
    // Two big trunks frame it, a mossy one down across the bank.
    const bark = tones('#2c211e', '#4a3830', '#6c5446', '#8e735e', '#b09880');
    const trunk = (x, w, lean) => {
        for (let y = T; y < 288; y++) {
            const v = (288 - y) / 288;
            const half = w * (0.62 + 0.38 * (1 - v) ** 3 + (y > 270 ? ((y - 270) / 18) ** 2 * 0.5 : 0));
            const cx = x + lean * v;
            for (let i = -Math.round(half); i <= half; i++) {
                const ridge = rough((cx + i) / 2.2, y / 22, x + 7, 3);
                fg.set(cx + i, y, tone(bark, 0.48 + (i / half) * h.side * 0.32 + (ridge - 0.5) * 1.5, Math.round(cx + i), y));
                if (y > 200 && rough((cx + i) / 5, y / 8, 31) > 0.58 - (y - 200) * 0.0012)
                    fg.set(cx + i, y, [hex('#3f5a2c'), hex('#5c7c38'), hex('#7ea048')][Math.floor(speck(Math.round(cx + i), y) * 3)]);
            }
        }
    };
    trunk(-4, 17, 10);
    trunk(532, 13, -12);
    trunk(726, 16, -10);
    trunk(-226, 14, 8);
    // Boughs hang in at the top.
    for (const [x, y, s, i] of [[-18, 74, 84, 1], [40, 40, 60, 0], [552, 66, 86, 0], [492, 32, 58, 3], [740, 60, 80, 2], [-240, 52, 70, 1], [-186, 34, 50, 2]])
        leafy(fg, x, y + s * 0.5, s, FALL[i], h.side, 700 + Math.round(x), { tall: 0.5, trunk: hex('#4a3830') });
    // A mossy trunk down across the bank to sit on, toadstools along it.
    shadow(fg, -160, 275, 48, 0.3);
    paint(fg, limb([[-204, 262], [-112, 268]], [9, 8]), bark, { sh: 5, hi: 2 });
    for (let i = 0; i < 90; i++)
        for (let j = 0; j < 9; j++) {
            const n = rough(i / 7, j / 4, 17, 2);
            if (n > 0.42 + j * 0.03)
                fg.set(-203 + i, 254 + i * 0.065 + j, [hex('#3f5a2c'), hex('#5c7c38'), hex('#7ea048')][Math.floor(n * 3.6) % 3]);
            if (j === 6 && n < 0.45)
                fg.rect(-203 + i, 260 + i * 0.065, 2, 1, bark[0]);
        }
    paint(fg, ell(-110, 268, 5, 8), ramp('#c49a6c'), { sh: 2, hi: 1 });
    fg.rect(-111, 265, 2, 6, hex('#8e6a48'));
    for (const [x, y, w] of [[-188, 253, 5], [-178, 256, 3], [-142, 283, 6], [-133, 285, 4]]) {
        paint(fg, box(x - 1, y - w, 3, w + 1), ramp('#f0e6d4'), { sh: 1, hi: 0 });
        paint(fg, blob([[x - w, y - w], [x - w + 1, y - w * 1.8], [x, y - w * 2.1], [x + w - 1, y - w * 1.8], [x + w, y - w]]), ramp('#d43c2c'), { sh: 1, hi: 1 });
        fg.set(x - 2, y - w * 1.5, [255, 250, 240]);
        fg.set(x + 1, y - w * 1.7, [255, 250, 240]);
    }
    moved(c, -218, () => {
        // A small fire in a ring of stones.
        const fire = c.is('campfire', time !== 'day');
        c.touch.push({ id: 'campfire', kind: 'flip', x: 120, y: 240, w: 44, h: 38 });
        for (let k = 0; k < 9; k++)
            boulder(fg, 142 + Math.cos(k * 0.7) * 18, 274 + Math.sin(k * 0.7) * 5, 4, 5, STONE, h.side, 500 + k);
        if (fire)
            c.lights.push({ x: 142, y: 270, rx: 190, ry: 70, col: [255, 160, 80], a: time === 'night' ? 1.3 : 0.6 });
        c.live.push((p, m) => {
            if (fire)
                campfire(p, 142, 273, m, 1.05);
            else {
                paint(p, limb([[132, 273], [152, 269]], [2.4, 2.4]), ramp(t(hex('#6a4030'))), { sh: 1 });
                paint(p, limb([[152, 273], [132, 269]], [2.4, 2.4]), ramp(t(hex('#4a3028'))), { sh: 1 });
            }
        });
    });
    // A fox asleep in the warm of it.
    c.touch.push({ id: 'fox', kind: 'poke', x: -52, y: 254, w: 34, h: 26 });
    c.live.push((p, m) => {
        const [x, y] = [-36, 278];
        const up = m.since('fox') < 3.5;
        const breath = Math.sin(m.clock * 1.6) > 0.3 ? 1 : 0;
        const red = ramp(t(hex('#d8702c')));
        shadow(p, x, y, 16, 0.3);
        paint(p, blob([[x - 14, y - 2], [x - 12, y - 10 - breath], [x, y - 13 - breath], [x + 12, y - 9], [x + 14, y - 2], [x, y + 1]]), red, { sh: 3, hi: 1 });
        const [a, b] = [x - 7, up ? y - 17 : y - 5];
        for (const e of [-3, 4])
            paint(p, poly([[a + e - 2, b - 3], [a + e, b - 10 + (m.on && m.pulse > 0.4 ? 1 : 0)], [a + e + 3, b - 3]]), red, { sh: 0, hi: 1 });
        paint(p, blob([[a - 9, b + 2], [a - 4, b - 4], [a + 4, b - 4], [a + 6, b + 1], [a, b + 4]]), red, { sh: 1, hi: 1 });
        p.rect(a - 7, b + 2, 7, 2, t(hex('#f6ece0')));
        p.rect(a - 10, b + 1, 2, 2, INK);
        p.rect(a - 3, b - 1, up ? 1 : 3, up ? 2 : 1, INK);
        // Its tail, round it.
        paint(p, limb([[x + 13, y - 5], [x + 8, y - 1], [x - 1, y]], [3, 3.6, 2.4]), red, { sh: 1, hi: 1 });
        paint(p, ell(x - 3, y, 3, 2), ramp(t(hex('#f6ece0'))), { sh: 1, hi: 0 });
    });
    // A canoe drawn up on the shingle, its paddle against it.
    shadow(fg, 624, 284, 62, 0.28);
    const hull = ramp('#b8382c');
    paint(fg, blob([[558, 256], [572, 267], [624, 270], [676, 267], [690, 254], [686, 274], [664, 284], [586, 284], [564, 276]], 3), hull, { sh: 6, hi: 2 });
    paint(fg, blob([[562, 260], [586, 268], [624, 271], [664, 268], [686, 259], [664, 273], [624, 276], [584, 273]], 3), ramp('#7a5234'), { sh: 2, hi: 0 });
    for (const x of [598, 624, 650])
        paint(fg, box(x, 269, 4, 6), ramp('#d8b07a'), { sh: 1, hi: 1 });
    fg.line(572, 279, 676, 279, hull[3]);
    paint(fg, limb([[606, 284], [650, 262]], [1.4, 1.4]), ramp('#d8b07a'), { sh: 1, hi: 0 });
    paint(fg, limb([[652, 261], [662, 256]], [3.6, 2.6]), ramp('#e8c890'), { sh: 1, hi: 1 });
    // A titmouse. It comes to a hand held out (touch the student's side of the log, or wait).
    c.touch.push({ id: 'bird', kind: 'poke', x: 268, y: 206, w: 32, h: 40 });
    c.front.push((p, m) => {
        if (time === 'night')
            return;
        const s = passing(m, 'bird', 31, 9, 20);
        const at = [428, 266];
        const to = [266, 206];
        const go = s < 1.4 ? s / 1.4 : s < 6.4 ? 1 : s < 7.8 ? 1 - (s - 6.4) / 1.4 : 0;
        const e = go * go * (3 - 2 * go);
        const fly = go > 0 && go < 1;
        const x = Math.round(at[0] + (to[0] - at[0]) * e);
        const y = Math.round(at[1] + (to[1] - at[1]) * e - Math.sin(e * Math.PI) * 22 - (m.on && !fly ? 1.4 * m.pulse : 0));
        const d = s < 6.4 ? -1 : 1;
        const gray = ramp(t(hex('#98a0ac')));
        if (fly) {
            const f = Math.floor(m.clock * 16) % 2;
            for (const w of [-1, 1])
                paint(p, poly([[x - 2, y - 2], [x + 3, y - 2], [x + w * 8 + 1, y - (f ? 11 : -4)], [x + w * 3 - 2, y - (f ? 8 : -3)]]), gray, { sh: 1, hi: 1 });
        }
        paint(p, blob([[x - 5 * d, y - 1], [x, y - 5], [x + 5 * d, y - 4], [x + 5 * d, y], [x, y + 2]]), gray, { sh: 1, hi: 1 });
        p.rect(x - 1, y, 4, 2, t(hex('#f0e6dc')));
        p.line(x - 5 * d, y - 1, x - 10 * d, y + (fly ? -1 : 1), gray[1]);
        paint(p, ell(x + 5 * d, y - 6, 3), gray, { sh: 0, hi: 1 });
        p.line(x + 4 * d, y - 9, x + 3 * d, y - 12, gray[2]);
        p.rect(x + 6 * d, y - 7, 1, 2, INK);
        p.rect(x + (d > 0 ? 8 : -9), y - 6, 2, 1, INK);
    });
    // Leaves, coming down.
    c.front.push((p, m) => {
        for (let k = 0; k < 34; k++) {
            const y = T + mod(k * 43.7 + m.clock * (11 + (k % 5) * 3) + m.ran.energy * 7, B - T);
            const x = L + mod(k * 71.3 + m.clock * 5, R - L) + Math.sin(m.clock * 1.5 + k) * 10;
            const turn = Math.floor(m.clock * 4 + k) % 3;
            p.rect(x, y, turn === 0 ? 3 : 2, turn === 1 ? 3 : 1 + (turn === 2 ? 1 : 0), t(leaf[k % 5]));
        }
        if (time === 'night')
            for (let k = 0; k < 16; k++) {
                const a = Math.sin(m.clock * 1.4 + k * 2);
                if (a > 0)
                    glowAt(p, L + ((k * 67) % (R - L)) + Math.sin(m.clock * 0.5 + k) * 16, 210 + ((k * 29) % 70), 6, 6, [220, 255, 120], a);
            }
    });
    // Ferns close to on one side, a maple bough hanging in on the other.
    for (const [x, len, lean, col] of [[4, 70, 0.9, '#6a7a34'], [-14, 84, 0.62, '#8a8a38'], [16, 52, 1.1, '#a87a30'], [30, 44, 0.5, '#5c7030'], [-4, 58, 1.2, '#7a8238']])
        frond(c.close, c.edge.l + x, B + 6, len, lean, col);
    for (const [x, y, s] of [[-4, T + 6, 92], [-52, T - 4, 60]])
        leafy(c.close, c.edge.r + x, y + s * 0.5, s, FALL[2], h.side, 760 + s, { tall: 0.5, trunk: hex('#4a3830') });
    if (isDark(time))
        c.live.push((p, m) => fireflies(p, m, { x0: L, x1: R, y0: 196, y1: 262, n: 60, seed: 172, from: c.from, to: c.to }));
}
export function observatory(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const skies = { dawn: ['#1c2452', '#4a4a88', '#a8709c', '#f0a088', '#ffd49c'], day: ['#2a7aa8', '#5aa4c0', '#a4ccc8', '#f4dcae', '#ffd08a'], dusk: ['#0e1038', '#2a2360', '#6a3a8a', '#d0587f', '#ffa868'], night: ['#03050f', '#070c20', '#0c1a30', '#1c3438'] }[time];
    const h = daylight(c, { sky: skies, ...(time === 'day' ? { amb: [255, 232, 196], side: 1, sun: [255, 220, 150] } : {}) });
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[144, 286], [350, 288], [-20, 292], [500, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const HZ = 176;
    const sun = time === 'night' ? [58, 146] : time === 'day' ? [296, 150] : [150, 158];
    sky(c, L, T, R - L, HZ + 6 - T, { sun, r: 9, hour: h, stars: 1.8, clouds: 0 });
    if (time === 'night' || time === 'dusk')
        within(c, (p, m) => starlight(p, m, { x0: L, x1: R, top: T, below: () => HZ - 6, n: 130, seed: 171, from: c.from, to: c.to }));
    if (time !== 'day')
        milkyWay(c, 120, 372, HZ + 6, time === 'night' ? 48 : 34);
    clouds(c, { cols: DECK[time], cover: time === 'day' ? 0.05 : 0, to: 120, low: low(time), hole: { x: sun[0], y: sun[1], r: 20 } });
    const hz = mix(hex(skies[skies.length - 1]), hex(h.far), 0.4);
    // Stars, and what else is up there.
    c.touch.push({ id: 'sky-star', kind: 'poke', x: 90, y: T, w: 300, h: 110, far: true });
    c.liveBg.push((p, m) => {
        if (time === 'day')
            return;
        for (let k = 0; k < 46; k++)
            if (Math.sin(m.clock * 2.4 + k * 1.9) > 0.9 - 0.6 * m.highs)
                p.set(L + ((k * 97) % (R - L)), T + ((k * 53) % Math.max(1, 150 - T)), [255, 255, 255], 0.95);
        for (let k = 0; k < 7; k++) {
            const big = m.on && mod(Math.floor(m.t) + k, 4) === 0 ? m.pulse : 0;
            const [x, y] = [[96, 40], [180, 74], [262, 30], [330, 58], [404, 96], [436, 34], [40, 84]][k];
            p.rect(x, y, 2, 2, [255, 255, 246]);
            if (big > 0.05)
                glowAt(p, x, y, 13, 13, [210, 224, 255], big);
        }
        const a = mod(m.clock * 0.11, 1);
        const s = m.since('sky-star') < 0.9 ? m.since('sky-star') / 0.9 : a < 0.06 ? a / 0.06 : 2;
        if (s < 1)
            for (let j = 0; j < 34; j++)
                p.set(104 + s * 200 - j, 24 + s * 66 - j * 0.35, [255, 252, 230], (1 - j / 34) * (1 - s * 0.5));
    });
    distance(c, 0.03);
    range(bg, c, { top: (x) => 164 - 7 * noise(x / 60, 2, 5) - 4 * noise(x / 19, 3, 5), to: 192, cols: dye(tones('#2a3450', '#3f4c68', '#5c6a82', '#8a94a0'), h.amb, hz, 0.45), side: h.side, seed: 41 });
    // Down in the valley: a sea of cloud, slowly turning over.
    const [ca, cb, cc] = (time === 'night' ? ['#16243c', '#26384e', '#3e5264'] : time === 'day' ? ['#c89a84', '#f2ccaa', '#fff4dc'] : DECK[time]).map(hex);
    const swell = [ca, mix(ca, cb, 0.5), cb, mix(cb, cc, 0.5), cc];
    bg.rect(L, 190, R - L, 76, cb);
    // (Under the ridges: they're nearer. It heaves with the bass.)
    within(c, (p, m) => {
        const heave = m.on ? 1.5 * m.bass : 0.2;
        const drift = patch((x, y) => {
            const z = (y - 164) / 26;
            return noise((x - 240) / (32 * z) + m.clock * 0.022, y / (5 * z), 6) * 0.62 + noise((x - 240) / (12 * z) - m.clock * 0.03, y / (2.6 * z), 7) * 0.38;
        }, c.from, c.to, 4, 2);
        for (let y = 172; y < 258; y++) {
            const row = drift(y);
            for (let x = c.from; x < c.to; x++) {
                const n = row[x - c.from];
                if (y < 177 && n < 0.5 + (177 - y) * 0.05)
                    continue;
                p.set(x, y, tone(swell, n * 1.5 - 0.24 + (y < 184 ? 0.12 : 0) + (n - 0.5) * heave, x, y));
            }
        }
    });
    // --- lanterns, let go from the valley ---
    const letting = c.is('lanterns', dark);
    c.touch.push({ id: 'lanterns', kind: 'flip', x: 196, y: 180, w: 100, h: 36, far: true });
    within(c, (p, m) => {
        if (!letting)
            return;
        for (let k = 0; k < 44; k++) {
            const a = mod((m.clock * (0.013 + (k % 5) * 0.002) + m.ran.energy * 0.006) + k * 0.381966, 1);
            const far = speck(k, 1, 7);
            const s = 1 + (1 - far) * 3.4;
            const x = 240 + (speck(k, 2, 7) - 0.5) * (R - L) * (0.25 + a * 0.9) + Math.sin(m.clock * 0.4 + k) * 5;
            const y = 214 - a * (214 - T + 20) * (0.55 + 0.5 * (1 - far));
            const v = Math.min(1, a * 9) * Math.min(1, (1 - a) * 5);
            const beat = m.on && mod(k + Math.floor(m.t), 3) === 0 ? 0.35 * m.pulse : 0;
            for (let j = 0; j < s * 2.6; j++) {
                const w = s * (0.72 + 0.4 * Math.sin((1 - j / (s * 2.6)) * 2.2));
                p.rect(x - w, y - s * 1.3 + j, w * 2, 1, mix([214, 84, 24], [255, 232, 150], Math.min(1, j / (s * 2.6) + beat)), v);
            }
            glowAt(p, x, y, s * 3.6, s * 3.6, [255, 150, 60], ((m.on ? 0.26 + 0.44 * m.mids : 0.42) + beat) * v);
        }
    });
    distance(c, 0.06);
    // Ridges either side, coming up out of the cloud: painted apart, to go over it.
    const strip = (x0, x1) => {
        const p = new Px(Math.max(1, Math.min(R, x1) - Math.max(L, x0)), 200);
        p.ox = -Math.max(L, x0);
        p.oy = -64;
        return p;
    };
    const [west, east] = [strip(L, 218), strip(258, R)];
    const slope = dye(time === 'day' ? tones('#3a2a1c', '#6a4a28', '#a07034', '#d09a48', '#f4cc7a') : tones('#1c2620', '#30402e', '#4c5e3c', '#74844e', '#a0a868'), h.amb, hz, 0.08);
    const [left, right] = [along([[-400, 138], [-160, 158], [-60, 168], [20, 180], [90, 198], [160, 224], [216, 264]]), along([[260, 264], [300, 236], [340, 212], [396, 188], [450, 168], [520, 148], [640, 138], [900, 120]])];
    range(west, c, { top: left, to: 264, cols: slope, side: h.side, seed: 43, sx: 14, sy: 22, relief: 1.7, till: 216 });
    range(east, c, { top: right, to: 264, cols: slope, side: h.side, seed: 44, sx: 14, sy: 22, relief: 1.7, from: 260 });
    const q = rng(c.seed + 5);
    const [bx, by] = [548, 146];
    for (let k = 0; k < Math.round((R - L) / 5); k++) {
        const x = Math.round(L + q() * (R - L));
        const down = q() ** 0.7 * 46;
        const [tall, seed] = [16 + q() * 22, k + 90];
        if ((x > 140 && x < 330) || Math.abs(x - bx) < 24)
            continue;
        fir(x < 240 ? west : east, x, Math.round((x < 240 ? left : right)(x) + 4 + down), tall, dye(time === 'day' ? tones('#4a3014', '#7c541c', '#b88428', '#e8b444', '#ffe08a') : PINE, h.amb, hz, 0.05), h.side, seed);
    }
    bg.blit(west, L, 64);
    distance(c, 0.25);
    // The big telescope over there: touch it, and its dome opens.
    c.rate = 0.4;
    const open = c.is('dome', dark);
    const shell = dye(tones('#7a8296', '#a8b0c0', '#d4d8e0', '#f4f4f2'), h.amb, hz, 0.06);
    for (let j = 0; j < 13; j++)
        for (let i = -17; i <= 17; i++)
            east.set(bx + i, by + 4 - j, tone(shell, 0.42 + (i / 17) * h.side * 0.34 - (j > 11 ? 0.3 : 0), bx + i, by - j));
    for (let j = 0; j <= 19; j++) {
        const w = 19 * Math.sqrt(1 - (j / 20) ** 2);
        for (let i = -Math.round(w); i <= w; i++) {
            const slit = Math.abs(i + 4 - j * 0.1) < 3.4 && j > 2;
            east.set(bx + i, by - 9 - j, slit ? (open ? hex('#3a1c24') : shell[1]) : tone(shell, 0.5 + (i / 19) * h.side * 0.4 + (j / 20 - 0.5) * 0.3 - (Math.abs(i + 4 - j * 0.1) < 4.6 && j > 2 ? 0.3 : 0), bx + i, by - j));
        }
    }
    if (open)
        paint(east, limb([[bx - 3, by - 16], [bx - 9, by - 30]], [2.4, 2.4]), ramp(shell[2]), { sh: 1, hi: 1 });
    east.rect(bx + 6, by - 5, 6, 10, dye([hex('#4a4658')], h.amb)[0]);
    east.rect(bx - 12, by - 4, 5, 4, dark ? [255, 206, 120] : dye([hex('#5f7f96')], h.amb)[0]);
    c.touch.push({ id: 'dome', kind: 'flip', x: bx - 22, y: by - 34, w: 44, h: 42, far: true });
    bg.blit(east, Math.max(L, 258), 64);
    c.liveBg.push((p, m) => {
        if (dark)
            glowAt(p, bx - 9, by - 2, 16, 12, [255, 190, 100], 0.4);
        if (open)
            glowAt(p, bx - 4, by - 18, 18, 18, [255, 120, 96], 0.34 + 0.3 * m.pulse);
    });
    // --- the ridge we're on ---
    const top = along([[-400, 226], [-220, 232], [-140, 236], [-106, 224], [-90, 206], [-76, 196], [-54, 195], [-42, 206], [-24, 226], [10, 240], [100, 249], [200, 252], [290, 252], [370, 247], [460, 239], [560, 232], [900, 222]]);
    const rock = tones('#2c2a2e', '#4c484a', '#726a66', '#9a9086', '#c4b8a4');
    for (let x = L; x < R; x++) {
        const y0 = Math.round(top(x) + (rough(x / 8, 1, 45, 4) - 0.5) * 10);
        for (let y = y0; y < B; y++) {
            const z = Math.max(0.5, (y - 190) / 60);
            const crack = Math.abs(rough(x / (22 * z), y / (12 * z), 46, 3) - 0.5) < 0.014;
            const rel = (rough((x + 1.6) / (11 * z), y / (9 * z), 47) - rough((x - 1.6) / (11 * z), y / (9 * z), 47)) * h.side;
            fg.set(x, y, tone(rock, 0.5 + rel * 1.5 + (rough(x / (16 * z), y / (7 * z), 51) - 0.5) * 0.7 + (rough(x / 4, y / 4, 48, 2) - 0.5) * 0.4 - (crack ? 0.4 : 0) + (y < y0 + 2 ? 0.22 : 0), x, y));
            if (y > 252 && rough(x / 18, y / 7, 49) > 0.55)
                fg.set(x, y, tone(tones('#2e3a24', '#4a5a32', '#6c7c42', '#98a05a'), rough(x / 3, y / 3, 50, 2), x, y));
        }
    }
    const tuftsOf = time === 'day' ? tones('#5a4420', '#8a6a30', '#c09a48', '#e8c878', '#fff0b0') : tones('#3a4028', '#5c6438', '#848c50', '#aeb070');
    const blades_ = tuftsOf.slice(1).map(t);
    for (let k = 0; k < Math.round((R - L) / 13); k++) {
        const x = L + q() * (R - L);
        if (Math.abs(x - 240) < 36)
            continue;
        tuft(fg, x, Math.min(B, 300) - 2 - q() * 32 + (B > 300 ? q() * (B - 300) : 0), 0.5 + q() * 0.4, tuftsOf, q, 14);
    }
    laid(c, 186, top);
    c.live.push((p, m) => {
        blades(p, m, { on: c, x0: L, x1: R, foot: () => 262, deep: 40, n: 150, tall: 17, cols: blades_, seed: 181, from: c.from, to: c.to });
        if (!dark)
            chaff(p, m, { x0: L, x1: R, y0: 186, y1: 276, n: 150, seed: 182, from: c.from, to: c.to, col: t([255, 246, 214]) });
    });
    // Someone up on the knob, looking; a cairn.
    moved(c, -120, () => c.live.push((p, m) => {
        const ink = dark ? mix(t(hex('#2c2a3c')), INK, 0.4) : t(hex('#4a3f58'));
        const y = 197;
        const nod = m.on && swing(m.t) > 0 ? 1 : 0;
        paint(p, blob([[50, y], [50, y - 11], [57, y - 13], [60, y - 2], [68, y - 7], [71, y]]), ramp(ink), { sh: 1, hi: 1, line: false });
        paint(p, ell(56, y - 17 + nod, 4), ramp(t(hex('#6a4a34'))), { sh: 1, hi: 1, line: false });
    }));
    for (const [i, w] of [8, 6, 5, 3].entries())
        boulder(fg, 446 + (i % 2), 244 - i * 5, w, 5, tones('#4a464a', '#726c6a', '#9c948a', '#c8beac'), h.side, 60 + i);
    // An ibex on the crest. Touched, it's off the ground.
    c.touch.push({ id: 'ibex', kind: 'poke', x: -212, y: 186, w: 56, h: 52 });
    c.live.push((p, m) => {
        const s = m.since('ibex');
        const y = 236 - (s < 0.6 ? Math.round(9 * Math.sin((s / 0.6) * Math.PI)) : 0);
        const up = s < 5 || m.energy > 0.5 || Math.sin(m.clock * 0.3) > -0.3 ? 1 : 0.15;
        const [a, b] = beast(p, -186, y, 1, 0.92, ramp(t(hex('#8a6a50'))), up);
        // Its horns, sweeping back.
        for (const e of [0, 3])
            for (let k = 0; k < 15; k++)
                p.rect(a + e - k * 0.95, b - 3 - Math.sin(k * 0.2) * 11, 2, 2, t(hex(k % 4 === 0 ? '#6c5a4c' : '#2e2422')));
        p.rect(a + 5, b + 4, 2, 4, t(hex('#4a3a30')));
    });
    // The telescope, and a tent with a lamp in it.
    moved(c, -94, () => {
        const wood = ramp('#b98552');
        for (const s of [-1, 0, 1])
            paint(fg, limb([[150, 236], [150 + s * 14, 272 - (s ? 0 : 4)]], [1.6, 1.3]), wood, { sh: 1 });
        c.touch.push({ id: 'scope', kind: 'poke', x: 124, y: 200, w: 56, h: 74 });
        c.live.push((p, m) => {
            const s = m.since('scope');
            const a = -0.85 + (s < 4 ? Math.sin(s * 1.6) * 0.3 * (1 - s / 4) : 0) + Math.sin(m.clock * 0.2) * 0.05;
            const e = [150 + Math.cos(a) * 30, 234 + Math.sin(a) * 30];
            const b = [150 - Math.cos(a) * 19, 234 - Math.sin(a) * 19];
            paint(p, limb([b, e], [3, 5.4]), ramp(t(hex('#e8ebf2'))), { sh: 3, hi: 1 });
            paint(p, limb([[e[0] - Math.cos(a) * 4, e[1] - Math.sin(a) * 4], e], [6.4, 6.4]), ramp(t(pal.accent)), { sh: 1, hi: 1 });
            paint(p, limb([b, [b[0] - 2, b[1] - 5]], [2.2, 2.2]), ramp(t(hex('#4a4460'))), { sh: 0 });
        });
    });
    moved(c, 170, () => {
        const glow = c.is('tent', dark);
        c.touch.push({ id: 'tent', kind: 'flip', x: 392, y: 226, w: 88, h: 52 });
        shadow(fg, 436, 276, 44, 0.3);
        paint(fg, blob([[394, 276], [404, 246], [426, 230], [452, 232], [472, 250], [480, 276]]), ramp(glow ? mix(pal.primary, [255, 214, 140], 0.5) : pal.primary), { sh: glow ? 1 : 6, hi: 2 });
        paint(fg, blob([[416, 276], [420, 252], [432, 243], [444, 252], [448, 276]]), ramp(glow ? '#ffe2a0' : '#3a3448'), { sh: glow ? 0 : 3, hi: 0 });
        fg.line(426, 230, 418, 276, INK);
        fg.line(452, 232, 462, 276, INK);
        if (glow) {
            c.lights.push({ x: 432, y: 270, rx: 120, ry: 50, col: [255, 200, 120], a: dark ? 1 : 0.2 });
            c.live.push((p, m) => {
                glowAt(p, 434, 256, 60, 40, [255, 206, 130], 0.42 + 0.16 * m.pulse);
                p.rect(426 + Math.round(swing(m.t) * 2), 258, 7, 18, [150, 92, 60], 0.7);
                p.circle(429 + Math.round(swing(m.t) * 2), 255, 3, [150, 92, 60], 0.7);
            });
        }
    });
    // A mast for the wind: cups that go round with the song, and a vane.
    shadow(fg, 694, 274, 8, 0.3);
    paint(fg, limb([[694, 274], [694, 196]], [1.5, 1]), ramp('#9aa2b0'), { sh: 1, hi: 0 });
    for (const e of [-13, 14])
        fg.line(694, 226, 694 + e, 275, hex('#6a6470'));
    paint(fg, box(690, 240, 10, 12), ramp('#e4e2da'), { sh: 2, hi: 1 });
    fg.rect(692, 243, 6, 3, hex('#3a5a4a'));
    c.live.push((p, m) => {
        const turn = m.clock * 0.7 + m.roll * 0.8;
        for (let k = 0; k < 3; k++) {
            const a = turn + (k * Math.PI * 2) / 3;
            const [x, y] = [694 + Math.cos(a) * 11, 196 + Math.sin(a) * 2.4];
            p.line(694, 196, x, y, t(hex('#c8ccd4')));
            paint(p, ell(Math.round(x), Math.round(y), 2), ramp(t(pal.accent)), { sh: 1, hi: 0 });
        }
        const v = Math.round(3 * Math.sin(m.clock * 0.6));
        p.line(684, 210 - v, 704, 210 + v, t(hex('#c8ccd4')));
        paint(p, poly([[704, 206 + v], [711, 204 + v], [711, 216 + v], [704, 214 + v]]), ramp(t(pal.primary)), { sh: 1, hi: 0 });
    });
    // Dry grass close to, and a shoulder of the rock.
    verge(c, -1, time === 'day' ? ['#c09a48', '#8a6a30', '#d8b468'] : ['#5c6438', '#848c50', '#4a5230'], 44, 66);
    boulder(c.close, c.edge.r + 4, B + 8, 74, 46, rock, h.side, 77);
    boulder(c.close, c.edge.r - 62, B + 6, 30, 20, rock, h.side, 78);
}
const pxLike = (p) => {
    const q = new Px(p.w, p.h);
    q.ox = p.ox;
    q.oy = p.oy;
    return q;
};
export function garden(c) {
    const { bg, fg, L, R, T, B, time } = c;
    const h = daylight(c, time === 'day' ? { sky: ['#6aa8d8', '#96c4e4', '#c4dfee', '#e8f2f4'] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[144, 286], [352, 288], [-14, 292], [474, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const sun = time === 'day' ? [404, 38] : time === 'night' ? [404, 44] : [384, 134];
    sky(c, L, T, R - L, 184 - T, { sun, r: 12, hour: h, clouds: 0 });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.05 : 0.14, to: 150, low: low(time), hole: { x: sun[0], y: sun[1], r: 17 } });
    const hz = mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.4);
    // Fuji, with snow in its gullies and a cloud for a hat.
    const fuji = (x) => 52 + Math.max(0, Math.abs(x - 168) - 13) ** 0.93 * 1.02 + (Math.abs(x - 168) < 13 ? 1.5 * Math.sin(x * 1.1) : 0);
    range(bg, c, { top: (x) => 158 - 8 * noise(x / 50, 1, 6), to: 192, cols: dye(tones('#3a5a6a', '#54788a', '#7a9aa4', '#a4bcba'), h.amb, hz, 0.45), side: h.side, seed: 71 });
    range(bg, c, { top: fuji, to: 192, cols: dye(tones('#34506c', '#4c6c88', '#6c8ca4', '#94acba'), h.amb, hz, 0.26), side: h.side, seed: 72, sx: 9, sy: 60, relief: 2.4, haze: hz, mist: 0.8, snow: () => 74, snowCols: dye(tones('#8ea6c8', '#bccce2', '#e2ebf5', '#ffffff'), h.amb, hz, 0.06) });
    for (let x = 118; x < 224; x++)
        for (let y = Math.round(fuji(x)) + 4; y < 128; y++) {
            const k = Math.round((x - 168) / (0.35 + (y - 50) / 60) / 2.6);
            if (speck(k, 3, 8) > 0.52 && y < 84 + speck(k, 4, 8) * 46 && noise(x / 1.6, y / 9, 9) > 0.34)
                bg.set(x, y, dye([[250, 252, 255]], h.amb, hz, 0.08)[0], 0.9);
        }
    for (let y = 36; y < 58; y++)
        for (let x = 130; x < 208; x++)
            if (1 - Math.hypot((x - 168) / 36, (y - 48) / 9) + (rough(x / 10, y / 4, 6, 4) - 0.5) * 1.3 > bayer(x, y) * 0.4)
                bg.set(x, y, tone(DECK[time].map(hex), 0.9 - (y - 38) * 0.035, x, y));
    // The shadows of clouds go up it with the bass.
    const steep = dye([hex('#24405c')], h.amb, hz, 0.1)[0];
    const flank = known(L, R, fuji);
    within(c, (p, m) => passingOver(p, m, { y0: 66, y1: 170, x0: 60, x1: 292, from: c.from, to: c.to, seed: 188, col: steep, v: m.on ? m.bass : 0.12, a: 0.5, at: (x, y) => y > flank(x) + 2 }));
    distance(c, 0.04);
    // A pagoda on its wooded knoll, five roofs up.
    c.rate = 0.25;
    const knoll = along([[-190, 190], [-150, 176], [-110, 160], [-84, 153], [-52, 153], [-20, 164], [20, 180], [50, 190]]);
    // Woods along the lake, new green against dark.
    const BLOOM = tones('#a85a80', '#d484a4', '#f0aac2', '#fdd0dc', '#fff4f6');
    const sheen = dye([hex('#e4ffb0')], h.amb, hz, 0.1)[0];
    const FRESH = tones('#2c5a24', '#478430', '#6cae40', '#9cd45c', '#d0f090');
    const q = rng(c.seed + 13);
    for (const [y, s, step, far] of [[180, 26, 8, 0.3], [187, 36, 12, 0.1]])
        for (let x = L - 10; x < R + 12; x += step * (0.6 + q() * 0.7)) {
            const z = s * (0.7 + q() * 0.6);
            if (q() < 0.55)
                fir(bg, Math.round(x), y, z * 1.2, dye(PINE, h.amb, hz, far), h.side, Math.round(x * 3 + y));
            else
                leafy(bg, Math.round(x), y, z, dye(FRESH, h.amb, hz, far), h.side, Math.round(x * 5 + y), { full: 0.4 });
        }
    range(bg, c, { top: knoll, to: 188, cols: dye(PINE, h.amb, hz, 0.2), side: h.side, seed: 73, from: -190, till: 50 });
    const lacquer = dye(tones('#5a1c1c', '#98302a', '#cc4c38', '#ec7a58'), h.amb, hz, 0.1);
    const tiles = dye(tones('#26303c', '#3e4c58', '#647480', '#94a4a8'), h.amb, hz, 0.1);
    const [px, py] = [-68, 154];
    const lamplit = dark ? [255, 214, 140] : dye([hex('#f4e8d0')], h.amb, hz, 0.1)[0];
    for (let k = 0; k < 5; k++) {
        const [y, w] = [py - k * 12, 12 - k * 1.3];
        for (let q = 0; q < 8; q++)
            for (let i = -Math.round(w); i <= w; i++)
                bg.set(px + i, y - q, Math.abs(i) % 5 === 3 && q > 1 && q < 6 ? lamplit : tone(lacquer, 0.45 + (i / w) * h.side * 0.34 - (q > 5 ? 0.3 : 0), px + i, y - q));
        for (let q = 0; q < 5; q++) {
            // (The eaves turn up at their ends.)
            const e = w + 8 - q * 2.1;
            for (let i = -Math.round(e); i <= e; i++)
                bg.set(px + i, y - 7 - q - (q < 2 && Math.abs(i) > e - 3 ? 1 : 0), tone(tiles, 0.34 + q * 0.13 + (i / e) * h.side * 0.2, px + i, q));
        }
    }
    bg.rect(px, py - 76, 1, 17, tiles[1]);
    for (let q = 0; q < 4; q++)
        bg.rect(px - 1, py - 63 - q * 3, 3, 1, tiles[3]);
    const qk = rng(c.seed + 14);
    for (let k = 0; k < 26; k++) {
        const x = Math.round(-178 + qk() * 216);
        const y = Math.round(knoll(x) + 6 + qk() * (182 - knoll(x)));
        if (Math.abs(x - px) < 15 && y < 172)
            continue;
        leafy(bg, x, y, 15 + qk() * 12, dye(k % 3 ? FRESH : BLOOM, h.amb, hz, 0.16), h.side, k + 400, { full: 0.4 });
    }
    within(c, (p, m) => {
        // New leaves, turned over by the wind: the middle of the song.
        const v = m.on ? m.mids : 0.12;
        for (let k = 0; k < 380; k++) {
            const x = L + speck(k, 1, 191) * (R - L);
            if (x < c.from || x > c.to)
                continue;
            const g = Math.sin(m.clock * 1.4 + x * 0.045 + speck(k, 3, 191) * 2);
            if (g > 0.1)
                p.rect(x, 162 + speck(k, 2, 191) * 20, 2, 1, sheen, Math.min(0.85, v * g * 1.1));
        }
    });
    mirror(bg, c, { y0: 188, y1: 206, tint: mix(hex('#5a8a8a'), hex(h.sky[1]), dark ? 0.7 : 0.4), a: 0.42, squash: 1.6, wob: 2 });
    for (let k = 0; k < 24; k++)
        folk(bg, Math.round(L + q() * (R - L)), 190, 5, k, k % 2, (v) => dye([v], h.amb, hz, 0.1)[0]);
    // A red gate standing in the water.
    const [gx, gy] = [446, 194];
    for (const flip of [-1, 1]) {
        // (Upside down first, broken by the lake.)
        const put = (x, y, v) => {
            const yy = flip < 0 ? gy + (gy - y) * 0.4 : y;
            if (flip > 0 || rough(x / 6, yy / 1.2, 19, 2) > 0.42)
                bg.set(gx + x + (flip < 0 ? Math.sin(yy * 2.2) : 0), yy, tone(lacquer, v, x, y), flip < 0 ? 0.55 : 1);
        };
        for (let y = gy - 36; y < gy; y++)
            for (const e of [-1, 1])
                for (let i = -2; i <= 2; i++)
                    put(e * (13 + (y - gy + 36) * 0.09) + i, y, 0.6 + (i / 2) * h.side * 0.3 - (y > gy - 4 ? 0.5 : 0));
        for (let i = -20; i <= 20; i++)
            for (let k = 0; k < 3; k++)
                put(i, gy - 27 + k, 0.7 - k * 0.2);
        for (let i = -26; i <= 26; i++)
            for (let k = 0; k < 6; k++)
                put(i, gy - 40 + k - (Math.abs(i) / 26) ** 3 * 4, k < 2 ? 0.05 : 0.86 - k * 0.12);
        for (let y = gy - 35; y < gy - 27; y++)
            for (let i = -1; i <= 1; i++)
                put(i, y, 0.4);
    }
    c.liveBg.push((p, m) => {
        ripples(p, L, R - L, 188, 206, m, mix(hex(h.sky[h.sky.length - 1]), [255, 255, 255], 0.5));
        swells(p, m, { x0: L, x1: R, y0: 189, y1: 205, rows: 4, from: c.from, to: c.to, crest: mix(hex(h.sky[h.sky.length - 1]), [255, 255, 255], 0.4), trough: mix(hex('#2c5a5a'), hex(h.sky[0]), dark ? 0.7 : 0.2), seed: 186 });
        glitter(p, m, { x0: L, x1: R, y0: 190, y1: 204, n: 170, seed: 187, from: c.from, to: c.to, col: dark ? [206, 216, 255] : [255, 255, 250] });
    });
    // --- the pink: moss phlox to the water's edge ---
    const PINK = tones('#7a1c5c', '#a82c80', '#d444a4', '#f070c4', '#ffb4e4', '#ffe8f6');
    const WHITE = tones('#a86a9c', '#d4a4c8', '#f0d0e8', '#ffffff', '#ffffff');
    const edge = (x) => 204 + 2.4 * Math.sin(x * 0.02);
    for (let y = 200; y < B; y++)
        for (let x = L; x < R; x++) {
            if (y < edge(x))
                continue;
            const z = (y - 190) / 44;
            const bed = rough((x - 240) / (44 * z), 6 / z, 81, 3);
            const mound = Math.sin((x - 240) / (5.4 * z) + 5 * noise((x - 240) / (20 * z), 9 / z, 82)) * Math.sin(38 / z);
            const n = rough((x - 240) / (3.4 * z), y / (2 * z), 83, 2);
            const cols = bed > 0.66 ? WHITE : PINK;
            let col = tone(cols, 0.52 + mound * 0.17 + (n - 0.5) * 0.85 + (bed - 0.5) * 0.7, x, y);
            if (n < 0.27 && speck(x, y, 3) > 0.6)
                col = tone(tones('#2c4a24', '#4a7034', '#74984c'), speck(x, y, 4), x, y);
            fg.set(x, y, col);
        }
    // Flowers you can see one by one, close to; they nod in turn.
    const near = Array.from({ length: Math.round((R - L) * 0.6) }, (_, i) => [Math.round(L + q() * (R - L)), Math.round(248 + q() ** 0.8 * (B - 250)), i]).filter(([x, y]) => Math.hypot((x + 154) / 58, (y - 272) / 22) > 1).filter(([x, y]) => Math.abs(x - 240) > 64 - (y - 256) * 0.1 || y < 254);
    for (const [x, y, i] of near) {
        const col = i % 6 === 0 ? hex('#ffffff') : i % 3 ? hex('#f884cc') : hex('#ffb8e4');
        for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]])
            fg.rect(x + a, y + b, 1, 1, col);
        fg.set(x, y, hex('#b82c70'));
    }
    c.live.push((p, m) => {
        for (const [x, y, i] of near) {
            const wave = m.on ? Math.max(0, 1 - Math.abs(mod(m.t * 40 - (x - L) - i, 160) - 14) / 14) * (0.12 + 1.05 * m.mids) : Math.max(0, Math.sin(m.clock * 0.8 + x * 0.02)) * 0.2;
            if (wave < 0.12)
                continue;
            const col = t(i % 6 === 0 ? [255, 255, 255] : mix(hex('#ff9cd8'), [255, 255, 255], 0.5 * wave));
            const up = Math.round(2 * wave);
            p.rect(x - 1, y - up, 3, 1, col);
            p.rect(x, y - 1 - up, 1, 3, col);
            p.set(x, y - up, t(hex('#e84c98')));
        }
    });
    // Bees at it, and what they shake loose.
    if (!dark)
        c.live.push((p, m) => chaff(p, m, { x0: L, x1: R, y0: 196, y1: 278, n: 150, seed: 189, from: c.from, to: c.to, col: t(hex('#fff0a8')) }));
    // A path of planks to stand on, a low fence either side.
    for (let y = 252; y < B; y++) {
        const half = 38 + (y - 252) * 0.72;
        for (let i = -Math.round(half); i <= half; i++) {
            const row = Math.floor((y - 252) ** 1.08 / 7.4);
            const gap = Math.floor((y - 253) ** 1.08 / 7.4) !== row || y === 252;
            fg.set(240 + i, y, tone(tones('#5a4434', '#8a6a4c', '#b08c64', '#d0ae80'), 0.55 + (speck(row, 1, 7) - 0.5) * 0.4 + (rough((240 + i) / 14, y / 1.6, 8, 2) - 0.5) * 0.7 - (gap ? 0.5 : 0) - (Math.abs(i) > half - 2 ? 0.3 : 0), 240 + i, y));
        }
    }
    laid(c, 186, edge);
    // --- a cherry in bloom, and a street lamp in among it ---
    const bark = ramp('#4a3634');
    moved(c, -58, () => {
        paint(fg, limb([[2, 298], [10, 244], [24, 190], [18, 140]], [10, 7, 5, 3]), bark, { sh: 4, hi: 1 });
        paint(fg, limb([[20, 204], [52, 172], [92, 156]], [4, 2.6, 1.2]), bark, { sh: 1, hi: 1 });
        // (A cast-iron one, its glass frosted.)
        const lampOn = c.is('garden-lamp', time !== 'day');
        c.touch.push({ id: 'garden-lamp', kind: 'flip', x: 92, y: 168, w: 26, h: 106 });
        const iron = ramp('#34323e');
        paint(fg, limb([[105, 272], [105, 200]], [2, 1.5]), iron, { sh: 1, hi: 1 });
        for (const [y, w] of [[272, 6], [264, 4], [236, 3], [204, 4]])
            paint(fg, box(105 - w, y, w * 2 + 1, 3), iron, { sh: 1, hi: 1 });
        paint(fg, poly([[98, 184], [112, 184], [109, 201], [101, 201]]), ramp(lampOn ? '#ffe9b0' : '#c8d0cc'), { sh: 2, hi: 1 });
        paint(fg, blob([[96, 184], [98, 177], [105, 172], [112, 177], [114, 184]]), iron, { sh: 2, hi: 1 });
        fg.rect(105, 168, 1, 5, iron[1]);
        if (lampOn) {
            c.lights.push({ x: 105, y: 226, rx: 130, ry: 80, col: [255, 206, 140], a: dark ? 1 : 0.3 });
            c.emit.push((p) => p.rect(101, 187, 9, 12, [255, 246, 214]));
            c.live.push((p, m) => glowAt(p, 105, 192, 44, 42, [255, 214, 150], 0.5 + 0.16 * m.pulse));
        }
        for (const [x, y, s] of [[-14, 144, 84], [28, 112, 74], [70, 146, 52], [102, 156, 30], [40, 168, 40]])
            leafy(fg, x, y + s * 0.5, s, BLOOM, h.side, 840 + x, { tall: 0.5, trunk: hex('#4a3634') });
    });
    // --- a pond with koi in it, and a stone lantern ---
    const [kx, ky] = [-154, 272];
    const deep = tones('#16343c', '#1f4a50', '#2f6a6c', '#4c8c88');
    for (let y = ky - 16; y <= ky + 16; y++)
        for (let x = kx - 50; x <= kx + 50; x++) {
            const e = Math.hypot((x - kx) / 50, (y - ky) / 15.5) + (rough(x / 12, y / 7, 85, 2) - 0.5) * 0.12;
            if (e < 1)
                fg.set(x, y, tone(deep, 0.3 + (rough(x / 13, y / 3, 86, 2) - 0.5) * 1.2 + (y < ky ? 0.2 : 0) - (e > 0.88 ? 0.3 : 0), x, y));
        }
    for (let k = 0; k < 30; k++) {
        const a = (k / 30) * Math.PI * 2;
        boulder(fg, kx + Math.cos(a) * 51, ky + 3 + Math.sin(a) * 16, 5 + speck(k, 1) * 3, 5 + speck(k, 2) * 3, STONE, h.side, 1300 + k);
    }
    c.touch.push({ id: 'koi', kind: 'poke', x: kx - 46, y: ky - 13, w: 92, h: 28 });
    c.live.push((p, m) => {
        const s = m.since('koi');
        for (let k = 0; k < 5; k++) {
            // Round and round, each at its own pace; touched, they come up to look.
            const a = m.clock * (0.16 + k * 0.03) + m.ran.energy * 0.1 + k * 1.7;
            const [rx, ry] = [18 + k * 5, 4 + k * 1.3];
            const [x, y] = [kx + Math.cos(a) * rx, ky + Math.sin(a) * ry];
            const [dx, dy] = [-Math.sin(a), Math.cos(a) * 0.4];
            const body = [t(hex('#f0602c')), t(hex('#f8f0e4')), t(hex('#f4a83c'))][k % 3];
            for (let i = 0; i < 11; i++) {
                const w = [2, 3, 3, 3, 3, 2, 2, 1, 1, 2, 3][i];
                p.rect(x - dx * i, y - dy * i + (i > 6 ? Math.sin(m.clock * 7 + k) : 0) - w / 2, 2, w, i > 2 && i < 6 && k % 3 === 1 ? t(hex('#e84c30')) : body);
            }
            const ring = s < 2 ? s * 6 : m.on ? mod(m.t + k, 4) * 4 : 99;
            if (ring < 9)
                for (let b = 0; b < 20; b++)
                    p.set(x + Math.cos(b * 0.314) * ring, y + Math.sin(b * 0.314) * ring * 0.4, [226, 244, 244], 0.6 * (1 - ring / 9));
        }
        for (const [x, y, w] of [[-34, -2, 5], [-26, 4, 4], [30, -5, 5], [22, 6, 6]]) {
            paint(p, ell(kx + x, ky + y, w, Math.round(w * 0.45)), ramp(t(hex('#4a8a48'))), { sh: 1, hi: 1 });
            p.rect(kx + x, ky + y, w, 1, t(hex('#2f6a6c')));
            if (w === 5)
                paint(p, blob([[kx + x - 5, ky + y - 1], [kx + x - 2, ky + y - 6], [kx + x + 1, ky + y - 2]]), ramp(t(hex('#f8b0d0'))), { sh: 1, hi: 1 });
        }
    });
    moved(c, -224, () => {
        shadow(fg, 0, 264, 11, 0.3);
        const st = ramp('#9a988c');
        paint(fg, box(-9, 259, 19, 5), st, { sh: 2, hi: 1 });
        paint(fg, box(-3, 240, 7, 20), st, { sh: 2, hi: 1 });
        paint(fg, box(-8, 235, 17, 5), st, { sh: 2, hi: 1 });
        paint(fg, box(-6, 225, 13, 10), st, { sh: 2, hi: 1 });
        paint(fg, blob([[-14, 225], [-8, 219], [0, 213], [8, 219], [14, 225]]), st, { sh: 3, hi: 1 });
        paint(fg, ell(0, 211, 2, 3), st, { sh: 1, hi: 1 });
        fg.rect(-3, 227, 7, 6, hex(time === 'day' ? '#4a463e' : '#ffd890'));
        for (const [x, y] of [[-11, 224], [-9, 236], [5, 260], [8, 224]])
            fg.rect(x, y, 4, 2, hex('#6a8a3c'));
        if (time === 'day')
            return;
        c.emit.push((p) => p.rect(-3, 227, 7, 6, [255, 226, 150]));
        c.lights.push({ x: 0, y: 246, rx: 90, ry: 50, col: [255, 196, 120], a: dark ? 0.8 : 0.3 });
        c.live.push((p, m) => glowAt(p, 0, 230, 26, 24, [255, 206, 130], 0.45 + 0.14 * m.pulse));
    });
    // --- tea under a red paper parasol ---
    shadow(fg, 646, 276, 46, 0.3);
    const cloth = ramp('#c8283c');
    for (const e of [612, 678])
        paint(fg, box(e, 262, 4, 15), ramp('#5a3c2c'), { sh: 1, hi: 1 });
    paint(fg, box(604, 253, 84, 9), cloth, { sh: 3, hi: 2 });
    paint(fg, limb([[664, 256], [656, 176]], [1.8, 1.4]), ramp('#8a5a3c'), { sh: 1, hi: 0 });
    for (let i = -50; i <= 50; i++) {
        const u = i / 50;
        const crown = 178 + 17 * Math.abs(u) ** 1.5 + i * 0.1;
        const hem = 197 + 3 * Math.abs(u) + i * 0.1 - 3 * Math.abs(Math.sin((i + 50) * 0.157));
        for (let y = Math.round(crown); y < hem; y++) {
            const rib = mod(Math.asin(u) * 6.4, 1) < 0.09;
            const ring = Math.abs(y - i * 0.1 - 190 - 3 * Math.abs(u)) < 1.3;
            fg.set(655 + i, y, ring ? hex('#f8e8d8') : tone(tones('#7c1420', '#a82030', '#d4343c', '#f05a50', '#ff8c74'), 0.6 + u * h.side * 0.28 - (y - crown) * 0.016 - (rib ? 0.25 : 0) + (y < crown + 1.5 ? 0.25 : 0), i, y));
        }
    }
    paint(fg, box(653, 173, 5, 6), ramp('#3a2a2c'), { sh: 1, hi: 1 });
    c.live.push((p, m) => {
        extra(p, 632, 264, { top: '#6a5aa8', bottom: '#5a4a94', skin: '#f0c8a8', hair: '#2b2333', hairStyle: 'bun', arms: 'glass', shade: lit(c) }, m.t, 0.4 * m.energy, m.pace);
        const pot = ramp(t(hex('#3a4440')));
        paint(p, blob([[673, 252], [672, 246], [677, 243], [683, 246], [682, 252]]), pot, { sh: 1, hi: 1 });
        p.line(684, 246, 687, 243, pot[1]);
        p.rect(676, 241, 3, 2, pot[2]);
        p.rect(651, 249, 5, 4, t(hex('#dfe8dc')));
        steam(p, 653, 246, m, 0.4);
    });
    // --- the peacock ---
    moved(c, 122, () => {
        c.touch.push({ id: 'peacock', kind: 'flip', x: 372, y: 206, w: 84, h: 78 });
        const fanned = c.is('peacock', false);
        c.live.push((p, m) => {
            const [x, y] = [410, 278];
            shadow(p, x, y, 20, 0.3);
            const s = Math.min(1, m.since('peacock') / 0.9);
            const show = fanned ? s : 1 - s;
            const teal = ramp(t(hex('#1c8a78')));
            const blue = ramp(t(hex('#1c50d0')));
            if (show > 0.05) {
                const quiver = m.on ? Math.sin(m.clock * 26) * 0.012 * m.energy : 0;
                for (let r = 3; r >= 1; r--)
                    for (let k = -9; k <= 9; k++) {
                        const a = -Math.PI / 2 + k * 0.158 * show + quiver * k;
                        const len = (26 + r * 9) * (0.4 + 0.6 * show);
                        const [ex, ey] = [x + Math.cos(a) * len, y - 16 + Math.sin(a) * len];
                        p.line(x, y - 16, ex, ey, mix(teal[2], t(hex('#8ab84a')), r / 4));
                        const beat = m.on && mod(k + r + Math.floor(m.t * 2), 4) === 0 ? 0.6 * m.pulse : 0;
                        paint(p, ell(Math.round(ex), Math.round(ey), 3), ramp(mix(t(hex('#a8c04a')), [255, 255, 220], beat)), { sh: 0, hi: 0, line: false });
                        p.rect(ex - 1, ey - 1, 3, 3, mix(t(hex('#2ac8b8')), [255, 255, 255], beat));
                        p.rect(ex, ey, 1, 1, t(hex('#1c2c9c')));
                    }
            }
            else {
                // Folded, it trails behind.
                for (let k = 0; k < 9; k++) {
                    p.line(x + 5, y - 17 + k * 0.6, x + 46, y - 5 + k, k % 2 ? teal[2] : teal[1]);
                    if (k % 2 === 0)
                        for (const u of [22, 32, 42]) {
                            p.rect(x + u - k, y - 13 + (u - 5) * 0.3 + k * 0.7, 3, 2, t(hex('#c8b84a')));
                            p.set(x + u - k + 1, y - 13 + (u - 5) * 0.3 + k * 0.7, t(hex('#1c2c9c')));
                        }
                }
            }
            for (const e of [-2, 4])
                p.line(x + e, y - 9, x + e - 1, y, t(hex('#6a5a50')));
            paint(p, blob([[x - 9, y - 18], [x - 3, y - 25], [x + 8, y - 20], [x + 10, y - 13], [x + 1, y - 8], [x - 7, y - 11]]), blue, { sh: 3, hi: 1 });
            const step = -Math.round(2 * dip(m.t) * (m.on ? 1 : 0));
            paint(p, limb([[x - 6, y - 20], [x - 10, y - 31], [x - 9 + step, y - 41]], [5, 3.4, 2.8]), blue, { sh: 2, hi: 1 });
            paint(p, ell(x - 10 + step, y - 43, 4), blue, { sh: 1, hi: 1 });
            p.rect(x - 13 + step, y - 45, 4, 1, t([250, 250, 250]));
            p.rect(x - 13 + step, y - 42, 4, 1, t([250, 250, 250]));
            p.rect(x - 12 + step, y - 44, 1, 2, INK);
            p.rect(x - 17 + step, y - 43, 3, 2, t(hex('#8a8478')));
            for (let k = 0; k < 4; k++) {
                p.line(x - 9 + step, y - 47, x - 12 + k * 3 + step, y - 54, t(hex('#2a7a8a')));
                p.rect(x - 12 + k * 3 + step, y - 55, 2, 2, blue[3]);
            }
        });
    });
    // --- hummingbird, petals, and by night a firefly or two ---
    c.touch.push({ id: 'hummer', kind: 'poke', x: 300, y: 200, w: 60, h: 40 });
    c.front.push((p, m) => {
        if (time !== 'night') {
            const n = m.clock * 0.35 + (m.since('hummer') < 3 ? m.since('hummer') : 0);
            const [k, f] = [Math.floor(n), n % 1];
            const spot = (i) => [296 + speck(i, 1, 9) * 70, 206 + speck(i, 2, 9) * 34];
            const e = Math.min(1, f * 4) ** 2 * (3 - 2 * Math.min(1, f * 4));
            const [a, b] = [spot(k), spot(k + 1)];
            const x = Math.round(a[0] + (b[0] - a[0]) * e);
            const y = Math.round(a[1] + (b[1] - a[1]) * e + Math.sin(m.clock * 5));
            const d = b[0] > a[0] ? 1 : -1;
            const g = ramp(t(hex('#3ca84a')));
            paint(p, blob([[x - 4 * d, y + 5], [x - 2 * d, y - 2], [x + 2 * d, y - 4], [x + 3 * d, y]]), g, { sh: 1, hi: 1 });
            paint(p, ell(x + 3 * d, y - 5, 2), g, { sh: 0, hi: 1 });
            p.line(x + 5 * d, y - 5, x + 10 * d, y - 7, INK);
            p.rect(x + 1, y - 3, 2, 2, t(hex('#e83c5c')));
            const w = Math.floor(m.clock * 24) % 2;
            for (let i = 0; i < 9; i++)
                p.rect(x - d * i, y - 3 - (w ? i * 0.8 : -i * 0.3), 1, 3, t([224, 236, 232]), 0.6 - i * 0.05);
        }
        else
            for (let k = 0; k < 20; k++) {
                const a = Math.sin(m.clock * 1.5 + k * 2);
                if (a > 0)
                    glowAt(p, L + ((k * 67) % (R - L)) + Math.sin(m.clock * 0.5 + k) * 18, 204 + ((k * 29) % 80), 7, 7, [230, 255, 130], a);
            }
        for (let k = 0; k < 24; k++) {
            const y = 90 + mod(k * 41.7 + m.clock * (8 + (k % 4) * 3) + m.ran.energy * 5, B - 90);
            const x = L + mod(k * 57.3 + m.clock * 8, R - L) + Math.sin(m.clock * 1.4 + k) * 8;
            p.rect(x, y, Math.floor(m.clock * 4 + k) % 2 ? 2 : 1, 1, t(k % 3 ? hex('#fbd0de') : [255, 246, 248]));
        }
    });
    // Flowers close to; a spray of blossom over the other side.
    const qc = rng(c.seed + 43);
    for (let k = 0; k < 34; k++) {
        const v = qc() ** 1.6;
        const [x, y] = [c.edge.l + v * 100, B + 6 - qc() * 46 * (1.1 - v)];
        const col = ['#f878c8', '#ffb0e0', '#e04ca8'][k % 3];
        for (let e = 0; e < 5; e++)
            paint(c.close, ell(Math.round(x + Math.cos(e * 1.257) * 4), Math.round(y + Math.sin(e * 1.257) * 3), 2), ramp(col), { sh: 1, hi: 1, line: false });
        c.close.rect(x, y, 2, 2, hex('#ffe8a0'));
    }
    paint(c.close, limb([[c.edge.r + 6, T + 18], [c.edge.r - 44, T + 30], [c.edge.r - 88, T + 24]], [4, 2.6, 1]), bark, { sh: 1, hi: 1 });
    for (const [x, y, z] of [[-6, 24, 62], [-46, 34, 44], [-84, 26, 26]])
        leafy(c.close, c.edge.r + x, T + y + z * 0.5, z, BLOOM, h.side, 880 + z, { tall: 0.5, trunk: hex('#4a3634') });
    if (isDark(time))
        c.live.push((p, m) => fireflies(p, m, { x0: L, x1: R, y0: 186, y1: 250, n: 60, seed: 173, from: c.from, to: c.to }));
}
/** Kirkjufell's outline, traced from a photograph taken at the falls. */
const KIRKJUFELL = along([[196, 192], [204, 190], [238, 178], [273, 158], [303, 134], [318, 114], [326, 100], [330, 92], [341, 82], [349, 75], [357, 71], [363, 70], [368, 73], [378, 76], [387, 85], [395, 96], [402, 109], [417, 120], [425, 131], [444, 142], [467, 156], [501, 167], [520, 174], [558, 184], [600, 192]]);
/**
 * The mountain itself: a blunt cap of beds of purple-grey rock, lying nearly
 * level, over long slopes of November grass that a few more beds come out of.
 */
function kirkjufell(p, to, side, dyed) {
    const ROCK = dyed(tones('#29252f', '#443e4a', '#655d68', '#8b8188', '#b4a9a8', '#d2c8c0'), 0.06);
    const GRASS = dyed(tones('#503c20', '#785a2a', '#9e7a38', '#c09a4a', '#d8b662', '#ead088'), 0.07);
    const PEAK = 362;
    // The beds below the cap: where each lies, how thick it is, and how much of it shows.
    const BEDS = [[126, 13, 1], [147, 3.5, 0.72], [156, 6, 0.8], [168, 3, 0.5], [178, 4, 0.55]];
    for (let x = 197; x < to; x++) {
        const top = Math.round(KIRKJUFELL(x) + (x > 316 && x < 430 ? (rough(x / 2.4, 1, 82, 2) - 0.5) * 3.4 : (rough(x / 9, 1, 82, 2) - 0.5) * 2));
        for (let y = top; y < 204; y++) {
            const v = (y - 70) / 120;
            // Every bed dips a little to the left, and wavers.
            const lie = y + (x - PEAK) * 0.05 + (noise(x / 21, 2, 83) - 0.5) * 5 + (noise(x / 5, y / 9, 84) - 0.5) * 1.8;
            const over = y < top + 2 ? 0.22 : 0;
            const turn = (x - PEAK) * side * 0.0026;
            // Grass and scree lie in streaks straight down the slope, from the cap outward.
            const u = (x - PEAK) / (12 + v * 118);
            const streak = noise(u * 15 + 60, y / 48, 85) - 0.5;
            let rock = lie < 110 + (noise(x / 9, 5, 86) - 0.5) * 7;
            // A ramp of grass cuts across the cap's foot on the right.
            if (rock && lie > 99 && x > 352 && noise(x / 7, y / 3, 87) > 0.52)
                rock = false;
            for (const [at, thick, shown] of BEDS)
                if (Math.abs(lie - at) < thick / 2 && noise(x / 13, at, 88) < shown + (1 - v) * 0.12)
                    rock = true;
            // The left shoulder's bare, further down than the rest.
            if (u < -0.42 && v < 0.78 && noise(x / 8, y / 11, 89) < 0.74 - v * 0.5)
                rock = true;
            if (rock) {
                const bed = lie / 3.7;
                const f = bed - Math.floor(bed);
                const which = speck(Math.floor(bed), 5, 90) - 0.5;
                // Each stands out over the next: a bright lip, then shade; and cracks down through them.
                const crack = speck(Math.floor((x + Math.floor(bed) * 3) / 3), Math.floor(bed), 91) > 0.8 ? -0.24 : 0;
                p.set(x, y, tone(ROCK, 0.45 + turn + over + which * 0.3 + (f < 0.28 ? 0.28 : f > 0.74 ? -0.32 : 0) + crack + (rough(x / 2.4, y / 1.8, 92, 2) - 0.5) * 0.34, x, y));
            }
            else {
                const stony = noise(x / 5, y / 2.2, 93) > 0.8 - (0.5 - Math.abs(v - 0.6)) * 0.12;
                p.set(x, y, stony ? tone(ROCK, 0.42 + turn + (speck(x, y, 94) - 0.5) * 0.4, x, y) : tone(GRASS, 0.5 + turn + over + streak * 0.75 + (rough(x / 8, y / 2.6, 95, 2) - 0.5) * 0.5, x, y));
            }
        }
    }
}
export function icefalls(c) {
    const { bg, fg, L, R, T, B, time } = c;
    const h = daylight(c, time === 'day' ? { sky: ['#5a82a4', '#86a8c0', '#b4c8d4', '#dce4e2'], amb: [240, 238, 230] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[144, 286], [350, 288], [22, 292], [498, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const sun = time === 'day' ? [70, 40] : time === 'night' ? [60, 40] : [92, 122];
    sky(c, L, T, R - L, 176 - T, { sun, r: 12, hour: h, stars: 1.3, clouds: 0, arc: { x0: 30, x1: 300 } });
    clouds(c, { cols: time === 'day' ? ['#6c7f98', '#a8b8c8', '#f0f4f6'] : DECK[time], cover: time === 'night' ? 0 : 0.85, to: 150, low: low(time), hole: { x: sun[0], y: sun[1], r: 17 }, size: 78 });
    const hz = mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.5);
    if (time === 'night' || time === 'dusk') {
        // The aurora, hung in curtains across the north.
        const green = c.is('aurora', time === 'night');
        c.touch.push({ id: 'aurora', kind: 'flip', x: 110, y: T, w: 330, h: 76 - T, far: true });
        // (Behind the mountains: it's the sky's.)
        if (green)
            for (const b of [2, 1, 0])
                within(c, (p, m) => curtain(p, m, c.from, c.to, {
                    foot: (x) => 112 - b * 24 + 15 * Math.sin(x * 0.011 + m.clock * 0.13 + b * 2) + 6 * Math.sin(x * 0.033 - m.clock * 0.21 + b),
                    tall: 92 - b * 12, a: 0.8 - b * 0.17, wide: 15 + b * 4, seed: b,
                }));
    }
    // --- Kirkjufell, and what's beyond it ---
    const GOLD = tones('#4a3a20', '#7a6030', '#aa8a44', '#d2b460', '#f0dc94');
    distance(c, 0.03);
    range(bg, c, { top: (x) => 168 - 15 * noise(x / 60, 2, 9) - 5 * noise(x / 17, 3, 9), to: 200, cols: dye(tones('#3a4a64', '#54667e', '#7a8a9a', '#a4b0b4'), h.amb, hz, 0.4), side: h.side, seed: 81, snow: (x) => 142 - 10 * noise(x / 30, 4, 9), snowCols: dye(tones('#8ea2c0', '#bccbe0', '#e4ecf4', '#ffffff'), h.amb, hz, 0.2) });
    distance(c, 0.04);
    kirkjufell(bg, Math.min(R, 601), h.side, (v, a) => dye(v, h.amb, hz, a));
    birds(c, 66, 4);
    distance(c, 0.1);
    c.rate = 0.3;
    // --- the shelf the river falls from: blocks of basalt under turf, lower to the right until it's only a slope ---
    const shelf = along([[-400, 154], [0, 160], [70, 166], [112, 172], [168, 175], [232, 176], [262, 181], [300, 186], [380, 189], [900, 180]]);
    const lip = (x) => shelf(x) + 47 - Math.max(0, x - 176) * 0.18 - Math.max(0, x - 232) * 0.5;
    const amb = (v) => dye(v, h.amb);
    const turf = amb(tones('#54401f', '#7a5e2a', '#a07e3a', '#c09c4c', '#d6b664', '#e8d08c'));
    const moss = amb(tones('#3c4218', '#5c6420', '#848c2c', '#aeb244', '#ccca68'));
    const basalt = amb(tones('#141218', '#26222a', '#3e383e', '#5a5254', '#7a7070', '#9c9290'));
    /** Grass on open ground, in long low swells. */
    const lea = (x, y) => tone(turf, 0.52 + (rough(x / 26, y / 7, 88, 2) - 0.5) * 0.8 + (rough(x / 5, y / 1.6, 91, 2) - 0.5) * 0.5, x, y);
    for (let x = L; x < R; x++) {
        const top = Math.round(shelf(x) - 3 * noise(x / 14, 1, 86));
        for (let y = top; y < 270; y++) {
            if (y < top + 5 + 6 * noise(x / 6, 2, 87) || y >= lip(x)) {
                bg.set(x, y, lea(x, y));
                continue;
            }
            // Blocks, each its own shade, cracks between them.
            const row = Math.floor((y + 3 * noise(x / 16, 3, 96)) / 9);
            const across = (x + speck(row, 1, 97) * 13 + 2 * noise(y / 5, x / 30, 98)) / (8 + speck(row, 2, 97) * 6);
            const col = Math.floor(across);
            const crack = across - col < 0.12 || (y + 3 * noise(x / 16, 3, 96)) / 9 - row < 0.13;
            const green = rough(x / 9, y / 7, 99, 2) + (x > 172 && x < 205 ? 0.16 : 0) + (crack ? 0.05 : 0);
            if (green > 0.68)
                bg.set(x, y, tone(moss, 0.35 + (rough(x / 3, y / 3, 100, 2) - 0.5) * 0.9, x, y));
            else
                bg.set(x, y, tone(basalt, 0.44 + (speck(col, row, 9) - 0.5) * 0.5 + (crack ? -0.4 : 0) + (across - col > 0.84 ? 0.16 : 0) + (rough(x / 4, y / 4, 90, 2) - 0.5) * 0.5 + (y - top < 14 ? 0.1 : 0), x, y));
        }
    }
    // The little bridge over the top of the falls: a concrete slab, rusty rails.
    const slab = amb(tones('#4a4644', '#6e6964', '#928c84', '#b4aca0'));
    const rust = amb([hex('#3a2420')])[0];
    for (let x = 76; x < 118; x++) {
        const y = Math.round(157 + (x - 76) * 0.11);
        for (let j = 0; j < 4; j++)
            bg.set(x, y + j, slab[j === 0 ? 3 : j === 3 ? 0 : 2]);
        for (let j = 4; j < 9; j++)
            if (x < 112 && x > 79)
                bg.set(x, y + j, amb([hex('#1a171c')])[0]);
        if (x > 107)
            for (let j = 4; j < 14; j++)
                bg.set(x, y + j, slab[1 + ((x + j) % 7 === 0 ? 1 : 0)]);
        bg.set(x, y - 6, rust);
        bg.set(x, y - 3, rust);
        if ((x - 76) % 6 === 0)
            for (let j = 1; j < 8; j++)
                bg.set(x, y - j, rust);
    }
    for (let k = 0; k < 13; k++)
        for (let j = 0; j < 4; j++)
            bg.set(122 + k * 5, Math.round(shelf(122 + k * 5)) - 3 - j, rust);
    // A farm on the shelf: turf up over its roofs.
    const sod = amb(tones('#36441e', '#56692c', '#7c913c', '#a8b856'));
    const board = amb(tones('#3a2c2a', '#5e463c', '#8a6a56', '#b4937a'));
    for (const [k, x] of [508, 532, 556].entries()) {
        const y = 206 + k;
        for (let j = 0; j < 30; j++) {
            const w = j < 11 ? 11 : 13 - (j - 11) * 0.72;
            for (let i = -Math.round(w) - 2; i <= w + 2; i++) {
                const out = Math.abs(i) > w - 3;
                if (j > 11 && Math.abs(i) > w + 1)
                    continue;
                bg.set(x + i, y - j, out ? tone(sod, 0.5 + (rough((x + i) / 3, j / 3, 95, 2) - 0.5) * 1.2 + (i * h.side > 0 ? 0.2 : 0), x + i, j) : tone(board, 0.62 + (mod(i, 3) === 0 ? -0.24 : 0), x + i, j));
            }
        }
        bg.rect(x - 2, y - 9, 5, 10, amb([hex(['#8a2c2c', '#2c5a6a', '#8a2c2c'][k])])[0]);
        bg.rect(x - 2, y - 18, 5, 5, amb([hex('#f0ece4')])[0]);
        bg.rect(x - 1, y - 17, 3, 3, time === 'day' ? amb([hex('#5a7a88')])[0] : [255, 206, 120]);
    }
    // The pool, milky blue, and the river away from it to the right, round an island of moss.
    const milk = amb(tones('#1e4a68', '#34708e', '#5a9cba', '#94c8da', '#dcf0f6'));
    const stones = amb(tones('#26242a', '#444046', '#6a6464', '#928a82', '#b8b0a0'));
    const brook = (y) => -118 + (y - 206) * 1.9 + 6 * Math.sin(y * 0.16);
    const isle = (x, y) => ((x - 372) / 84) ** 2 + ((y - 238 - 2 * Math.sin(x * 0.05)) / 9) ** 2 + (rough(x / 8, y / 3, 101, 2) - 0.5) * 0.7;
    const bar = (x, y) => ((x - 186 - (y - 246) * 1.6) / 36) ** 2 + ((y - 246) / 8) ** 2 + (rough(x / 7, y / 3, 102, 2) - 0.5) * 0.5;
    const river = (x, y) => {
        const v = (y - 206) / 56;
        if (v < 0)
            return false;
        // (And a brook down to it, from a fall further along.)
        if (Math.abs(x - brook(y)) < 5 + v * 9)
            return true;
        return x > 96 - v * 40 + 6 * Math.sin(y * 0.2) && x < 236 + v * v * 520 + 60 * v + 9 * Math.sin(y * 0.17 + 2) && y > lip(Math.min(x, 236)) - 1;
    };
    const pool = (x, y) => river(x, y) && isle(x, y) > 1.16 && bar(x, y) > 1;
    for (let y = 200; y < 268; y++)
        for (let x = L; x < R; x++) {
            if (!river(x, y)) {
                // Stones along its edge.
                if (y > 206 && (river(x - 4, y) || river(x + 4, y) || river(x, y + 3)) && speck(Math.floor(x / 3), Math.floor(y / 2), 103) > 0.42)
                    bg.set(x, y, tone(stones, 0.45 + (speck(x, y, 104) - 0.5) * 0.6, x, y));
            }
            else if (bar(x, y) <= 1)
                bg.set(x, y, tone(stones, 0.42 + (speck(x, y, 105) - 0.5) * 0.7, x, y));
            else if (isle(x, y) <= 1)
                bg.set(x, y, tone(moss, 0.62 - (y - 238) * 0.03 + (rough(x / 6, y / 2.4, 106, 2) - 0.5) * 1, x, y));
            else if (isle(x, y) <= 1.16)
                bg.set(x, y, tone(stones, y > 240 ? 0.2 : 0.45, x, y));
            // Long swirls in it, brightest under the falls.
            else
                bg.set(x, y, tone(milk, 0.34 + (rough(x / 24 + Math.sin(y * 0.3) * 0.4, y / 3, 92) - 0.5) * 1.5 + Math.max(0, 1 - Math.hypot((x - 160) / 74, (y - 222) / 12)) * 0.6, x, y));
        }
    // The great fall comes down in two, a wedge of mossy rock between; a smaller one beside it.
    const FALLS = [[124, 17], [153, 22], [216, 13], [-118, 11]];
    c.liveBg.push((p, m) => {
        const wet = (v) => v.map((q, i) => (q * Math.min(255, h.amb[i] + (dark ? 30 : 0))) / 255);
        for (const [x, w] of FALLS)
            falls(p, x, Math.round(shelf(x)) + 2, Math.round(lip(x)) + 5, w, m.clock + m.ran.energy * 0.5, wet, 0.5);
        // Foam running away down the river.
        for (let k = 0; k < 150; k++) {
            const a = mod(k * 0.618 + m.roll * 0.035 + m.clock * 0.02, 1);
            const y = 212 + a * a * 54;
            const x = 60 + speck(k, 1) * 150 + a * a * (speck(k, 2) - 0.2) * 420;
            if (pool(x, y) && pool(x + 5, y))
                p.rect(x, y, 3 + a * 6, 1, wet([246, 252, 255]), 0.35 + 0.4 * speck(k, 3) + 0.2 * m.highs);
        }
        // Mist off the falls: with sun in it, a bow.
        for (let k = 0; k < 60; k++) {
            const a = mod(m.clock * (0.12 + (k % 5) * 0.02) + k * 0.37, 1);
            p.rect(70 + ((k * 37) % 160) + Math.sin(a * 5 + k) * 5 + a * 12, 212 - a * 30, 2, 1, wet([240, 248, 255]), 0.42 * (1 - a));
        }
        // The weight of it is the bass: spray stands up where it lands, and swells go out from there.
        const thud = m.on ? m.bass : 0.12;
        if (thud > 0.05)
            for (const [x, w] of FALLS)
                for (let k = 0; k < w * 5; k++) {
                    const a = mod(m.clock * (0.5 + speck(k, 1, 96) * 0.4) + speck(k, 2, 96), 1);
                    const g = (speck(k, 3, 96) - 0.5) * 2;
                    p.rect(x + g * w * (0.6 + 0.7 * a), lip(x) + 5 - Math.sin(a * Math.PI) * (6 + 24 * thud) * (1 - Math.abs(g) * 0.6), k % 3 ? 1 : 2, 1, wet([246, 252, 255]), thud * 1.2 * (1 - a) + 0.05);
                }
        swells(p, m, { x0: 40, x1: 420, y0: 216, y1: 252, rows: 5, from: c.from, to: c.to, crest: wet([236, 246, 255]), trough: wet(hex('#1c3c58')), seed: 97, at: (x, y) => pool(x, y) });
        glitter(p, m, { x0: 40, x1: 460, y0: 214, y1: 254, n: 220, seed: 98, from: c.from, to: c.to, col: wet([255, 255, 250]), at: (x, y) => pool(x, y) && pool(x + 3, y) });
        if (time === 'day' || time === 'dawn')
            for (let g = 0; g < 160; g++) {
                const a = Math.PI + (g / 160) * Math.PI * 0.92;
                ['#e8483c', '#f0a030', '#f0e050', '#50c060', '#4080e0', '#8050c0'].forEach((col, i) => {
                    const [x, y] = [176 + Math.cos(a) * (52 - i), 224 + Math.sin(a) * (44 - i)];
                    if (y < 214)
                        screen(p, x, y, hex(col), 0.2 + 0.4 * (m.on ? heard(m, i / 5) : 0.2));
                });
            }
        if (dark)
            for (const x of [508, 532, 556])
                glowAt(p, x, 190, 16, 14, [255, 190, 100], 0.4);
    });
    // --- our bank ---
    const bank = (x) => 254 + 5 * Math.sin(x * 0.018 + 2) + (rough(x / 10, 1, 93, 3) - 0.5) * 8;
    soil(fg, c, { y0: bank, cols: GOLD, horizon: 188, seed: 94, grit: 0.004 });
    const q = rng(c.seed + 17);
    for (let k = 0; k < Math.round((R - L) / 11); k++) {
        const x = L + q() * (R - L);
        const y = bank(x) + 2 + q() * 12;
        boulder(fg, x, y, 4 + q() * 9, 3 + q() * 6, tones('#26242a', '#444046', '#6a6464', '#928a82', '#b8b0a0'), h.side, k + 900);
    }
    growing(c, () => {
        for (let k = 0; k < Math.round((R - L) / 5.5); k++) {
            const x = L + q() * (R - L);
            const y = bank(x) + 8 + q() * (B - bank(x) - 8);
            if (Math.abs(x - 240) < 40 && y > 262)
                continue;
            tuft(fg, x, y, 0.5 + (y - 250) / 110, GOLD, q, 14);
        }
    });
    for (let k = 0; k < 30; k++) {
        const x = L + q() * (R - L);
        const y = bank(x) + 10 + q() * 36;
        if (Math.abs(x - 240) > 44)
            for (let i = 0; i < 7; i++)
                fg.rect(x + (q() - 0.5) * 12, y + (q() - 0.5) * 4, 2, 1, dark ? hex('#d0dcf0') : hex('#f4f8fc'));
    }
    c.live.push((p, m) => {
        blades(p, m, { on: c, x0: L, x1: R, foot: (x) => bank(x) + 6, deep: 40, n: 170, tall: 17, cols: GOLD.slice(1).map(t), seed: 99, from: c.from, to: c.to });
        if (!dark)
            chaff(p, m, { x0: L, x1: R, y0: 214, y1: 280, n: 60, seed: 101, from: c.from, to: c.to, col: t([255, 248, 220]) });
    });
    // An Icelandic horse or two, with all that mane.
    moved(c, 128, () => {
        c.touch.push({ id: 'horse', kind: 'poke', x: 376, y: 214, w: 74, h: 48 });
        c.live.push((p, m) => {
            for (const [i, [x0, y0, d, coat, mane]] of [[406, 260, -1, '#a8683c', '#f0dcb0'], [448, 268, 1, '#4a3a3c', '#2a2226']].entries()) {
                const s = m.since('horse');
                const hop = s < 0.5 ? Math.round(6 * Math.sin((s / 0.5) * Math.PI)) : 0;
                const [x, y] = [x0, y0 - hop];
                const col = ramp(t(hex(coat)));
                const hair = ramp(t(hex(mane)));
                const graze = !(m.energy > 0.55 || s < 4) && Math.sin(m.clock * 0.35 + i * 2) > -0.2;
                shadow(p, x0, y0, 20, 0.3);
                for (const u of [-12, -8, 8, 12]) {
                    paint(p, limb([[x + u, y - 14], [x + u, y - 1]], [2.4, 1.6]), col, { sh: 1, hi: 0 });
                    p.rect(x + u - 2, y - 2, 4, 2, INK);
                }
                paint(p, blob([[x - 16, y - 13], [x - 15, y - 25], [x, y - 24], [x + 15, y - 26], [x + 17, y - 14], [x, y - 10]]), col, { sh: 4, hi: 1 });
                paint(p, limb([[x - 15 * d, y - 23], [x - 21 * d, y - 15 + Math.sin(m.clock * 1.6 + i) * 2], [x - 19 * d, y - 3]], [2.6, 3.4, 2]), hair, { sh: 2, hi: 1 });
                const hd = graze ? [x + 26 * d, y - 4] : [x + 23 * d, y - 37 + (m.on ? Math.round(1.6 * m.pulse) : 0)];
                paint(p, limb([[x + 13 * d, y - 21], [x + 20 * d, y - (graze ? 15 : 30)], hd], [6, 4.6, 3.4]), col, { sh: 2, hi: 1 });
                paint(p, limb([hd, [hd[0] + 7 * d, hd[1] + (graze ? 1 : 5)]], [3.8, 2.4]), col, { sh: 1, hi: 1 });
                const wind = Math.sin(m.clock * 2.2 + i) * 2;
                for (let k = 0; k < 9; k++) {
                    const u = k / 8;
                    const mx = x + 12 * d + (hd[0] - x - 12 * d) * u;
                    const my = y - 25 + (hd[1] - 4 - y + 25) * u;
                    paint(p, limb([[mx, my], [mx - 4 * d + wind * 0.5, my + 8]], [1.9, 1]), hair, { sh: 1, hi: 0, line: false });
                }
                p.rect(hd[0] + 2 * d, hd[1] - 1, 1, 2, INK);
            }
        });
    });
    c.live.push((p, m) => {
        // A traveller in red.
        if (time !== 'night')
            onlooker(p, 424, 264, 34, { coat: t(hex('#c8303a')), legs: t(hex('#2c3040')), hair: t(hex('#e0bd6a')), hat: undefined, pack: t(hex('#3a5a7a')) }, m.on && swing(m.t, m.pace) > 0 ? 1 : 0, h.rim);
    });
    // Sheep, off by themselves. Touched, they look up.
    c.touch.push({ id: 'sheep', kind: 'poke', x: -212, y: 238, w: 110, h: 40 });
    c.live.push((p, m) => {
        for (const [k, [x, y, d, wool, z]] of [[-186, 262, 1, '#efe6d6', 0.8], [-124, 268, -1, '#e8dcc6', 0.9], [-154, 276, 1, '#4a3c38', 0.98]].entries()) {
            const s = m.since('sheep');
            const up = s < 4 || Math.sin(m.clock * 0.4 + k * 2.2) > 0.5 ? 0.62 : 0;
            const hop = s < 0.5 ? Math.round(4 * Math.sin((s / 0.5) * Math.PI)) : m.on && mod(m.near + k, 4) === 0 && m.dip > 0.4 ? 1 : 0;
            const face = ramp(t(hex(k === 2 ? '#3a2e2c' : '#c8b49c')));
            const [a, b] = beast(p, x, y - hop, d, z, face, up);
            const fleece = ramp(t(hex(wool)));
            paint(p, blob([[x - 16 * z, y - hop - 14 * z], [x - 15 * z, y - hop - 26 * z], [x, y - hop - 30 * z], [x + 14 * z, y - hop - 27 * z], [x + 17 * z, y - hop - 15 * z], [x + 8 * z, y - hop - 8 * z], [x - 9 * z, y - hop - 8 * z]]), fleece, { sh: 4, hi: 2 });
            for (let i = 0; i < 22; i++)
                p.rect(x + (((i * 7) % 27) - 13) * z, y - hop - (11 + ((i * 5) % 16)) * z, 2, 1, fleece[i % 2 ? 3 : 1]);
            // Curled horns.
            for (const [u, v] of [[-1, -4], [-4, -3], [-5, 0], [-3, 2], [-1, 1]])
                p.rect(a + u * d - (d < 0 ? 1 : 0), b + v, 2, 2, t(hex('#8a7a60')));
        }
    });
    // Puffins on their rock, well above the wet.
    for (const [x, y, w, hh] of [[668, 280, 36, 28], [636, 284, 18, 13], [700, 284, 16, 16]]) {
        shadow(fg, x, y + 1, w, 0.28);
        boulder(fg, x, y, w, hh, tones('#26242a', '#444046', '#6a6464', '#928a82', '#b8b0a0'), h.side, x + 1400);
    }
    c.touch.push({ id: 'puffin', kind: 'poke', x: 646, y: 230, w: 48, h: 30 });
    c.live.push((p, m) => {
        for (const [k, [x, y, d]] of [[656, 256, -1], [671, 253, 1], [685, 257, -1]].entries()) {
            const s = m.since('puffin') - k * 0.15;
            const fly = s > 0 && s < 1.2 ? Math.sin((s / 1.2) * Math.PI) : 0;
            const b = Math.round(y - fly * 16);
            const nod = m.on && mod(m.near + k, 2) === 0 ? Math.round(2 * m.dip) : 0;
            const coat = ramp(t(hex('#2c2a38')));
            for (const e of [-2, 2])
                p.rect(x + e, b - 2, 2, 3, t(hex('#e8743c')));
            paint(p, blob([[x - 5, b - 3], [x - 5, b - 12], [x, b - 15], [x + 5, b - 12], [x + 5, b - 3], [x, b - 1]]), coat, { sh: 1, hi: 1 });
            p.rect(x + (d > 0 ? -1 : -3), b - 11, 5, 8, t(hex('#f4f0ec')));
            p.rect(x + (d > 0 ? 0 : -2), b - 3, 3, 1, t(hex('#f4f0ec')));
            if (fly)
                for (const e of [-1, 1])
                    paint(p, limb([[x + e * 4, b - 11], [x + e * 11, b - 11 + (Math.floor(m.clock * 18) % 2 ? -5 : 4)]], [2, 1.4]), coat, { sh: 0, hi: 1 });
            const hy = b - 18 + nod;
            paint(p, ell(x + d, hy, 4), coat, { sh: 0, hi: 0 });
            p.rect(x + (d > 0 ? 1 : -3), hy - 2, 4, 5, t(hex('#f4f0ec')));
            p.rect(x + d * 2, hy - 1, 1, 2, INK);
            p.rect(x + (d > 0 ? 5 : -7), hy - 1, 4, 4, t(hex('#e8602c')));
            p.rect(x + (d > 0 ? 5 : -4), hy - 1, 1, 4, t(hex('#4a5a78')));
        }
    });
    verge(c, -1, ['#aa8a44', '#7a6030', '#c8a858'], 42, 58);
    const dark2 = tones('#26242a', '#444046', '#6a6464', '#928a82');
    boulder(c.close, c.edge.r + 2, B + 8, 70, 52, dark2, h.side, 91);
    boulder(c.close, c.edge.r - 58, B + 6, 28, 20, dark2, h.side, 92);
}
export function hills(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'dawn' ? { sky: ['#5a7088', '#9a94a0', '#e4b08c', '#ffd49a', '#ffe8bc'], amb: [226, 204, 184] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[144, 286], [356, 288], [8, 292], [482, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const sun = time === 'day' ? [84, 36] : time === 'night' ? [86, 44] : [116, 112];
    sky(c, L, T, R - L, 176 - T, { sun, r: 13, hour: h, clouds: 0 });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.05 : 0.5, to: 128, low: low(time), hole: { x: sun[0], y: sun[1], r: 19 } });
    const hz = mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.45);
    // Ridge after ridge going blue.
    const LAND = tones('#2c4022', '#456030', '#6a8640', '#98ac58', '#c8d080');
    // --- balloons ---
    const LASERS = [vivid(pal.accent, 0.62), [90, 255, 170], [255, 90, 200], [90, 190, 255]];
    const balloons = () => {
        const SETS = [[hex('#1f6fa8'), hex('#2f8fc4'), hex('#1a5a8c'), hex('#f0b42c'), hex('#d8402c'), hex('#f0b42c')], [vivid(pal.accent, 0.56), hex('#f4e8d0'), vivid(pal.primary, 0.5)], [hex('#e8702c'), hex('#f4c43c'), hex('#a83c5c')], [vivid(pal.secondary, 0.5), hex('#f4efe4')]];
        c.touch.push({ id: 'balloon', kind: 'poke', x: 150, y: 30, w: 80, h: 100, far: true });
        const BALLOONS = 0.09;
        const aloft = (m) => {
            const up = m.since('balloon') < 6 ? 12 * Math.sin((m.since('balloon') / 6) * Math.PI) : 0;
            const drift = (x, v) => Math.round(L - 50 + mod(x - L + 50 + m.clock * v, R - L + 100));
            return [
                { k: 3, x: drift(290, 0.5), y: Math.round(98 + 2 * Math.sin(m.clock * 0.3 + 3)), r: 7, far: 0.3 },
                { k: 2, x: drift(60, 0.7), y: Math.round(92 + 2 * Math.sin(m.clock * 0.3 + 2)), r: 10, far: 0.3 },
                { k: 1, x: drift(424, 0.9), y: Math.round(62 + 3 * Math.sin(m.clock * 0.23)), r: 15, far: 0.12 },
                { k: 0, x: drift(186, 1.2), y: Math.round(74 - up + 4 * Math.sin(m.clock * 0.26 + 1)), r: 29, far: 0 },
            ];
        };
        // The sun goes behind them, and they comb its light.
        c.flyers.push((m) => aloft(m).map((q) => ({ ...q, rate: BALLOONS })));
        /** Its burner roars with the bass, when it's its turn. */
        const fire = (m, k) => {
            const own = m.on ? Math.max(Math.max(0, 1 - mod(m.t - k * 2, 8) / 1.6) * 0.5, m.bass * (0.6 + 0.4 * Math.sin(k * 2 + m.clock * 0.8))) : Math.max(0, Math.sin(m.clock * 0.7 + k * 2) - 0.7) * 3;
            return Math.min(1, Math.max(own * (dark ? 1 : 0.75), dark ? 0.32 : 0, m.since('balloon') < 2 ? 1 - m.since('balloon') / 2 : 0));
        };
        c.liveBg.push((p, m) => {
            for (const { k, x, y, r, far } of aloft(m)) {
                // Lasers from its basket, down over the hills: more of them, and wider, as the song builds.
                if (dark && m.on) {
                    const n = k ? 5 : 9;
                    const many = n * (0.35 + 0.65 * m.energy);
                    for (let q = 0; q < n; q++) {
                        const u = ((q % 2 ? 1 : -1) * Math.ceil(q / 2)) / Math.floor(n / 2);
                        laser(p, x, y + r * 1.62, Math.PI + way(m, u, k) * (0.5 + 0.45 * m.energy), 90 + r * 3.4, LASERS[(k + (q % 2)) % 4], Math.min(1, Math.max(0, many - q)) * (0.28 + 0.42 * m.energy + 0.25 * m.pulse) * (1 - far));
                    }
                    glowAt(p, x, y + r * 1.6, 5 + r * 0.3, 4 + r * 0.25, LASERS[k], 0.5 + 0.4 * m.pulse);
                }
            }
        });
        // (The balloons themselves go by behind the town and the trees; their light falls in front.)
        within(c, (p, m) => {
            for (const { k, x, y, r, far } of aloft(m))
                balloon(p, x, y, r, SETS[k], fire(m, k), (q) => mix(t(q), hz, far), h.side, k === 1 || k === 2);
        });
    };
    for (const [i, [y, amp, far]] of [[118, 13, 0.74], [132, 14, 0.56], [146, 13, 0.38], [162, 12, 0.2]].entries()) {
        const top = (x) => y - amp * (noise(x / 74, i, 21) * 1.3 + noise(x / 26, i, 22) * 0.4);
        range(bg, c, { top, to: 214, cols: dye(LAND, h.amb, hz, far), side: h.side, seed: 100 + i, sx: 16, sy: 14, relief: 1.5, haze: hz, mist: 0.75 });
        // Hedges, vines in rows, cypresses along the skyline.
        const q = rng(200 + i);
        for (let k = 0; k < (R - L) / (8 + i * 2); k++) {
            const x = Math.round(L + q() * (R - L));
            const yy = Math.round(top(x) + q() * 13);
            const s = 3 + i * 2.4;
            if (q() < 0.34) {
                const cy = dye(tones('#12241a', '#1e3a26', '#325232'), h.amb, hz, far);
                for (let j = 0; j < s * 2.6; j++)
                    for (let e = -1; e <= 1; e++)
                        if (Math.abs(e) < Math.sin((j / (s * 2.6)) * 2.9 + 0.2) * (1 + i * 0.35))
                            bg.set(x + e, yy - j, tone(cy, 0.5 + e * h.side * 0.3, x + e, j));
            }
            else
                leafy(bg, x, yy + 2, s * 2.2, dye(LAND, h.amb, hz, far + 0.05), h.side, k + i * 90, { full: 0.8, trunk: dye([hex('#5a4a3a')], h.amb, hz, far + 0.05)[0] });
        }
        if (i > 1)
            for (const x0 of [40, 330, 520])
                for (let r = 0; r < 9; r++)
                    for (let d = 0; d < 34; d++) {
                        const x = x0 + r * 5 + d * 0.5;
                        bg.set(x, top(x) + 8 + d * 0.5, dye([hex(r % 2 ? '#7a8a38' : '#5a7030')], h.amb, hz, far)[0]);
                    }
        if (i === 1)
            distance(c, 0.05);
        if (i === 2) {
            balloons();
            distance(c, 0.09);
        }
    }
    // The town on its hill: walls, roofs, one tower.
    const roofs = dye(tones('#7a3a24', '#a85a38', '#cc8054'), h.amb, hz, 0.2);
    const walls = dye(tones('#9a7e60', '#c4a47c', '#e4c8a0', '#f8e4c0'), h.amb, hz, 0.18);
    const knoll = along([[296, 150], [320, 136], [346, 124], [376, 119], [404, 124], [430, 138], [452, 150]]);
    range(bg, c, { top: knoll, to: 176, cols: dye(LAND, h.amb, hz, 0.28), side: h.side, seed: 111, from: 296, till: 452, haze: hz, mist: 0.6 });
    const bright = [];
    const neon = [vivid(pal.accent, 0.62), vivid(hex('#f0a03c'), 0.6), vivid(pal.primary, 0.62), vivid(pal.secondary, 0.66)];
    for (let r = 0; r < 4; r++)
        for (let k = 0; k < 17 - r * 2; k++) {
            const x = Math.round(318 + r * 5 + k * 7.4 + (speck(k, r, 3) - 0.5) * 4);
            const y = Math.round(knoll(x) + 13 - r * 4.6);
            const [w, hh] = [5 + Math.floor(speck(k, r, 4) * 4), 5 + Math.floor(speck(k, r, 5) * 4)];
            for (let j = 0; j < hh; j++)
                for (let i = 0; i < w; i++)
                    bg.set(x + i, y - j, tone(walls, 0.5 + (h.side > 0 === i > w / 2 ? 0.26 : -0.14) + (speck(k, r, 6) - 0.5) * 0.3, x + i, y - j));
            for (let i = -1; i <= w; i++)
                for (let j = 0; j < 2; j++)
                    bg.set(x + i, y - hh - j, roofs[Math.min(2, j + (i > w / 2 === h.side > 0 ? 1 : 0))]);
            bg.rect(x + 2, y - hh + 2, 1, 2, mix(walls[0], INK, 0.4));
            bright.push([x + 2, y - hh + 2, k, r]);
        }
    for (let j = 0; j < 25; j++)
        for (let i = 0; i < 5; i++)
            bg.set(374 + i, 112 - j, tone(walls, 0.5 + (i / 4 - 0.5) * h.side * 0.8 - (j === 20 ? 0.3 : 0), i, j));
    bg.rect(375, 92, 3, 3, mix(walls[0], INK, 0.5));
    paint(bg, poly([[373, 88], [376, 81], [380, 88]]), ramp(roofs[1]), { sh: 0, hi: 1, line: false });
    // Over them goes the shadow of a cloud, that deepens with the bass; there's mist in the hollows, and windows lit in the town.
    const crowns = known(L, R, (x) => 164 - 12 * (noise(x / 74, 3, 21) * 1.3 + noise(x / 26, 3, 22) * 0.4));
    const umber = mix(dye(LAND, h.amb, hz, 0.2)[0], [20, 30, 60], 0.3);
    within(c, (p, m) => passingOver(p, m, { y0: 142, y1: 186, from: c.from, to: c.to, seed: 128, col: umber, v: m.on ? m.bass : 0.14, a: 0.46, at: (x, y) => y > crowns(x) }));
    within(c, (p, m) => {
        const lying = patch((x, y) => noise(x / 50 + m.clock * 0.05, y / 9, 31) * 0.7 + noise(x / 18 - m.clock * 0.08, y / 5, 32) * 0.3, c.from, c.to, 4, 2);
        const white = mix(hz, [255, 255, 255], dark ? 0 : 0.2);
        for (let y = 138; y < 182; y++) {
            const row = lying(y);
            for (let x = c.from; x < c.to; x++)
                if ((row[x - c.from] - 0.5) * (1 - Math.abs(y - 160) / 24) * 2.2 > bayer(x, y))
                    p.set(x, y, white, 0.42);
        }
        // The town plays: each house a light, each column of them a bar.
        if (dark)
            for (const [x, y, k, r] of bright) {
                const v = bar(m, k - r, 17);
                const on = Math.max(0, Math.min(1, v * 5.2 - r));
                const col = mix([255, 206, 120], neon[r], 0.25 + 0.75 * on);
                p.rect(x, y, 2, 2, col, 0.4 + 0.6 * on);
                if (on > 0.1)
                    glowAt(p, x + 1, y, 6, 6, col, 0.75 * on);
            }
        if (dark) {
            // And its tower: a lamp at the top, and two beams that turn with it.
            glowAt(p, 376, 92, 16, 16, neon[3], 0.35 + 0.6 * m.pulse);
            p.rect(375, 92, 3, 3, mix(neon[3], [255, 255, 255], 0.5));
            if (m.on)
                for (const e of [-1, 1])
                    laser(p, 376, 92, e * (0.75 + 0.35 * swing(m.t, 4)), 120, neon[3], 0.2 + 0.5 * m.energy);
        }
    });
    distance(c, 0.15);
    // --- the next field over: olives in rows, a farm among its cypresses ---
    c.rate = 0.35;
    const mid = (x) => 178 - 7 * Math.sin(x * 0.011 + 2.4) - 4 * noise(x / 40, 5, 24);
    const GRASS = tones('#2c4a1c', '#46702a', '#6a9a38', '#96c44c', '#c8ec7c');
    range(bg, c, { top: mid, to: 214, cols: dye(GRASS, h.amb, hz, 0.1), side: h.side, seed: 112, sx: 18, sy: 9, relief: 1.6 });
    const silver = tones('#2e3c30', '#4c5e4a', '#76886c', '#a8b494', '#d8dec4');
    const grey = dye(silver, h.amb, hz, 0.08);
    const [fx, fy] = [-62, Math.round(mid(-62)) + 7];
    for (let k = 0, x = L - 10; x < R + 20; k++, x += 30 + speck(k, 1, 25) * 26) {
        if (Math.abs(x - fx) < 60 || Math.abs(x - 250) < 50)
            continue;
        leafy(bg, Math.round(x), Math.round(mid(x) + 5 + speck(k, 2, 25) * 12), 22 + speck(k, 3, 25) * 14, grey, h.side, k + 520, { trunk: dye([hex('#6a5a4c')], h.amb, hz, 0.08)[0], tall: 0.64 });
    }
    for (const [k, x] of [-50, -39, -28, 30, 40, 50].entries()) {
        const cy = dye(tones('#12241a', '#1e3a26', '#325232', '#4a7044'), h.amb, hz, 0.08);
        const tall = 36 - Math.abs(k - 2.5) * 3 + speck(k, 4, 25) * 6;
        for (let q = 0; q < tall; q++) {
            const w = 3.6 * Math.sin((q / tall) * 2.8 + 0.25) ** 0.7;
            for (let e = -Math.round(w); e <= w; e++)
                bg.set(fx + x + e, mid(fx + x) + 8 - q, tone(cy, 0.5 + (e / 3.6) * h.side * 0.3 + (speck(e, q, k) - 0.5) * 0.6, x + e, q));
        }
    }
    // (A long house and a taller one.)
    for (const [x, w, hh] of [[-20, 30, 13], [8, 17, 21]]) {
        for (let q = 0; q < hh; q++)
            for (let e = 0; e < w; e++)
                bg.set(fx + x + e, fy - q, tone(walls, 0.56 + (rough(e / 3, q / 2, 26 + x, 2) - 0.5) * 0.9 + (e / w - 0.5) * h.side * 0.3 - (q > hh - 2 ? 0.3 : 0), x + e, q));
        for (let q = 0; q < 6; q++)
            for (let e = -2 + q; e < w + 2 - q; e++)
                bg.set(fx + x + e, fy - hh - q, tone(roofs, 0.6 + (e % 3 === 0 ? -0.3 : 0) - q * 0.02, x + e, q));
    }
    const panes = [[-15, -9], [-6, -9], [3, -9], [12, -16], [19, -16], [12, -8]];
    for (const [x, y] of panes)
        bg.rect(fx + x, fy + y, 3, 4, dark ? [255, 206, 120] : mix(walls[0], INK, 0.5));
    bg.rect(fx + 18, fy - 7, 4, 8, mix(roofs[0], INK, 0.3));
    c.liveBg.push((p, m) => {
        // The olives show the silver side of their leaves.
        const v = m.on ? m.highs : 0.12;
        if (v > 0.04)
            for (let k = 0, x = L - 10; x < R + 20; k++, x += 30 + speck(k, 1, 25) * 26) {
                if (Math.abs(x - fx) < 60 || Math.abs(x - 250) < 50 || x < c.from - 16 || x > c.to + 16)
                    continue;
                const [y, s] = [mid(x) + 5 + speck(k, 2, 25) * 12, 22 + speck(k, 3, 25) * 14];
                for (let i = 0; i < 16; i++) {
                    const g = Math.sin(m.clock * (1.2 + speck(i, k, 129)) + i * 2.1);
                    if (g > 0.25)
                        p.rect(x + (speck(i, k, 130) - 0.5) * s * 0.76, y - s * (0.42 + 0.46 * speck(i, k, 131)), 2, 1, dark ? [190, 204, 236] : t([246, 250, 234]), Math.min(1, v * g * 1.3));
                }
            }
        if (dark)
            glowAt(p, fx + 4, fy - 10, 34, 20, [255, 196, 110], 0.4);
        steam(p, fx + 24, fy - 30, m, 0.3);
    });
    // --- our field: long grass, poppies, a white road, olives with a net spread under them ---
    const field = (x) => 192 + 7 * Math.sin(x * 0.012 + 1) + 2 * Math.sin(x * 0.05);
    soil(fg, c, { y0: field, cols: GRASS, horizon: 160, seed: 120, grit: 0.003 });
    const road = (y) => {
        const v = (y - 194) / 106;
        return { x: 306 - 66 * v + 34 * Math.sin(v * 2.6 + 0.4), w: 3 + 46 * v ** 1.3 };
    };
    for (let y = 195; y < B; y++) {
        const { x, w } = road(y);
        for (let i = -Math.round(w); i <= w; i++) {
            const e = i / w;
            const mid = Math.abs(e) < 0.2 + rough(i / 6, y / 4, 121) * 0.2;
            if (Math.abs(e) > 0.9 + (speck(Math.round(x + i), y, 3) - 0.5) * 0.3)
                continue;
            fg.set(x + i, y, mid && y > 210 ? tone(GRASS, 0.4 + (speck(i, y, 5) - 0.5) * 0.7, i, y) : tone(tones('#8a6c54', '#b49474', '#d6b896', '#f0d8b8', '#fff0d8'), 0.55 + (rough((x + i) / 7, y / 3, 122) - 0.5) * 1.3 - (Math.abs(Math.abs(e) - 0.56) < 0.14 ? 0.12 : 0), Math.round(x + i), y));
        }
    }
    const q = rng(c.seed + 23);
    const olive = (x, y, s) => {
        shadow(fg, x, y, s * 0.42, 0.3);
        paint(fg, limb([[x - s * 0.05, y], [x + s * 0.05, y - s * 0.2], [x - s * 0.08, y - s * 0.44]], [s * 0.08, s * 0.06, s * 0.03]), ramp('#6a5a4c'), { sh: 2, hi: 1 });
        paint(fg, limb([[x + s * 0.04, y - s * 0.18], [x + s * 0.2, y - s * 0.44]], [s * 0.045, s * 0.02]), ramp('#6a5a4c'), { sh: 1, hi: 1 });
        leafy(fg, x, y, s, silver, h.side, Math.round(x * 3 + s), { trunk: hex('#6a5a4c'), tall: 0.64 });
    };
    for (const [x, y, s] of [[96, 206, 38], [420, 204, 36], [-190, 212, 46], [560, 208, 40], [-262, 214, 50], [730, 214, 50]])
        olive(x, y, s);
    olive(-78, 254, 104);
    olive(622, 252, 96);
    // The net, a ladder up into the leaves, baskets half full.
    moved(c, -106, () => {
        for (let y = 246; y < 270; y++)
            for (let x = 0; x < 92; x++) {
                const n = rough(x / 12, y / 5, 123);
                if (Math.hypot((x - 40) / 48, (y - 258) / 12) + (n - 0.5) * 0.6 > 1)
                    continue;
                fg.set(x, y, tone(tones('#0e4a42', '#187060', '#2a9a80', '#5cc8a4'), n * 1.3 - 0.1 + ((x + y) % 3 === 0 ? -0.14 : 0), x, y));
                if (speck(x, y, 9) > 0.965)
                    fg.rect(x, y, 2, 1, hex(speck(x, y, 8) > 0.5 ? '#3a2a4a' : '#7a8a34'));
            }
    });
    const rung = ramp('#b98a58');
    for (const e of [0, 11])
        paint(fg, limb([[-56 + e, 262], [-74 + e * 0.7, 192]], [1.4, 1.2]), rung, { sh: 1, hi: 0 });
    for (let k = 1; k < 9; k++)
        fg.rect(-56 - k * 1.9, 262 - k * 7.6, 11 - k * 0.3, 2, rung[k % 2 ? 2 : 3]);
    for (const [x, y] of [[-118, 272], [-98, 276]]) {
        shadow(c.near, x, y, 9, 0.3);
        paint(c.near, poly([[x - 8, y - 9], [x + 8, y - 9], [x + 6, y], [x - 6, y]]), ramp('#b07c44'), { sh: 3, hi: 1 });
        for (let e = -6; e < 7; e += 3)
            c.near.line(x + e, y - 8, x + e * 0.8, y - 1, hex('#7c5430'));
        for (let k = 0; k < 14; k++)
            c.near.rect(x - 7 + ((k * 5) % 14), y - 11 + (k % 3), 2, 2, hex(['#3a2a4a', '#5a4a6a', '#7a8a34'][k % 3]));
    }
    const heads = [];
    growing(c, () => {
        for (let k = 0; k < (R - L) * 0.42; k++) {
            const x = L + q() * (R - L);
            const y = field(x) + 14 + q() ** 0.7 * (B - field(x) - 14);
            const w = road(y);
            if (Math.abs(x - w.x) < w.w + 3)
                continue;
            if (k % 3)
                tuft(fg, x, y, 0.25 + (y - 190) / 170, GRASS, q, 9);
            else
                heads.push([x, y, 1 + (y - 190) / 50]);
        }
    });
    c.live.push((p, m) => {
        if (!dark)
            chaff(p, m, { x0: L, x1: R, y0: 186, y1: 278, n: 160, seed: 132, from: c.from, to: c.to, col: [255, 252, 224] });
        else
            fireflies(p, { ...m, dip: m.on ? m.dip * 0.4 + 0.6 * m.highs : 0 }, { x0: L, x1: R, y0: 196, y1: 262, n: 34, seed: 133, from: c.from, to: c.to });
        for (const [i, [x, y, s]] of heads.entries()) {
            const bend = Math.sin(m.clock * 1.3 + x * 0.03) * s * 0.7 + (m.on ? Math.cos(Math.PI * m.t - x * 0.003) * s * 1.5 * m.mids : 0);
            const up = 3 + s * 3.4;
            p.line(x, y, x + bend, y - up, t(hex('#5a8a34')));
            const col = t(i % 5 === 0 ? [250, 248, 236] : i % 7 === 0 ? hex('#7a6ad8') : hex('#e83a2c'));
            const r = Math.max(1, Math.round(s * 0.7));
            p.rect(x + bend - r, y - up - r, r * 2 + 1, r + 1, mix(col, [255, 255, 255], m.on && mod(i + Math.floor(m.t), 4) === 0 ? 0.35 * m.pulse : 0));
            p.rect(x + bend - r + 1, y - up - r + 1, Math.max(1, r * 2 - 1), r, mix(col, INK, 0.16));
            if (s > 1.6)
                p.set(x + bend, y - up, INK);
        }
    });
    moved(c, 176, () => {
        // A table laid in the grass: wine, bread, a lantern for later.
        c.touch.push({ id: 'supper', kind: 'flip', x: 336, y: 232, w: 74, h: 44 });
        const late = c.is('supper', dark);
        if (late)
            c.lights.push({ x: 372, y: 264, rx: 130, ry: 50, col: [255, 200, 120], a: dark ? 1.1 : 0.2 });
        c.live.push((p, m) => {
            const sh = { ...lit(c), ...(late && dark ? { rim: [255, 200, 120], a: 0.7 } : {}) };
            extra(p, 350, 262, { top: '#e8e2d4', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'long', arms: m.energy > 0.6 ? 'one' : 'glass', shade: { ...sh, side: 1 } }, m.t, 0.4 * m.energy, m.pace);
            extra(p, 398, 262, { top: '#4f6a9a', skin: '#c98f68', hair: '#4a2f22', hairStyle: 'short', arms: 'glass', shade: { ...sh, side: -1 } }, m.t + 1, 0.4 * m.energy, m.pace);
            for (const e of [346, 400])
                p.rect(e, 252, 3, 24, t(hex('#8a6a4c')));
            for (let i = 0; i < 64; i++)
                p.rect(342 + i, 248, 1, 7 + Math.round(1.6 * Math.sin(i * 0.5)), t(i % 8 < 4 ? hex('#f4ecdc') : hex('#d8483c')));
            p.rect(341, 246, 66, 3, t(hex('#fff8ea')));
            paint(p, box(362, 232, 5, 14), ramp(t(hex('#2c5a34'))), { sh: 1, hi: 1 });
            p.rect(363, 228, 3, 4, t(hex('#2c5a34')));
            p.rect(362, 237, 5, 5, t(hex('#f0e6cc')));
            for (const e of [354, 390]) {
                p.rect(e, 239, 4, 4, t(hex('#a82440')));
                p.rect(e + 1, 243, 1, 3, t([230, 236, 240]));
            }
            paint(p, blob([[371, 246], [372, 241], [380, 240], [384, 246]]), ramp(t(hex('#c88a48'))), { sh: 1, hi: 1 });
            p.rect(393, 233, 7, 12, t(hex('#3a3440')));
            p.rect(394, 235, 5, 8, late ? [255, 226, 150] : t(hex('#9ab0b8')));
            if (late)
                glowAt(p, 396, 238, 40, 32, [255, 206, 130], 0.5 + 0.2 * m.pulse);
        });
    });
    // The donkey that carries the baskets.
    c.touch.push({ id: 'donkey', kind: 'poke', x: -212, y: 222, w: 60, h: 48 });
    c.live.push((p, m) => {
        const s = m.since('donkey');
        const up = s < 3 || m.energy > 0.6 || Math.sin(m.clock * 0.35) > 0 ? 0.86 : 0;
        const bray = s < 1.6 ? Math.round(2 * Math.abs(Math.sin(s * 9))) : m.on ? Math.round(1.6 * m.pulse) : 0;
        const grey = ramp(t(hex('#8a8088')));
        const [a, b] = beast(p, -186, 268, 1, 1, grey, up);
        for (const e of [-3, 2])
            paint(p, limb([[a + e, b - 2], [a + e - 2 - bray, b - 13]], [1.8, 1.2]), grey, { sh: 1, hi: 1 });
        paint(p, ell(Math.round(a + 7), Math.round(b + 3 + bray * 0.5), 3, 2), ramp(t(hex('#e4dcd8'))), { sh: 1, hi: 0 });
        // (A dark stripe down its back, a blanket, a tail with a tuft.)
        p.line(-200, 244, -174, 243, t(hex('#4a4048')));
        paint(p, blob([[-196, 243], [-182, 243], [-181, 256], [-197, 256]]), ramp(t(pal.accent)), { sh: 2, hi: 1 });
        p.rect(-197, 252, 16, 2, t(hex('#f4e8d0')));
        const w = Math.sin(m.clock * 2) * 3;
        paint(p, limb([[-201, 246], [-206 + w, 256]], [1.4, 1]), grey, { sh: 1, hi: 0 });
        p.rect(-207 + w, 256, 3, 5, t(hex('#3a3038')));
    });
    // Sunflowers along the end of the field, nodding with the song.
    const suns = Array.from({ length: 11 }, (_, k) => [664 + (k % 4) * 21 - (k > 7 ? -8 : k > 3 ? 11 : 0) + speck(k, 1, 27) * 6, 238 + Math.floor(k / 4) * 20 + speck(k, 2, 27) * 5, k]);
    c.live.push((p, m) => {
        for (const [x, y, k] of suns) {
            const bend = Math.sin(m.clock * 1.1 + k) * 1.4 + (m.on ? swing(m.t) * 3 * m.mids : 0);
            const [a, b] = [Math.round(x + bend), Math.round(y - 32 - speck(k, 3, 27) * 14)];
            const stem = ramp(t(hex('#4a7a2c')));
            paint(p, limb([[x, y], [x + bend * 0.3, y - 20], [a, b]], [1.4, 1.2, 1]), stem, { sh: 1, hi: 0, line: false });
            for (const e of [-1, 1])
                paint(p, blob([[x, y - 14 - e * 4], [x + e * 7, y - 21 - e * 4], [x + e * 11, y - 15 - e * 4], [x + e * 5, y - 12 - e * 4]]), stem, { sh: 1, hi: 1, line: false });
            const gold = ramp(t(hex(k % 3 ? '#f4b824' : '#f8cc3c')));
            for (let q = 0; q < 10; q++)
                p.rect(a + Math.cos(q * 0.628) * 6 - 1, b + Math.sin(q * 0.628) * 6 - 1, 3, 3, gold[q % 2 ? 2 : 3]);
            paint(p, ell(a, b, 5), gold, { sh: 1, hi: 0, line: false });
            paint(p, ell(a, b, 3), ramp(t(hex('#5a3420'))), { sh: 1, hi: 1, line: false });
        }
    });
    // Long grass close to; an olive branch hanging in.
    verge(c, -1, ['#5a7a2c', '#7a9a3c', '#9aa84c'], 46, 64);
    paint(c.close, limb([[c.edge.r + 6, T + 8], [c.edge.r - 40, T + 26], [c.edge.r - 86, T + 34]], [3.4, 2.2, 1]), ramp('#6a5a4c'), { sh: 1, hi: 1 });
    for (let k = 0; k < 30; k++) {
        const u = speck(k, 1, 28);
        const [x, y] = [c.edge.r - 92 + u * 96, T + 35 - u * 26];
        const a = (speck(k, 2, 28) - 0.5) * 3 + (k % 2 ? 1.6 : -1.6);
        paint(c.close, limb([[x, y], [x - 5, y + Math.sin(a) * 7], [x - 10, y + Math.sin(a) * 12]], [1.4, 2.2, 0.6]), ramp(k % 3 ? '#8a9c74' : '#c0ccac'), { sh: 1, hi: 1, line: false });
        if (k % 6 === 0)
            paint(c.close, ell(Math.round(x), Math.round(y + 7), 3, 4), ramp('#5a4a6a'), { sh: 1, hi: 1 });
    }
}
export function ruins(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'day' ? { sky: ['#3f86cc', '#74aee0', '#b0d2ea', '#e4eef0'] } : {});
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[144, 286], [354, 288], [-24, 292], [486, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const sun = time === 'day' ? [70, 34] : time === 'night' ? [84, 42] : [92, 92];
    sky(c, L, T, R - L, 190 - T, { sun, r: 12, hour: h, clouds: 0, arc: { hz: 100, top: 66 } });
    if (time === 'night')
        milkyWay(c, 150, 420, 150, 36);
    const starry = time === 'night';
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0 : 0.2, to: 120, low: low(time), hole: { x: sun[0], y: sun[1], r: 17 } });
    const hz = mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.5);
    const ANDES = tones('#142a26', '#24443a', '#3c644a', '#5f8a56', '#92b46c');
    const GRANITE = tones('#2e3034', '#4e5052', '#74746e', '#9c988a', '#c4beaa');
    // On a clear night the stars keep time: a few at once, then others. (They're the sky's: behind all the mountains.)
    if (starry)
        within(c, (p, m) => starlight(p, m, { x0: L, x1: R, top: T, below: () => 112, n: 110, seed: 161, from: c.from, to: c.to }));
    distance(c, 0.02);
    range(bg, c, { top: (x) => 104 - 34 * noise(x / 66, 1, 31) - 12 * noise(x / 22, 2, 31), to: 250, cols: dye(tones('#3a5478', '#547094', '#7c96b0', '#a8bccc'), h.amb, hz, 0.52), side: h.side, seed: 131, haze: hz, mist: 0.9, snow: (x) => 88 - 12 * noise(x / 40, 3, 31), snowCols: dye(tones('#a0b4d0', '#ccd8e8', '#eef3f8', '#ffffff'), h.amb, hz, 0.4) });
    distance(c, 0.03);
    range(bg, c, { top: along([[-400, 70], [-60, 80], [20, 92], [70, 110], [120, 132], [170, 156], [216, 184], [280, 262]]), to: 262, cols: dye(ANDES, h.amb, hz, 0.24), side: h.side, seed: 132, sx: 15, sy: 34, haze: hz, mist: 0.6, till: 280 });
    range(bg, c, { top: along([[250, 262], [300, 210], [330, 180], [380, 150], [420, 124], [470, 104], [560, 84], [900, 70]]), to: 262, cols: dye(ANDES, h.amb, hz, 0.3), side: h.side, seed: 133, sx: 15, sy: 34, haze: hz, mist: 0.6, from: 250 });
    distance(c, 0.07);
    // The peak that stands over the city, sheer, green where anything can hold.
    const peak = along([[130, 262], [176, 214], [198, 190], [214, 172], [226, 150], [236, 124], [244, 98], [252, 74], [258, 58], [266, 48], [276, 46], [284, 54], [292, 72], [302, 90], [312, 114], [324, 134], [340, 154], [362, 172], [386, 188], [416, 214], [470, 262]]);
    for (let x = 130; x < 470; x++) {
        const top = Math.round(peak(x) + (rough(x / 5, 1, 134, 3) - 0.5) * 6);
        for (let y = top; y < 262; y++) {
            const rel = (rough((x + 1.6) / 9, y / 38, 135) - rough((x - 1.6) / 9, y / 38, 135)) * h.side;
            const green = rough(x / 11, y / 13, 136) > 0.5 - (y - 60) * 0.0016 + rel * 0.3;
            bg.set(x, y, tone(dye(green ? ANDES : GRANITE, h.amb, hz, 0.1 + Math.min(0.3, Math.max(0, y - 150) * 0.004)), 0.5 + rel * 3 + (rough(x / 4, y / 4, 137, 2) - 0.5) * 0.5 + (y < top + 2 ? 0.16 : 0), x, y));
        }
    }
    // Cloud pours over the saddle and burns away again: the more bass there is, the more of it. (The city's in front of it.)
    const mist = mix(hex(DECK[time][2]), [255, 255, 255], dark ? 0 : 0.4);
    const vapour = [mix(mist, hz, 0.6), mix(mist, hz, 0.3), mist];
    within(c, (p, m) => {
        const more = m.on ? 0.47 - 0.11 * m.bass : 0.45;
        const drift = patch((x, y) => noise(x / 46 - m.clock * 0.1, y / 14 + m.clock * 0.02, 33) * 0.62 + noise(x / 17 - m.clock * 0.17, y / 7, 34) * 0.38, c.from, c.to, 4, 2);
        for (let y = 84; y < 206; y++) {
            const band = Math.exp(-(((y - 172) / 26) ** 2)) + 0.62 * Math.exp(-(((y - 112 - 8 * Math.sin(m.clock * 0.05)) / 13) ** 2));
            const row = drift(y);
            for (let x = c.from; x < c.to; x++) {
                const n = row[x - c.from];
                const a = (n - more) * band * 3.2;
                if (a > bayer(x, y))
                    p.set(x, y, tone(vapour, n * 1.3 - 0.1, x, y), 0.85);
                else if (a > bayer(x, y) - 0.4)
                    p.set(x, y, mist, 0.3);
            }
        }
        // A condor, round and round on nothing.
        const a = m.clock * 0.22;
        const [x, y] = [150 + Math.cos(a) * 80, 66 + Math.sin(a) * 18];
        const s = 5 + 2.4 * Math.sin(a);
        const f = Math.sin(m.clock * 0.9) > 0.86 ? Math.sin(m.clock * 9) * 3 : 0;
        p.line(x - s * 1.6, y - 2 + f, x, y, t(hex('#2a2430')));
        p.line(x, y, x + s * 1.6, y - 2 + f, t(hex('#2a2430')));
        p.line(x - s * 1.4, y - 1 + f, x + s * 1.4, y - 1 + f, t(hex('#e8e4e0')), 0.5);
    });
    c.touch.push({ id: 'condor', kind: 'poke', x: 70, y: 44, w: 160, h: 44, far: true });
    distance(c, 0.13);
    // --- the city: terraces, gables without roofs, stairs; a little further off than we are ---
    c.rate = 0.35;
    const crest = along([[-400, 210], [-40, 204], [30, 196], [90, 188], [150, 184], [220, 186], [290, 192], [340, 199], [400, 207], [470, 218], [560, 224], [900, 232]]);
    const TURF = tones('#2c5220', '#46782c', '#6aa038', '#98c84a', '#ccea78');
    const WALL = tones('#5a5048', '#80746a', '#a89a8a', '#ccbea8', '#ece0c8');
    const [turf, wall] = [dye(TURF, h.amb, hz, 0.05), dye(WALL, h.amb, hz, 0.05)];
    for (let x = L; x < R; x++) {
        const top = crest(x);
        for (let y = Math.round(top); y < 272; y++) {
            const d = y - top;
            // Step below step: a strip of grass, then the wall that holds it.
            const f = mod(d + 2 * noise(x / 40, 1, 36), 9.5);
            const held = f > 5;
            const course = Math.floor(f);
            const joint = mod(x + course * 3 + Math.floor(speck(Math.floor(d / 9.5), course, 3) * 5), 5) === 0;
            bg.set(x, y, held ? tone(wall, 0.5 + (speck(Math.floor((x + course * 3) / 5), Math.floor(d), 4) - 0.5) * 0.6 - (joint ? 0.3 : 0) - (f > 8.6 ? 0.26 : 0) + (f < 6 ? 0.2 : 0), x, y) : tone(turf, 0.6 + (rough(x / 5, y / 3, 138, 2) - 0.5) * 1.1, x, y));
        }
    }
    const slot = dye([hex('#2c2830')], h.amb)[0];
    const house = (x, y, w, hh, d) => {
        // A gable end and the long wall running back from it; no roof these five hundred years.
        const deep = Math.round(w * 1.3);
        for (let i = 0; i < deep; i++)
            for (let j = 0; j < hh * 0.62; j++)
                bg.set(x + d * (w / 2 + i), y - j - i * 0.12, tone(wall, 0.3 + (speck(Math.floor((i + (Math.floor(j / 3) % 2) * 2) / 4), Math.floor(j / 3), x) - 0.5) * 0.5 - (j % 3 === 0 ? 0.12 : 0) + (j > hh * 0.62 - 2 ? 0.24 : 0), i, j));
        for (let i = -Math.round(w / 2); i <= w / 2; i++) {
            const up = hh * 0.62 + (1 - Math.abs(i) / (w / 2)) * hh * 0.42;
            for (let j = 0; j < up; j++) {
                const row = Math.floor(j / 3);
                bg.set(x + i, y - j, tone(wall, 0.62 + (speck(Math.floor((i + 40 + (row % 2) * 2) / 4), row, x + 1) - 0.5) * 0.5 - (j % 3 === 0 || mod(i + (row % 2) * 2, 4) === 0 ? 0.2 : 0) + (j > up - 1.5 ? 0.24 : 0), x + i, y - j));
            }
        }
        // Windows wider at the sill than the head.
        for (const e of w > 15 ? [-w * 0.24, w * 0.24] : [0])
            for (let j = 0; j < 5; j++)
                bg.rect(x + e - 1 - (j < 3 ? 0.6 : 0), y - hh * 0.36 - j, 3 + (j < 2 ? 1 : 0), 1, slot);
    };
    // The green between the two halves of the city, winding up toward the peak.
    const lawn = dye(tones('#3a6a24', '#5a9430', '#84c040', '#b4e058', '#dcf48c'), h.amb, hz, 0.02);
    const mid = (y) => 250 + (y - 186) * 0.62 + 9 * Math.sin((y - 186) * 0.07);
    for (let y = 187; y < 262; y++) {
        const half = 5 + (y - 186) * 0.3;
        for (let x = Math.round(mid(y) - half); x < mid(y) + half; x++) {
            const step = mod(y + 1.5 * noise(x / 18, 1, 151), 15) < 2.4;
            bg.set(x, y, step ? tone(wall, 0.5 + (speck(Math.floor(x / 4), y, 152) - 0.5) * 0.5, x, y) : tone(lawn, 0.62 + (rough(x / 9, y / 3, 153, 2) - 0.5) * 0.6, x, y));
        }
    }
    // Beyond the last terrace on the right, forest straight down into the valley.
    const brink = (y) => 356 + (y - 196) * 2.2 + 8 * noise(y / 9, 1, 154);
    const jungle = dye(tones('#16301c', '#264a26', '#406a30', '#6a9040'), h.amb, hz, 0.1);
    for (let y = 196; y < 272; y++)
        for (let x = Math.round(brink(y)); x < R; x++)
            if (y > crest(x))
                bg.set(x, y, tone(jungle, 0.42 + (rough(x / 6, y / 5, 155) - 0.5) * 1.3 - (x - brink(y)) * 0.0012, x, y));
    // Rows of houses running up the ridge side by side, every one of them pointing at the peak; smaller as they go.
    const rows = [];
    for (let n = 0; n < 6; n++)
        for (let k = 0; k < 6; k++) {
            const u = k / 5;
            const [x0, y0] = [-146 + n * 66, 254 - n * 1.6];
            const x = x0 + (214 + n * 4 - x0) * u ** 0.86;
            const y = y0 + (190 + (n % 3) - y0) * u ** 0.72;
            if (x > mid(y) - 12 - (y - 186) * 0.34)
                continue;
            const s = 25 - 16 * u ** 0.8;
            rows.push([x, y, s, s * 1.05, 1]);
        }
    // Across the green, the storehouses, in tiers.
    for (let n = 0; n < 4; n++)
        for (let k = 0; k < 4; k++) {
            const y = 203 + n * 13 + k * 1.5;
            const x = mid(y) + 20 + n * 6 + k * (17 + n * 2);
            if (x < brink(y) - 14 && speck(n, k, 159) > 0.12)
                rows.push([x, y, 11 + n * 2.4, 11 + n * 2, -1]);
        }
    // A lane of grass between each row and the next, so they're seen for rows.
    for (let n = 0; n < 6; n++)
        for (let j = 0; j < 260; j++) {
            const u = j / 259;
            const [x0, y0] = [-112 + n * 66, 256 - n * 1.6];
            const x = x0 + (220 + n * 4 - x0) * u ** 0.86;
            const y = y0 + (190 + (n % 3) - y0) * u ** 0.72;
            if (x < mid(y) - 8 && y < 258)
                for (let i = -(4 - 3.4 * u); i < 4 - 3.4 * u; i++)
                    bg.set(x + i * 1.6, y, tone(lawn, 0.4 + (rough(x / 5, y / 3, 163, 2) - 0.5) * 0.7, Math.round(x + i), Math.round(y)));
        }
    rows.sort((p, q) => p[1] - q[1]).forEach(([x, y, w, hh, d]) => house(Math.round(x), Math.round(y), Math.round(w), Math.round(hh), d));
    // The hill of the stone that ties up the sun, at the top of the green; one tree, which everybody photographs.
    for (let j = 0; j < 16; j++)
        for (let i = -Math.round(17 - j * 0.9); i <= 17 - j * 0.9; i++)
            bg.set(226 + i, 190 - j, mod(j, 5) < 2 ? tone(wall, 0.6 + i * h.side * 0.02 + (speck(i + 30, j, 160) - 0.5) * 0.4, i, j) : tone(turf, 0.6 + i * h.side * 0.02, 226 + i, j));
    bg.rect(224, 171, 5, 3, wall[4]);
    bg.rect(226, 167, 2, 4, wall[4]);
    bg.line(150, 192, 151, 176, dye([hex('#5a4636')], h.amb)[0]);
    for (const [x, y, s] of [[146, 180, 12], [155, 178, 12], [150, 174, 13]])
        leafy(bg, x, y, s, dye(tones('#2c5224', '#447a30', '#6a9e40', '#a0cc60'), h.amb, hz, 0.06), h.side, x + 1300, { full: 0.6 });
    // The round tower of the sun, built on living rock: its one window looks where the sun comes up.
    const [sx, sy] = [612, 254];
    boulder(bg, sx - 2, sy + 4, 36, 17, dye(GRANITE, h.amb, hz, 0.05), h.side, 1190);
    for (let i = -23; i <= 23; i++) {
        const e = i / 23;
        const up = 34 - 5 * e * e - (i > 8 ? (i - 8) * 0.9 : 0);
        for (let q = 0; q < up; q++) {
            const row = Math.floor(q / 4);
            const joint = q % 4 === 0 || mod(Math.round(Math.asin(e) * 15) + (row % 2) * 2, 5) === 0;
            bg.set(sx + i, sy - 9 - q + Math.round(3 * (1 - e * e)), tone(wall, 0.62 + e * h.side * 0.36 - (joint ? 0.2 : 0) + (speck(Math.floor((i + 40) / 5), row, 141) - 0.5) * 0.3 + (q > up - 2 ? 0.24 : 0), sx + i, q));
        }
    }
    for (let q = 0; q < 9; q++)
        bg.rect(sx - 8 - (q > 4 ? 0 : 1), sy - 19 - q, 7 + (q > 4 ? 0 : 2), 1, slot);
    // Spring water, let down from basin to basin.
    const spouts = Array.from({ length: 5 }, (_, k) => [-14 + k * 5, 215 + k * 9.5]).filter(([x, y]) => y > crest(x));
    c.liveBg.push((p, m) => {
        const wet = dye([[236, 248, 255]], h.amb)[0];
        for (const [k, [x, y]] of spouts.entries()) {
            p.rect(x + 172, y + 4, 8, 2, mix(wet, hex('#3f7a94'), 0.5));
            for (let q = 0; q < 8; q++)
                p.rect(x + 175 + (q > 5 && speck(q, Math.floor(m.clock * 9) + k) > 0.5 ? 1 : 0), y - 4 + q, 2, 1, wet, mod(q - m.clock * 14 - k * 3, 8) < 5 ? 0.95 : 0.55);
            // It rings: the highs.
            if (m.on)
                glowAt(p, x + 176, y + 4, 10, 7, wet, 0.55 * m.highs * (0.6 + 0.4 * Math.sin(m.clock * 2.3 + k * 1.9)));
        }
        // The first sun, or the last lamp, in the tower's window.
        if (time !== 'day')
            glowAt(p, sx - 5, sy - 22, 14, 14, [255, 206, 120], 0.6 + 0.2 * m.pulse);
        if (dark)
            for (const [i, [x, y]] of [[22, 207], [66, 203], [-46, 213], [-112, 241], [18, 235], [374, 217], [414, 242], [140, 194]].entries()) {
                p.rect(x - 1, y - 2, 3, 4, [255, 206, 120]);
                glowAt(p, x, y, 13, 11, [255, 180, 90], m.on ? 0.25 + 0.6 * bar(m, 2 + i % 4, 8) : 0.45);
            }
        // Early walkers down among the houses.
        if (time !== 'night')
            for (let k = 0; k < 9; k++) {
                const x = -140 + mod(k * 71 + m.clock * (k % 2 ? 1.6 : -1.3), 640);
                if (x > 172 && x < 290)
                    continue;
                folk(p, Math.round(x), 230 + (k % 3) * 8, 10 + (k % 3), k + 2, 1 + (Math.floor(m.clock * 3 + k) % 2), t);
            }
    });
    // --- our terrace ---
    const edge = (x) => 256 + 3 * Math.sin(x * 0.02);
    soil(fg, c, { y0: edge, cols: TURF, horizon: 190, seed: 139, grit: 0.006 });
    for (let x = L; x < R; x += 9)
        boulder(fg, x + 4, edge(x) + 4, 5.4, 7, WALL, h.side, Math.round(x) + 1200);
    laid(c, 183, edge);
    const q = rng(c.seed + 29);
    growing(c, () => {
        for (let k = 0; k < (R - L) / 7; k++) {
            const x = L + q() * (R - L);
            const y = 270 + q() * (B - 270);
            if (Math.abs(x - 240) < 40)
                continue;
            tuft(fg, x, y, 0.3 + q() * 0.3, TURF, q, 9);
            if (k % 4 === 0)
                fg.rect(x + 3, y - 5, 2, 2, [hex('#f0c63c'), hex('#e85a8a'), hex('#c89cf0')][(k >> 2) % 3]);
        }
    });
    c.live.push((p, m) => {
        blades(p, m, { on: c, x0: L, x1: R, foot: () => 266, deep: 36, n: 170, tall: 14, cols: TURF.slice(1).map(t), seed: 162, from: c.from, to: c.to });
        // Flowers in it, and butterflies over them, up with the highs.
        if (!dark) {
            chaff(p, m, { x0: L, x1: R, y0: 216, y1: 278, n: 60, seed: 163, from: c.from, to: c.to, col: [255, 250, 224] });
            const v = m.on ? m.highs : 0.3;
            for (let k = 0; k < 9; k++) {
                const x = L + mod(speck(k, 1, 164) * (R - L) + m.clock * (4 + k % 3) + Math.sin(m.clock * 1.3 + k) * 14, R - L);
                const y = 268 - (6 + 26 * v) * (0.6 + 0.4 * Math.sin(m.clock * 1.9 + k * 2));
                const open = Math.floor(m.clock * 7 + k) % 2 ? 2 : 1;
                const col = t([hex('#f4d048'), hex('#6ab0f0'), hex('#f49050')][k % 3]);
                for (const e of [-1, 1])
                    p.rect(x + (e < 0 ? -open : 1), y - 1, open, 2, col);
                p.rect(x, y - 1, 1, 3, INK);
            }
        }
        else
            fireflies(p, { ...m, dip: m.on ? m.dip * 0.4 + 0.6 * m.highs : 0 }, { x0: L, x1: R, y0: 208, y1: 268, n: 30, seed: 165, from: c.from, to: c.to });
    });
    // Llamas have the run of the place.
    moved(c, 158, () => {
        c.touch.push({ id: 'llama', kind: 'poke', x: 356, y: 208, w: 88, h: 74 });
        c.live.push((p, m) => {
            for (const [i, [x0, y0, d, wool, z]] of [[420, 252, -1, '#b0784c', 0.8], [382, 278, -1, '#f2e8da', 1.12]].entries()) {
                const s = m.since('llama');
                const hop = s < 0.5 && i === 1 ? Math.round(8 * Math.sin((s / 0.5) * Math.PI)) : 0;
                const [x, y] = [x0, y0 - hop];
                const w = ramp(t(hex(wool)));
                const at = (a, b) => [x + a * d * z, y + b * z];
                shadow(p, x0, y0, Math.round(17 * z), 0.3);
                for (const u of [-10, -6, 7, 11]) {
                    paint(p, limb([at(u, -16), at(u, -1)], [2.5 * z, 1.5 * z]), w, { sh: 1, hi: 0 });
                    p.rect(x + u * d * z - 1, y - 2, 3, 2, INK);
                }
                paint(p, blob([at(-15, -14), at(-15, -25), at(-6, -29), at(8, -28), at(15, -22), at(13, -12), at(0, -11)]), w, { sh: 4, hi: 2 });
                for (let k = 0; k < 24; k++)
                    p.set(x + (-12 + ((k * 7) % 24)) * d * z, y - (14 + ((k * 5) % 13)) * z, k % 2 ? w[4] : w[1]);
                paint(p, blob([at(-8, -29), at(7, -29), at(8, -18), at(-9, -18)]), ramp(t(i ? pal.accent : pal.primary)), { sh: 1, hi: 1 });
                for (let k = -7; k < 7; k += 2)
                    p.rect(x + k * d * z, y - (k % 4 ? 25 : 22) * z, 2, 2, t(k % 4 ? hex('#f0c63c') : pal.secondary));
                // Chewing in time.
                const nod = m.on ? Math.round(1.8 * m.pulse) : 0;
                paint(p, limb([at(12, -22), at(17, -36), at(17, -48 + nod)], [5.4 * z, 4.2 * z, 4 * z]), w, { sh: 2, hi: 1 });
                paint(p, blob([at(13, -52 + nod), at(17, -56 + nod), at(23, -51 + nod), at(27, -48 + nod), at(26, -45 + nod), at(16, -45 + nod)]), w, { sh: 1, hi: 1 });
                for (const e of [13, 18])
                    paint(p, poly([at(e, -54 + nod), at(e + 1, -62 + nod), at(e + 3.5, -55 + nod)]), w, { sh: 0, hi: 1 });
                p.rect(x + 19 * d * z, y - (51 - nod) * z, 1, 2, INK);
                const chew = m.on ? (mod(m.t * 2, 1) < 0.5 ? 1 : 0) : Math.floor(m.clock * 2) % 2;
                p.rect(x + (d > 0 ? 24 : -26) * z, y - (45 - nod) * z + chew, 3, 1, INK);
                for (let k = 0; k < 4; k++)
                    p.rect(x + (14 + k * 2) * d * z, y - (31 - (k % 2)) * z, 2, 2, t([hex('#e8503c'), hex('#f0c63c'), hex('#3f8ac8'), hex('#5fb05a')][k]));
            }
        });
    });
    // This year's young one, never far from them.
    c.live.push((p, m) => {
        const s = m.since('llama');
        const frisk = s < 1.4 ? Math.abs(Math.sin(s * 6.7)) * 6 : m.on && m.energy > 0.5 ? 3 * m.pulse : 0;
        const y = 284 - Math.round(frisk);
        const wool = ramp(t(hex('#d8b48c')));
        const at = (a, b) => [614 + a, y + b];
        shadow(p, 614, 284, 9, 0.3);
        for (const u of [-6, -3, 4, 7])
            p.rect(614 + u, y - 11, 2, 11, wool[1]);
        paint(p, blob([at(-9, -10), at(-9, -17), at(0, -19), at(8, -17), at(9, -10), at(0, -8)]), wool, { sh: 2, hi: 1 });
        paint(p, limb([at(-6, -15), at(-9, -25), at(-9, -31)], [3, 2.2, 2.4]), wool, { sh: 1, hi: 1 });
        paint(p, blob([at(-7, -34), at(-11, -35), at(-16, -31), at(-14, -28), at(-7, -28)]), wool, { sh: 1, hi: 1 });
        for (const e of [-11, -8])
            p.rect(614 + e, y - 38, 1, 4, wool[2]);
        p.rect(614 - 12, y - 32, 1, 2, INK);
    });
    // A weaver with her loom tied to a post, her cloths laid out for sale.
    const post = ramp('#7a5a40');
    shadow(fg, -150, 284, 40, 0.24);
    paint(fg, limb([[-196, 280], [-196, 236]], [2.4, 2]), post, { sh: 1, hi: 1 });
    const weave = [pal.accent, hex('#f0c63c'), pal.primary, hex('#e8503c'), hex('#f2e8da'), pal.secondary];
    for (let i = 0; i < 40; i++) {
        const y0 = 246 + i * 0.42;
        for (let q = 0; q < 6; q++)
            fg.set(-193 + i, y0 + q, i < 14 ? (q % 2 ? hex('#f2e8da') : hex('#b8a890')) : weave[(Math.floor(i / 3) + (Math.abs((i % 6) - 3) > q % 4 ? 1 : 0)) % 6]);
    }
    for (const x of [-194, -154])
        paint(fg, limb([[x, 244 + (x + 194) * 0.42], [x, 254 + (x + 194) * 0.42]], [1.4, 1.4]), post, { sh: 0, hi: 1 });
    for (const [x, y, k] of [[-108, 274, 0], [-84, 282, 3], [-116, 288, 1]]) {
        for (let j = 0; j < 9; j++)
            for (let i = -13; i <= 13; i++)
                fg.set(x + i - j * 0.6, y + j, mix(weave[(Math.floor(j / 2) + k + (Math.abs((mod(i, 8)) - 4) < (j % 4) ? 1 : 0)) % 6], INK, i > 11 || j > 7 ? 0.35 : 0));
        for (let i = -12; i <= 12; i += 3)
            fg.rect(x + i - 5, y + 9, 1, 2, hex('#f2e8da'));
    }
    c.live.push((p, m) => {
        extra(p, -140, 284, { top: '#c83048', bottom: '#2c2440', skin: '#a86a48', hair: '#1c1824', hairStyle: 'long', arms: 'fold', shade: lit(c) }, m.t, 0.4 * m.energy, m.pace);
        // Her hat; the shuttle, going across on the beat.
        p.rect(-151, 243, 23, 2, t(hex('#e8d4a0')));
        paint(p, blob([[-146, 243], [-145, 237], [-139, 235], [-134, 237], [-133, 243]]), ramp(t(hex('#e8d4a0'))), { sh: 2, hi: 1 });
        p.rect(-146, 241, 14, 2, t(pal.accent));
        const u = m.on ? Math.abs(mod(m.t, 2) - 1) : 0.5 + 0.5 * Math.sin(m.clock);
        p.rect(-163, 259 + u * 5, 5, 2, t(hex('#8a5a3c')));
    });
    moved(c, -84, () => {
        // A brazier on the terrace.
        const burn = c.is('brazier', time !== 'day');
        c.touch.push({ id: 'brazier', kind: 'flip', x: 130, y: 242, w: 34, h: 40 });
        for (const s of [box(140, 268, 14, 12), box(136, 262, 22, 6)])
            paint(fg, s, WALL, { sh: 2, hi: 1 });
        if (burn) {
            c.lights.push({ x: 147, y: 266, rx: 150, ry: 60, col: [255, 160, 80], a: dark ? 1.2 : 0.4 });
            c.live.push((p, m) => campfire(p, 147, 264, m, 0.8));
        }
    });
    // Ferns on one side; on the other an orchid, holding on in the wall.
    for (const [x, len, lean, col] of [[2, 62, 0.95, '#4a7a34'], [-12, 76, 0.6, '#6a9a3c'], [22, 46, 1.1, '#3c6a30'], [-4, 48, 1.3, '#7aa848']])
        frond(c.close, c.edge.l + x, B + 6, len, lean, col);
    for (let k = 0; k < 7; k++)
        boulder(c.close, c.edge.r - 60 + (k % 4) * 21 + (k > 3 ? 14 : 0), B + 4 - (k > 3 ? 14 : 0), 13, 15, WALL, h.side, 1250 + k);
    for (const [x, y, bend] of [[-34, 26, -20], [-20, 30, -6], [-46, 24, -26]]) {
        paint(c.close, limb([[c.edge.r + x, B - y], [c.edge.r + x + bend * 0.4, B - y - 22], [c.edge.r + x + bend, B - y - 32]], [1.2, 1, 0.8]), ramp('#5a8a3c'), { sh: 0, hi: 1, line: false });
        for (let e = 0; e < 5; e++)
            paint(c.close, ell(Math.round(c.edge.r + x + bend + Math.cos(e * 1.257) * 4), Math.round(B - y - 33 + Math.sin(e * 1.257) * 4), 2), ramp('#e860a0'), { sh: 1, hi: 1, line: false });
        c.close.rect(c.edge.r + x + bend - 1, B - y - 34, 2, 2, hex('#ffd860'));
    }
}
export function icecave(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const LOOKS = {
        dawn: { out: ['#e8a8b4', '#ffd4b8', '#fff0d8'], amb: [176, 190, 220], fig: [220, 220, 236], rim: [255, 206, 190], ice: ['#0c2c50', '#1c5484', '#3c8cb4', '#7cc4d8', '#c4ecf0', '#ffffff'] },
        day: { out: ['#8cc8ec', '#c8e8f8', '#ffffff'], amb: [186, 224, 240], fig: [226, 242, 250], rim: [220, 250, 255], ice: ['#083058', '#106090', '#1c98c0', '#58ccdc', '#a8f0f0', '#ffffff'] },
        dusk: { out: ['#6a3a8a', '#e0688c', '#ffb878'], amb: [140, 138, 200], fig: [212, 200, 232], rim: [255, 170, 130], ice: ['#120c3c', '#282468', '#4a4c9c', '#7c84c8', '#bcb8e8', '#ffe8e4'] },
        night: { out: ['#070c24', '#0c2a3c', '#1c6a5c'], amb: [80, 100, 160], fig: [184, 196, 236], rim: [110, 240, 230], ice: ['#040c24', '#0a1e48', '#143c74', '#2468a0', '#58a8cc', '#b8ecf4'] },
    };
    const k = LOOKS[time];
    const dark = isDark(time);
    c.ambient = k.amb;
    c.figure = { ambient: k.fig, rim: { col: k.rim, a: 0.7, side: -1 } };
    c.dark = true;
    c.floor = [[178, 286], [352, 288], [-20, 292], [500, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const t = tinter(c);
    const ICE = k.ice.map(hex);
    // The way out, low at the back: snow light, and a river running to it.
    const [ox, oy] = [172, 196];
    // (Painted wider than the way out, to slide behind it.)
    c.beyond = 150;
    c.rate = 0.06;
    for (let y = 150; y < 226; y++)
        for (let x = -62; x < 414; x++) {
            const v = (y - 156) / 50;
            bg.set(x, y, v < 0.5 ? mix(hex(k.out[0]), hex(k.out[1]), v * 2) : mix(hex(k.out[1]), hex(k.out[2]), Math.min(1, v * 2 - 1)));
        }
    range(bg, c, { top: (x) => 186 - 14 * noise(x / 24, 2, 41), to: 228, cols: dye(tones('#6c84ac', '#a4b8d4', '#dce6f0', '#ffffff'), dark ? [120, 140, 200] : [255, 255, 255]), side: 1, seed: 151, from: -62, till: 414 });
    // And a shaft melted down through the roof, away to the right.
    const [mx, my] = [622, 36];
    for (let y = T; y < 90; y++)
        for (let x = mx - 204; x < mx + 204; x++)
            bg.set(x, y, mix(hex(k.out[time === 'night' ? 1 : 0]), hex(k.out[time === 'night' ? 2 : 1]), Math.min(1, Math.max(0, (y - my + 40) / 80 + (rough(x / 26, y / 9, 160, 3) - 0.5) * 1.6))));
    // --- the vault: ice in scallops, each with a bright edge, lit from the mouth ---
    const hole = (x, y) => {
        const e = Math.hypot((x - ox) / 56, (y - oy) / 30) + (rough(x / 11, y / 8, 152, 3) - 0.5) * 0.5;
        const up = Math.hypot((x - mx) / 36, (y - my) / 22) + (rough(x / 9, y / 9, 161, 3) - 0.5) * 0.5;
        return Math.min(y < 214 ? e : 9, up);
    };
    const cell = (x, y) => {
        // Distance to the nearest edge between hollows; the hollow's own number.
        const z = 0.34 + Math.min(1.5, Math.hypot((x - ox) / 1.5, y - oy) / 140);
        const u = (x - ox) / (30 * z);
        const v = (y - oy) / (15 * z) + 0.35 * Math.sin(u * 1.3);
        let [a, b, id] = [9, 9, 0];
        for (let j = -1; j <= 1; j++)
            for (let i = -1; i <= 1; i++) {
                const [ci, cj] = [Math.floor(u) + i, Math.floor(v) + j];
                const d = Math.hypot(u - ci - speck(ci, cj, 5), v - cj - speck(ci, cj, 6));
                if (d < a)
                    [b, a, id] = [a, d, speck(ci, cj, 7)];
                else if (d < b)
                    b = d;
            }
        return { rim: b - a, mid: a, id };
    };
    const ledge = (x) => 214 + Math.abs(x - 190) * 0.07 + (rough(x / 9, 1, 153, 3) - 0.5) * 8;
    const seams = [];
    // How much light gets to it: from the way out, down the shaft, and through where the ice is thin.
    const glowing = (x, y) => Math.max(0, 1 - Math.hypot((x - ox) / 330, (y - oy) / 210), 0.95 - Math.hypot((x - mx) / 170, (y - my) / 190), 0.86 - Math.hypot((x - 478) / 190, (y - 134) / 170), 0.7 - Math.hypot((x + 140) / 190, (y - 130) / 200));
    for (let y = T; y < 290; y++)
        for (let x = L; x < R; x++) {
            const e = hole(x, y);
            if (e < 1)
                continue;
            if (y > ledge(x))
                continue;
            const c1 = cell(x, y);
            const near = glowing(x, y);
            const v = near * 0.62 + (c1.id - 0.5) * 0.24 + (0.46 - c1.mid) * 0.22 + (c1.rim < 0.07 ? 0.24 : c1.rim < 0.16 ? 0.08 : 0) + (rough(x / 4, y / 7, 154, 2) - 0.5) * 0.24 + (e < 1.12 ? 0.42 : 0) - (rough(x / 60, y / 40, 155) > 0.6 ? 0.1 : 0);
            fg.set(x, y, tone(ICE, v, x, y));
            if (c1.rim < 0.05 && near > 0.1)
                seams.push([x, y]);
            // Bubbles and grit frozen in.
            if (speck(x, y, 11) > 0.997)
                fg.set(x, y, ICE[5]);
            if (rough(x / 44, y / 5, 156, 3) > 0.76)
                fg.set(x, y, ICE[0], 0.4);
        }
    // Something very old, a long way into the wall.
    c.touch.push({ id: 'mammoth', kind: 'poke', x: 432, y: 98, w: 100, h: 88 });
    const [ax, ay] = [482, 184];
    const beastly = [
        blob([[ax - 30, ay - 40], [ax - 22, ay - 62], [ax - 4, ay - 72], [ax + 16, ay - 62], [ax + 36, ay - 50], [ax + 40, ay - 28], [ax + 20, ay - 20], [ax - 14, ay - 22]]),
        blob([[ax - 40, ay - 50], [ax - 36, ay - 70], [ax - 25, ay - 78], [ax - 15, ay - 70], [ax - 12, ay - 50], [ax - 24, ay - 38], [ax - 36, ay - 40]]),
        limb([[ax - 34, ay - 48], [ax - 42, ay - 30], [ax - 41, ay - 12], [ax - 46, ay - 5]], [6, 5, 3.6, 2.6]),
        ...[-20, -6, 18, 32].map((u, i) => limb([[ax + u, ay - 30], [ax + u + (i % 2 ? 2 : -1), ay - 14], [ax + u, ay - 2]], [7.4, 4.8, 5.4])),
        limb([[ax + 39, ay - 42], [ax + 45, ay - 24]], [2.4, 1.4]),
    ].reduce((a, b) => a.or(b));
    for (let j = 0; j < beastly.h; j++)
        for (let i = 0; i < beastly.w; i++) {
            const [x, y] = [beastly.x + i, beastly.y + j];
            // (Shaggy at its edges.)
            if (!beastly.has(x, y) || (!beastly.has(x, y + 3) && speck(x, j >> 1, 163) > 0.5))
                continue;
            fg.set(x, y, tone([mix(ICE[0], INK, 0.55), mix(ICE[0], INK, 0.25), ICE[0], ICE[1]], 0.36 + (rough(x / 3, y / 11, 162, 3) - 0.5) * 1.3 + (beastly.has(x, y - 3) ? 0 : 0.34), x, y), 0.86);
        }
    for (const [u, a] of [[0, 1], [7, 0.75]])
        for (let q = 0; q < 34; q++) {
            const v = q / 33;
            const [x, y] = [ax - 33 + u - Math.sin(v * 1.8) * 27, ay - 43 + Math.sin(v * 2.75) * 23];
            fg.rect(x, y, 4 - v * 2.4, 4 - v * 2.4, mix(ICE[4], hex('#fff2d8'), 0.4), a);
        }
    fg.rect(ax - 31, ay - 58, 2, 2, ICE[4]);
    // Ice let down to the floor in pipes, like an organ's.
    const pipes = [[-206, 8], [-186, 11], [-162, 7], [-143, 12], [-118, 9], [-97, 6]].map(([x, w], i) => ({ x, w, foot: 232 + (i % 3) * 5 }));
    for (const [i, { x, w, foot }] of pipes.entries()) {
        for (let y = T; y < foot; y++) {
            const v = (y - T) / (foot - T);
            const half = w * (0.62 + 0.75 * Math.abs(v - 0.55) ** 1.5 + (v > 0.94 ? (v - 0.94) * 7 : 0)) + (rough(x, y / 7, 165, 2) - 0.5) * 3;
            for (let e = -Math.round(half); e <= half; e++) {
                const u = e / half;
                fg.set(x + e, y, tone(ICE, 0.42 + 0.4 * (1 - Math.abs(u + 0.3) * 1.3) + (rough((x + e) / 2, y / 26, 166 + i, 3) - 0.5) * 0.7 - (Math.abs(u) > 0.86 ? 0.28 : 0), x + e, y));
            }
        }
        for (let k = 0; k < 4; k++)
            boulder(fg, x - w + k * w * 0.7, foot + 3 + (k % 2) * 2, 5 + (k % 3) * 2, 5 + (k % 2) * 4, [ICE[1], ICE[2], ICE[3], ICE[4], ICE[5]], -1, 1600 + i * 7 + k);
    }
    c.emit.push((p) => {
        // (Ice makes its own light of what comes in: keep it as painted.)
        for (let y = T; y < 290; y++)
            for (let x = L; x < R; x++) {
                if (hole(x, y) < 1 || y > ledge(x))
                    continue;
                const v = p.get(x + p.ox, y + p.oy);
                if (v)
                    p.set(x, y, v.map((q, i) => Math.min(255, (q * 245) / Math.max(60, k.amb[i]))));
            }
    });
    const bright = vivid(pal.accent, 0.72);
    const lamps = c.is('glow', dark);
    c.touch.push({ id: 'glow', kind: 'flip', x: 300, y: 60, w: 170, h: 120 });
    c.live.push((p, m) => {
        // Light runs along the edges of the hollows, out from the mouth, on the beat.
        for (let i = 0; i < seams.length; i++) {
            const [x, y] = seams[i];
            if (x < c.from || x >= c.to)
                continue;
            const d = Math.min(Math.hypot(x - ox, (y - oy) * 1.4), Math.hypot(x - mx, (y - my) * 1.4) + 30);
            const w = m.on ? Math.max(0, 1 - Math.abs(mod(m.t, 2) * 190 - d) / 26) * (0.35 + 0.65 * m.energy) + 0.3 * m.mids * (0.5 + 0.5 * Math.sin(m.clock * 0.9 + d * 0.04)) : 0.22 + 0.2 * Math.sin(m.clock * 0.7 + d * 0.03);
            if (w > 0.06)
                p.set(x, y, mix(ICE[5], bright, lamps ? 0.5 : 0.12), Math.min(0.9, w));
        }
        glowAt(p, ox, oy - 6, 120, 74, hex(k.out[time === 'night' ? 2 : 1]), m.on ? 0.26 + 0.36 * m.bass + 0.08 * m.pulse : 0.42);
        if (lamps)
            for (const [i, [x, y]] of [[352, 216], [540, 226], [28, 222]].entries()) {
                const col = vivid([pal.accent, pal.primary, pal.secondary][i], 0.62);
                for (let j = 0; j < 130; j++)
                    for (let e = -j * 0.36; e <= j * 0.36; e += 1)
                        if ((1 - j / 130) * (0.6 + 0.4 * m.mids) * (1 - Math.abs(e) / (j * 0.4 + 1)) > bayer(Math.round(x + e), y - j))
                            screen(p, x + e, y - j, col, 0.3);
            }
    });
    // The pipes sound one after another, low to high; touched, all the way along at once.
    c.touch.push({ id: 'pipes', kind: 'poke', x: -216, y: 40, w: 128, h: 196 });
    c.live.push((p, m) => {
        const s = m.since('pipes');
        for (const [i, { x, w, foot }] of pipes.entries()) {
            const run = s < 2.4 ? Math.max(0, 1 - Math.abs(s * 4 - i) / 1.4) : 0;
            // (An organ: each has its own part of the song.)
            const a = Math.max(run, m.on ? 0.75 * bar(m, i, pipes.length) - 0.1 : 0);
            if (a < 0.05)
                continue;
            for (let y = T; y < foot - 2; y++)
                for (let e = -Math.round(w * 0.5); e <= w * 0.5; e++)
                    if (a * (1.1 - Math.abs(e) / w) > bayer(Math.round(x + e), y))
                        screen(p, x + e, y, bright, 0.42);
            glowAt(p, x, foot - 8, 30, 18, bright, 0.5 * a);
        }
        // Touched, the ice lights up behind the old one, and its eye.
        const e = m.since('mammoth');
        if (e < 5) {
            const a = Math.sin((e / 5) * Math.PI);
            for (let j = -3; j < beastly.h + 3; j++)
                for (let i = -3; i < beastly.w + 3; i++) {
                    const [x, y] = [beastly.x + i, beastly.y + j];
                    if (!beastly.has(x, y) && (beastly.has(x - 2, y) || beastly.has(x + 2, y) || beastly.has(x, y + 2) || beastly.has(x, y - 2)))
                        screen(p, x, y, bright, 0.7 * a);
                }
            glowAt(p, ax - 30, ay - 57, 9, 9, [255, 236, 170], a);
        }
        // Daylight down the shaft, and melt falling through it.
        for (let y = my + 16; y < 256; y++) {
            const half = 26 + (y - my) * 0.13;
            for (let x = Math.round(mx - half); x < mx + half; x++)
                if ((0.34 + 0.12 * m.mids) * (1 - (y - my) / 330) > bayer(x, y))
                    screen(p, x, y, hex(k.out[1]), 0.3);
        }
    });
    // --- black gravel, a stream of melt down the middle of it ---
    const GRIT = tones('#0c1018', '#1a2028', '#2c343c', '#444e54', '#66727a');
    soil(fg, c, { y0: ledge, cols: GRIT, horizon: 196, seed: 157, grit: 0.03 });
    const run = (y) => {
        const v = Math.max(0, (y - 208) / 92);
        return { x: 172 - 70 * v + 16 * Math.sin(v * 5), w: 7 + 40 * v ** 1.2 };
    };
    const melt = [ICE[1], ICE[2], ICE[3], ICE[4]];
    for (let y = 210; y < B; y++) {
        const { x, w } = run(y);
        for (let i = -Math.round(w); i <= w; i++)
            if (y > ledge(x + i) - 1)
                fg.set(x + i, y, tone(melt, 0.46 + (rough((x + i) / 14, y / 2.6, 158) - 0.5) * 1.6 - (Math.abs(i) > w - 2 ? 0.3 : 0), Math.round(x + i), y));
    }
    c.live.push((p, m) => {
        for (let q = 0; q < 70; q++) {
            const a = mod(q * 0.618 + m.roll * 0.04 + m.clock * 0.03, 1);
            const y = 211 + a * a * (B - 211);
            const { x, w } = run(y);
            p.rect(x + (speck(q, 1) - 0.5) * 1.7 * w, y, 2 + a * 7, 1, ICE[5], 0.35 + 0.4 * speck(q, 2));
        }
        glitter(p, m, { x0: 60, x1: 240, y0: 212, y1: Math.min(B, 306), n: 130, seed: 159, from: c.from, to: c.to, col: ICE[5], at: (x, y) => Math.abs(x - run(y).x) < run(y).w - 3 });
        grit(p, m, { on: c, x0: L, x1: R, y0: 246, y1: 300, n: 60, seed: 160, from: c.from, to: c.to, col: t(hex('#8a98a8')) });
    });
    // Where the shaft's melt lands it has worn a pool.
    for (let y = 246; y < 272; y++)
        for (let x = mx - 56; x < mx + 56; x++)
            if (Math.hypot((x - mx) / 50, (y - 258) / 10) + (rough(x / 11, y / 5, 167, 2) - 0.5) * 0.3 < 1)
                fg.set(x, y, tone(melt, 0.6 + (rough(x / 14, y / 2.6, 168) - 0.5) * 1.5 + (y < 252 ? -0.2 : 0), x, y));
    c.live.push((p, m) => {
        const wet = (v) => mix(v, ICE[4], 0.35);
        falls(p, mx + 6, my + 14, 257, 4, m.clock + m.ran.energy * 0.4, wet, 0.6);
        for (let n = 0; n < 3; n++) {
            const a = mod(m.roll * 0.5 + n / 3, 1);
            for (let e = 0; e < 40; e++)
                p.set(mx + 6 + Math.cos(e * 0.157) * (6 + a * 34), 258 + Math.sin(e * 0.157) * (1.5 + a * 7), ICE[5], 0.7 * (1 - a));
        }
    });
    const q = rng(c.seed + 31);
    for (let n = 0; n < Math.round((R - L) / 8); n++) {
        const x = L + q() * (R - L);
        const y = 226 + q() * (B - 228);
        const r = run(y);
        if (Math.abs(x - 240) < 38 && y > 262)
            continue;
        if (Math.abs(x - r.x) < r.w * 0.8 && n % 5)
            continue;
        if (Math.hypot((x - mx) / 58, (y - 260) / 14) < 1)
            continue;
        boulder(fg, x, y, 2 + q() * (y - 214) * 0.13, 2 + q() * (y - 214) * 0.09, n % 4 === 0 ? [ICE[1], ICE[2], ICE[3], ICE[4], ICE[5]] : GRIT, -1, n + 1500);
    }
    // Icicles, dripping in time.
    const teeth = Array.from({ length: Math.round((R - L) / 15) }, (_, i) => [Math.round(L + ((i + q()) / Math.round((R - L) / 15)) * (R - L)), 8 + q() ** 2 * 40]);
    c.touch.push({ id: 'ice', kind: 'poke', x: L, y: T, w: R - L, h: 34 - T });
    c.live.push((p, m) => {
        for (const [i, [x, len]] of teeth.entries()) {
            if (hole(x, T + 6) < 1.1)
                continue;
            const y0 = T;
            for (let j = 0; j < len - T * 0.2; j++) {
                const w = 3.4 * (1 - j / (len - T * 0.2)) ** 0.8;
                for (let e = -Math.round(w); e <= w; e++)
                    p.set(x + e, y0 + j, e < 0 ? ICE[4] : e === 0 ? ICE[5] : ICE[2], 0.9);
            }
            const chime = m.since('ice') < 1.4 ? Math.max(0, 1 - Math.abs(m.since('ice') * 14 - i * 0.5)) : 0;
            if (chime > 0 || (m.on && mod(i + Math.floor(m.t), 5) === 0))
                glowAt(p, x, y0 + len, 10, 10, ICE[5], Math.max(chime, 0.6 * m.pulse));
            if (i % 3 === 0) {
                const a = mod(m.roll * 0.5 + i * 0.37, 1);
                const y = y0 + len + a * a * (236 - y0 - len);
                p.rect(x, y, 1, 3, ICE[5], 0.9);
                if (a > 0.94)
                    for (const e of [-3, 3])
                        p.set(x + e, 236, ICE[5]);
            }
        }
        // Two in helmets, looking up at what's in the wall.
        onlooker(p, 426, 256, 32, { coat: t(hex('#c8303a')), legs: t(hex('#2c3040')), hair: t(hex('#f0c63c')), pack: t(hex('#3a4a6a')) }, m.on && swing(m.t, m.pace) > 0 ? 1 : 0, k.rim);
        onlooker(p, 446, 259, 34, { coat: t(hex('#2f6fae')), legs: t(hex('#2a2834')), hair: t(hex('#e8e4ea')), pack: t(pal.accent) }, m.on && swing(m.t, m.pace) > 0 ? 0 : 1, k.rim);
        for (const [x, y] of [[426, 227], [446, 228]]) {
            p.rect(x - 1, y - 2, 3, 2, [255, 252, 226]);
            glowAt(p, x, y - 1, 14, 12, [255, 250, 220], 0.6);
        }
        motes(p, L, 60, R - L, 160, 30, m.clock, ICE[5], 0.6, 1.5);
        // Glints in the walls, for the highs.
        glitter(p, m, { x0: L, x1: R, y0: 30, y1: 200, n: 150, seed: 170, from: c.from, to: c.to, col: ICE[5], at: (x, y) => hole(x, y) > 1.1 });
        // Breath.
        steam(p, 252, 214, m, 0.2);
    });
    // Close to: ice hanging down one side, a drift of it at the other.
    for (const [x, w, len] of [[4, 13, 150], [26, 8, 84], [44, 5, 50], [60, 4, 30]])
        for (let j = 0; j < len; j++) {
            const half = w * (1 - j / len) ** 0.7;
            for (let e = -Math.round(half); e <= half; e++)
                c.close.set(c.edge.l + x + e, T + j, tone(ICE.slice(1), 0.5 - (e / Math.max(1, half)) * 0.4 + (rough((x + e) / 2, j / 22, 169, 2) - 0.5) * 0.6, x + e, j));
        }
    for (const [x, y, w, hh] of [[2, 10, 64, 48], [-54, 8, 30, 20], [-80, 8, 14, 9]])
        boulder(c.close, c.edge.r + x, B + y, w, hh, ICE.slice(1), -1, 1700 + w);
}
