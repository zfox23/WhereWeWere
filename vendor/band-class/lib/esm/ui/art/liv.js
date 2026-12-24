/**
 * Band Class art — four rooms after the backdrops of Liv Erickson's Alter Ego
 * Band Class, with permission: a skate park where it's always summer, a
 * saloon on the frontier, a nursery, and a nest high in the pines.
 */
import { Px, hex, mix, rng } from '../pixel';
import { beam, rough, speck, tone, vivid } from './canvas';
import { drink, glints } from './homes';
import { bar, fireflies } from './lights';
import { dip, swing } from './dance';
import { distance, moved, within, laid, leaning, INK, blob, boards, box, ell, extra, flat, glowAt, limb, mod, motes, paint, passing, plant, poly, ramp, shadow, sunbeam, wire } from './stage';
import { BOOKS, HOURS, bigText, birds, curtains, daylight, hills, indoorLight, isDark, lamp, pine, sky, snooze, window_ } from './scenery';
import { tinter, tones } from './land';
const { round, abs, sin, cos, sqrt, max, min, floor } = Math;
// --- the skate park ---------------------------------------------------------------------
/** The bowl's floor, and its two lips: the left one just in the picture, the right one a look along. */
const FLAT = 232;
const RAMP = 86;
const LIPS = [-20, 600];
/** How far up a ramp x is, at either side (0: on the flat). */
const climb = (x) => max(0, LIPS[0] + RAMP - x, x - (LIPS[1] - RAMP));
/** The concrete's height at x: flat, curving up to a deck at either side. */
function concrete(x) {
    const d = climb(x);
    return d >= RAMP ? FLAT - RAMP + 4 : FLAT - (RAMP - sqrt(RAMP * RAMP - d * d));
}
export function skatepark(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c);
    const dark = isDark(time);
    const lit = tinter(c);
    c.outdoors = true;
    c.floor = [[140, 284], [352, 286], [-70, 292], [534, 292]];
    c.wall = [[112, 168], [406, 168]];
    sky(c, L, T, R - L, 150 - T, { sun: [350, time === 'day' ? 40 : 104], r: 14 });
    // The sea at the end of the street, and the palms along it.
    const far = hex(h.far);
    for (let y = 128; y < 160; y++)
        bg.rect(L, y, R - L, 1, mix(mix(hex('#2f8a9a'), far, 0.35), hex(h.sky[h.sky.length - 1]), max(0, 1 - (y - 128) / 14) * 0.7));
    hills(bg, L, R, 126, 132, 10, mix(far, hex('#5a5a8a'), 0.3), 5, h.side);
    birds(c, 60, 4);
    for (const [x, y, k] of [[-90, 137, 1], [214, 134, 0.7], [452, 140, 1.2], [640, 135, 0.8]]) {
        paint(bg, poly([[x, y], [x, y - 13 * k], [x + 9 * k, y - 1]]), ramp(mix(lit(hex('#fff6ea')), far, 0.15)), { sh: 1, hi: 0, line: false });
        bg.rect(x - 4 * k, y, 14 * k, 2, mix(lit(hex('#b8443a')), far, 0.2));
    }
    const glitter = Array.from({ length: 120 }, (_, k) => [L + speck(k, 1, 211) * (R - L), 133 + speck(k, 2, 211) ** 1.4 * 24]);
    // The sea glitters with the highs.
    within(c, (p, m) => glints(p, m, glitter.filter(([x]) => x > c.from && x < c.to), time === 'night' ? [190, 210, 255] : h.sun));
    distance(c, 0.04);
    // Palms along the front, one row past another.
    const palms = (trunks, base, haze, still = false) => {
        const bark = ramp(mix(lit(hex('#8a6048')), far, haze + 0.07));
        const frond = ramp(mix(lit(hex('#3a8a5c')), far, haze));
        for (const [x, s, k] of trunks)
            paint(bg, limb([[x, base], [x + (k % 2 ? 4 : -4), base - s * 0.55], [x + (k % 2 ? 9 : -9), base - s]], [s * 0.029, s * 0.023, s * 0.018]), bark, { sh: 1, hi: 1 });
        const head = (p, px, py, s, w) => {
            for (let q = 0; q < 7; q++) {
                const a = -0.3 - (q / 6) * 2.54;
                const len = s * 0.3;
                paint(p, limb([[px, py], [px + cos(a) * len * 0.6 + w * 0.4, py + sin(a) * len * 0.5 - 2], [px + cos(a) * len + w, py + sin(a) * len * 0.42 + len * 0.34]], [1.8, 2.2, 0.8]), frond, { sh: 1, hi: 1, line: false });
            }
        };
        const heads = (p, sway) => {
            for (const [x, s, k] of trunks)
                head(p, x + (k % 2 ? 9 : -9), base - s, s, sway(k));
        };
        if (still)
            return heads(bg, () => 0);
        // Each lean of a palm's head is painted once, and kept.
        const kept = new Map();
        c.liveBg.push((p, m) => {
            for (const [x, s, k] of trunks) {
                if (x < c.from - s * 0.5 || x > c.to + s * 0.5)
                    continue;
                const w = round((sin(m.clock * 0.8 + k) * 1.6 + (m.on ? swing(m.t) * 1.8 * m.energy : 0)) * 2) / 2;
                const key = `${s}|${w}`;
                let q = kept.get(key);
                if (!q) {
                    q = new Px(floor(s * 0.8) + 16, floor(s * 0.5) + 16);
                    [q.ox, q.oy] = [q.w >> 1, floor(s * 0.3) + 8];
                    head(q, 0, 0, s, w);
                    kept.set(key, q);
                }
                p.blit(q, x + (k % 2 ? 9 : -9) - q.ox, base - s - q.oy);
            }
        });
    };
    const row = (step, from, short) => {
        const out = [];
        for (let k = floor((L - from) / step); from + k * step < R + 30; k++)
            out.push([from + k * step + round(speck(k, step, 3) * step * 0.4), short + mod(k * 5, 3) * 9, mod(k, 20)]);
        return out;
    };
    palms(row(88, 24, 44), 154, 0.42, true);
    distance(c, 0.2);
    c.rate = 0.4;
    palms(row(126, 52, 78), 157, 0.16);
    // The path they stand along, and somebody cycling it.
    const path = tones('#a08868', '#c8ae84', '#e4cda0').map((v) => mix(lit(v), far, 0.12));
    for (let y = 153; y < 170; y++)
        for (let x = L; x < R; x++)
            bg.set(x, y, tone(path, 0.6 + (rough(x / 14, y / 2, 5) - 0.5) - (y < 154 ? -0.3 : 0), x, y));
    c.liveBg.push((p, m) => {
        const x = round(L - 30 + mod(m.clock * 26 + 230, R - L + 420));
        const spin = floor(m.clock * 7) % 2;
        for (const q of [-7, 7]) {
            paint(p, ell(x + q, 151, 5), ramp(lit(hex('#3a3648'))), { sh: 0, hi: 0 });
            flat(p, ell(x + q, 151, 3), mix(path[2], far, 0.2));
            p.line(x + q - 3, 151 - spin, x + q + 3, 151 + spin, lit(hex('#8a94a8')));
        }
        for (const [a, b, e, f] of [[-7, 151, -2, 144], [-2, 144, 5, 144], [5, 143, 7, 151], [-2, 144, 0, 151], [0, 151, 5, 144]])
            p.line(x + a, b, x + e, f, lit(hex('#e2574c')));
        p.line(x - 1, 142, x + 1 + spin, 150, lit(hex('#475f94')));
        paint(p, limb([[x - 1, 141], [x + 2, 134]], [2.4, 2.4]), ramp(lit(hex('#f0c653'))), { sh: 1, hi: 0, line: false });
        p.line(x + 2, 136, x + 6, 141, lit(hex('#c98f68')));
        p.rect(x + 1, 128, 4, 4, lit(hex('#c98f68')));
        p.rect(x, 126, 5, 3, lit(hex('#3a2630')));
    });
    // Chain-link along the back, sky and sea through it.
    const link = lit(hex('#9aa6b8'));
    for (let y = 104; y < 164; y++)
        for (let x = L; x < R; x++)
            if (mod(x + y, 8) === 0 || mod(x - y, 8) === 0)
                fg.set(x, y, mix(link, INK, 0.15), 0.72);
    for (let x = floor(L / 48) * 48 + 12; x < R; x += 48)
        paint(fg, box(x, 100, 3, 66), ramp('#8a94a8'), { sh: 1, hi: 1 });
    paint(fg, box(L - 2, 101, R - L + 4, 3), ramp('#8a94a8'), { sh: 1, hi: 1 });
    // A low wall under it that everybody's painted.
    const wall = tones('#4a4a58', '#686676', '#878494', '#a6a2b0', '#c6c2cc');
    for (let y = 158; y < FLAT + 2; y++)
        for (let x = L; x < R; x++)
            fg.set(x, y, tone(wall, 0.52 + (rough(x / 18, y / 14, 4) - 0.5) * 0.7 - (y < 160 ? -0.4 : 0) - (y - 158) * 0.002, x, y));
    const cans = [pal.accent, pal.primary, pal.secondary, hex('#2bb3a3'), hex('#ffd23f'), hex('#ff4fb8')].map((v) => vivid(v, 0.6));
    const r = rng(c.seed + 11);
    /** A word in fat letters: outlined, lit along the top, with a shadow and a drip or two. */
    const tag = (x, y, word, col, k) => {
        for (let a = -2; a <= 3; a++)
            for (let b = -2; b <= 3; b++)
                bigText(fg, x + a, y + b, word, INK, k);
        bigText(fg, x + 1, y + 1, word, mix(col, INK, 0.45), k);
        bigText(fg, x, y, word, col, k);
        for (let q = 0; q < word.length; q++) {
            fg.rect(x + q * 4 * k, y, k, 1, mix(col, [255, 255, 255], 0.6));
            if (r() > 0.55)
                fg.rect(x + q * 4 * k + floor(r() * k * 2), y + 5 * k, 1, 3 + r() * 9, col);
        }
    };
    // Clouds of colour first, then the words over them.
    for (let x = LIPS[0]; x < LIPS[1]; x += 52 + r() * 40)
        paint(fg, blob([[x - 16, 190], [x - 9, 176 + r() * 8], [x + 8, 172 + r() * 8], [x + 20, 184], [x + 12, 202], [x - 8, 204]]), ramp(mix(cans[floor(r() * 6)], wall[2], 0.5)), { sh: 3, hi: 1, line: false });
    for (const [x, y, word, k] of [[34, 181, 'SUN', 1], [302, 183, 'YEAH', 4], [438, 175, 'OLLIE', 5], [516, 184, 'WHOA', 3]])
        tag(x, y, word, cans[k], 3);
    tag(160, 174, 'STAY LOUD', hex('#fff6e0'), 3);
    // The paint glows by the letter: the long one is the whole song, end to end; of the others, one has the bass, one the middle, one the highs.
    const glowing = (x, y, word, col, v) => [...word].forEach((ch, k) => {
        if (ch === ' ')
            return;
        const px = new Px(3, 5);
        px.text(0, 0, ch, [1, 1, 1]);
        const at = [];
        for (let j = 0; j < 5; j++)
            for (let i = 0; i < 3; i++)
                if (px.data[(j * 3 + i) * 4 + 3])
                    at.push([x + k * 12 + i * 3, y + j * 3]);
        c.live.push((p, m) => {
            const a = m.on ? v(m, k) : 0;
            if (a < 0.1)
                return;
            for (const [i, j] of at)
                p.rect(i, j, 3, 3, mix(vivid(col, 0.62), [255, 255, 255], 0.35 * a), Math.min(1, a * 1.1));
            if (a > 0.3)
                glowAt(p, x + k * 12 + 4, y + 7, 13, 14, vivid(col, 0.62), (a - 0.3) * (dark ? 0.8 : 0.4));
        });
    });
    glowing(160, 174, 'STAY LOUD', pal.accent, (m, k) => bar(m, k, 9));
    glowing(34, 181, 'SUN', cans[1], (m) => m.bass);
    glowing(302, 183, 'YEAH', cans[4], (m) => m.mids);
    glowing(438, 175, 'OLLIE', cans[5], (m) => m.mids);
    glowing(516, 184, 'WHOA', cans[3], (m) => m.highs);
    // --- the concrete: a bowl, its coping, the ground out to us ---
    const con = tones('#5a5868', '#7c7a8a', '#9c98a6', '#bab6c0', '#dad6dc');
    for (let x = L; x < R; x++) {
        const y0 = round(concrete(x));
        const d = climb(x);
        const away = (x < 240 ? 1 : -1) * h.side < 0 ? 0.16 : -0.14;
        for (let y = y0; y < B; y++) {
            const front = y >= FLAT + 6;
            const curve = !front && d > 0 ? away * min(1, d / 40) : 0;
            const crack = abs(rough(x / 30, y / 9, 9) - 0.5) < 0.006 ? -0.3 : 0;
            fg.set(x, y, tone(con, (front ? 0.6 : 0.5) + curve + crack + (rough(x / 11, y / 5, 3) - 0.5) * 0.4 - (y === FLAT + 6 ? 0.3 : 0), x, y));
        }
        if (d < RAMP && d > 2)
            fg.set(x, y0, lit(hex('#e8e4ea')));
    }
    for (const s of [-1, 1]) {
        const x = LIPS[s < 0 ? 0 : 1];
        paint(fg, limb([[x, FLAT - RAMP + 3], [x - s * -2, FLAT - RAMP + 3]], [3, 3]), ramp('#c8ccd8'), { sh: 1, hi: 1 });
        // The deck's rail, and boards leaning on it.
        for (let q = 14; q < (s < 0 ? x - L : R - x); q += 26)
            paint(fg, box(x + s * q, FLAT - RAMP - 22, 2, 26), ramp('#c8553d'), { sh: 1, hi: 0 });
        const x0 = s < 0 ? L : x + 14;
        paint(fg, box(x0, FLAT - RAMP - 23, max(1, s < 0 ? x - 12 - L : R - x0), 3), ramp('#c8553d'), { sh: 1, hi: 1 });
    }
    laid(c, 172, FLAT + 4);
    // A stripe worn into the floor, and a rail to grind.
    for (let y = 262; y < 270; y++)
        for (let x = L; x < R; x++)
            if (mod(x + y, 34) < 20 && speck(x, y, 7) > 0.3)
                fg.set(x, y, mix(hex('#ffd23f'), con[3], 0.35));
    for (const x of [-56, 22])
        paint(fg, box(x, 240, 3, 16), ramp('#8a94a8'), { sh: 1, hi: 1 });
    paint(fg, limb([[-64, 240], [32, 240]], [2, 2]), ramp('#d8dce6'), { sh: 1, hi: 1 });
    // Somebody's boombox on the ledge.
    const [BX, BY] = [392, 236];
    paint(fg, box(BX, BY, 46, 24), ramp(mix(pal.primary, hex('#3a3648'), 0.4)), { sh: 3, hi: 1 });
    paint(fg, box(BX + 8, BY - 7, 30, 3), ramp('#c8ccd8'), { sh: 1, hi: 1 });
    for (const q of [9, 36])
        fg.rect(BX + q, BY - 6, 2, 7, hex('#8a94a8'));
    fg.rect(BX + 17, BY + 4, 13, 7, hex('#1c1a26'));
    c.touch.push({ id: 'boombox', kind: 'poke', x: BX, y: BY - 8, w: 46, h: 32 });
    c.live.push((p, m) => {
        const kick = m.bass * (0.4 + 0.6 * m.pulse) + (m.since('boombox') < 0.6 ? 0.8 - m.since('boombox') : 0);
        for (const q of [9, 37]) {
            paint(p, ell(BX + q, BY + 13, 7), ramp(lit(hex('#2a2638'))), { sh: 1, hi: 1 });
            flat(p, ell(BX + q, BY + 13, 2 + round(3 * min(1, kick))), lit(cans[0]));
        }
        for (let k = 0; k < 6; k++) {
            const v = [m.bass, m.mids, m.highs][k % 3] * (0.6 + 0.4 * sin(k * 2 + m.t * 3));
            p.rect(BX + 18 + k * 2, BY + 10 - round(5 * v), 1, 1 + round(5 * v), [110, 255, 190]);
        }
        glowAt(p, BX + 23, BY + 8, 26, 18, [110, 255, 190], 0.12 + 0.2 * m.mids);
        // Each thump jumps the dust off the concrete round it.
        if (m.bass > 0.1)
            for (let k = 0; k < 26; k++) {
                const e = k % 2 ? 1 : -1;
                const x = BX + 23 + e * (26 + speck(k, 1, 212) * 34);
                p.rect(x, BY + 25 - Math.round((2 + 9 * speck(k, 2, 212)) * m.bass * (0.35 + 0.65 * m.dip)), 1 + (k % 3 === 0 ? 1 : 0), 1, lit(hex('#f0ecf2')), 0.8 * m.bass);
            }
        for (const q of [9, 37])
            glowAt(p, BX + q, BY + 13, 20, 18, cans[0], 0.55 * m.bass);
    });
    // The floodlights over it all: one on the flat, one up on the deck, and the same switch for both.
    const flood = c.is('flood', dark);
    for (const [x, foot, from, to, w] of [[374, FLAT + 4, 130, 480, 230], [-152, FLAT - RAMP + 5, -230, 10, 170]]) {
        paint(fg, box(x - 2, 34, 4, foot - 34), ramp('#5a6478'), { sh: 1, hi: 1 });
        paint(fg, poly([[x - 22, 24], [x + 22, 24], [x + 18, 38], [x - 18, 38]]), ramp('#5a6478'), { sh: 2, hi: 1 });
        c.touch.push({ id: 'flood', kind: 'flip', x: x - 26, y: 20, w: 52, h: 60 });
        if (flood)
            c.lights.push({ x: (from + to) / 2, y: 230, rx: w, ry: 120, col: [255, 236, 190], a: dark ? 1.3 : 0.4 });
        c.live.push((p, m) => {
            for (let k = 0; k < 4; k++)
                p.rect(x - 17 + k * 9, 34, 7, 3, flood ? [255, 250, 226] : lit(hex('#8a94a8')));
            if (!flood)
                return;
            glowAt(p, x, 36, 50, 26, [255, 240, 190], 0.5 + 0.3 * m.mids);
            beam(p, [[x - 18, 38], [x + 18, 38], [to, 292], [from, 292]], [255, 240, 200], (dark ? 0.13 : 0.06) + 0.06 * m.mids, 0.6);
        });
    }
    // --- to the left: a mural down the side of the deck, a sun that won't go down; two sat up on the edge ---
    const [SX, SY] = [-146, 210];
    const rays = [[], [], [], []];
    const hot = tones('#e2574c', '#ff8a5c', '#ffb84a', '#ffd97a');
    const cool = tones('#17586e', '#2190a0', '#3fc4b8', '#c8f4ea');
    for (let y = 162; y < 228; y++)
        for (let x = -222; x < -62; x++) {
            // (Its edge is ragged, and the concrete shows where it's worn.)
            if (min(x + 222, -62 - x, y - 162, 228 - y) < 7 * rough(x / 9, y / 6, 21) || speck(x, y, 22) > 0.95 || rough(x / 8, y / 6, 23) > 0.72)
                continue;
            const [u, v] = [x - SX, y - SY];
            const swell = 208 + 5 * sin(x * 0.075) + 2 * sin(x * 0.19);
            const d = sqrt(u * u + v * v);
            if (y > swell)
                fg.set(x, y, y < swell + 2 || abs(y - swell - 8 + 3 * sin(x * 0.11)) < 1 ? cool[3] : tone(cool, 0.5 - (y - swell) * 0.018, x, y));
            else if (d < 25)
                fg.set(x, y, d > 23 ? INK : tone(hot, 0.95 - (u + v) * 0.004, x, y));
            else {
                const a = floor(((Math.atan2(v, u) + Math.PI) / Math.PI) * 16);
                fg.set(x, y, a % 2 ? hot[1] : hex('#ffe9b0'));
                if (a % 2 === 0)
                    rays[(a >> 1) % 4].push([x, y]);
            }
        }
    // It wears dark glasses.
    for (const e of [-1, 1])
        paint(fg, poly([[SX + e * 2, SY - 14], [SX + e * 15, SY - 15], [SX + e * 13, SY - 8], [SX + e * 5, SY - 8]]), ramp('#2a2438'), { sh: 0, hi: 1 });
    fg.rect(SX - 2, SY - 14, 5, 2, INK);
    c.live.push((p, m) => {
        if (m.pulse > 0.05)
            for (const [x, y] of rays[mod(floor(m.t), 4)])
                p.set(x, y, [255, 252, 220], 0.7 * m.pulse);
    });
    for (const [x, lean, col] of [[-112, 7, pal.accent], [-104, 5, hex('#2bb3a3')]]) {
        paint(fg, limb([[x, 147], [x + lean, 119]], [3.2, 3.2]), ramp(col), { sh: 1, hi: 1 });
        for (const q of [0.2, 0.8])
            fg.rect(x + lean * q - 4, 147 - 28 * q, 2, 3, hex('#f4eee0'));
    }
    c.touch.push({ id: 'crowd', kind: 'poke', x: -96, y: 104, w: 70, h: 58 });
    c.live.push((p, m) => {
        const up = m.since('crowd') < 3;
        const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
        extra(p, -78, 160, { top: '#f0c653', bottom: '#3f5a7a', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: up || m.energy > 0.7 ? 'up' : 'fold', shade }, m.t, up ? 1 : m.energy, m.pace);
        extra(p, -46, 160, { top: '#5f9a6a', bottom: '#5a4a4a', skin: '#f0c8a8', hair: '#c8662c', hairStyle: 'cap', arms: up ? 'one' : 'glass', shade }, m.t + 1, up ? 1 : m.energy * 0.8, m.pace);
    });
    // --- to the right: an ice cart parked in the shade of its own umbrella ---
    moved(c, 648, () => {
        shadow(fg, 0, 266, 34, 0.24);
        const [red, cream] = [ramp(mix(pal.accent, hex('#e2574c'), 0.4)), ramp('#fbf1dc')];
        paint(fg, box(-1, 176, 3, 62), ramp('#c8ccd8'), { sh: 1, hi: 1 });
        for (let k = 0; k < 6; k++) {
            const [a, b] = [-42 + k * 14, -28 + k * 14];
            paint(fg, poly([[a * 0.12, 156], [b * 0.12, 156], [b * 0.7, 164], [b, 178], [(a + b) / 2, 182], [a, 178], [a * 0.7, 164]]), k % 2 ? cream : red, { sh: 1, hi: 1 });
        }
        paint(fg, box(-28, 232, 56, 26), cream, { sh: 3, hi: 1 });
        paint(fg, box(-31, 228, 62, 5), red, { sh: 1, hi: 1 });
        fg.rect(-27, 250, 54, 3, red[2]);
        bigText(fg, -15, 236, 'ICES', red[1], 2);
        for (const x of [-18, 18]) {
            paint(fg, ell(x, 260, 7), ramp('#3a3648'), { sh: 1, hi: 1 });
            flat(fg, ell(x, 260, 3), hex('#c8ccd8'));
        }
        paint(fg, limb([[29, 236], [41, 230]], [1.5, 1.5]), ramp('#c8ccd8'), { sh: 0, hi: 1 });
        if (dark) {
            c.lights.push({ x: 4, y: 226, rx: 90, ry: 70, col: [255, 214, 140], a: 0.9 });
            c.live.push((p, m) => {
                p.rect(-2, 183, 5, 6, [255, 240, 196]);
                glowAt(p, 0, 186, 34, 28, [255, 206, 130], 0.5 + 0.15 * m.pulse);
            });
        }
        c.touch.push({ id: 'ices', kind: 'poke', x: -42, y: 154, w: 100, h: 112 });
        c.live.push((p, m) => {
            const s = m.since('ices');
            extra(p, 46, 262, { top: '#f4eee4', bottom: '#4f86b8', skin: '#d9a07a', hair: '#a3a3ab', hairStyle: 'cap', arms: s < 2 ? 'one' : 'glass', shade: { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side } }, m.t, 0.5 * m.energy, m.pace);
            // Lollies in a row along the lid, up and down like piano keys.
            for (let k = 0; k < 5; k++) {
                const y = 225 - round(3 * (m.on ? m.dip * (mod(m.near + k, 2) ? 1 : 0.2) : 0) + (s < 1.5 ? 12 * max(0, sin((s - k * 0.12) * 4)) * (1 - s / 1.5) : 0));
                p.rect(-22 + k * 11, y - 1, 1, 5, lit(hex('#e8d0a0')));
                paint(p, blob([[-24 + k * 11, y], [-24 + k * 11, y - 8], [-21.5 + k * 11, y - 10], [-19 + k * 11, y - 8], [-19 + k * 11, y]]), ramp(lit(cans[k])), { sh: 1, hi: 1 });
            }
        });
    });
    // Two on the ramps, to and fro all day; louder, higher.
    c.touch.push({ id: 'skater', kind: 'poke', x: -30, y: 130, w: 120, h: 90 }, { id: 'skater', kind: 'poke', x: 490, y: 130, w: 120, h: 90 });
    c.live.push((p, m) => {
        for (const [k, col] of [cans[0], cans[3]].entries()) {
            const a = m.clock * (0.7 - k * 0.09) + m.roll * 0.04 + k * 2.4;
            const x = 290 + sin(a) * (299 - k * 14);
            const up = max(0, abs(sin(a)) - 0.9) * 10;
            const air = up * (6 + 26 * m.energy + (m.since('skater') < 3 ? 20 : 0));
            const y = concrete(x) - 2 - air;
            const lean = -(x - 290) * 0.034 * (0.4 + up);
            // Riding up the wall, the board goes with it.
            const slope = (concrete(x + 3) - concrete(x - 3)) / 6;
            p.line(x - 8, y - 8 * -slope * -1, x + 8, y + 8 * slope, lit(cans[(k + 4) % 6]));
            p.line(x - 8, y + 1 - 8 * slope, x + 8, y + 1 + 8 * slope, INK);
            for (const q of [-5, 5])
                p.rect(x + q - 1, y + 2 + q * slope, 2, 2, lit(hex('#f4eee0')));
            const hip = [x + lean * 0.4, y - 13];
            const sh = [x + lean, y - 25];
            for (const q of [-1, 1])
                paint(p, limb([[x + q * 4, y - 1], [hip[0] + q * 4, y - 7], hip], [2.2, 2.4, 2.6]), ramp(lit(hex(k ? '#6c7a5a' : '#475f94'))), { sh: 1, hi: 0 });
            paint(p, limb([hip, sh], [4.4, 5]), ramp(lit(col)), { sh: 2, hi: 1 });
            const lift = 6 + 8 * up;
            for (const q of [-1, 1])
                paint(p, limb([sh, [sh[0] + q * 7, sh[1] + 3 - lift * 0.4], [sh[0] + q * 13, sh[1] + 4 - lift]], [2.2, 2, 1.7]), ramp(lit(hex(k ? '#8d5636' : '#eec1a0'))), { sh: 1, hi: 0 });
            paint(p, ell(round(sh[0] + lean * 0.3), round(sh[1] - 9), 6), ramp(lit(hex(k ? '#8d5636' : '#eec1a0'))), { sh: 1, hi: 0 });
            paint(p, blob([[sh[0] - 7, sh[1] - 9], [sh[0] - 5, sh[1] - 16], [sh[0] + 4, sh[1] - 17], [sh[0] + 7, sh[1] - 10]]), ramp(lit(k ? hex('#ffd23f') : hex('#e0502a'))), { sh: 1, hi: 1 });
        }
    });
    // Close to: a palm's fronds hanging in from the left, spikes of agave to the right.
    for (let k = 0; k < 6; k++) {
        const [x, y, far1] = [c.edge.l - 8, T - 4, 84 + (k % 3) * 20];
        const [ex, ey] = [x + far1 * (1 - k * 0.13), y + 18 + k * 13];
        paint(c.close, limb([[x, y], [x + (ex - x) * 0.6, y + (ey - y) * 0.35], [ex, ey]], [2, 1.4, 0.6]), ramp('#2f6a48'), { sh: 1, hi: 0, line: false });
        for (let q = 0.25; q < 1; q += 0.09) {
            const [a, b] = [x + (ex - x) * q, y + (ey - y) * (q * q * 0.65 + q * 0.35)];
            c.close.line(a, b, a - 2, b + 15 * (1.1 - q), hex(k % 2 ? '#3a8a5c' : '#2f6a48'));
        }
    }
    for (let k = 0; k < 9; k++) {
        const x = c.edge.r - 26 + k * 3;
        paint(c.close, limb([[x, B + 4], [x + (k - 5.5) * 5, B - 24], [x + (k - 5.5) * 10, B - 40 + abs(k - 4) * 5]], [4, 3, 0.6]), ramp(k % 2 ? '#4a7a62' : '#5f9478'), { sh: 1, hi: 1 });
    }
}
// --- the saloon -------------------------------------------------------------------------
export function saloon(c) {
    const { bg, fg, near, L, R, T, B, pal, time } = c;
    const amb = { dawn: [176, 142, 142], day: [226, 200, 168], dusk: [148, 100, 88], night: [104, 72, 74] };
    const h = indoorLight(c, amb);
    const lit = tinter(c);
    c.floor = [[134, 286], [360, 288], [-56, 290], [468, 294]];
    c.wall = [[98, 52], [386, 52], [-48, 52], [698, 58]];
    // --- the frontier, through the doors and the window: painted wider than they are, to slide behind them ---
    c.beyond = 150;
    const PAST = 152;
    const land = (x, w) => {
        const [from, wide] = [x - PAST, w + PAST * 2];
        sky(c, from, 40, wide, 130, { sun: [x + w * 0.6, time === 'day' ? 66 : 122], r: 9, clouds: 4, arc: { x0: -60, x1: 620, hz: 122, top: 58 } });
        const mesa = ramp(mix(hex('#a8543c'), hex(h.far), time === 'day' ? 0.2 : time === 'night' ? 0.84 : 0.5));
        for (const [u, half, tall] of [[-1.7, 24, 32], [-1.2, 15, 24], [-0.8, 22, 38], [-0.34, 20, 26], [0.2, 17, 34], [0.62, 26, 24], [0.98, 16, 40], [1.42, 24, 30], [1.9, 18, 36], [2.4, 26, 26]]) {
            paint(bg, poly([[x + w * u - half - 5, 152], [x + w * u - half, 150 - tall], [x + w * u + half, 150 - tall], [x + w * u + half + 5, 152]]), mesa, { sh: 5, hi: 1, line: false });
            for (let q = 5; q < tall; q += 7)
                bg.rect(x + w * u - half - 1, 150 - tall + q, half * 2 + 3, 1, mesa[1]);
        }
    };
    const flats = (x, w) => {
        const [from, wide] = [x - PAST, w + PAST * 2];
        for (let y = 148; y < 216; y++)
            for (let i = from; i < from + wide; i++)
                bg.set(i, y, tone(tones('#5a2a20', '#8a4630', '#b46a42', '#d89460', '#f0bc84').map((v) => mix(v, hex(h.far), time === 'day' ? 0.08 : time === 'night' ? 0.78 : 0.4)), 0.62 - (y - 148) * 0.003 + (rough(i / 14, y / 4, 6) - 0.5) * 0.7, i, y));
    };
    land(-14, 78);
    land(480, 104);
    distance(c, 0.05);
    c.rate = 0.3;
    flats(-14, 78);
    flats(480, 104);
    // The train: now and then by itself, or for whoever touches the window.
    moved(c, 130, () => {
        c.touch.push({ id: 'train', kind: 'poke', x: 350, y: 90, w: 104, h: 80 });
        within(c, (p, m) => {
            const s = passing(m, 'train', 26, 11, 6);
            if (!Number.isFinite(s))
                return;
            const dim = (v) => mix(hex(v), hex(h.far), time === 'day' ? 0.1 : 0.45);
            const x = 276 + s * 26.5;
            p.rect(296, 155, 212, 1, dim('#3a2620'));
            for (let k = 1; k < 4; k++) {
                p.rect(x - k * 22, 144, 19, 8, dim(['#8a3a3a', '#3a5a6a', '#6a4a2a'][k - 1]));
                for (let q = 3; q < 17; q += 5)
                    p.rect(x - k * 22 + q, 146, 3, 3, isDark(time) ? hex('#ffd27a') : dim('#cfe3ee'));
                for (const q of [4, 14])
                    p.circle(x - k * 22 + q, 153, 2, INK);
            }
            p.rect(x, 146, 20, 6, dim('#2a2630'));
            p.rect(x, 140, 8, 8, dim('#8a2a2a'));
            p.rect(x + 15, 140, 3, 6, dim('#2a2630'));
            for (const q of [4, 10, 16])
                p.circle(x + q, 153, 2, INK);
            for (let k = 0; k < 6; k++)
                flat(p, ell(round(x + 16 - k * 7), round(136 - k * 3 - sin(m.clock * 3 + k)), 2 + k * 0.7), mix(hex(h.cloud), [255, 255, 255], 0.3), 0.7 - k * 0.1);
        });
    });
    // (The cactuses are this side of the line.)
    distance(c, 0.3);
    const cactus = (x, y, s) => {
        const g = ramp(mix(hex('#4a7a4a'), hex(h.far), time === 'day' ? 0.05 : 0.45));
        paint(bg, limb([[x, y], [x, y - s]], [s * 0.1, s * 0.09]), g, { sh: 1, hi: 1 });
        paint(bg, limb([[x, y - s * 0.4], [x - s * 0.26, y - s * 0.44], [x - s * 0.26, y - s * 0.74]], [s * 0.06, s * 0.07, s * 0.06]), g, { sh: 1, hi: 1 });
        paint(bg, limb([[x, y - s * 0.55], [x + s * 0.24, y - s * 0.58], [x + s * 0.24, y - s * 0.86]], [s * 0.06, s * 0.06, s * 0.05]), g, { sh: 1, hi: 1 });
    };
    for (const [x, y, s] of [[-52, 178, 32], [48, 182, 40], [92, 176, 28], [444, 184, 38], [504, 176, 30], [566, 190, 46], [622, 180, 34], [-146, 186, 42], [-104, 176, 30], [140, 184, 36], [186, 178, 30], [352, 180, 34], [398, 176, 28], [676, 186, 42], [716, 177, 30]])
        cactus(x, y, s);
    // --- the room: planks, a rail, faded paper above ---
    const wood = tones('#2c1810', '#4c2c1c', '#74482c', '#9c6a40', '#c8945c');
    const paper = tones('#3c1c24', '#5a2a32', '#7c3e40', '#9c5850', '#bc7a66');
    for (let y = T; y < 216; y++)
        for (let x = L; x < R; x++) {
            if (y < 118) {
                const u = abs(mod(x, 24) - 12);
                const v = mod(y + (mod(floor(x / 24), 2) ? 12 : 0), 24) - 12;
                const motif = abs(u + abs(v) - 7) < 1 || (u < 2 && abs(v) < 3);
                fg.set(x, y, tone(paper, 0.44 + (motif ? 0.2 : 0) + (rough(x / 24, y / 24, 5) - 0.5) * 0.4, x, y));
            }
            else {
                const u = mod(x, 17);
                fg.set(x, y, tone(wood, 0.5 + (rough(x / 2.4, y / 22, 6, 3) - 0.5) * 0.9 - (u < 1 ? 0.36 : 0) + (u === 1 ? 0.16 : 0), x, y));
            }
        }
    paint(fg, box(L - 2, 114, R - L + 4, 6), ramp('#8a5434'), { sh: 1, hi: 1 });
    paint(fg, box(L - 2, 208, R - L + 4, 8), ramp('#4c2c1c'), { sh: 2, hi: 1 });
    boards(c, 216, 140, hex('#9c6a40'), 16);
    // Batwing doors in a doorway: they swing for the beat, or a push.
    moved(c, -50, () => {
        window_(c, 40, 48, 70, 166, hex('#6a3e26'), { bars: [0, 0], sill: false });
        for (let y = 214; y < 222; y++)
            fg.rect(36, y, 78, 1, hex('#5a3420'));
        c.touch.push({ id: 'doors', kind: 'poke', x: 40, y: 108, w: 70, h: 70 });
        c.live.push((p, m) => {
            const s = m.since('doors');
            const push = s < 3 ? sin(s * 6) * (1 - s / 3) * 0.7 : 0;
            const idle = m.on ? swing(m.t) * 0.1 : sin(m.clock * 0.8) * 0.04;
            for (const e of [-1, 1]) {
                const hinge = e < 0 ? 41 : 109;
                const w = 33 * (1 - abs(push + idle * e) * 0.6);
                const x0 = e < 0 ? hinge : hinge - w;
                const skew = (push + idle * e) * 9;
                const door = poly([[hinge, 112], [hinge - e * w, 118 + skew], [hinge - e * w, 172 + skew], [hinge, 176]]);
                paint(p, door, ramp(lit(hex('#9c5f36'))), { sh: 2, hi: 1 });
                for (let y = 122; y < 170; y += 6)
                    p.line(x0 + 4, y + (e < 0 ? 0 : skew), x0 + w - 4, y + (e < 0 ? skew : 0), lit(hex('#5a3420')));
            }
        });
        // Daylight on the boards, in from the street.
        if (time !== 'night') {
            c.lights.push({ x: 90, y: 230, rx: 150, ry: 80, col: h.sun, a: time === 'day' ? 0.7 : 0.55 });
            const light = sunbeam(c, () => ({ x: 42, w: 66, y: 60, foot: [14 + leaning(c, 78), 136 + leaning(c, 78)], end: 296, fade: 0.5 }), h.sun);
            c.live.push((p, m) => {
                light(p, 0.18);
                motes(p, 60, 80, 130, 200, 22, m.clock, h.sun, 0.7, 3.5);
            });
        }
    });
    // --- the bar: a mirror, bottles, somebody polishing the same glass ---
    paint(fg, box(136, 70, 196, 88), ramp('#5a3420'), { sh: 3, hi: 1 });
    paint(fg, poly([[132, 72], [146, 58], [322, 58], [336, 72]]), ramp('#7a4a2c'), { sh: 2, hi: 1 });
    for (let y = 78; y < 150; y++)
        for (let x = 186; x < 282; x++)
            fg.set(x, y, mix(mix(hex('#6a7480'), hex(h.far), 0.3), hex('#c8c4b8'), mod(x + y, 46) < 7 ? 0.45 : 0.08 + (y - 78) * 0.002));
    paint(fg, box(182, 74, 104, 4), ramp('#e3ab3a'), { sh: 1, hi: 1 });
    for (const x of [182, 282])
        paint(fg, box(x, 74, 4, 78), ramp('#e3ab3a'), { sh: 1, hi: 1 });
    const r = rng(c.seed + 4);
    for (const x0 of [142, 290])
        for (const y of [98, 122, 146]) {
            paint(fg, box(x0 - 2, y, 42, 3), ramp('#8a5a38'), { sh: 1, hi: 1 });
            for (let x = x0; x < x0 + 36; x += 6) {
                const col = ramp(mix(hex(['#6fae7a', '#c88a3a', '#8a3a3a', '#d8d0b8', '#5a7aa8'][floor(r() * 5)]), pal.accent, 0.12));
                const tall = 11 + floor(r() * 6);
                paint(fg, box(x, y - tall + 4, 5, tall - 4), col, { sh: 1, hi: 1 });
                fg.rect(x + 1, y - tall, 2, 5, col[1]);
            }
        }
    bigText(fg, 198, 62, 'THE LAST LOOP', hex('#f0c86a'), 1);
    // The mirror has the room's light in it, the middle of the song; the bottles and the gilt have the highs.
    const shine = [142, 290].flatMap((x0) => [98, 122, 146].flatMap((y) => [0, 1, 2, 3, 4, 5].map((k) => [x0 + 1 + k * 6, y - 6 - ((k * 5) % 4)])));
    shine.push([183, 76], [284, 76], [183, 140], [284, 120], [234, 75], [200, 64], [250, 64]);
    c.live.push((p, m) => {
        const at = mod(m.clock * 5, 190) - 40;
        for (let y = 78; y < 150; y++)
            for (let i = 0; i < 26; i++) {
                const x = 186 + at + i - (y - 78) * 0.4;
                if (x >= 186 && x < 282)
                    p.set(x, y, [255, 236, 200], (0.05 + 0.34 * m.mids) * (1 - abs(i - 13) / 13));
            }
        glowAt(p, 234, 112, 62, 44, [255, 206, 140], 0.42 * m.mids);
        glints(p, m, shine, [255, 236, 190]);
    });
    c.live.push((p, m) => {
        // Round and round, whatever happens. Louder, a nod with it.
        const loop = mod(m.on ? m.t / 2 : m.clock * 0.6, 1);
        extra(p, 236, 197, { top: '#e8e2d4', bottom: '#2c2834', skin: '#d9a07a', hair: '#4a2f22', hairStyle: 'short', arms: 'glass', shade: { ambient: c.figure.ambient, rim: c.figure.rim.col, a: 0.5, side: 1 } }, m.t, m.energy > 0.35 ? 0.8 : 0.4, m.pace);
        paint(p, poly([[231, 178], [241, 178], [242, 190], [230, 190]]), ramp(lit(mix(pal.secondary, hex('#5a3a4a'), 0.5))), { sh: 1, hi: 0 });
        const [gx, gy] = [240, 176];
        paint(p, box(gx, gy, 6, 8), ramp(lit(hex('#cfe0e8'))), { sh: 1, hi: 1 });
        p.rect(gx + 2 + round(cos(loop * Math.PI * 2) * 3), gy + 3 + round(sin(loop * Math.PI * 2) * 3), 4, 3, lit(hex('#fff6ea')));
    });
    // (He stands behind it, so the counter goes over him.)
    c.live.push((p, m) => {
        const top = ramp(lit(hex('#a8683c')));
        paint(p, box(122, 186, 222, 7), top, { sh: 2, hi: 1 });
        paint(p, box(128, 193, 210, 29), ramp(lit(hex('#6a3e26'))), { sh: 3, hi: 1 });
        for (let x = 134; x < 330; x += 34) {
            p.rect(x, 198, 26, 18, lit(hex('#4c2c1c')));
            p.rect(x + 1, 199, 24, 1, lit(hex('#9c6a40')));
        }
        p.rect(124, 217, 218, 2, lit(hex('#e3ab3a')));
        for (const [x, w] of [[150, 0], [166, 1], [306, 2]]) {
            // (The bass walks one of them along the bar, and back.)
            const slide = w === 1 ? round(3 * m.bass * (1 + swing(m.t, 2))) : 0;
            paint(p, box(x + slide, 178, 6, 8), ramp(lit(hex('#e8c078'))), { sh: 1, hi: 1 });
            p.rect(x + slide, 177, 6, 2, lit(hex('#fffaf0')));
            drink(p, m, x + slide, 179, 6, lit(hex('#d8902c')));
        }
        glowAt(p, 306, 180, 12, 10, [255, 220, 150], 0.2);
    });
    // Old boards: the bass knocks the dust up out of the gaps between them.
    c.live.push((p, m) => {
        if (!m.on || m.bass < 0.08)
            return;
        for (let k = 0; k < 70; k++) {
            const x = -110 + speck(k, 1, 213) * 700;
            const y = 226 + speck(k, 2, 213) * 62;
            const up = (3 + 10 * speck(k, 3, 213)) * m.bass * (0.45 + 0.55 * m.dip);
            p.rect(x, y - up, k % 4 ? 1 : 2, 1, lit(hex('#f4d8a8')), Math.min(1, 1.1 * m.bass) * (0.5 + 0.4 * speck(k, 4, 213)));
        }
        glowAt(p, 240, 258, 170, 26, [255, 196, 124], 0.16 * m.bass);
    });
    // Lamps on a wagon wheel.
    const wheel = c.is('wheel', time !== 'day');
    c.touch.push({ id: 'wheel', kind: 'flip', x: 190, y: 0, w: 100, h: 44 });
    if (wheel)
        c.lights.push({ x: 240, y: 90, rx: 210, ry: 150, col: [255, 190, 108], a: 1.15 }, { x: 240, y: 264, rx: 180, ry: 60, col: [255, 186, 110], a: 0.7 });
    c.live.push((p, m) => {
        const s = (m.on ? swing(m.t, 2) * (0.6 + 4 * m.bass) : sin(m.clock * 0.6)) + (m.since('wheel') < 2 ? sin(m.since('wheel') * 8) * (2 - m.since('wheel')) * 2 : 0);
        const y = 27;
        const iron = lit(hex('#3a2a28'));
        for (const e of [-1, 1])
            p.line(240, c.T, 240 + e * 38 + s, y, iron);
        const rim = ramp(lit(hex('#7a4a2c')));
        paint(p, ell(round(240 + s), y, 46, 7), rim, { sh: 2, hi: 1 });
        flat(p, ell(round(240 + s), y, 39, 4), mix(rim[0], INK, 0.3));
        for (const a of [0.3, 1.2, 2.1, 2.9])
            p.line(240 + s - cos(a) * 38, y - sin(a) * 4, 240 + s + cos(a) * 38, y + sin(a) * 4, rim[2]);
        for (let k = 0; k < 6; k++) {
            const x = round(240 + s + cos((k / 6) * Math.PI * 2 + 0.5) * 42);
            const yy = round(y + sin((k / 6) * Math.PI * 2 + 0.5) * 6);
            p.rect(x - 1, yy - 7, 3, 6, wheel ? [255, 244, 214] : lit(hex('#e8dcc4')));
            if (!wheel)
                continue;
            p.rect(x, yy - 10 - (m.pulse > 0.5 ? 1 : 0), 1, 3, [255, 214, 120]);
            glowAt(p, x, yy - 8, 16, 14, [255, 190, 100], 0.44 + 0.4 * m.mids);
        }
    });
    // --- the piano that plays without anybody, under the window ---
    moved(c, 130, () => {
        window_(c, 354, 62, 96, 90, hex('#6a3e26'), { bars: [1, 1] });
        curtains(c, 'curtains', 354, 62, 96, 90, mix(pal.primary, hex('#8a2a34'), 0.45));
        const PX = 392;
        paint(fg, box(PX, 168, 72, 56), ramp('#5a3020'), { sh: 4, hi: 1 });
        paint(fg, box(PX - 4, 164, 80, 6), ramp('#7a4a2c'), { sh: 2, hi: 1 });
        fg.rect(PX + 22, 172, 28, 16, hex('#241410'));
        paint(fg, box(PX - 4, 194, 80, 10), ramp('#7a4a2c'), { sh: 2, hi: 1 });
        for (const x of [PX, PX + 66])
            paint(fg, box(x, 204, 6, 22), ramp('#5a3020'), { sh: 1, hi: 1 });
        lamp(c, 'piano-lamp', PX + 20, 164, 'table', mix(pal.accent, hex('#f0d8a0'), 0.55), { a: 0.9 });
        c.touch.push({ id: 'piano', kind: 'poke', x: PX - 4, y: 164, w: 80, h: 60 });
        c.live.push((p, m) => {
            const run = m.t * 3 + (m.since('piano') < 4 ? m.since('piano') * 9 : 0);
            const going = m.on || m.since('piano') < 4;
            p.rect(PX + 24, 173, 24, 14, lit(hex('#f4ecd8')));
            for (let k = 0; k < 12; k++)
                p.rect(PX + 26 + ((k * 7) % 20), 173 + mod(k * 5 - run, 14), 2, 1, lit(hex('#5a4a3a')));
            p.rect(PX - 1, 196, 74, 5, lit(hex('#f6f0e2')));
            for (let k = 0; k < 24; k++) {
                const down = going && speck(k, floor(run * 0.7), 3) > 0.8;
                if (down)
                    p.rect(PX - 1 + k * 3, 197, 3, 4, mix(lit(hex('#d8c8a8')), pal.accent, 0.8 * m.mids));
                if (k % 7 !== 2 && k % 7 !== 6)
                    p.rect(PX + 1 + k * 3, 196 + (down ? 1 : 0), 1, 3, INK);
            }
            if (going)
                for (let k = 0; k < 3; k++) {
                    const a = mod(m.t * 0.5 + k / 3, 1);
                    const [nx, ny] = [round(PX + 20 + k * 14 + sin(a * 5) * 4), round(160 - a * 26)];
                    const col = vivid(pal.accent, 0.72);
                    p.rect(nx, ny + 4, 3, 2, col, 1 - a);
                    p.rect(nx + 2, ny - 1, 1, 6, col, 1 - a);
                    p.rect(nx + 3, ny - 1, 2, 2, col, 1 - a);
                }
        });
    });
    // --- to the left: a stove with its door ajar, a pair of horns over it all, and a card table ---
    const SX = -104;
    shadow(fg, SX, 232, 30, 0.3);
    paint(fg, box(SX - 5, T, 10, 166 - T), ramp('#34303a'), { sh: 3, hi: 1 });
    for (const y of [40, 104, 158])
        paint(fg, box(SX - 7, y, 14, 4), ramp('#4a4450'), { sh: 1, hi: 1 });
    for (const e of [-1, 1])
        paint(fg, limb([[SX + e * 13, 220], [SX + e * 19, 232]], [2.6, 2]), ramp('#34303a'), { sh: 1, hi: 1 });
    paint(fg, blob([[SX - 12, 168], [SX + 12, 168], [SX + 23, 190], [SX + 22, 210], [SX + 14, 224], [SX - 14, 224], [SX - 22, 210], [SX - 23, 190]]), ramp('#3c3742'), { sh: 6, hi: 2 });
    paint(fg, ell(SX, 167, 16, 4), ramp('#4a4450'), { sh: 1, hi: 1 });
    paint(fg, box(SX - 25, 206, 50, 4), ramp('#4a4450'), { sh: 1, hi: 1 });
    c.touch.push({ id: 'stove', kind: 'poke', x: SX - 24, y: 160, w: 48, h: 72 });
    c.lights.push({ x: SX, y: 210, rx: 130, ry: 90, col: [255, 140, 66], a: time === 'day' ? 0.5 : 1.1 });
    c.live.push((p, m) => {
        const s = m.since('stove');
        const heat = 0.5 + 0.2 * sin(m.clock * 5) * sin(m.clock * 3.1) + 0.3 * m.bass + (s < 2 ? 1 - s / 2 : 0);
        paint(p, box(SX - 10, 184, 20, 17), ramp(lit(hex('#4a4450'))), { sh: 1, hi: 1 });
        for (let j = 0; j < 12; j++)
            for (let i = 0; i < 16; i++) {
                const v = rough(i / 3, (j + m.clock * 14) / 5, 4, 2) * (0.7 + 0.6 * heat) - (11 - j) * 0.045;
                p.set(SX - 8 + i, 187 + j, v > 0.62 ? [255, 236, 150] : v > 0.44 ? [255, 160, 60] : v > 0.26 ? [206, 66, 34] : [70, 22, 22]);
            }
        for (const q of [-3, 2])
            p.rect(SX + q, 187, 1, 12, lit(hex('#2a2630')));
        glowAt(p, SX, 194, 46, 36, [255, 140, 60], 0.24 + 0.3 * min(1, heat) + 0.2 * m.bass);
        glowAt(p, SX, 236, 80, 14, [255, 150, 80], 0.5 * m.bass);
        if (s < 1.6)
            for (let k = 0; k < 9; k++) {
                const v = s * (0.7 + (k % 3) * 0.3);
                if (v < 1)
                    p.rect(SX + (speck(k, 1, 5) - 0.5) * 50 * v, 190 - v * 46, 1, 1, [255, 200, 110], 1 - v);
            }
    });
    moved(c, -168, () => {
        const horn = ramp('#e8dcc4');
        for (const e of [-1, 1]) {
            paint(fg, limb([[e * 7, 70], [e * 26, 70], [e * 37, 60], [e * 40, 46]], [4, 3.6, 2.6, 0.8]), horn, { sh: 2, hi: 1 });
            fg.line(e * 38, 56, e * 40, 46, hex('#4a3a34'));
        }
        paint(fg, blob([[-10, 66], [0, 62], [10, 66], [9, 78], [5, 92], [0, 95], [-5, 92], [-9, 78]]), horn, { sh: 3, hi: 1 });
        for (const e of [-1, 1]) {
            flat(fg, ell(e * 5, 76, 2, 3), hex('#3a2a28'));
            fg.rect(e * 2 - (e < 0 ? 1 : 0), 88, 2, 4, hex('#7a6a58'));
        }
    });
    // The table's been left in a hurry, but for whoever's dozing at it. (A loud part, or a nudge, and the hat comes up.)
    moved(c, -238, () => {
        let up = false;
        c.touch.push({ id: 'cowboy', kind: 'poke', x: 62, y: 224, w: 34, h: 34 });
        c.live.push((p, m) => {
            up = m.energy > (up ? 0.4 : 0.6);
            const awake = up || m.since('cowboy') < 5;
            const br = awake ? 0 : round(0.5 + 0.5 * sin(m.clock * 1.3));
            extra(p, 80, 270 + br, { top: '#5a6a8a', bottom: '#3a3a4a', skin: '#d9a07a', hair: '#6a4028', hairStyle: 'short', arms: 'fold', shade: { ambient: c.figure.ambient, rim: [255, 150, 80], a: 0.5, side: 1 } }, awake ? m.t : 0, awake ? 0.6 * m.energy : 0);
            const y = 270 + br - (awake ? 40 : 33);
            const felt = ramp(lit(hex('#7a5a3a')));
            paint(p, blob([[72, y], [73, y - 9], [78, y - 11], [81, y - 9], [84, y - 11], [88, y - 8], [88, y]]), felt, { sh: 2, hi: 1 });
            p.rect(72, y - 2, 17, 2, lit(vivid(pal.accent, 0.45)));
            paint(p, ell(80, y + 1, 16, 3), felt, { sh: 1, hi: 1 });
            if (!awake)
                snooze(p, 98, y - 6, m.clock);
        });
        // (It stands in front of him.)
        shadow(near, 78, 292, 38, 0.24);
        paint(near, box(75, 266, 6, 26), ramp('#5a3420'), { sh: 1, hi: 1 });
        paint(near, ell(78, 262, 38, 9), ramp('#7a4a2c'), { sh: 2, hi: 1 });
        paint(near, ell(78, 260, 33, 7), ramp('#3f7a56'), { sh: 1, hi: 0 });
        for (const [x, y, k] of [[62, 257, 0], [70, 260, 1], [90, 257, 0], [98, 260, 1], [80, 263, 0]]) {
            near.rect(x, y, 6, 4, hex('#fbf6ea'));
            near.rect(x + 2, y + 1, 2, 2, k ? INK : hex('#c8303a'));
        }
        for (let k = 0; k < 4; k++)
            paint(near, ell(84, 256 - k * 2, 4, 1.6), ramp([pal.accent, pal.primary, pal.secondary, hex('#f4ecd8')][k]), { sh: 0, hi: 0 });
    });
    // --- to the right: a tall clock that only ever goes round the same few minutes ---
    moved(c, 654, () => {
        const oak = ramp('#6a3c22');
        shadow(fg, 0, 222, 24, 0.26);
        paint(fg, box(-17, 128, 34, 76), oak, { sh: 3, hi: 1 });
        paint(fg, box(-21, 200, 42, 22), oak, { sh: 3, hi: 1 });
        paint(fg, box(-20, 88, 40, 42), oak, { sh: 3, hi: 1 });
        paint(fg, poly([[-23, 89], [-14, 80], [-4, 84], [0, 74], [4, 84], [14, 80], [23, 89]]), ramp('#8a5434'), { sh: 1, hi: 1 });
        paint(fg, box(-10, 136, 20, 58), ramp('#e3ab3a'), { sh: 1, hi: 1 });
        fg.rect(-8, 138, 16, 54, hex('#241410'));
        c.touch.push({ id: 'clock', kind: 'poke', x: -22, y: 74, w: 44, h: 148 });
        c.live.push((p, m) => {
            const s = m.since('clock');
            paint(p, ell(0, 109, 15), ramp(lit(hex('#e3ab3a'))), { sh: 1, hi: 1 });
            flat(p, ell(0, 109, 12), lit(hex('#fbf3dc')));
            for (let k = 0; k < 12; k++)
                p.set(cos((k * Math.PI) / 6) * 10, 109 + sin((k * Math.PI) / 6) * 10, INK);
            // Eight beats round, and back to where it was; touched, it runs backwards.
            const a = (m.roll / 8) * Math.PI * 2 - (s < 2 ? (2 - s) ** 2 * 5 : 0) - Math.PI / 2;
            p.line(0, 109, cos(a) * 9, 109 + sin(a) * 9, INK);
            p.line(0, 109, cos(a / 12 - 1) * 6, 109 + sin(a / 12 - 1) * 6, lit(hex('#a8303a')));
            const w = (m.on ? swing(m.t) : sin(m.clock * 3)) * 5;
            p.line(0, 138, w, 176, lit(hex('#c89a4a')));
            paint(p, ell(round(w), 178, 4), ramp(lit(hex('#f0c86a'))), { sh: 1, hi: 1 });
        });
    });
    // Wanted: whoever this is.
    moved(c, 40, () => {
        paint(fg, box(334, 128, 14, 20), ramp('#ecd9a8'), { sh: 1, hi: 0 });
        fg.rect(336, 130, 10, 2, INK);
        fg.rect(338, 134, 6, 6, hex('#b08a5a'));
        fg.rect(337, 133, 8, 2, hex('#5a3a26'));
        fg.rect(336, 143, 10, 1, hex('#8a6a44'));
    });
    // Close to: the back of a chair to the left, the foot of the stairs to the right.
    const [cl, cr] = [c.edge.l, c.edge.r];
    const seat = ramp('#6a4028');
    for (const e of [18, 66])
        paint(c.close, limb([[cl + e, B + 4], [cl + e + (e < 40 ? 3 : -3), B - 62]], [3.6, 3]), seat, { sh: 2, hi: 1 });
    paint(c.close, limb([[cl + 21, B - 62], [cl + 42, B - 74], [cl + 63, B - 62]], [3.4, 4, 3.4]), seat, { sh: 2, hi: 1 });
    for (const e of [32, 42, 52])
        paint(c.close, limb([[cl + e, B - 14], [cl + e, B - 68]], [1.6, 1.6]), seat, { sh: 1, hi: 0 });
    paint(c.close, limb([[cl + 18, B - 14], [cl + 66, B - 14]], [3, 3]), seat, { sh: 1, hi: 1 });
    paint(c.close, box(cr - 40, B - 84, 16, 90), seat, { sh: 5, hi: 1 });
    paint(c.close, ell(cr - 32, B - 92, 9), seat, { sh: 3, hi: 1 });
    paint(c.close, limb([[cr - 26, B - 70], [cr + 10, B - 96]], [4, 4]), seat, { sh: 2, hi: 1 });
    for (const e of [12, 0])
        paint(c.close, box(cr - e, B - 74 - (12 - e) * 0.7, 5, 90), seat, { sh: 2, hi: 0 });
}
// --- the nursery --------------------------------------------------------------------------
export function nursery(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = indoorLight(c, { dawn: [196, 170, 196], day: [246, 238, 232], dusk: [160, 124, 150], night: [92, 84, 136] });
    const lit = tinter(c);
    c.floor = [[132, 290], [360, 290], [-16, 294], [434, 292]];
    c.wall = [[168, 46], [358, 60], [-66, 58], [648, 60]];
    const stars = [];
    // The window: hills a long way down, and clouds going by; more of them than shows, to slide past as we look round.
    c.beyond = 150;
    c.rate = 0.06;
    sky(c, -136, 34, 416, 108, { sun: [96, time === 'day' ? 54 : 66], r: 10, clouds: 7, stars: 1.6, arc: { x0: 10, x1: 134, top: 82 } });
    hills(bg, -136, 280, 128, 144, 10, mix(hex('#6f9a72'), hex(HOURS[time].far), 0.5), 2, 1);
    c.liveBg.push((p, m) => {
        for (let k = 0; k < 4; k++) {
            const x = -160 + mod(m.clock * (2.4 + (k % 2)) + k * 118, 456);
            const y = 84 + (k % 2) * 24;
            const col = mix(hex(h.cloud), [255, 255, 255], 0.2);
            for (const [a, b, q] of [[0, 0, 6], [8, -3, 8], [17, 0, 6]])
                flat(p, ell(round(x + a), round(y + b), q), col, 0.8);
        }
    });
    // Paper: a night sky that never gets quite dark, stars and small moons.
    const wall = mix(hex('#6a66b0'), pal.secondary, 0.14);
    const wr = ramp(time === 'day' ? mix(wall, [255, 255, 255], 0.14) : wall);
    fg.rect(L, T, R - L, 220 - T, wr[2]);
    for (let y = floor(T / 26) * 26, j = 0; y < 158; y += 26, j++)
        for (let x = floor(L / 34) * 34 + (mod(j, 2) ? 17 : 0); x < R; x += 34) {
            if (mod(x / 17 + j, 5) < 1) {
                flat(fg, ell(round(x + 8), y + 8, 4), hex('#f4e8c0'), 0.75);
                flat(fg, ell(round(x + 10), y + 7, 3), wr[2]);
                continue;
            }
            if (x > -120 && x < 600)
                stars.push([x + 8, y + 8]);
            for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]])
                fg.set(x + 8 + a, y + 8 + b, mix(wr[4], [255, 246, 214], 0.5), abs(a) + abs(b) > 1 ? 0.6 : 1);
        }
    fg.rect(L, 160, R - L, 56, mix(wr[1], wr[2], 0.4));
    for (let x = floor(L / 14) * 14; x < R; x += 14)
        fg.rect(x, 162, 1, 52, wr[1]);
    paint(fg, box(L - 2, 156, R - L + 4, 5), ramp('#f4ece4'), { sh: 1, hi: 1 });
    paint(fg, box(L - 2, 210, R - L + 4, 8), ramp('#f4ece4'), { sh: 2, hi: 1 });
    boards(c, 218, 146, hex('#c8a27a'), 16);
    moved(c, -20, () => {
        window_(c, 40, 34, 104, 108, hex('#f4ece4'));
        curtains(c, 'curtains', 40, 34, 104, 108, mix(hex('#ffb8d0'), pal.primary, 0.3));
        c.lights.push({ x: 150, y: 210, rx: 180, ry: 120, col: h.sun, a: time === 'night' ? 0.25 : 0.5 });
        const light = sunbeam(c, () => ({ x: 46, w: 92, y: 40, foot: [30 + leaning(c, 80), 156 + leaning(c, 80)], end: 296, fade: 0.55 }), h.sun, { curtain: 'curtains', moon: 0.45 });
        c.live.push((p, m) => {
            light(p, 0.2);
            motes(p, 60, 60, 150, 220, 18, m.clock, h.sun, 0.6, 2.5);
        });
    });
    /** Where something hangs or stands in front of the paper. */
    const hides = (x, y) => (x > -4 && x < 140 && y > 20) || (x > 194 && x < 306 && y > 62 && y < 122) || (y > 138 && x > 330) || (x > 470 && x < 560 && y < 80) || (x > -224 && x < -124 && y > 90) || (x > 606 && y > 118);
    // The stars on the paper come out one by one with the highs, and go in again: very softly.
    c.live.push((p, m) => {
        if (m.highs > 0.05)
            for (const [k, [x, y]] of stars.entries()) {
                if (hides(x, y))
                    continue;
                const v = min(1, 1.3 * m.highs) * max(0, sin(m.clock * 0.7 + k * 2.4)) ** 2;
                if (v < 0.12)
                    continue;
                for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]])
                    p.set(x + a, y + b, [255, 248, 214], v * (abs(a) + abs(b) > 1 ? 0.5 : 0.95));
                glowAt(p, x, y, 8, 8, [255, 236, 180], 0.4 * v);
            }
    });
    // A shelf of friends.
    moved(c, 16, () => {
        paint(fg, box(182, 104, 104, 5), ramp('#f4ece4'), { sh: 1, hi: 1 });
        for (const x of [190, 276])
            fg.rect(x, 109, 3, 7, hex('#d8cabc'));
        const r = rng(c.seed + 8);
        for (let x = 186; x < 214;) {
            const w = 4 + floor(r() * 3);
            const t = 14 + floor(r() * 9);
            paint(fg, box(x, 104 - t, w, t), ramp(mix(BOOKS[floor(r() * 7)], [255, 255, 255], 0.25)), { sh: 1, hi: 1 });
            x += w;
        }
        // They sit up when it's loud, and one of them waves if you touch it.
        c.touch.push({ id: 'bears', kind: 'poke', x: 216, y: 74, w: 68, h: 34 });
        c.live.push((p, m) => {
            for (const [k, [x0, col, ear]] of [[226, '#5a8ac8', 1], [248, '#c89a6a', 0], [270, '#f0e6da', 2]].entries()) {
                // (The bass rocks them from side to side, all together.)
                const x = x0 + (m.on ? round(swing(m.t, 2) * 2.4 * m.bass) : 0);
                const s = m.since('bears') - k * 0.15;
                const hop = s > 0 && s < 0.5 ? round(6 * sin((s / 0.5) * Math.PI)) : m.on ? round(1.4 * (1 - dip(m.t))) : 0;
                const f = ramp(lit(hex(col)));
                const y = 104 - hop;
                paint(p, blob([[x - 7, y], [x - 6, y - 10], [x, y - 13], [x + 6, y - 10], [x + 7, y]]), f, { sh: 2, hi: 1 });
                for (const e of [-1, 1]) {
                    paint(p, ear === 2 ? limb([[x + e * 4, y - 24], [x + e * 5, y - 34]], [2.4, 1.8]) : ear === 1 ? poly([[x + e * 2, y - 26], [x + e * 9, y - 25], [x + e * 8, y - 33]]) : ell(x + e * 6, y - 26, 3), f, { sh: 1, hi: 0 });
                    paint(p, ell(x + e * 5, y - 1, 3, 2), f, { sh: 0, hi: 1 });
                }
                paint(p, ell(x, y - 19, 8, 7), f, { sh: 2, hi: 1 });
                for (const e of [-3, 3])
                    p.rect(x + e - 1, y - 20, 2, 2, INK);
                p.rect(x - 1, y - 17, 3, 2, lit(hex('#3a2a34')));
            }
        });
    });
    // --- to the right: the mobile over the crib ---
    moved(c, 130, () => {
        c.touch.push({ id: 'mobile', kind: 'poke', x: 338, y: 24, w: 92, h: 62 });
        c.live.push((p, m) => {
            const x = 384;
            const spin = m.t * 0.32 + (m.since('mobile') < 6 ? (6 - m.since('mobile')) ** 2 * -0.14 : 0) + (m.on ? 0 : m.clock * 0.1);
            p.rect(x, c.T, 1, 34 - c.T, lit(hex('#e8e0ec')));
            paint(p, ell(x, 34, 5, 3), ramp(lit(hex('#f4ece4'))), { sh: 1, hi: 1 });
            const hung = [0, 1, 2, 3, 4].map((k) => ({ k, a: spin + (k / 5) * Math.PI * 2 })).sort((a, b) => sin(a.a) - sin(b.a));
            for (const { k, a } of hung) {
                const [ex, ey] = [x + cos(a) * 36, 37 + sin(a) * 5];
                const bob = m.on ? swing(m.t + k) * 2.4 * m.energy : sin(m.clock + k) * 0.8;
                const yy = round(ey + 17 + (k % 2) * 7 + bob);
                const xx = round(ex);
                p.line(x, 34, ex, ey, lit(hex('#e8e0ec')));
                p.line(ex, ey, ex, yy - 4, lit(hex('#e8e0ec')));
                const col = ramp(lit([hex('#ffd23f'), hex('#a8c8e8'), hex('#ffb8d0'), hex('#f4ecd8'), vivid(pal.accent, 0.68)][k]));
                if (k === 0 || k === 4)
                    paint(p, poly([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((q) => [xx + cos(q * 0.628 - 1.57) * (q % 2 ? 3 : 7), yy + sin(q * 0.628 - 1.57) * (q % 2 ? 3 : 7)])), col, { sh: 1, hi: 1 });
                else if (k === 3)
                    paint(p, ell(xx, yy, 6).and((i, j) => (i - xx - 3) ** 2 + (j - yy + 1) ** 2 > 22), col, { sh: 1, hi: 1 });
                else
                    paint(p, ell(xx - 4, yy, 4).or(ell(xx + 1, yy - 2, 5)).or(ell(xx + 6, yy, 4)), col, { sh: 1, hi: 1 });
            }
        });
    });
    // --- the crib, and who's in it ---
    moved(c, 130, () => {
        const [CX, CY, CW] = [322, 164, 128];
        const white = ramp('#f6efe8');
        for (let x = CX + 4; x < CX + CW - 2; x += 9)
            fg.rect(x, CY - 2, 3, 50, white[1]);
        paint(fg, box(CX, CY - 6, CW, 5), white, { sh: 1, hi: 1 });
        c.touch.push({ id: 'baby', kind: 'poke', x: CX + 8, y: CY + 4, w: 100, h: 40 });
        c.live.push((p, m) => {
            const s = m.since('baby');
            const awake = s < 5;
            const br = sin(m.clock * 1.4) * 0.9;
            paint(p, blob([[CX + 5, CY + 42], [CX + 6, CY + 28], [CX + 40, CY + 25 - br], [CX + 92, CY + 25 - br], [CX + CW - 6, CY + 32], [CX + CW - 5, CY + 42]]), ramp(lit(mix(pal.primary, [255, 255, 255], 0.35))), { sh: 3, hi: 1 });
            paint(p, blob([[CX + 5, CY + 34], [CX + 8, CY + 22], [CX + 30, CY + 21], [CX + 34, CY + 33]]), ramp(lit(hex('#fffaf4'))), { sh: 2, hi: 1 });
            const hy = CY + 17 - (awake ? 7 + (s < 0.5 ? 3 * sin(s * 6.28) : 0) : 0);
            paint(p, ell(CX + 23, round(hy), 10, 9), ramp(lit(hex('#eec1a0'))), { sh: 2, hi: 0 });
            paint(p, blob([[CX + 15, hy - 6], [CX + 20, hy - 11], [CX + 26, hy - 13], [CX + 25, hy - 9], [CX + 31, hy - 6]]), ramp(lit(hex('#c8783a'))), { sh: 1, hi: 1 });
            for (const e of [-4, 4])
                p.rect(CX + 22 + e, hy + (awake ? -1 : 2), 2 + (awake ? 0 : 1), awake ? 3 : 1, INK);
            p.rect(CX + 21, hy + 5, awake ? 4 : 3, awake ? 2 : 1, lit(hex('#a84a58')));
            if (!awake)
                for (const o of [0, 1.1])
                    snooze(p, CX + 38, CY + 6, m.clock + o);
            // The near side of the crib, over the blankets.
            const w = ramp(lit(hex('#f6efe8')));
            paint(p, box(CX - 4, CY + 6, CW + 8, 5), w, { sh: 1, hi: 1 });
            for (let x = CX + 2; x < CX + CW; x += 9) {
                p.rect(x, CY + 11, 3, 40, w[2]);
                p.rect(x + 2, CY + 11, 1, 40, w[1]);
            }
            paint(p, box(CX - 4, CY + 50, CW + 8, 6), w, { sh: 1, hi: 1 });
        });
        for (const x of [CX - 5, CX + CW]) {
            paint(fg, box(x, CY - 12, 6, 82), white, { sh: 2, hi: 1 });
            paint(fg, ell(x + 3, CY - 14, 4), white, { sh: 1, hi: 1 });
        }
        shadow(fg, CX + 64, CY + 70, 70, 0.18);
    });
    // A moon for a night light, on a chest; a machine that makes the sea.
    moved(c, 72, () => {
        paint(fg, box(262, 170, 48, 50), ramp('#d8b48a'), { sh: 3, hi: 1 });
        for (const y of [186, 203]) {
            fg.rect(264, y, 44, 1, hex('#a07c58'));
            fg.rect(283, y - 7, 6, 2, hex('#f4ece4'));
        }
        const moon = c.is('moon', isDark(time));
        c.touch.push({ id: 'moon', kind: 'flip', x: 264, y: 142, w: 24, h: 28 });
        if (moon)
            c.lights.push({ x: 276, y: 160, rx: 150, ry: 120, col: [255, 208, 132], a: 1.1 }, { x: 250, y: 270, rx: 140, ry: 50, col: [255, 200, 130], a: 0.6 });
        c.live.push((p, m) => {
            const col = moon ? mix([255, 214, 132], [255, 250, 220], 0.3 + 0.5 * m.mids) : lit(hex('#f0e4c8'));
            paint(p, ell(276, 157, 11).and((x, y) => (x - 281) ** 2 + (y - 154) ** 2 > 70), ramp(col), { sh: moon ? 0 : 2, hi: 1, line: !moon });
            p.rect(270, 168, 12, 2, lit(hex('#a07c58')));
            glowAt(p, 274, 157, 44, 38, [255, 206, 120], moon ? 0.42 + 0.26 * m.mids : 0.2 * m.mids);
            paint(p, box(292, 160, 14, 10), ramp(lit(hex('#e8eef4'))), { sh: 2, hi: 1 });
            for (let k = 0; k < 5; k++)
                p.rect(294 + k * 2, 165 - round((1.5 + 2 * (m.on ? m.mids : 0.4)) * (0.5 + 0.5 * sin(k * 1.3 + m.clock * 3))), 1, 2, hex('#6ab4e8'));
            glowAt(p, 299, 164, 26, 18, [130, 200, 255], 0.12 + 0.3 * m.mids);
        });
    });
    // Somewhere to rock: it does, by itself, a very little.
    moved(c, -150, () => {
        c.touch.push({ id: 'chair', kind: 'poke', x: 46, y: 176, w: 74, h: 80 });
        shadow(fg, 84, 262, 38, 0.2);
        c.live.push((p, m) => {
            const s = m.since('chair');
            const a = (m.on ? swing(m.t, 2) * (0.8 + 2.6 * m.bass) : sin(m.clock * 0.9) * 1.2) + (s < 4 ? sin(s * 4) * (4 - s) * 1.6 : 0);
            const w = ramp(lit(hex('#b98552')));
            const cu = ramp(lit(mix(pal.accent, hex('#f0dce8'), 0.4)));
            paint(p, limb([[52, 256 + a * 0.6], [70, 261], [98, 261], [116, 256 - a * 0.6]], [2, 2.2, 2.2, 2]), w, { sh: 1, hi: 1 });
            for (const x of [64, 104])
                paint(p, limb([[x, 258], [x + a * 0.4, 230]], [2, 2]), w, { sh: 1, hi: 1 });
            paint(p, blob([[60 + a * 1.6, 180], [70 + a * 1.6, 174], [92 + a * 1.6, 174], [101 + a * 1.6, 181], [103 + a * 0.6, 228], [60 + a * 0.6, 228]]), cu, { sh: 4, hi: 2 });
            for (const x of [73, 89])
                p.line(x + a * 1.5, 180, x + a * 0.7, 222, cu[1]);
            paint(p, blob([[54 + a * 0.4, 236], [56 + a * 0.4, 224], [108 + a * 0.4, 224], [112 + a * 0.4, 236]]), cu, { sh: 2, hi: 2 });
            for (const e of [52, 107])
                paint(p, box(round(e + a * 0.8), 208, 7, 5), w, { sh: 1, hi: 1 });
            paint(p, blob([[96 + a, 212], [112 + a, 214], [114 + a, 240], [98 + a, 238]]), ramp(lit(mix(pal.secondary, [255, 255, 255], 0.35))), { sh: 2, hi: 1 });
        });
    });
    // A rug like a cloud, blocks, a ball.
    const rug = ell(200, 282, 24, 9).or(ell(236, 279, 40, 13)).or(ell(276, 283, 28, 9));
    paint(fg, rug, ramp(mix(hex('#e8e2f4'), pal.secondary, 0.12)), { sh: 3, hi: 1 });
    for (const [x, y, col, s] of [[24, 262, '#ff7a6b', 'A'], [36, 262, '#4a90d8', 'B'], [30, 251, '#ffd23f', 'C']]) {
        paint(fg, box(x, y, 11, 11), ramp(col), { sh: 2, hi: 1 });
        fg.text(x + 4, y + 3, s, [255, 255, 255]);
    }
    for (let x = 772; x < R; x += 96)
        plant(fg, x, 222, 34, pal.accent, hex('#6fb06a'), x);
    for (let x = -292; x > L; x -= 96)
        plant(fg, x, 222, 34, pal.primary, hex('#6fb06a'), x);
    // --- further left: a tent to hide in, and somebody with a book in there already ---
    moved(c, -174, () => {
        const cloth = ramp(mix(hex('#f6ead8'), pal.accent, 0.1));
        const on = c.is('tent', time !== 'day');
        c.touch.push({ id: 'tent', kind: 'flip', x: -42, y: 104, w: 84, h: 124 });
        shadow(fg, 0, 228, 46, 0.2);
        for (const e of [-1, 1])
            paint(fg, limb([[e * 6, 122], [e * -7, 98]], [1.5, 1.5]), ramp('#b98552'), { sh: 1, hi: 1 });
        const side = poly([[0, 110], [6, 112], [43, 228], [-43, 228], [-6, 112]]);
        paint(fg, side, cloth, { sh: 5, hi: 2 });
        for (let y = 122; y < 226; y += 13)
            for (let x = -36 + (mod(y, 2) ? 7 : 0); x < 40; x += 14)
                if (side.has(x - 3, y) && side.has(x + 3, y)) {
                    fg.rect(x - 1, y, 3, 1, mix(pal.primary, cloth[2], 0.35));
                    fg.rect(x, y - 1, 1, 3, mix(pal.primary, cloth[2], 0.35));
                }
        const way = poly([[0, 142], [25, 228], [-25, 228]]);
        flat(fg, way, hex(on ? '#a8683c' : '#4a3a5a'));
        for (const e of [-1, 1])
            paint(fg, poly([[0, 142], [e * 25, 228], [e * 33, 228], [e * 26, 186]]), ramp(mix(pal.primary, [255, 255, 255], 0.3)), { sh: 2, hi: 1 });
        if (on)
            c.lights.push({ x: 0, y: 206, rx: 120, ry: 90, col: [255, 196, 116], a: 0.95 });
        c.live.push((p, m) => {
            // A fox, reading. (Its ears go up when it's loud.)
            if (on)
                for (let y = 160; y < 228; y++)
                    for (let x = -20; x < 21; x++)
                        if (way.has(x, y) && way.has(x - 1, y) && way.has(x + 1, y))
                            p.set(x, y, mix([232, 140, 70], [255, 222, 140], max(0, min(1, (y - 160) / 60 + 0.12 * m.pulse))));
            const fur = ramp(on ? hex('#d8703a') : lit(hex('#b8603a')));
            const nod = m.on ? round(1.4 * m.pulse) : 0;
            const ear = 6 + 4 * m.energy;
            paint(p, blob([[-9, 228], [-9, 214], [0, 208], [9, 214], [9, 228]]), fur, { sh: 2, hi: 1 });
            for (const e of [-1, 1])
                paint(p, poly([[e * 2, 199 + nod], [e * 9, 201 + nod], [e * 9, 200 + nod - ear]]), fur, { sh: 0, hi: 0 });
            paint(p, blob([[-10, 201 + nod], [0, 196 + nod], [10, 201 + nod], [5, 209 + nod], [0, 212 + nod], [-5, 209 + nod]]), fur, { sh: 1, hi: 1 });
            p.rect(-3, 207 + nod, 7, 3, on ? [255, 240, 214] : lit(hex('#f4e8d8')));
            for (const e of [-5, 4])
                p.rect(e, 203 + nod, 2, 2, INK);
            p.rect(-1, 208 + nod, 2, 2, INK);
            for (const e of [-1, 1])
                paint(p, poly([[0, 219], [e * 11, 216], [e * 11, 225], [0, 228]]), ramp(on ? [250, 240, 220] : lit([240, 230, 214])), { sh: 1, hi: 0 });
            if (on)
                glowAt(p, 0, 204, 40, 40, [255, 200, 120], 0.2 + 0.24 * m.mids);
            // Little lights up its seams: the highs.
            for (let k = 0; k < 14; k++) {
                const v = (k >> 1) / 7;
                const x = (k % 2 ? 1 : -1) * (9 + v * 31);
                const col = [hex('#ffd884'), hex('#ffb8d0'), hex('#a8e0f0')][k % 3];
                const bright = on ? (m.on ? 0.45 + 0.15 * (mod(k + floor(m.t), 3) ? 0 : 1) + 0.4 * m.highs : 0.8) : 0.2;
                p.rect(x - 1, 124 + v * 100, 2, 2, mix(lit(hex('#8a8296')), col, bright));
                if (on)
                    glowAt(p, x, 125 + v * 100, 7, 7, col, 0.45 * bright);
            }
        });
    });
    // --- further right: a dolls' house with its own evenings, and a train that goes round and round ---
    moved(c, 652, () => {
        const [wood, roof] = [ramp(mix(hex('#f4d8d0'), pal.secondary, 0.12)), ramp(mix(pal.primary, hex('#c8505a'), 0.4))];
        shadow(fg, 0, 224, 40, 0.2);
        paint(fg, box(-33, 162, 66, 60), wood, { sh: 4, hi: 1 });
        paint(fg, box(17, 130, 9, 22), ramp('#c8806a'), { sh: 1, hi: 1 });
        paint(fg, poly([[-41, 164], [0, 126], [41, 164]]), roof, { sh: 5, hi: 2 });
        for (let j = 0; j < 4; j++)
            for (let x = -34 + j * 8 + (j % 2) * 4; x < 34 - j * 8; x += 8)
                fg.rect(x, 158 - j * 7, 5, 1, roof[1]);
        fg.rect(-32, 190, 64, 3, [255, 250, 244]);
        paint(fg, box(-7, 199, 14, 23), ramp('#5a8ac8'), { sh: 1, hi: 1 });
        fg.rect(3, 210, 2, 2, hex('#ffd884'));
        const panes = [[-26, 169], [-7, 169], [12, 169], [-27, 199], [13, 199], [-5, 142]];
        c.lights.push({ x: 0, y: 200, rx: 110, ry: 80, col: [255, 206, 130], a: isDark(time) ? 0.8 : 0.15 });
        c.touch.push({ id: 'house', kind: 'poke', x: -41, y: 126, w: 82, h: 96 });
        c.live.push((p, m) => {
            const s = m.since('house');
            panes.forEach(([x, y], k) => {
                // Someone's always going from room to room.
                const on = s < 3 || mod(floor((m.on ? m.t : m.clock) / 2) + k * 5, 6) < (isDark(time) ? 4 : 2);
                const w = k === 5 ? 10 : 14;
                paint(p, box(x, y, w, 15 - (k === 5 ? 3 : 0)), ramp(on ? [255, 214, 130] : lit(hex('#6a7aa8'))), { sh: 0, hi: 1 });
                p.rect(x + (w >> 1), y + 1, 1, 12, lit([255, 250, 244]));
                if (on)
                    glowAt(p, x + 7, y + 7, 15, 14, [255, 206, 120], isDark(time) ? 0.4 : 0.18);
                if (s < 3 && (k + floor(s * 5)) % 3 === 0)
                    p.rect(x + 3, y + 7, 4, 6, INK);
            });
        });
    });
    const [OX, OY, OW, OH] = [540, 277, 68, 14];
    for (let k = 0; k < 44; k++) {
        const a = (k / 44) * Math.PI * 2;
        fg.line(OX + cos(a) * (OW - 4), OY + sin(a) * (OH - 2), OX + cos(a) * (OW + 4), OY + sin(a) * (OH + 2), hex('#5a3a34'));
    }
    for (const [e, col] of [[-2, '#5a3a34'], [2, '#5a3a34'], [-2.6, '#ffe9c4'], [1.4, '#ffe9c4']])
        for (let k = 0; k < 460; k++)
            fg.set(OX + cos(k / 73.2) * (OW + e), OY + sin(k / 73.2) * (OH + e * 0.7), hex(col));
    c.touch.push({ id: 'toy-train', kind: 'poke', x: OX - OW - 8, y: OY - OH - 14, w: OW * 2 + 16, h: OH * 2 + 20 });
    c.live.push((p, m) => {
        const s = m.since('toy-train');
        // (Touched, it does a whole extra lap: so it's where it would have been when it's done.)
        const lap = s < 3 ? (s / 3) ** 2 * (3 - (2 * s) / 3) * Math.PI * 2 : 0;
        const a = m.roll * 0.16 + m.clock * 0.12 + lap;
        const cars = [0, 1, 2, 3].map((k) => ({ k, a: a - k * 0.25 })).sort((q, w) => sin(q.a) - sin(w.a));
        for (const q of cars) {
            const [x, y] = [round(OX + cos(q.a) * OW), round(OY + sin(q.a) * OH)];
            const w = round(7 + 6 * abs(sin(q.a)));
            const col = ramp(lit([pal.accent, hex('#4a90d8'), hex('#ffd23f'), hex('#6fb06a')][q.k]));
            for (const e of [-1, 1])
                p.rect(x + e * (w / 2 - 2) - 1, y - 1, 3, 3, INK);
            paint(p, box(x - (w >> 1), y - 8, w, 7), col, { sh: 2, hi: 1 });
            if (q.k)
                continue;
            const d = sin(q.a) > 0 ? -1 : 1;
            paint(p, box(x - d * 3 - 2, y - 13, 6, 6), ramp(lit(hex('#d8484a'))), { sh: 1, hi: 1 });
            p.rect(x + d * 3, y - 11, 2, 3, INK);
            for (let n = 0; n < 3; n++) {
                const v = mod(m.roll * 0.5 + n / 3, 1);
                flat(p, ell(round(x + d * 3 - d * v * 9), round(y - 13 - v * 13), 1 + round(v * 2)), lit([250, 248, 255]), 0.8 * (1 - v));
            }
        }
    });
    // Close to: a giraffe to the left, flags hung across the corner to the right.
    const [gx, hide] = [c.edge.l + 16, ramp('#d8a850')];
    paint(c.close, limb([[gx - 8, B + 6], [gx - 2, B - 40], [gx + 8, B - 86]], [15, 10, 7]), hide, { sh: 4, hi: 1 });
    for (const e of [2, 9])
        paint(c.close, limb([[gx + e, B - 92], [gx + e - 1, B - 106]], [1.6, 2.4]), ramp('#8a5a3c'), { sh: 1, hi: 0 });
    paint(c.close, blob([[gx - 2, B - 90], [gx + 6, B - 99], [gx + 18, B - 96], [gx + 34, B - 86], [gx + 32, B - 78], [gx + 12, B - 78]]), hide, { sh: 3, hi: 1 });
    c.close.rect(gx + 13, B - 91, 3, 4, INK);
    for (const [x, y, k] of [[-6, -22, 5], [3, -40, 4], [-3, -58, 4], [7, -68, 3], [-10, -4, 5]])
        flat(c.close, ell(gx + x, B + y, k), hex('#8a5a3c'));
    for (let k = 0; k < 6; k++) {
        const [x, y] = [c.edge.r + 6 - k * 19, T + 40 - k * 8 + round(sin(k * 0.62) * 9)];
        paint(c.close, poly([[x - 8, y], [x + 8, y + 3], [x - 1, y + 19]]), ramp([pal.accent, hex('#ffb8d0'), pal.primary, hex('#f4ecd8')][k % 4]), { sh: 2, hi: 1 });
    }
}
// --- the nest in the pines -------------------------------------------------------------------
export function pinenest(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'day' ? { sky: ['#5f86b8', '#97b8d0', '#d2dcc8', '#f6ecc4'], far: '#a4bcb4' } : {});
    const lit = tinter(c);
    c.outdoors = true;
    c.floor = [[136, 284], [350, 286], [-22, 292], [560, 290]];
    c.wall = [[164, 92], [356, 88]];
    sky(c, L, T, R - L, 220 - T, { sun: [150, time === 'day' ? 54 : 88], r: 13, clouds: 2, arc: { x0: 96, x1: 388, hz: 150, top: 112 } });
    const far = hex(h.far);
    hills(bg, L, R, 128, 190, 26, mix(far, hex(h.sky[1]), 0.35), 3, h.side);
    // Pines behind pines behind pines, a mist lying between them, and each row further off than the next.
    const mist = mix(hex(h.sky[h.sky.length - 1]), far, 0.3);
    const q = rng(c.seed + 21);
    const wood = (y, tall, step, near) => {
        const g = mix(hex('#2f6a48'), far, 1 - near);
        for (let x = L - 20; x < R + 20; x += step)
            pine(bg, round(x + q() * step * 0.7), round(y + q() * 8), round(tall * (0.75 + q() * 0.5)), mix(lit(g), g, time === 'night' ? 0 : 0.5));
        for (let j = 0; j < 26; j++)
            for (let x = L; x < R; x++)
                bg.set(x, y - 14 + j, mist, min(0.7, (j / 26) ** 1.4 * (0.3 + 0.7 * rough(x / 40, j / 10, 4 + step)) * (step > 30 ? 0 : 1)));
    };
    bg.rect(L, 178, R - L, B - 178, mix(lit(hex('#1f4632')), far, 0.18));
    birds(c, 52, 3);
    distance(c, 0.05);
    wood(168, 54, 15, 0.25);
    distance(c, 0.15);
    // Up out of the middle row, off to the right: a lookout's hut on legs, with somebody home.
    const [HX, HY] = [456, -26];
    const hut = ramp(mix(lit(hex('#8a5a3c')), far, 0.35));
    for (const [a, d] of [[-13, -17], [13, 17], [-4, -5], [4, 5]])
        bg.line(HX + a, 116 + HY, HX + d, 180, hut[1]);
    for (let y = 122 + HY, k = 0; y < 172; y += 14, k++)
        bg.line(HX - 14 - k * 0.6, y + (k % 2 ? 14 : 0), HX + 14 + k * 0.6, y + (k % 2 ? 0 : 14), hut[1]);
    paint(bg, box(HX - 20, 114 + HY, 40, 4), hut, { sh: 1, hi: 1 });
    paint(bg, box(HX - 14, 98 + HY, 28, 17), hut, { sh: 2, hi: 1 });
    paint(bg, poly([[HX - 20, 99 + HY], [HX, 87 + HY], [HX + 20, 99 + HY]]), ramp(mix(lit(hex('#5a3a34')), far, 0.35)), { sh: 2, hi: 1 });
    for (let x = -19; x < 20; x += 6)
        bg.rect(HX + x, 109 + HY, 1, 6, hut[0]);
    c.liveBg.push((p, m) => {
        for (const x of [-10, -2, 6])
            p.rect(HX + x, 102 + HY, 5, 6, isDark(time) || time === 'dawn' ? [255, 214, 130] : mix(lit(hex('#4a5a6a')), far, 0.3));
        if (isDark(time))
            glowAt(p, HX, 105 + HY, 34, 26, [255, 200, 110], 0.4 + 0.2 * m.pulse);
        // Its lamp swings round, once every eight beats, after dark (faintest coming toward us).
        if (time !== 'night')
            return;
        const a = cos((m.roll * Math.PI) / 4);
        beam(p, [[HX, 94 + HY], [HX, 97 + HY], [HX + a * 190, 122 + HY], [HX + a * 190, 66 + HY]], [255, 240, 196], 0.24 * abs(a), 0.2);
    });
    wood(196, 82, 22, 0.5);
    distance(c, 0.3);
    c.rate = 0.5;
    wood(236, 124, 34, 0.78);
    c.liveBg.push((p, m) => {
        // The mist drifts through.
        for (let k = 0; k < 5; k++) {
            const x = L - 90 + mod(m.clock * (3 + k) + k * 143, R - L + 180);
            const y = 158 + k * 15;
            for (let i = -60; i <= 60; i++)
                for (let j = -7; j <= 7; j++) {
                    const v = 1 - (i / 60) ** 2 - (j / 8) ** 2;
                    // (Thicker the more bass there is.)
                    if (v > 0)
                        p.set(x + i, y + j, mist, (0.18 + 0.2 * m.bass) * v);
                }
        }
    });
    // --- the bough we're on: bark, moss, needles underfoot ---
    const bark = tones('#2c1c18', '#4c3228', '#70503c', '#947056', '#bc9674');
    const top = (x) => 240 + 5 * sin(x * 0.016 + 1) + 2.4 * sin(x * 0.05);
    for (let x = L; x < R; x++) {
        const y0 = round(top(x));
        for (let y = y0; y < B; y++) {
            const v = y - y0;
            const grain = rough(x / 26, (y + sin(x * 0.03) * 4) / 3.2, 5, 3);
            const moss = v < 5 + 10 * rough(x / 16, 2, 8) || rough(x / 15, y / 7, 12) > 0.66;
            fg.set(x, y, moss ? tone(tones('#28482c', '#3e6a3a', '#5a8a48', '#80ac5c', '#acd080'), 0.5 + (v < 2 ? 0.34 : 0) + (rough(x / 4, y / 3, 6) - 0.5) * 0.9, x, y) : tone(bark, 0.52 + (grain - 0.5) * 1.2 - v * 0.002, x, y));
        }
    }
    laid(c, 186, top);
    // Trunks going up out of sight: one to either side of us, and one further along each way.
    const trunk = (x0, w) => {
        for (let y = T; y < 262; y++) {
            const half = w / 2 + max(0, y - 214) ** 2 * 0.012;
            for (let i = -round(half); i <= half; i++) {
                const u = i / half;
                const plate = rough((x0 + i) / 5, y / 16, 7, 3);
                fg.set(x0 + i, y, tone(bark, 0.56 - u * 0.24 * -h.side + (plate - 0.5) * 1.1 - (abs(u) > 0.92 ? 0.3 : 0), x0 + i, y));
            }
        }
    };
    trunk(8, 44);
    trunk(512, 52);
    trunk(684, 42);
    trunk(-196, 38);
    for (let x = 830; x < R + 30; x += 130)
        trunk(x, 40);
    for (let x = -330; x > L - 30; x -= 130)
        trunk(x, 40);
    const needles = (x, y, d, len) => {
        paint(fg, limb([[x, y], [x + d * len * 0.6, y - 6], [x + d * len, y + 2]], [3, 2.2, 1.2]), ramp(bark[2]), { sh: 1, hi: 1 });
        const g = ramp('#2f6a48');
        for (let k = 0.15; k < 1; k += 0.13)
            for (const s of [-1, 1])
                paint(fg, poly([[x + d * len * k, y - 5 * sin(k * 3)], [x + d * (len * k + 15), y - 5 * sin(k * 3) + s * (13 - k * 5)], [x + d * (len * k + 7), y - 5 * sin(k * 3)]]), g, { sh: 1, hi: 1, line: false });
    };
    needles(28, 40, 1, 66);
    needles(26, 104, 1, 40);
    needles(488, 30, -1, 74);
    needles(-14, 66, -1, 40);
    needles(666, 44, -1, 78);
    needles(-178, 34, 1, 62);
    // --- the nest: sticks every way, down, three eggs, and whoever minds them ---
    moved(c, 60, () => {
        const [NX, NY] = [386, 196];
        paint(fg, limb([[446, 224], [400, 222], [340, 232]], [8, 7, 4]), ramp(bark[2]), { sh: 3, hi: 1 });
        const cup = blob([[NX - 50, NY - 6], [NX - 42, NY + 18], [NX - 18, NY + 30], [NX + 18, NY + 30], [NX + 42, NY + 18], [NX + 50, NY - 6], [NX + 20, NY + 2], [NX - 20, NY + 2]]);
        paint(fg, ell(NX, NY - 4, 47, 9), ramp('#5a3a26'), { sh: 2, hi: 0 });
        flat(fg, ell(NX, NY - 3, 40, 6), hex('#f0e4d0'));
        c.touch.push({ id: 'owl', kind: 'poke', x: NX - 26, y: NY - 62, w: 54, h: 60 });
        let up = false;
        c.live.push((p, m) => {
            const s = m.since('owl');
            up = m.energy > (up ? 0.25 : 0.4);
            const awake = time !== 'day' || up || s < 6;
            const hop = s < 0.45 ? 9 * sin((s / 0.45) * Math.PI) : 0;
            for (const [x, col] of [[NX - 28, '#a8d0d8'], [NX + 30, '#e8d4b0']])
                paint(p, ell(x, NY - 7, 6, 7), ramp(lit(hex(col))), { sh: 2, hi: 1 });
            const f = ramp(lit(hex('#a07850')));
            // (A big low hoot of a bird: the bass fills its chest.)
            const bob = m.on ? round(2.2 * m.dip * m.energy) : 0;
            const y = round(NY - hop + bob);
            const flap = s < 1.4 ? abs(sin(s * 14)) * 12 : m.energy > 0.75 && m.on ? 5 * m.pulse : 0;
            for (const e of [-1, 1])
                paint(p, blob([[NX + e * 12, y - 32], [NX + e * (21 + flap), y - 22 - flap], [NX + e * (19 + flap * 0.8), y - 4 - flap * 0.4], [NX + e * 11, y]]), ramp(f[1]), { sh: 2, hi: 1 });
            paint(p, blob([[NX - 17, y], [NX - 18, y - 24], [NX - 14, y - 42], [NX, y - 47], [NX + 14, y - 42], [NX + 18, y - 24], [NX + 17, y]]), f, { sh: 4, hi: 1 });
            const deep = 3.4 * m.bass;
            const chest = blob([[NX - 10, y], [NX - 11 - deep, y - 16], [NX, y - 24 - deep * 0.5], [NX + 11 + deep, y - 16], [NX + 10, y]]);
            paint(p, chest, ramp(lit(hex('#ecdcc0'))), { sh: 2, hi: 0, line: false });
            for (let j = 0; j < 4; j++)
                for (let i = -2; i <= 2; i++)
                    if (chest.has(NX + i * 4 + (j % 2) * 2, y - 16 + j * 4))
                        p.rect(NX + i * 4 + (j % 2) * 2, y - 16 + j * 4, 2, 1, f[1]);
            for (const e of [-1, 1])
                paint(p, poly([[NX + e * 5, y - 43], [NX + e * 14, y - 40], [NX + e * 15, y - 53]]), f, { sh: 1, hi: 0 });
            const turn = awake ? round(2 * sin(m.clock * 0.5)) : 0;
            const blink = mod(m.clock, 4.6) < 0.18;
            for (const e of [-1, 1]) {
                paint(p, ell(NX + e * 7 + turn, y - 33, 7), ramp(lit(hex('#f4e8d0'))), { sh: 1, hi: 0 });
                if (awake && !blink) {
                    flat(p, ell(NX + e * 7 + turn, y - 33, 4), hex('#ffc93a'));
                    flat(p, ell(NX + e * 7 + turn, y - 33, 2), INK);
                    p.set(NX + e * 7 + turn - 1, y - 34, [255, 255, 255]);
                }
                else
                    p.rect(NX + e * 7 + turn - 3, y - 32, 7, 1, INK);
            }
            paint(p, poly([[NX - 2 + turn, y - 31], [NX + 3 + turn, y - 31], [NX + turn, y - 26]]), ramp(lit(hex('#e8a040'))), { sh: 1, hi: 0 });
            paint(p, ell(NX + 6, NY - 5, 6, 6), ramp(lit(mix(hex('#dce8f4'), pal.secondary, 0.2))), { sh: 2, hi: 1 });
            if (!awake)
                snooze(p, NX + 20, y - 48, m.clock);
            // The near side of the nest, over them.
            const t = ramp(lit(hex('#7a5434')));
            paint(p, cup, t, { sh: 5, hi: 1 });
            // Woven: sticks laid along the curve, every one a little out of line.
            for (let k = 0; k < 120; k++) {
                const u = ((k * 37) % 100) / 100 - 0.5;
                const v = ((k * 61) % 100) / 100;
                const x = NX + u * (96 - v * 40);
                const y1 = NY + 1 + v * 26 - u * u * 26 * (1 - v);
                const len = 9 + (k % 4) * 3;
                const d = u * -9 + (((k * 13) % 7) - 3);
                const c0 = [t[0], t[3], t[1], t[4], t[3]][k % 5];
                if (cup.has(round(x), round(y1)))
                    p.line(x - len / 2, y1 - d / 2, x + len / 2, y1 + d / 2, c0);
            }
            // And the ends that wouldn't tuck in, with a bit of down.
            for (let k = 0; k < 22; k++) {
                const u = k / 21 - 0.5;
                const x = NX + u * 102;
                const y1 = NY - 5 + (0.25 - u * u) * 30;
                p.line(x, y1, x + u * 22 + ((k * 5) % 7) - 3, y1 - 3 - ((k * 7) % 6), [t[2], t[4], t[1]][k % 3]);
                if (k % 5 === 2)
                    p.rect(x, y1 - 1, 3, 2, lit(hex('#f6eee0')));
                const w = NX + u * 84;
                p.line(w, NY + 27 - u * u * 60, w + u * 16 + ((k * 3) % 5) - 2, NY + 31 - u * u * 54 + (k % 3), t[1]);
            }
        });
    });
    // Lanterns strung between the trunks, and one hung out further along each way.
    const on = c.is('lanterns', isDark(time));
    const line = wire(fg, [30, 62], [488, 58], 34, 64);
    const hung = [...line, [-118, 36], [652, 127]];
    paint(fg, limb([[668, 134], [664, 126], [652, 126]], [1.4, 1.2, 1]), ramp('#4a4450'), { sh: 0, hi: 1 });
    c.touch.push({ id: 'lanterns', kind: 'flip', x: 50, y: 74, w: 390, h: 36 });
    if (on)
        for (const [x, y] of hung)
            c.lights.push({ x, y: y + 20, rx: 90, ry: 110, col: [255, 196, 110], a: 0.62 });
    c.live.push((p, m) => {
        hung.forEach(([x, y], k) => {
            // (The bass swings them; the middle of the song is their light, end to end.)
            const s = (m.on ? swing(m.t + k) * (0.4 + 3 * m.bass) : sin(m.clock * 0.8 + k) * 0.9);
            const v = m.on ? 0.25 + 0.75 * bar(m, 2 + (k % 6), 11) : 0.4;
            const col = [pal.accent, hex('#ffd27a'), pal.primary, hex('#f4ecd8')][k % 4];
            p.line(x, y, x + s, y + 4, INK);
            const sh = ell(round(x + s), round(y + 10), 6, 7);
            paint(p, sh, ramp(on ? mix(vivid(col, 0.7), [255, 236, 180], 0.25 + 0.5 * v) : mix(lit(col), [255, 244, 214], m.on ? 0.25 * m.mids : 0)), { sh: on ? 1 : 2, hi: 1, line: !on });
            p.rect(x + s - 2, y + 3, 5, 1, INK);
            p.rect(x + s - 2, y + 17, 5, 1, INK);
            if (on)
                glowAt(p, x + s, y + 10, 26, 24, [255, 200, 120], 0.24 + 0.44 * v);
            else if (m.mids > 0.1)
                glowAt(p, x + s, y + 10, 17, 16, vivid(col, 0.72), 0.45 * m.mids);
        });
    });
    // Ferns and mushrooms on the bough; the mushrooms have their own light after dark.
    const caps = [[46, 254, 6], [56, 258, 4], [452, 262, 5], [548, 256, 7], [560, 260, 4], [-150, 258, 5]];
    for (const [x, y, s] of caps) {
        paint(fg, box(x - 1, y - s, 3, s), ramp('#f0e6da'), { sh: 1, hi: 0 });
        paint(fg, blob([[x - s, y - s], [x - s * 0.6, y - s * 1.9], [x + s * 0.6, y - s * 1.9], [x + s, y - s]]), ramp(mix(hex('#d8504a'), pal.accent, 0.3)), { sh: 1, hi: 1 });
        fg.rect(x - 2, y - s * 1.5, 2, 1, hex('#fff6ea'));
    }
    for (const [x, k] of [[38, 1], [404, 3], [470, 4], [-168, 2], [716, 5]])
        for (let a = 0; a < 6; a++) {
            const an = -0.5 - a * 0.42;
            paint(fg, limb([[x, top(x) + 6], [x + cos(an) * 9, top(x) - 4 + sin(an) * 4], [x + cos(an) * 17, top(x) + 1 + sin(an) * 2]], [1.2, 1.8, 0.7]), ramp(mix(hex('#5a9a4c'), hex('#8ac06a'), (k + a) % 3 / 3)), { sh: 1, hi: 1, line: false });
        }
    const dew = Array.from({ length: 46 }, (_, k) => {
        const x = -110 + speck(k, 1, 214) * 700;
        return [x, top(x) + 1 + speck(k, 2, 214) * 10];
    });
    dew.push([52, 36], [76, 34], [92, 40], [48, 101], [66, 104], [470, 27], [448, 24], [428, 30], [474, 40], [-34, 62]);
    c.live.push((p, m) => {
        if (isDark(time))
            for (const [x, y, s] of caps)
                glowAt(p, x, y - s * 1.4, 14 + 6 * m.bass, 11 + 4 * m.bass, [130, 255, 220], 0.26 + 0.6 * m.bass);
        // Wet moss and needles, glinting with the highs.
        glints(p, m, dew, time === 'night' ? [190, 230, 255] : [255, 250, 220]);
        // Needles coming down in the light.
        for (let k = 0; k < 16; k++) {
            const v = mod(m.clock * (0.05 + (k % 4) * 0.012) + k * 0.137, 1);
            const x = L + mod(k * 71.3, R - L) + sin(m.clock * 0.9 + k) * 9;
            p.line(x, T + v * (262 - T), x + 2, T + v * (262 - T) + 1, lit(hex(k % 3 ? '#c8883a' : '#8aa04a')));
        }
        motes(p, 80, 70, 320, 180, 20, m.clock, time === 'night' ? [190, 255, 170] : h.sun, time === 'night' ? 0.8 : 0.45, 3);
    });
    // --- to the left: a hammock slung between two trunks, and somebody waiting in it ---
    c.touch.push({ id: 'hammock', kind: 'poke', x: -170, y: 176, w: 150, h: 62 });
    c.live.push((p, m) => {
        const s = m.since('hammock');
        const w = (m.on ? swing(m.t, 2) * (0.7 + 3 * m.bass) : sin(m.clock * 0.9) * 1.4) + (s < 5 ? sin(s * 3) * (5 - s) * 1.5 : 0);
        const x = -94 + w;
        const rope = lit(hex('#d8c09a'));
        const cloth = ramp(lit(mix(pal.primary, hex('#c8605a'), 0.35)));
        for (let k = 0; k < 4; k++) {
            p.line(-177, 160, x - 54, 192 + k * 2, rope);
            p.line(-14, 158, x + 54, 192 + k * 2, rope);
        }
        // Whoever it is: hair, a face, a blanket up to the chin, a book held over it.
        const awake = s < 6 || m.energy > 0.55;
        paint(p, blob([[x - 44, 196], [x - 36, 184], [x - 26, 184], [x - 22, 196]]), ramp(lit(hex('#fff4e4'))), { sh: 1, hi: 1 });
        paint(p, ell(round(x - 28), 190, 9), ramp(lit(hex('#8d5636'))), { sh: 2, hi: 0 });
        paint(p, blob([[x - 38, 193], [x - 38, 183], [x - 30, 179], [x - 20, 182], [x - 23, 185], [x - 33, 187]]), ramp(lit(hex('#2b2333'))), { sh: 1, hi: 1 });
        for (const e of [-28, -22])
            p.rect(x + e, 190, awake ? 2 : 3, awake ? 3 : 1, INK);
        paint(p, blob([[x - 20, 200], [x - 18, 190], [x + 4, 185 + 0.6 * sin(m.clock * 1.4)], [x + 30, 189], [x + 48, 196], [x + 48, 204]]), ramp(lit(mix(pal.secondary, hex('#e8d4b0'), 0.55))), { sh: 3, hi: 1 });
        if (awake)
            paint(p, poly([[x - 12, 184], [x - 3, 176], [x + 2, 182], [x - 7, 190]]), ramp(lit(pal.accent)), { sh: 1, hi: 1 });
        else
            snooze(p, x - 18, 178, m.clock);
        const sling = blob([[x - 56, 192], [x - 40, 200], [x, 206], [x + 40, 200], [x + 56, 192], [x + 40, 214], [x, 224], [x - 40, 214]]);
        paint(p, sling, cloth, { sh: 5, hi: 1 });
        for (let k = -4; k <= 4; k++)
            for (let y = 194; y < 224; y++)
                if (sling.has(round(x + k * 11 + (y - 206) * k * -0.16), y))
                    p.set(x + k * 11 + (y - 206) * k * -0.16, y, cloth[k % 2 ? 1 : 4]);
        for (let k = -5; k <= 5; k++)
            p.line(x + k * 9, 221 - k * k * 0.5, x + k * 9 + w * 0.5, 227 - k * k * 0.5, cloth[3]);
    });
    // --- to the right: chimes on a branch, and a squirrel who's put enough by ---
    c.touch.push({ id: 'chimes', kind: 'poke', x: 590, y: 38, w: 44, h: 66 });
    c.live.push((p, m) => {
        const s = m.since('chimes');
        const w = (m.on ? swing(m.t) * 3 * m.highs : sin(m.clock * 0.9) * 1.2) + (s < 3 ? sin(s * 10) * (3 - s) * 1.6 : 0);
        p.line(612, 40, 612 + w * 0.4, 56, INK);
        paint(p, ell(round(612 + w * 0.4), 57, 12, 3), ramp(lit(hex('#a9744a'))), { sh: 1, hi: 1 });
        [22, 30, 36, 28, 20].forEach((len, k) => {
            const x = 603 + k * 4.6 + w * 0.4;
            const to = x + w * (1 + speck(k, 2, 6)) + (m.on ? sin(Math.PI * 2 * m.t + k * 1.9) * m.highs * 2.4 : 0);
            p.line(x, 59, x, 64, lit(hex('#e8e0d0')));
            paint(p, limb([[x, 65], [to, 64 + len]], [1.2, 1.2]), ramp(lit(hex(k % 2 ? '#c8d4dc' : '#e8c878'))), { sh: 1, hi: 1, line: false });
            if (mod(floor(m.t * 2) * 3 + k, 5) === 0 && m.highs > 0.2)
                glowAt(p, to, 62 + len, 8, 8, [255, 250, 220], 0.6 * m.highs);
        });
    });
    const hole = ell(684, 196, 13, 17);
    paint(fg, ell(684, 196, 16, 20), ramp(bark[3]), { sh: 3, hi: 1 });
    flat(fg, hole, hex('#1c1216'));
    c.touch.push({ id: 'squirrel', kind: 'poke', x: 664, y: 172, w: 40, h: 46 });
    let out = false;
    c.live.push((p, m) => {
        const s = m.since('squirrel');
        out = m.energy > (out ? 0.3 : 0.5);
        const up = s < 4 ? min(1, s * 5, (4 - s) * 3) : out ? 1 : 0.25;
        const y = round(214 - 14 * up);
        const fur = ramp(lit(hex('#b8602c')));
        const only = { set: (x, yy, col) => hole.has(round(x), round(yy)) && p.set(x, yy, col) };
        const inHole = (q, f) => paint(p, q.and((x, yy) => hole.has(x, yy)), f, { sh: 1, hi: 1 });
        inHole(blob([[688, y + 12], [697, y + 4], [696, y - 10], [690, y - 12], [691, y]]), fur);
        inHole(blob([[675, y + 14], [676, y + 4], [683, y], [690, y + 4], [691, y + 14]]), fur);
        for (const e of [-5, 4])
            inHole(ell(682 + e, y - 9, 2, 4), fur);
        inHole(ell(682, y - 2, 8, 7), fur);
        for (const e of [-4, 3])
            for (let j = 0; j < 3; j++)
                for (let i = 0; i < 2; i++)
                    only.set(682 + e + i, y - 4 + j, INK);
        for (let i = 0; i < 2; i++)
            only.set(681 + i, y, INK);
        // Cheeks full; an acorn in its paws, turned over on the beat.
        inHole(ell(682 + (m.pulse > 0.4 ? 1 : 0), y + 8, 3, 4), ramp(lit(hex('#c89a4a'))));
    });
    // Its store, along the bough underneath: acorns and cones.
    for (const [x, dy, cone] of [[640, 8, 0], [648, 10, 1], [657, 9, 0], [651, 4, 0], [662, 13, 1], [636, 14, 0]]) {
        const y = round(top(x) + dy);
        if (cone) {
            paint(fg, blob([[x - 4, y], [x - 3, y - 7], [x, y - 10], [x + 3, y - 7], [x + 4, y]]), ramp('#7a5030'), { sh: 1, hi: 1 });
            for (let j = 0; j < 4; j++)
                fg.rect(x - 2 + (j % 2), y - 2 - j * 2, 3, 1, hex('#b98a58'));
        }
        else {
            paint(fg, ell(x, y - 3, 3, 4), ramp('#c89a4a'), { sh: 1, hi: 1 });
            paint(fg, box(x - 3, y - 8, 7, 3), ramp('#7a5030'), { sh: 1, hi: 1 });
        }
    }
    // Close to: a branch hanging into either corner.
    for (const [x, d] of [[c.edge.l - 6, 1], [c.edge.r + 6, -1]])
        for (const [y, len, drop] of [[T - 8, 104, 40], [T + 26, 66, 34]]) {
            paint(c.close, limb([[x, y], [x + d * len * 0.6, y + drop * 0.4], [x + d * len, y + drop]], [3, 2, 1]), ramp(bark[1]), { sh: 1, hi: 0, line: false });
            for (let k = 0.08; k < 1.02; k += 0.045) {
                const [a, e] = [x + d * len * k, y + drop * (k * k * 0.7 + k * 0.3)];
                for (const q of [-1, 1])
                    c.close.line(a, e, a + d * 9, e + q * (13 - k * 7), hex(q < 0 ? '#3a7a50' : '#28583c'));
            }
        }
    if (isDark(time))
        c.live.push((p, m) => fireflies(p, m, { x0: L, x1: R, y0: 130, y1: 250, n: 60, seed: 174, from: c.from, to: c.to }));
}
