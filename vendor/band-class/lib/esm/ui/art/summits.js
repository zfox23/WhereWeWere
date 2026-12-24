/**
 * Band Class art — high up and far out, off the user's photographs: a green
 * ridge over Honolulu, a ledge above the clouds in Catalonia, Lake George when
 * the leaves turn; and the Pacific Northwest with the moon in front of the sun
 * (that one off NASA's, of August 2017 in Oregon).
 */
import { hex, mix, rng } from '../pixel';
import { bayer, noise, patch, rough, screen, speck, tone, vivid } from './canvas';
import { CITY, DECK, low, painted, reflect } from './city';
import { overhang, shadeOf } from './abroad';
import { eclipsed } from './heavens';
import { bar, fireflies, starlight } from './lights';
import { along, block, boulder, campfire, clouds, dye, fir, folk, leafy, milkyWay, onlooker, range, sea, skyline, soil, tinter, tones, tuft } from './land';
import { rippleOut, sprawl } from './places';
import { swing } from './dance';
import { blades, chaff, glitter, grit, known, passingOver, swells } from './wild';
import { birds, daylight, isDark, ripples, sky } from './scenery';
import { INK, blob, box, distance, ell, extra, glint, glowAt, growing, laid, limb, mod, paint, passing, poly, ramp, shadow, within } from './stage';
const { abs, atan2, cos, floor, hypot, max, min, round, sin, PI } = Math;
/** Cloud lying in a valley, or caught on a ridge: from `top(x)` down to `foot(x)`, always on the move. */
function vapour(c, o) {
    const [y0, y1] = [40, 264];
    const size = o.size ?? 1;
    const shades = Array.from({ length: 25 }, (_, k) => mix(o.dim, o.col, k / 24));
    return (p, m) => {
        const [x0, x1] = [max(c.from, o.from ?? c.L), min(c.to, o.till ?? c.R)];
        if (x1 <= x0)
            return;
        const at = patch((x, y) => noise((x - m.clock * o.drift) / (34 * size), y / (9 * size), o.seed) * 0.62 + noise((x - m.clock * o.drift * 1.7) / (13 * size), (y + m.clock * 0.7) / (5 * size), o.seed + 1) * 0.38, x0, x1, 4, 3);
        const tops = new Float32Array(x1 - x0);
        const feet = new Float32Array(x1 - x0);
        let [a, b] = [y1, y0];
        const up = (o.lift ?? 0) * (m.on ? m.bass : 0.15);
        for (let x = x0; x < x1; x++) {
            a = min(a, (tops[x - x0] = o.top(x) - up * (0.6 + 0.4 * sin(x / 53 + m.clock * 0.3))));
            b = max(b, (feet[x - x0] = o.foot(x)));
        }
        for (let y = max(y0, floor(a)); y < min(y1, b); y++) {
            const row = at(y);
            for (let i = 0; i < row.length; i++) {
                const [t, f] = [tops[i], feet[i]];
                if (y < t || y >= f)
                    continue;
                const v = (y - t) / (f - t);
                // It thins to nothing at its edges, all round.
                const [l, r] = [o.from === undefined ? 1 : (x0 + i - o.from) / 60, o.till === undefined ? 1 : (o.till - x0 - i) / 60];
                const edge = o.sea ? min(1, (y - t) / 9, l, r) : min(1, v * 2.4, (1 - v) * 2.4, l, r);
                const n = row[i] - 1 + edge * (0.5 + o.thick);
                if (n <= 0.02)
                    continue;
                p.set(x0 + i, y, shades[max(0, min(24, round((row[i] * 1.5 - 0.2 + (1 - v) * 0.3) * 24)))], n > 0.32 ? 1 : n * 3);
            }
        }
    };
}
// --- Oahu ----------------------------------------------------------------------------------------
/** The Koolau: green all over, cut into flutes by the rain. */
const PALI = tones('#12281a', '#1f4220', '#346426', '#568a2e', '#86b23c', '#bcd45c');
function flutes(p, c, o) {
    /** How far the land stands out there, `d` below the crest: spurs, and lesser spurs off them. */
    const out = (u, d) => (1 - abs(noise(u / o.each + 0.012 * d, d / 74, o.seed) * 2 - 1)) + 0.5 * (1 - abs(noise(u / (o.each * 0.42) - 0.02 * d, d / 40, o.seed + 5) * 2 - 1));
    for (let x = max(c.L, o.from ?? c.L); x < min(c.R, o.till ?? c.R); x++) {
        const top = round(o.top(x) + (rough(x / 5, 1, o.seed, 2) - 0.5) * 4);
        for (let y = top; y < o.to; y++) {
            const d = y - top;
            const wander = x + (noise(x / 60, d / 46, o.seed + 1) - 0.5) * 30;
            const slope = (out(wander + 2 * o.side, d) - out(wander - 2 * o.side, d)) * min(1, 0.3 + d / 22);
            const canopy = rough(x / 2.2, y / 2, o.seed + 2, 2) - 0.5;
            const cloud = noise(x / 90, y / 60, o.seed + 3) - 0.5;
            p.set(x, y, tone(o.cols, 0.47 + slope * 1.9 + canopy * 0.5 + cloud * 0.2 + (d < 3 ? 0.18 : 0), x, y));
        }
    }
}
export function oahu(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'day' ? { sky: ['#4a86bc', '#86b0cc', '#c4d4d8', '#eef0ec'], amb: [246, 248, 236] } : {});
    const dark = isDark(time);
    const night = time === 'night';
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[152, 288], [330, 288], [34, 292], [486, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const HZ = 116;
    const sun = time === 'day' ? [330, 32] : night ? [300, 34] : [220, 96];
    sky(c, L, T, R - L, HZ + 4 - T, { sun, r: 12, hour: h, clouds: 0, stars: 1.3, arc: { x0: 120, x1: 330, hz: 110, top: 78 } });
    clouds(c, { cols: time === 'day' ? ['#8494a4', '#c4ccd0', '#fafaf6'] : DECK[time], cover: night ? 0.1 : 0.74, to: 104, low: low(time), hole: { x: sun[0], y: sun[1], r: 15 }, size: 76 });
    const look = { ...CITY[time], mist: 0.35, ...(time === 'day' ? { lit: 0.06, wall: tones('#8a98a4', '#b0bcc2', '#d4dada', '#f4f4ee') } : {}) };
    const hz = mix(look.haze, hex(h.sky[h.sky.length - 1]), 0.45);
    const at = (v, far = 0) => dye(v, h.amb, hz, far);
    // The Pacific, with Diamond Head beside it.
    sea(bg, c, { y0: HZ, y1: 142, far: mix(night ? hex('#1a2c62') : hex('#2a6ab4'), hz, 0.12), near: night ? hex('#22386c') : mix(hex('#3f94c0'), hz, 0.1) });
    const BOW = c.is('bow', !night);
    c.touch.push({ id: 'bow', kind: 'flip', x: -60, y: 40, w: 130, h: 70, far: true });
    within(c, (p, m) => {
        if (!BOW)
            return;
        // A rainbow down into the valley: it widens with the music, color by color.
        const cols = night ? ['#c8ccf0', '#b0b8e8', '#a8c0f0', '#b8d8f0', '#c0d0f4', '#c8c0f0'] : ['#f0483c', '#f8a030', '#f8ec58', '#58d068', '#4c94f0', '#9858d8'];
        cols.forEach((col, k) => {
            const r = 128 - k * 3 - (m.on ? 0 : 1);
            const wide = 1.6 + 1.6 * (m.on ? bar(m, k, 6) : 0.3);
            for (let g = 0; g < 210; g++) {
                const a = PI * (1.04 + (g / 210) * 0.72);
                const [x, y] = [96 + cos(a) * r * 1.15, 150 + sin(a) * r];
                if (y < HZ + 26)
                    for (let j = 0; j < wide; j++)
                        screen(p, x, y + j, hex(col), (night ? 0.14 : 0.34) + 0.12 * m.pulse);
            }
        });
    });
    const crater = along([[60, 132], [84, 128], [104, 119], [122, 110], [131, 106], [138, 107], [150, 113], [166, 117], [186, 118], [204, 124], [226, 132]]);
    range(bg, c, { top: crater, to: 140, from: 60, till: 226, cols: at(tones('#4a4430', '#6c6440', '#928656', '#b8a878'), 0.24), side: h.side, seed: 702, sx: 8, sy: 16 });
    distance(c, 0.03);
    // Waikiki, and the houses up the valley.
    const lit = skyline(bg, c, { base: 139, look, side: h.side, seed: 704, low: 6, high: 24, wide: 8, from: 196, till: 420 });
    for (const [x, w, hh, top] of [[214, 8, 26, 'flat'], [240, 7, 30, 'step'], [262, 9, 24, 'flat'], [290, 8, 32, 'flat'], [318, 8, 28, 'flat'], [342, 9, 22, 'slant']])
        lit.push(...block(bg, 140, x, w, hh, top, look, h.side, 705 + x));
    lit.push(...sprawl(bg, {
        y0: 139, y1: 196, x0: L, x1: R, walls: [at(tones('#8a8a84', '#b8b8b0', '#dcdcd2', '#f8f6ec'), 0.14), at(tones('#8a7a66', '#b4a288', '#d8c6a8', '#f0e4cc'), 0.14)], side: h.side, seed: 710, look: { ...look, lit: night ? 0.55 : dark ? 0.34 : 0.02 },
        roofs: at([hex('#9a5a44'), hex('#7a8084'), hex('#a88a6a'), hex('#c4c4bc')], 0.14), trees: at(tones('#1e3a1e', '#33582a', '#54803a', '#84a84c'), 0.1), green: (x, y) => 0.36 + 0.2 * noise(x / 30, y / 8, 711) + max(0, (y - 160) * 0.012), high: () => 0.9,
    }));
    // (And forest at the head of it.)
    range(bg, c, { top: (x) => 189 + 4 * noise(x / 20, 1, 712), to: 262, cols: at(PALI, 0.2), side: h.side, seed: 713, sx: 7, sy: 9 });
    if (dark)
        within(c, (p, m) => rippleOut(p, m, lit, 260, 150, [look.on, [255, 240, 200], vivid(pal.accent, 0.66), vivid(pal.primary, 0.64)]));
    distance(c, 0.055);
    within(c, (p, m) => glitter(p, m, { x0: L, x1: R, y0: 119, y1: 134, n: 260, seed: 781, from: c.from, to: c.to, col: night ? [200, 214, 255] : [255, 255, 250], at: (x, y) => (x < 60 || x > 226) && y < 126 + 7 * noise(x / 9, 2, 782) - (x > 196 && x < 420 ? 9 : 0) }));
    // Ridge behind ridge, either side of the valley.
    flutes(bg, c, { top: along([[-400, 74], [-160, 70], [-60, 84], [20, 104], [90, 128], [150, 152], [196, 176], [230, 200], [300, 226]]), to: 262, till: 300, cols: at(PALI, 0.3), side: h.side, seed: 720, each: 34 });
    flutes(bg, c, { top: along([[270, 232], [330, 206], [372, 176], [430, 146], [500, 112], [560, 86], [640, 76], [760, 92], [1000, 84]]), to: 262, from: 270, cols: at(PALI, 0.26), side: h.side, seed: 724, each: 36 });
    const white = night ? [128, 140, 190] : mix(hz, [255, 255, 255], time === 'day' ? 0.85 : 0.35);
    within(c, vapour(c, { top: (x) => 58 + 12 * sin(x / 70), foot: (x) => 122 + 14 * sin(x / 53 + 1), col: white, dim: mix(white, night ? [40, 48, 90] : [140, 160, 176], 0.5), thick: 0.2, seed: 730, drift: 5, till: 150 }));
    within(c, vapour(c, { top: (x) => 62 + 12 * sin(x / 61 + 2), foot: (x) => 126 + 14 * sin(x / 47), col: white, dim: mix(white, night ? [40, 48, 90] : [140, 160, 176], 0.5), thick: 0.2, seed: 734, drift: 5, from: 400 }));
    distance(c, 0.12);
    flutes(bg, c, { top: along([[-400, 116], [-190, 120], [-110, 110], [-40, 134], [40, 172], [110, 204], [170, 226], [230, 244]]), to: 262, till: 230, cols: at(PALI, 0.12), side: h.side, seed: 740, each: 44 });
    flutes(bg, c, { top: along([[250, 250], [300, 238], [360, 208], [430, 186], [520, 150], [590, 132], [680, 138], [1000, 118]]), to: 262, from: 250, cols: at(PALI, 0.1), side: h.side, seed: 744, each: 46 });
    // Cloud shadow slides over the flutes, darker with the bass.
    const [lee, wind] = [along([[-400, 116], [-190, 120], [-110, 110], [-40, 134], [40, 172], [110, 204], [170, 226], [230, 244]]), along([[250, 250], [300, 238], [360, 208], [430, 186], [520, 150], [590, 132], [680, 138], [1000, 118]])].map((f) => known(L, R, f));
    const umber = mix(at(PALI, 0.1)[0], [10, 24, 50], 0.35);
    within(c, (p, m) => passingOver(p, m, { y0: 112, y1: 216, from: c.from, to: c.to, seed: 783, col: umber, v: m.on ? m.bass : 0.14, a: 0.5, at: (x, y) => (x < 230 ? y > lee(x) + 3 : x > 252 && y > wind(x) + 3) }));
    // A thread of a waterfall, far down one of them.
    c.liveBg.push((p, m) => {
        for (let j = 0; j < 52; j++)
            p.rect(-34 + round(sin(j * 0.2) * 1.2), 146 + j, noise(j / 3 - m.clock * 6, 1, 7) > 0.4 ? 2 : 1, 1, t([236, 246, 252]), 0.85);
    });
    distance(c, 0.2);
    // The spine we're on, going on ahead of us.
    flutes(bg, c, { top: along([[60, 252], [130, 226], [190, 204], [226, 196], [262, 201], [300, 214], [356, 236], [400, 256]]), to: 262, from: 60, till: 400, cols: at(PALI, 0.03), side: h.side, seed: 750, each: 38 });
    for (let k = 0; k < 40; k++) {
        // (A muddy path along the top of it.)
        const u = k / 40;
        bg.rect(232 + sin(u * 9) * 5 * (0.4 + u) - 1, 199 + u * 40, 2 + u * 7, 2, at(tones('#7a4a2c', '#a06a40'), 0)[k % 2]);
    }
    c.liveBg.push((p, m) => {
        for (let k = 0; k < 3; k++) {
            const u = 0.5 + 0.5 * sin(m.clock * 0.05 + k * 1.3);
            folk(p, 234 + sin(u * 9) * 5 + k * 3, 202 + u * 24 + k * 2, 9 + u * 6, k + 2, 1 + (floor(m.clock * 2 + k) % 2), t);
        }
    });
    birds(c, 96, 4, [236, 240, 240]);
    // The Fire Department's helicopter, come for somebody.
    c.touch.push({ id: 'chopper', kind: 'poke', x: 250, y: 40, w: 180, h: 60, far: true });
    const [A, Z] = [max(L, -240), min(R, 760)];
    c.liveBg.push((p, m) => {
        const s = passing(m, 'chopper', 43, 18, 34);
        if (s > 18)
            return;
        const u = s / 18;
        // It comes in, hangs there a while, and goes.
        const x = A - 60 + (Z - A + 120) * (u < 0.36 ? u * 1.25 : u < 0.62 ? 0.45 + (u - 0.36) * 0.12 : 0.481 + (u - 0.62) * 1.366);
        const y = 92 + sin(m.clock * 1.4) * 3 - 26 * abs(u - 0.5);
        const yel = ramp(t(hex('#f4c020')));
        const red = ramp(t(hex('#c8302a')));
        if (night && u > 0.3 && u < 0.7)
            for (let j = 0; j < 118; j++)
                for (let i = -j * 0.16; i <= j * 0.16; i++)
                    if (bayer(round(x + i), round(y + j)) < 0.5 - j / 300)
                        screen(p, x + 6 + i, y + 12 + j, [255, 250, 220], 0.32);
        paint(p, limb([[x - 6, y], [x - 34, y - 3]], [3.4, 1.4]), yel, { sh: 1, hi: 1 });
        paint(p, poly([[x - 32, y - 3], [x - 40, y - 12], [x - 36, y - 13], [x - 29, y - 3]]), red, { sh: 1, hi: 1 });
        paint(p, blob([[x - 12, y - 5], [x - 6, y - 11], [x + 9, y - 10], [x + 18, y - 1], [x + 15, y + 6], [x - 6, y + 7]]), yel, { sh: 3, hi: 1 });
        paint(p, blob([[x + 6, y - 8], [x + 14, y - 4], [x + 17, y + 1], [x + 6, y + 1]]), ramp(t(hex('#4a6a84'))), { sh: 1, hi: 1 });
        p.rect(x - 9, y + 2, 18, 2, red[2]);
        for (const e of [9, 11])
            p.rect(x - 9, y + e, 24, e === 11 ? 1 : 0, INK);
        for (const e of [-4, 9])
            p.line(x + e, y + 6, x + e - 2, y + 11, INK);
        p.rect(x, y - 15, 2, 5, INK);
        const spin = 34 * abs(cos(m.clock * 31));
        p.rect(x - spin, y - 16, spin * 2 + 2, 1, t(hex('#3a3440')), 0.9);
        p.rect(x - 35, y - 16, 72, 1, [200, 206, 216], 0.25);
        if (mod(m.clock, 1.2) < 0.6)
            glowAt(p, x - 38, y - 12, 9, 9, [255, 70, 60], 0.8);
        if (u > 0.36 && u < 0.64) {
            p.line(x + 2, y + 8, x + 2 + sin(m.clock * 2) * 2, y + 44, INK, 0.8);
            p.rect(x + sin(m.clock * 2) * 2, y + 44, 5, 7, t(hex('#e2844a')));
            p.rect(x + 1 + sin(m.clock * 2) * 2, y + 41, 3, 3, t(hex('#c98f68')));
        }
    });
    c.rate = 0.42;
    // --- the ridge itself: red mud, and green to either side ---
    const brow = (x) => 240 + max(0, abs(x - 240) - 120) * 0.05 - 8 * noise(x / 60, 2, 760) + (rough(x / 9, 1, 761, 2) - 0.5) * 6;
    soil(fg, c, { y0: brow, cols: tones('#4a2618', '#6c3a22', '#8e5432', '#b07448', '#cc9864'), horizon: 176, seed: 762, grit: 0.01 });
    const q = rng(c.seed + 33);
    const FERN = [tones('#1a3a1c', '#2c5c26', '#4a8434', '#7eb044', '#b4d45c'), tones('#2c4a1c', '#486e28', '#729a38', '#a8c850', '#d8e878')];
    growing(c, () => {
        for (let k = 0; k < (R - L) / 2.1; k++) {
            const x = L + q() * (R - L);
            const y = brow(x) + q() * (B - brow(x));
            if (abs(x - 240 - (y - 250) * 0.4) < 86 + (y - 240) * 0.8)
                continue;
            tuft(fg, x, y, 0.6 + (y - 236) / 80, FERN[k % 2], q, 12);
        }
    });
    // Ohia in flower: red brushes on grey wood.
    for (const [x, y, s] of [[-62, 250, 1.1], [494, 248, 1], [-206, 250, 1.2], [690, 250, 1.1], [860, 250, 1]]) {
        const wood = ramp('#7a6a60');
        paint(fg, limb([[x, y + 8], [x - 5 * s, y - 24 * s], [x + 4 * s, y - 52 * s]], [4 * s, 3 * s, 1.6]), wood, { sh: 2, hi: 1 });
        for (const [a, b] of [[-26, -58], [20, -66], [-8, -78], [30, -44]])
            paint(fg, limb([[x - 3 * s, y - 30 * s], [x + a * s, y + b * s]], [2.2 * s, 0.9]), wood, { sh: 1, hi: 0 });
        for (const [a, b, r] of [[-26, -60, 17], [18, -68, 18], [-6, -82, 19], [30, -46, 14], [2, -58, 16]])
            for (let k = 0; k < 110 * s; k++) {
                const [u, v] = [q() * 6.28, q() ** 0.6 * r * s];
                const [i, j] = [cos(u) * v * 1.15, sin(u) * v * 0.72];
                fg.rect(x + a * s + i, y + b * s + j, 3, 2, tone(tones('#2a4424', '#446a34', '#6c944a', '#a0c068'), 0.5 - j / (r * s) / 2.4 + (q() - 0.5) * 0.4, k, 1));
            }
        for (let k = 0; k < 13; k++) {
            const [a, b] = [x + (q() - 0.5) * 72 * s, y - (44 + q() * 46) * s];
            for (let g = 0; g < 15; g++)
                fg.line(a, b, a + cos(g * 0.42) * 4.4, b + sin(g * 0.42) * 4, hex(['#d8202c', '#f04838', '#b81430'][g % 3]));
            fg.rect(a - 1, b - 1, 2, 2, hex('#ffd05c'));
        }
    }
    // A rope to hold, tied from stake to stake.
    const stakes = [[84, 254], [168, 246], [316, 247], [398, 256]];
    for (const [x, y] of stakes)
        paint(fg, limb([[x, y], [x + 1, y - 26]], [2.4, 2]), ramp('#8a6a4a'), { sh: 1, hi: 1 });
    c.live.push((p, m) => {
        for (let k = 0; k < 3; k++) {
            const [a, b] = [stakes[k], stakes[k + 1]];
            const sag = 9 + (m.on ? 2 * m.dip + 5 * m.bass * (0.5 + 0.5 * swing(m.t + k, 2)) : sin(m.clock + k)) * (k === 1 ? 1.4 : 1);
            for (let i = 0; i <= b[0] - a[0]; i++) {
                const u = i / (b[0] - a[0]);
                const y = a[1] - 23 + (b[1] - a[1]) * u + sag * 4 * u * (1 - u);
                p.set(a[0] + i, y, t(hex(mod(i, 4) < 2 ? '#e8d4a4' : '#b89a64')));
                p.set(a[0] + i, y + 1, t(hex('#8a6a40')));
            }
        }
    });
    c.live.push((p, m) => {
        blades(p, m, { on: c, x0: L, x1: R, foot: () => 256, deep: 44, n: 170, tall: 24, cols: ['#4a8a34', '#6cac44', '#96c858'].map((v) => t(hex(v))), seed: 784, from: c.from, to: c.to, not: (x) => abs(x - 240) < 104 });
        if (!night)
            chaff(p, m, { x0: L, x1: R, y0: 196, y1: 270, n: 80, seed: 785, from: c.from, to: c.to, col: [255, 255, 236] });
        else
            fireflies(p, { ...m, dip: m.on ? 0.4 * m.dip + 0.6 * m.highs : 0 }, { x0: L, x1: R, y0: 206, y1: 266, n: 26, seed: 786, from: c.from, to: c.to });
    });
    // The sign nobody listens to.
    c.touch.push({ id: 'sign', kind: 'poke', x: 24, y: 206, w: 50, h: 54 });
    for (const x of [32, 64])
        paint(fg, box(x, 222, 3, 38), ramp('#6a5040'), { sh: 1, hi: 1 });
    c.live.push((p, m) => {
        const s = m.since('sign');
        const k = s < 1 ? round(sin(s * 24) * 2 * (1 - s)) : 0;
        paint(p, box(24 + k, 205, 51, 27), ramp(t(hex('#f0c828'))), { sh: 2, hi: 1 });
        p.text(30 + k, 208, 'END OF', t(INK));
        p.text(30 + k, 215, 'MAINTAINED'.slice(0, 10), t(INK));
        p.text(30 + k, 222, 'TRAIL', t(INK));
    });
    // A lantern on a rock, for being out later than planned.
    const lamp = c.is('lantern', dark);
    c.touch.push({ id: 'lantern', kind: 'flip', x: 424, y: 222, w: 30, h: 34 });
    boulder(fg, 440, 262, 22, 14, tones('#2e2a2c', '#4e4844', '#726a60', '#9a9080'), h.side, 770);
    paint(fg, box(434, 234, 11, 14), ramp('#c84a34'), { sh: 1, hi: 1 });
    fg.rect(436, 237, 7, 8, lamp ? hex('#fff0b8') : hex('#8aa0a4'));
    fg.line(434, 233, 439, 227, INK);
    fg.line(444, 233, 439, 227, INK);
    if (lamp) {
        c.lights.push({ x: 440, y: 244, rx: 110, ry: 80, col: [255, 208, 130], a: 0.9 });
        c.live.push((p, m) => {
            p.rect(436, 237, 7, 8, [255, 244, 200]);
            glowAt(p, 440, 241, 34, 30, [255, 206, 120], 0.6 + 0.25 * m.pulse);
        });
    }
    // Two who've sat down in the mud to laugh about it; and a rooster, since there always is one.
    c.live.push((p, m) => {
        extra(p, 520, 272, { top: '#f0c040', bottom: '#5a5a6a', skin: '#c98f68', hair: '#2b2333', hairStyle: 'bun', arms: m.energy > 0.5 ? 'up' : 'fold', shade: shadeOf(c) }, m.t, 0.7 * m.energy, m.pace);
        extra(p, 550, 274, { top: '#4f86b8', bottom: '#7a4f8f', skin: '#f0c8a8', hair: '#e0bd6a', hairStyle: 'cap', arms: 'one', shade: shadeOf(c) }, m.t + 1, 0.7 * m.energy, m.pace);
    });
    c.touch.push({ id: 'rooster', kind: 'poke', x: -30, y: 246, w: 40, h: 34 });
    c.live.push((p, m) => {
        const s = m.since('rooster');
        const crow = s < 1.6;
        const [x, y] = [-10 + round(sin(m.clock * 0.3) * 9), 274];
        const peck = !crow && (m.on ? mod(m.near, 2) === 0 && m.dip > 0.4 : sin(m.clock * 2) > 0.7) ? 6 : 0;
        const body = ramp(t(hex('#b8502a')));
        shadow(p, x, y, 9, 0.3);
        for (const e of [-2, 2])
            p.rect(x + e, y - 5, 1, 5, t(hex('#e8b040')));
        for (let k = 0; k < 5; k++)
            paint(p, limb([[x - 6, y - 10], [x - 13 - k, y - 18 + k * 2], [x - 15 + k, y - 10 + k * 2]], [1.6, 1.3, 0.8]), ramp(t(hex(k % 2 ? '#1f5a4c' : '#24406a'))), { sh: 0, hi: 1, line: false });
        paint(p, blob([[x - 8, y - 9], [x - 4, y - 14], [x + 4, y - 14], [x + 7, y - 9], [x + 2, y - 4], [x - 5, y - 4]]), body, { sh: 2, hi: 1 });
        const hy = y - 19 + peck * 1.6 - (crow ? 3 : 0);
        paint(p, limb([[x + 4, y - 12], [x + 8, hy]], [3.4, 2.4]), ramp(t(hex('#e8a03c'))), { sh: 1, hi: 1 });
        p.rect(x + 6, hy - 5, 5, 3, t(hex('#e02c2c')));
        p.rect(x + 9, hy + 2, 2, 3, t(hex('#e02c2c')));
        p.rect(x + 11, hy - 1, 3, crow ? 3 : 2, t(hex('#f0c050')));
        p.set(x + 8, hy - 1, INK);
        if (crow)
            p.text(x + 16, hy - 8 - s * 6, 'JK'[0], vivid(pal.accent, 0.7), 1 - s / 1.6);
    });
    // Mist blowing over the ridge, between us and all that.
    c.front.push(vapour(c, { top: () => 172, foot: () => 250, col: white, dim: white, thick: 0.02, seed: 780, drift: 16, size: 1.5 }));
    for (const e of [-1, 1])
        for (let k = 0; k < 46; k++) {
            const v = q();
            const x = (e < 0 ? c.edge.l : c.edge.r) - e * v * v * 104;
            const up = 74 * (0.3 + q() * 0.7) * (1.1 - v * 0.7);
            const bend = -e * (8 + q() * 26);
            paint(c.close, limb([[x, B + 4], [x + bend * 0.3, B - up * 0.7], [x + bend, B - up * 0.86]], [2.6, 2.2, 0.5]), ramp(['#4a8434', '#2c5c26', '#7eb044'][k % 3]), { sh: 1, hi: 1, line: false });
        }
}
// --- the Mirador del Silenci -------------------------------------------------------------------------
/** A table of limestone: forest on top, a white cliff, forest falling away below it, perhaps another cliff. */
function mesa(p, c, o) {
    for (let x = max(c.L, o.from ?? c.L); x < min(c.R, o.till ?? c.R); x++) {
        const top = round(o.top(x) + (rough(x / 4, 1, o.seed, 2) - 0.5) * 3);
        const tall = o.cliff(x) * (0.8 + 0.4 * noise(x / 9, 2, o.seed));
        for (let y = top; y < o.to; y++) {
            const d = y - top;
            const lid = 4 + 2 * noise(x / 7, 3, o.seed);
            const again = o.second ? d - o.second - 8 * noise(x / 40, 4, o.seed) : -1;
            const face = (d > lid && d < lid + tall) || (again > 0 && again < tall * 0.4 && noise(x / 26, 5, o.seed) > 0.42);
            if (face) {
                const crack = noise(x / 2.4, y / 16, o.seed + 6) - 0.5 + (noise(x / 7, y / 40, o.seed + 7) - 0.5);
                const bed = mod(y + 2 * noise(x / 30, 1, o.seed), 6) < 1 ? -0.2 : 0;
                p.set(x, y, tone(o.stone, 0.62 + crack * 0.7 + bed + (noise((x + 2) / 11, 8, o.seed) - noise((x - 2) / 11, 8, o.seed)) * o.side * 1.4, x, y));
                continue;
            }
            // Oak and beech, crown by crown, some of them turned.
            const s = 3 + d * 0.012;
            const [i, j] = [floor(x / s + 0.5 * (floor(y / s) % 2)), floor(y / s)];
            const k = speck(i, j, o.seed + 8);
            const kind = noise(x / 24, y / 15, o.seed + 9) + k * 0.4;
            const cols = o.wood[kind > 1.02 ? 2 : kind > 0.82 ? 1 : 0];
            const spur = (rough((x + 2) / 17, y / 34, o.seed + 10) - rough((x - 2) / 17, y / 34, o.seed + 10)) * o.side * 2.6;
            p.set(x, y, tone(cols, 0.46 + spur + (k - 0.5) * 0.4 + (0.5 - mod(y / s, 1)) * 0.36, x, y));
        }
    }
}
export function silenci(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, {
        dawn: { sky: ['#5a6aa8', '#a088b4', '#ec9aa0', '#ffc090', '#ffe6b0'] }, day: { sky: ['#4a86c4', '#82aed4', '#b8d0de', '#e6e6dc'] },
        dusk: { sky: ['#3a3a80', '#8a5a9c', '#e07a88', '#ff9e60', '#ffd67c'], cloud: '#e0788a', amb: [214, 156, 146] }, night: {},
    }[time]);
    const dark = isDark(time);
    const night = time === 'night';
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[152, 288], [330, 288], [30, 292], [478, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const sun = time === 'day' ? [150, 34] : night ? [140, 38] : [300, 118];
    sky(c, L, T, R - L, 170 - T, { sun, r: 13, hour: h, clouds: 0, stars: 1.6, arc: { x0: 110, x1: 320, hz: 146, top: 112 } });
    if (night)
        milkyWay(c, 380, 520, 130, 40);
    clouds(c, { cols: time === 'dusk' ? ['#8a4a80', '#e87888', '#ffc890'] : DECK[time], cover: night ? 0 : 0.36, to: 124, low: low(time), hole: { x: sun[0], y: sun[1], r: 18 }, size: 90 });
    if (night)
        within(c, (p, m) => starlight(p, m, { x0: L, x1: R, top: T, below: () => 132, n: 80, seed: 801, from: c.from, to: c.to }));
    const hz = mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.42);
    const at = (v, far = 0) => dye(v, h.amb, hz, far);
    // The Pyrenees, snow on them.
    range(bg, c, { top: (x) => 134 - 14 * noise(x / 44, 2, 803) - 7 * noise(x / 13, 3, 803), to: 170, cols: at(tones('#4a5478', '#6a7494', '#8e98b0', '#b8bccc'), 0.5), side: h.side, seed: 804, snow: () => 134, snowCols: at(tones('#a8b4cc', '#ccd4e4', '#ecf0f6', '#ffffff'), 0.3) });
    range(bg, c, { top: (x) => 146 - 10 * noise(x / 60, 2, 805), to: 262, cols: at(tones('#3c4668', '#58627e', '#7a849a'), 0.44), side: h.side, seed: 806, relief: 1.4 });
    distance(c, 0.03);
    const STONE = tones('#6e6054', '#a08e78', '#cbb89a', '#ead9b8', '#fff4d8');
    const WOOD = [tones('#1c2a1c', '#2e4224', '#48602e', '#6c843e'), tones('#4a3018', '#744a20', '#a06c2c', '#cc9640'), tones('#5a2418', '#8c3a20', '#bc5a2c', '#e08a48')];
    const white = night ? [150, 162, 214] : mix(hz, [255, 255, 255], time === 'day' ? 0.86 : 0.5);
    const under = night ? [44, 52, 104] : mix(white, time === 'dusk' ? [190, 100, 130] : [140, 150, 184], 0.55);
    within(c, vapour(c, { top: (x) => 156 + 4 * sin(x / 60), foot: () => 206, sea: true, col: white, dim: under, thick: 0.62, seed: 808, drift: 1.6, size: 1.2, lift: 7 }));
    distance(c, 0.045);
    // The long table across the valley.
    mesa(bg, c, { top: along([[-400, 126], [-180, 122], [60, 108], [230, 102], [318, 98], [330, 104], [350, 124], [384, 152], [420, 176], [460, 200]]), cliff: along([[-400, 6], [-60, 9], [60, 14], [300, 21], [330, 16], [350, 0], [1000, 0]]), to: 262, till: 460, seed: 811, side: h.side, stone: at(STONE, 0.2), wood: WOOD.map((v) => at(v, 0.22)), second: 34 });
    mesa(bg, c, { top: along([[520, 200], [560, 168], [600, 148], [640, 140], [820, 134], [1000, 130]]), cliff: along([[520, 0], [590, 0], [620, 14], [1000, 18]]), to: 262, from: 520, seed: 813, side: h.side, stone: at(STONE, 0.3), wood: WOOD.map((v) => at(v, 0.34)) });
    within(c, (p, m) => {
        // Light along the cliff, moving with the song: the last of the sun, or somebody's lamps.
        if (!m.on)
            return;
        for (let k = 0; k < 11; k++)
            glowAt(p, 40 + k * 27, 118 - k * 0.8, 20, 13, night ? vivid(k % 2 ? pal.accent : pal.primary, 0.62) : time === 'day' ? [255, 244, 206] : [255, 190, 110], (time === 'day' ? 0.34 : 0.5) * bar(m, k, 11));
    });
    within(c, vapour(c, { top: (x) => 178 + 7 * sin(x / 47) + 4 * sin(x / 19), foot: () => 242, sea: true, col: white, dim: under, thick: 0.8, seed: 815, drift: 3.2, lift: 13 }));
    distance(c, 0.09);
    // Nearer, a promontory; a road, and a chapel with a bell on it.
    mesa(bg, c, { top: along([[-400, 150], [-150, 156], [-70, 166], [-10, 176], [30, 186], [58, 200], [96, 226], [130, 250]]), cliff: along([[-400, 14], [-60, 20], [30, 24], [62, 0], [1000, 0]]), to: 262, till: 130, seed: 821, side: h.side, stone: at(STONE, 0.07), wood: WOOD.map((v) => at(v, 0.08)) });
    mesa(bg, c, { top: along([[316, 262], [350, 236], [380, 212], [404, 200], [440, 194], [560, 190], [700, 190], [1000, 176]]), cliff: along([[316, 0], [370, 0], [396, 15], [460, 20], [1000, 24]]), to: 262, from: 316, seed: 825, side: h.side, stone: at(STONE, 0.05), wood: WOOD.map((v) => at(v, 0.05)) });
    const chapel = c.is('chapel', dark);
    const CX = 438;
    c.touch.push({ id: 'chapel', kind: 'flip', x: CX - 28, y: 146, w: 60, h: 54, far: true });
    const wall = chapel && dark ? dye(tones('#8a6238', '#c89654', '#f0c880', '#ffe8b4'), [255, 236, 210]) : at(tones('#6a5a4a', '#94806a', '#beaa8c', '#e2d0b0'), 0.02);
    for (let i = -20; i <= 20; i++)
        for (let j = 0; j < 20 + (i > -12 ? max(0, 9 - abs(i - 3) * 0.6) : 0); j++)
            bg.set(CX + i, 197 - j, tone(wall, 0.55 + (speck(floor((CX + i + (floor(j / 3) % 2) * 2) / 4), floor(j / 3), 830) - 0.5) * 0.6 + (i / 20) * h.side * 0.2, CX + i, j));
    for (let i = -22; i <= 23; i++)
        for (let j = 0; j < 4; j++)
            bg.set(CX + i, 177 - max(0, 9 - abs(i - 3) * 0.55) - j + 3, at(tones('#6a3424', '#a0583a', '#c87c52'), 0.02)[mod(i, 3) === 0 ? 0 : j > 2 ? 2 : 1]);
    for (let y = 149; y < 198; y++)
        for (let i = -8; i < 0; i++)
            bg.set(CX - 13 + i, y, tone(wall, 0.62 + (i > -3 === h.side > 0 ? 0.2 : -0.1) + (y % 4 === 0 ? -0.14 : 0), CX + i, y));
    bg.rect(CX - 19, 153, 4, 9, at(tones('#2a2030'))[0]);
    for (let j = 0; j < 6; j++)
        bg.rect(CX - 22 + j * 0.8, 149 - j, 10 - j * 1.6, 1, at(tones('#a0583a'), 0.02)[0]);
    bg.rect(CX + 1, 183, 7, 15, at(tones('#3a2420'))[0]);
    for (const [x, hh] of [[CX - 34, 40], [CX - 43, 33], [CX + 32, 44], [CX + 41, 36]])
        for (let j = 0; j < hh; j++)
            for (let i = -4; i <= 4; i++)
                if (abs(i) < 4.4 * sin(min(1, (j + 4) / hh) * PI * 0.9) ** 0.6)
                    bg.set(x + i, 198 - j, tone(at(tones('#12241a', '#1f3a24', '#335832', '#52783e'), 0.03), 0.5 + (i / 5) * h.side * 0.3 + (speck(x + i, j, 831) - 0.5) * 0.6, x + i, j));
    c.liveBg.push((p, m) => {
        // Its bell keeps time.
        const s = m.on ? sin((m.t + 0.5) * PI) * 2.4 * m.mids : sin(m.clock * 0.7) * 0.4;
        p.rect(CX - 18 + s, 155, 3, 4, t(hex('#d8a83c')));
        if (chapel) {
            p.rect(CX + 2, 185, 5, 12, [255, 210, 130]);
            if (dark)
                glowAt(p, CX, 181, 54, 40, [255, 200, 120], 0.4 + 0.2 * m.pulse);
        }
    });
    c.liveBg.push(vapour(c, { top: (x) => 214 + 5 * sin(x / 41) + 4 * sin(x / 17 + 1), foot: () => 262, col: white, dim: under, sea: true, thick: 0.7, seed: 835, drift: 6, from: 40, till: 400, lift: 10 }));
    // Vultures, round and round on the last of the warm air.
    c.touch.push({ id: 'vultures', kind: 'poke', x: 180, y: 50, w: 160, h: 60, far: true });
    c.liveBg.push((p, m) => {
        if (night)
            return;
        for (let k = 0; k < 5; k++) {
            const a = m.clock * (0.16 + k * 0.02) + k * 1.4;
            const wide = 60 + k * 16 + (m.since('vultures') < 4 ? 20 : 0);
            const [x, y] = [250 + cos(a) * wide, 78 + sin(a) * 15 - k * 5];
            const s = 6 + k + sin(a) * 2;
            const tilt = -sin(a) * 2;
            for (let i = -s; i <= s; i++)
                p.rect(x + i, y - abs(i) * 0.24 + (i / s) * tilt, 1, abs(i) < s * 0.7 ? 2 : 1, t(hex('#3a3038')));
            p.rect(x - 1, y - 1, 3, 4, t(hex('#6a5448')));
        }
    });
    c.rate = 0.24;
    // --- the ledge ---
    const lip = (x) => 236 + 5 * noise(x / 34, 2, 840) + (rough(x / 6, 1, 841, 2) - 0.5) * 5 - max(0, abs(x - 240) - 200) * 0.03;
    const slab = tones('#5a4e46', '#867668', '#b0a08a', '#d4c4a8', '#f0e4c8');
    for (let x = L; x < R; x++)
        for (let y = round(lip(x)); y < B; y++) {
            // Flat stone, split into beds, worn into bowls.
            const z = y - 176;
            const [u, v] = [((x - 240) * 90) / z, 5200 / z];
            const crack = abs(rough(u / 26, v / 9, 842, 3) - 0.5) < 0.02 || abs(rough(u / 60 + 9, v / 30, 843, 2) - 0.5) < 0.012;
            const lichen = rough(u / 9, v / 5, 844, 2) > 0.7;
            fg.set(x, y, lichen && !crack ? tone(tones('#7a7c4c', '#a8a45c', '#d0c474'), speck(x, y, 845), x, y) : tone(slab, 0.62 + (rough(u / 18, v / 6, 846) - 0.5) * 0.9 - (crack ? 0.5 : 0) + (y < lip(x) + 2 ? 0.2 : 0), x, y));
        }
    laid(c, 176, lip);
    const q = rng(c.seed + 47);
    for (let k = 0; k < (R - L) / 46; k++) {
        const x = L + q() * (R - L);
        if (abs(x - 240) < 70)
            continue;
        boulder(fg, x, lip(x) + 5 + q() * 20, 7 + q() * 12, 6 + q() * 9, slab, h.side, k + 850);
    }
    const SCRUB = [tones('#24381f', '#3c562a', '#5e7a38', '#8ca04c'), tones('#5a3018', '#8c5222', '#c0803a', '#e8b45c'), tones('#5a2018', '#92341f', '#cc5a2c', '#f08c48')];
    growing(c, () => {
        for (let k = 0; k < (R - L) / 8; k++) {
            const x = L + q() * (R - L);
            const y = lip(x) + 1 + q() ** 1.5 * (B - lip(x) - 6);
            if (abs(x - 240) < 60 && y > 246)
                continue;
            tuft(fg, x, y, 0.4 + (y - 230) / 100, SCRUB[floor(q() * 3)], q, 11);
        }
    });
    // A steel frame, as tall as a room, stood on the edge for looking through.
    const FX = 88;
    const lit = c.is('frame', dark);
    c.touch.push({ id: 'frame', kind: 'flip', x: FX - 50, y: 150, w: 100, h: 104 });
    const rust = ramp('#8a4a30');
    for (const [x, y, w, hh] of [[FX - 50, 146, 100, 7], [FX - 50, 146, 7, 106], [FX + 43, 146, 7, 106], [FX - 50, 245, 100, 8]])
        paint(fg, box(x, y, w, hh), rust, { sh: 2, hi: 1 });
    shadow(fg, FX, 254, 54, 0.3);
    c.live.push((p, m) => {
        if (lit)
            for (let k = 0; k < 40; k++) {
                // A thread of light goes round it, a side to a beat.
                const u = k / 40;
                const e = u * 4;
                const [x, y] = e < 1 ? [FX - 43 + e * 86, 153] : e < 2 ? [FX + 42, 153 + (e - 1) * 91] : e < 3 ? [FX + 42 - (e - 2) * 86, 244] : [FX - 44, 244 - (e - 3) * 91];
                const v = m.on ? max(0, 1 - mod(m.t / 4 - u, 1) * 2.4) ** 1.4 : 0.45;
                const col = mix([255, 214, 140], vivid(pal.accent, 0.66), 0.5);
                p.rect(x, y, 2, 2, mix(col, [255, 255, 255], 0.5 * v), 0.3 + 0.7 * v);
                if (k % 2 === 0)
                    glowAt(p, x, y, 12, 12, col, (0.2 + 0.7 * v) * (dark ? 1 : 0.5));
            }
        // Two, sitting in it with their feet over the edge.
        extra(p, FX - 14, 250, { top: '#d8604a', bottom: '#3a3f5c', skin: '#f0c8a8', hair: '#4a2f22', hairStyle: 'long', arms: 'down', shade: shadeOf(c) }, m.t, 0.3 * m.energy, m.pace);
        extra(p, FX + 12, 250, { top: '#4a7a6a', bottom: '#3a3f5c', skin: '#b97a52', hair: '#2b2333', hairStyle: 'short', arms: 'glass', shade: shadeOf(c) }, m.t + 1, 0.3 * m.energy, m.pace);
        paint(p, box(FX - 34, 238, 68, 6), ramp(t(hex('#a08468'))), { sh: 1, hi: 1 });
        for (const x of [FX - 30, FX + 27])
            p.rect(x, 244, 3, 8, t(hex('#6a5444')));
    });
    // A pine the wind has been at for a hundred years.
    const bark = ramp('#8a5a40');
    const PX = 556;
    paint(fg, limb([[PX, 256], [PX + 10, 214], [PX + 2, 176], [PX + 22, 146]], [7, 5.4, 4, 2]), bark, { sh: 3, hi: 1 });
    for (const [a, b] of [[62, 128], [-16, 150], [48, 164], [84, 150]])
        paint(fg, limb([[PX + 6, 186], [PX + a * 0.6, (b + 176) / 2], [PX + a, b]], [3, 2, 1]), bark, { sh: 1, hi: 1 });
    const needles = tones('#142618', '#24401f', '#3c622a', '#648a38', '#98b050');
    for (const [a, b, rx, ry] of [[26, 136, 30, 11], [64, 122, 32, 11], [-16, 146, 22, 8], [50, 160, 24, 8], [90, 146, 26, 9]])
        for (let j = -ry; j <= ry * 0.7; j++)
            for (let i = -rx; i <= rx; i++) {
                const n = rough((PX + a + i) / 5, (b + j) / 3, 860, 3);
                if ((i / rx) ** 2 + (j / ry) ** 2 + (n - 0.5) * 1.7 < 0.92)
                    fg.set(PX + a + i, b + j, tone(needles, 0.55 - (j / ry) * 0.36 + (0.5 - n) * 0.9 + (i / rx) * h.side * 0.12, PX + a + i, b + j));
            }
    // Sheep, who got here first.
    c.live.push((p, m) => {
        // Dry stems between the stones, midges in the sun, and grit that hops on the bare rock.
        blades(p, m, { on: c, x0: L, x1: R, foot: () => 258, deep: 42, n: 130, tall: 15, cols: ['#a06c2c', '#cc9640', '#bc5a2c'].map((v) => t(hex(v))), seed: 836, from: c.from, to: c.to });
        grit(p, m, { on: c, x0: L, x1: R, y0: 250, y1: 300, n: 70, seed: 837, from: c.from, to: c.to, col: t(hex('#f4e8cc')) });
        if (!night)
            chaff(p, m, { x0: L, x1: R, y0: 196, y1: 278, n: 130, seed: 838, from: c.from, to: c.to, col: [255, 252, 230] });
    });
    c.touch.push({ id: 'sheep', kind: 'poke', x: -110, y: 240, w: 90, h: 36 });
    c.live.push((p, m) => {
        for (const [k, [x0, y, d]] of [[-90, 262, 1], [-52, 270, -1], [-26, 260, 1]].entries()) {
            const s = m.since('sheep');
            const hop = s < 0.5 ? round(5 * sin((s / 0.5) * PI)) : 0;
            const x = x0 + round(sin(m.clock * 0.14 + k * 2) * 6);
            const wool = ramp(t(hex(k === 1 ? '#5a4a44' : '#efe4d0')));
            const face = ramp(t(hex('#3a2e30')));
            const graze = s > 4 && sin(m.clock * 0.4 + k * 2) > -0.1 && !(m.energy > 0.7);
            shadow(p, x, y, 13, 0.3);
            for (const e of [-8, -4, 5, 8])
                p.rect(x + e, y - 7 - hop, 2, 7, face[2]);
            paint(p, blob([[x - 12, y - 8 - hop], [x - 11, y - 18 - hop], [x, y - 21 - hop], [x + 11, y - 18 - hop], [x + 12, y - 8 - hop], [x, y - 5 - hop]]), wool, { sh: 3, hi: 2 });
            for (let i = 0; i < 16; i++)
                p.rect(x - 10 + ((i * 7) % 20), y - hop - 8 - ((i * 5) % 11), 2, 1, wool[i % 2 ? 3 : 1]);
            const [hx, hy] = graze ? [x + d * 15, y - 5] : [x + d * 14, y - 20 - hop + (m.on ? round(m.dip) : 0)];
            paint(p, ell(hx, hy, 4, 3), face, { sh: 1, hi: 1 });
            p.rect(hx - d * 4, hy - 3, 3, 2, face[1]);
            p.set(hx + d, hy - 1, [240, 230, 210]);
        }
    });
    overhang(c, 1, tones('#8c3a20', '#bc5a2c', '#e08a48', '#cc9640', '#6c843e'), { n: 260, wide: 100, tall: 58 });
}
// --- Lake George ----------------------------------------------------------------------------------------
const TURNED = [
    tones('#6a2c14', '#a04a1c', '#d0702a', '#f09a40', '#ffc868'), tones('#6a4a14', '#a0741c', '#d4a02c', '#f4c844', '#ffe67c'), tones('#5a1418', '#94201f', '#cc3428', '#ec5c40', '#ff9068'),
    tones('#1a3020', '#2a4a2a', '#406a36', '#64904a', '#94b464'), tones('#3a4418', '#5e6c24', '#8a9634', '#b8bc4c', '#dcd874'),
];
/** Hills of turned leaves, crown by crown, bigger as they come: from `top(x)` down to `to`. */
function woods(p, c, o) {
    const [x0, x1] = [max(c.L - 8, o.from ?? -Infinity), min(c.R + 8, o.till ?? Infinity)];
    let [a, b] = [Infinity, -Infinity];
    for (let x = x0; x < x1; x += 4)
        [a, b] = [min(a, o.top(x)), max(b, typeof o.to === 'number' ? o.to : o.to(x))];
    for (let y = a, r = 0; y < b; r++) {
        const v = (y - a) / max(1, b - a);
        const s = o.small + (o.big - o.small) * v;
        for (let x = x0 + speck(r, 1, o.seed) * s; x < x1; x += s * (0.75 + 0.5 * speck(round(x), r, o.seed))) {
            const foot = typeof o.to === 'number' ? o.to : o.to(x);
            if (y < o.top(x) || y > foot)
                continue;
            const k = speck(round(x), r, o.seed + 1);
            const patchy = noise(x / 46, y / 13, o.seed + 2);
            const conifer = k * 0.6 + patchy * 0.7 < o.pines;
            const cols = conifer ? o.cols[3] : o.cols[[0, 1, 0, 2, 1, 4][floor(speck(round(x), r, o.seed + 3) * 6)]];
            const lie = (rough((x + 5) / 40, y / 40, o.seed + 4) - rough((x - 5) / 40, y / 40, o.seed + 4)) * o.side * 2.4;
            if (conifer && s > 4) {
                for (let j = 0; j < s * 2.1; j++)
                    for (let i = -j * 0.26; i <= j * 0.26; i++)
                        p.set(x + i, y - s * 1.5 + j, tone(cols, 0.36 + lie + (i / (j * 0.26 + 1)) * o.side * 0.24 - (mod(j, 4) < 1 ? 0.16 : 0) + (speck(round(x + i), j, 5) - 0.5) * 0.3, round(x + i), j));
                continue;
            }
            const w = s * (0.52 + k * 0.3);
            for (let j = -w; j <= w; j++)
                for (let i = -w; i <= w; i++)
                    if (i * i + j * j <= w * w * (0.75 + 0.4 * speck(round(x + i), round(y + j), 6)))
                        p.set(x + i, y - w * 0.6 + j, tone(cols, 0.5 + lie - (j / w) * 0.26 + (i / w) * o.side * 0.16 + (speck(round(x + i), round(y + j), 7) - 0.5) * 0.34, round(x + i), round(y + j)));
        }
        y += s * 0.55;
    }
}
/** Fireworks over the far shore: a shell every other beat, opening on it and falling as sparks. Nothing flashes: each fades out slowly. */
function fireworks(p, m, cols, floorY) {
    const beat = m.on ? m.t / 2 : m.clock / 3.4;
    for (let k = 0; k < 4; k++) {
        const n = floor(beat) - k;
        const age = beat - n;
        if (age > 3.4 || n < 0)
            continue;
        const x = 176 + speck(n, 1, 870) * 150;
        const y = 54 + speck(n, 2, 870) * 44;
        const col = cols[mod(n, cols.length)];
        const size = 26 + 20 * speck(n, 3, 870) * (m.on ? 0.6 + 0.6 * m.energy : 0.8);
        const open = 1 - (1 - min(1, age / 1.1)) ** 3;
        const fade = max(0, 1 - age / 3.2) ** 1.2;
        const arms = 30;
        for (let i = 0; i < arms; i++) {
            const a = (i / arms) * PI * 2 + n;
            const far = size * (0.7 + 0.3 * speck(i, n, 871)) * open;
            for (let q = 0; q < 6; q++) {
                const d = far * (1 - q * 0.11 * (1 - open * 0.4));
                const [sx, sy] = [x + cos(a) * d, y + sin(a) * d * 0.92 + age * age * 3.4];
                if (sy < floorY)
                    p.rect(sx, sy, q < 2 ? 2 : 1, q < 2 ? 2 : 1, q === 0 ? mix(col, [255, 255, 255], 0.65) : col, min(1, fade * 1.5) * (1 - q * 0.13));
            }
        }
        glowAt(p, x, y, size * 1.7, size * 1.5, col, 0.55 * fade);
        // The next one on its way up.
        if (k === 0) {
            const u = beat - floor(beat);
            const [nx, ny] = [176 + speck(n + 1, 1, 870) * 150, 54 + speck(n + 1, 2, 870) * 44];
            if (u > 0.45)
                for (let j = 0; j < 7; j++)
                    p.set(nx + sin(j) * 0.6, floorY - ((u - 0.45) / 0.55) * (floorY - ny) + j * 2, [255, 226, 170], 0.8 - j * 0.11);
        }
    }
}
export function lakegeorge(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, {
        dawn: { sky: ['#8a90c4', '#b8a4cc', '#e8b0bc', '#ffc8a8', '#ffe8bc'], amb: [226, 196, 210] }, day: { sky: ['#2f74c4', '#5e9cdc', '#a0c8ea', '#dce8ec'] },
        dusk: { sky: ['#5a2a5a', '#b04058', '#f06a3c', '#ffa040', '#ffd468'], cloud: '#e85a3c', amb: [212, 142, 128] }, night: { amb: [92, 96, 146] },
    }[time]);
    const dark = isDark(time);
    const night = time === 'night';
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[156, 288], [330, 288], [54, 292], [478, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const HZ = 176;
    const sun = time === 'day' ? [104, 34] : night ? [96, 38] : [236, 120];
    sky(c, L, T, R - L, 170 - T, { sun, r: 12, hour: h, clouds: 0, arc: { x0: 66, x1: 290, hz: 148, top: 112 } });
    clouds(c, { cols: time === 'day' ? ['#7e8ea8', '#ccd4dc', '#ffffff'] : time === 'dusk' ? ['#8a3050', '#f0583c', '#ffc060'] : DECK[time], cover: night ? 0.12 : 0.66, to: 132, low: low(time), hole: { x: sun[0], y: sun[1], r: 16 }, size: 84 });
    const hz = mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.5);
    const at = (v, far = 0) => dye(v, h.amb, hz, far);
    range(bg, c, { top: (x) => 128 - 18 * noise(x / 70, 2, 881) - 5 * noise(x / 22, 3, 881), to: 176, cols: at(tones('#3e4c86', '#5a6a9c', '#7e8cb4', '#a8b0c8'), 0.34), side: h.side, seed: 882, relief: 1.2 });
    distance(c, 0.03);
    const glowing = c.is('fireworks', night);
    c.touch.push({ id: 'fireworks', kind: 'flip', x: 170, y: 40, w: 160, h: 80, far: true });
    const shells = [[255, 90, 120], [120, 240, 160], [255, 206, 100], vivid(pal.accent, 0.66), vivid(pal.primary, 0.66)];
    if (glowing)
        within(c, (p, m) => fireworks(p, m, shells, 150));
    // Hill behind hill of it.
    const FAR = TURNED.map((v) => at(v, 0.36));
    woods(bg, c, { top: (x) => 146 - 18 * noise(x / 80, 2, 884) - 5 * sin(x / 60), to: HZ, cols: FAR, seed: 885, side: h.side, small: 2.4, big: 3.4, pines: 0.34 });
    // The wind turns whole hillsides of leaves to the light and back.
    within(c, (p, m) => {
        const v = m.on ? m.mids : 0.12;
        for (let k = 0; k < 520; k++) {
            const x = L + speck(k, 1, 909) * (R - L);
            if (x < c.from || x > c.to)
                continue;
            const g = sin(m.clock * 1.2 + x * 0.04 + speck(k, 3, 909) * 2);
            if (g > 0.1)
                p.rect(x, 146 + speck(k, 2, 909) * 26, 2, 1, FAR[k % 3][4], min(0.9, v * g * 1.2));
        }
    });
    distance(c, 0.055);
    const MID = TURNED.map((v) => at(v, 0.17));
    woods(bg, c, { top: along([[-400, 128], [-200, 122], [-90, 134], [10, 152], [90, 162], [200, 166], [320, 160], [430, 146], [540, 130], [660, 126], [1000, 134]]), to: HZ + 2, cols: MID, seed: 887, side: h.side, small: 4, big: 5.6, pines: 0.42 });
    const mist = night ? [120, 130, 180] : mix(hz, [255, 255, 255], 0.5);
    if (time !== 'day')
        within(c, vapour(c, { top: (x) => 126 + 9 * sin(x / 50), foot: (x) => 172 + 3 * sin(x / 30), col: mist, dim: mix(mist, hz, 0.4), thick: 0.06, seed: 889, drift: 2.4 }));
    distance(c, 0.09);
    // --- the far shore, a white house with a red maple by it, an island; and all of it again in the water ---
    const deep = night ? hex('#141e48') : dark ? hex('#6a3a5c') : time === 'dawn' ? hex('#8a88b4') : hex('#2c5688');
    sea(bg, c, { y0: HZ, y1: 262, far: mix(hex(h.sky[3] ?? h.sky[2]), deep, 0.35), near: deep, rough: 0.6 });
    const was = painted(bg);
    const NEAR = TURNED.map((v) => at(v, 0.05));
    const shore = (x) => HZ + 3 + 2 * sin(x / 37);
    woods(bg, c, { top: along([[-400, 140], [-160, 146], [-60, 162], [-10, 176], [20, 190]]), to: shore, till: 16, cols: NEAR, seed: 891, side: h.side, small: 8, big: 12, pines: 0.5 });
    woods(bg, c, { top: along([[330, 190], [360, 172], [430, 158], [520, 150], [1000, 142]]), to: shore, from: 340, cols: NEAR, seed: 893, side: h.side, small: 8, big: 12, pines: 0.46 });
    const lawn = at(tones('#4a6a24', '#6e9034', '#98b848'), 0.04);
    for (let x = 306; x < 420; x++)
        for (let y = round(172 + max(0, 330 - x) * 0.2 + max(0, x - 400) * 0.2); y < 181; y++)
            bg.set(x, y, tone(lawn, rough(x / 6, y / 2, 895, 2), x, y));
    const HX = 344;
    const board = at(tones('#a8a8b0', '#d0d0d2', '#f0eee8', '#ffffff'), 0.02);
    for (let i = 0; i < 38; i++)
        for (let j = 0; j < 12; j++)
            bg.set(HX + i, 175 - j, tone(board, (i < 26 ? 0.7 : 0.4) + (j % 3 === 0 ? -0.18 : 0), HX + i, j));
    for (let j = 0; j < 9; j++)
        for (let i = -2 + j * 0.7; i < 40 - j * 0.5; i++)
            bg.set(HX + i, 163 - j, tone(at(tones('#2c2830', '#48424a', '#6a626a'), 0.03), 0.5 + (mod(i + j, 4) < 1 ? -0.3 : 0), HX + i, j));
    bg.rect(HX + 28, 150, 4, 8, at(tones('#8a4438'))[0]);
    for (const i of [4, 11, 18, 29])
        bg.rect(HX + i, 166, 4, 5, dark ? [255, 214, 130] : at(tones('#4a5e74'))[0]);
    for (const [x, s, k] of [[HX + 50, 34, 2], [HX - 12, 24, 2], [HX + 66, 26, 0]])
        leafy(bg, x, 177, s, NEAR[k], h.side, 897 + x, { full: 0.8, tall: 0.6 });
    // The island: pines, and a bog run out from it like a tail.
    for (let x = 40; x < 236; x++) {
        const w = 3.4 * max(0, 1 - abs(x - 118) / 78) + (x > 170 ? 1.2 * max(0, 1 - (x - 170) / 66) : 0);
        for (let j = -w; j <= w; j++)
            bg.set(x, 191 + 2 * sin(x / 30) + j, tone(at(tones('#4a2c1c', '#74482a', '#a06c38', '#c4964c'), 0.04), rough(x / 5, j / 2, 899, 2), x, round(j)));
    }
    for (let k = 0; k < 15; k++) {
        const x = 72 + k * 6.4 + speck(k, 1, 900) * 4;
        if (k % 4 === 2)
            leafy(bg, round(x), 190, 15 + speck(k, 2, 900) * 6, NEAR[k % 3], h.side, 901 + k, { full: 0.8 });
        else
            fir(bg, round(x), 191, 17 + speck(k, 2, 900) * 15 - abs(k - 7), NEAR[3], h.side, 902 + k);
    }
    reflect(c, was, { y0: HZ + 5, y1: 236, tint: deep, a: 0.26, squash: 1.05, wob: 4 });
    // (The island again over its own reflection.)
    c.liveBg.push((p, m) => {
        const open = (x, y) => y > HZ + 6 && !(y < 197 && x > 36 && x < 240) && !(y < 184 && x > 300 && x < 424);
        swells(p, m, { x0: L, x1: R, y0: HZ + 8, y1: 252, rows: 7, from: c.from, to: c.to, crest: mix(hz, [255, 255, 255], 0.3), trough: mix(deep, INK, 0.3), seed: 907, at: open });
        glitter(p, m, { x0: L, x1: R, y0: HZ + 7, y1: 250, n: 300, seed: 908, from: c.from, to: c.to, col: night ? [206, 218, 255] : [255, 255, 246], at: open });
        ripples(p, L, R - L, HZ + 6, 244, m, mix(hz, [255, 255, 255], 0.35), glint(c, h.sun), (x, y) => !(y < 196 && x > 36 && x < 240));
        if (dark)
            for (const i of [5, 12, 19, 30])
                p.rect(HX + i + round(sin(m.clock * 1.7 + i) * 1.2), 184, 2, 12, [255, 206, 120], 0.35 + 0.2 * m.pulse);
        if (dark)
            glowAt(p, HX + 14, 168, 36, 16, [255, 206, 120], 0.45);
        if (glowing)
            for (let k = 0; k < 3; k++) {
                // What's going off up there, in the water.
                const beat = m.on ? m.t / 2 : m.clock / 3.4;
                const n = floor(beat) - k;
                if (n < 0)
                    continue;
                const fade = max(0, 1 - (beat - n) / 3) ** 1.6;
                const x = 176 + speck(n, 1, 870) * 150;
                for (let j = 0; j < 40; j += 2)
                    p.rect(x - 8 + sin(j + m.clock * 3) * (4 + j * 0.2), 194 + j, 14, 1, shells[mod(n, 5)], 0.42 * fade * (1 - j / 46));
            }
    });
    if (time !== 'day')
        c.liveBg.push(vapour(c, { top: () => 182, foot: () => 204, col: mist, dim: mist, thick: 0.02, seed: 905, drift: 4 }));
    // A loon: it dives, and comes up somewhere else.
    c.touch.push({ id: 'loon', kind: 'poke', x: 250, y: 200, w: 120, h: 28, far: true });
    c.liveBg.push((p, m) => {
        const since = m.since('loon');
        const n = floor(m.clock / 14);
        const s = since < 5 ? since : 99;
        const x = round(276 + 60 * speck(s < 5 ? floor(m.clock - since) : n, 1, 906) + sin(m.clock * 0.2) * 8);
        const y = 214;
        const dive = s < 2.6 || mod(m.clock, 14) > 12.4;
        if (dive) {
            const a = s < 2.6 ? s / 2.6 : (mod(m.clock, 14) - 12.4) / 1.6;
            for (let g = 0; g < 36; g++)
                p.set(x + cos(g * 0.175) * a * 18, y + sin(g * 0.175) * a * 5, [240, 246, 255], 0.7 * (1 - a));
            return;
        }
        const black = ramp(t(hex('#1c1c2a')));
        const rear = s < 5 ? 1 : 0;
        paint(p, blob([[x - 11, y], [x - 9, y - 5], [x + 2, y - 6], [x + 9, y - 3], [x + 8, y + 1], [x - 4, y + 2]]), black, { sh: 1, hi: 1 });
        for (let i = 0; i < 12; i++)
            p.set(x - 8 + ((i * 5) % 14), y - 4 + ((i * 3) % 4), t([236, 236, 244]));
        if (rear)
            for (const e of [-1, 1])
                paint(p, poly([[x, y - 5], [x + e * 12, y - 12 - abs(sin(m.clock * 9)) * 4], [x + e * 9, y - 4]]), black, { sh: 1, hi: 1 });
        paint(p, limb([[x + 6, y - 3], [x + 9, y - 10]], [2.2, 2]), black, { sh: 0, hi: 1 });
        p.rect(x + 6, y - 6, 4, 1, t([240, 240, 246]));
        p.rect(x + 11, y - 11, 5, 1, t(hex('#3a3a48')));
        p.set(x + 10, y - 11, hex('#e02c2c'));
        p.rect(x - 10, y + 2, 20, 1, [240, 246, 255], 0.5);
    });
    birds(c, 96, 5);
    c.rate = 0.2;
    // --- our shore: round stones, and leaves on everything ---
    const edge = (x) => 240 + 5 * noise(x / 40, 2, 910) + (rough(x / 8, 1, 911, 2) - 0.5) * 4;
    soil(fg, c, { y0: edge, cols: tones('#3a2a20', '#5a4230', '#7c5e44', '#a08060'), horizon: 180, seed: 912, grit: 0 });
    const q = rng(c.seed + 57);
    growing(c, () => {
        for (let k = 0; k < (R - L) * 0.55; k++) {
            const x = L + q() * (R - L);
            const y = edge(x) + 1 + q() * (B - edge(x));
            const s = 1.4 + (y - 236) / 26;
            const g = ramp(['#8a8478', '#a89c86', '#6e6a66', '#b4a488'][floor(q() * 4)]);
            paint(fg, ell(round(x), round(y), s * 1.4, s * 0.8), g, { sh: 1, hi: 1 });
        }
        const LEAF = ['#c81e24', '#e8432c', '#f0a024', '#d86a3c', '#a8202c', '#f4c03c', '#c08a5c', '#8c1a24'];
        for (let k = 0; k < (R - L) * 2.4; k++) {
            const x = L + q() * (R - L);
            const y = edge(x) + q() ** 0.8 * (B - edge(x));
            if (rough(x / 22, y / 9, 913, 2) < 0.4)
                continue;
            const g = ramp(LEAF[floor(q() * 8)]);
            const s = 1.5 + (y - 238) / 17;
            const a = q() * PI;
            const [i, j] = [cos(a) * s, sin(a) * s * 0.55];
            // One leaf: a pointed oval, a pale rib down it.
            if (s < 2.4)
                fg.rect(x, y, 2, 1, g[q() < 0.5 ? 2 : 3]);
            else {
                paint(fg, poly([[x - i * 1.3, y - j * 1.3], [x - j * 0.9, y + i * 0.36], [x + i * 1.3, y + j * 1.3], [x + j * 0.9, y - i * 0.36]]), g, { sh: 1, hi: 0, line: false });
                fg.line(x - i, y - j, x + i, y + j, g[3], 0.8);
            }
        }
    });
    // A dock with rope between its posts; two on the end of it, arm in arm.
    const plank = ramp('#9a7a5a');
    const DX = -34;
    for (let y = 212; y < 262; y++) {
        const w = 34 + (y - 212) * 0.5;
        for (let i = -round(w); i <= w; i++)
            fg.set(DX + i, y, mod(y * 0.9 + (y - 212) * 0.02, 5) < 1 ? plank[0] : mix(plank[2], plank[speck(floor(y / 5), 1, 914) > 0.5 ? 3 : 1], 0.3 + 0.3 * noise((DX + i) / 6, y, 915)));
    }
    for (let k = 0; k < 46; k++)
        fg.rect(DX + (q() - 0.5) * 74, 216 + q() * 44, 3, 2, hex(['#c81e24', '#e8432c', '#f0a024', '#8c1a24'][k % 4]));
    for (const [x, y, hh] of [[DX - 34, 214, 28], [DX + 34, 214, 28], [DX - 56, 256, 42], [DX + 56, 256, 42]]) {
        paint(fg, box(x - 4, y - hh, 8, hh + 8), ramp('#7a4e34'), { sh: 3, hi: 1 });
        for (let j = 0; j < 4; j++)
            fg.rect(x - 5, y - hh * 0.62 + j * 3, 10, 2, hex(j % 2 ? '#d8c49c' : '#b09a70'));
    }
    c.live.push((p, m) => {
        for (const e of [-1, 1])
            for (let i = 0; i <= 40; i++) {
                const u = i / 40;
                const y = 200 + 32 * u + (7 + (m.on ? m.dip * 2 : sin(m.clock + e))) * 4 * u * (1 - u);
                p.rect(DX + e * (34 + 22 * u), y, 1, 2, t(hex(i % 3 ? '#d8c49c' : '#9a8058')));
            }
        const sw = m.on ? round(sin(m.t * PI * 0.5) * m.energy) : 0;
        onlooker(p, DX - 9, 236, 38, { coat: t(hex('#8a8a90')), legs: t(hex('#3a3440')), hair: t(hex('#8a7a70')) }, sw, h.rim);
        onlooker(p, DX + 8, 236, 34, { coat: t(hex('#3ac4c8')), legs: t(hex('#24222e')), hair: t(hex('#f0ece6')) }, sw, h.rim);
        p.line(DX - 5, 220, DX + 5, 219, t(hex('#6a6a72')));
    });
    // A red canoe, pulled up; a lantern in it for the evening.
    const CX = 404;
    const lamp = c.is('canoe', dark);
    c.touch.push({ id: 'canoe', kind: 'flip', x: CX - 50, y: 232, w: 110, h: 34 });
    shadow(fg, CX, 264, 56, 0.34);
    paint(fg, blob([[CX - 62, 236], [CX - 50, 246], [CX, 248], [CX + 50, 246], [CX + 62, 235], [CX + 52, 260], [CX, 266], [CX - 52, 261]]), ramp('#b82a28'), { sh: 5, hi: 2 });
    for (const x of [CX - 24, CX + 22])
        fg.rect(x - 3, 244, 8, 3, hex('#d8b078'));
    fg.line(CX - 14, 247, CX + 44, 228, hex('#c89a60'));
    paint(fg, blob([[CX + 42, 231], [CX + 58, 222], [CX + 62, 225], [CX + 48, 234]]), ramp('#d8a868'), { sh: 1, hi: 1 });
    paint(fg, box(CX - 7, 230, 11, 15), ramp('#3a3a44'), { sh: 1, hi: 1 });
    fg.rect(CX - 5, 233, 7, 9, lamp ? hex('#fff0b8') : hex('#9ab0b4'));
    if (lamp) {
        c.lights.push({ x: CX, y: 244, rx: 120, ry: 80, col: [255, 200, 120], a: 0.8 });
        c.live.push((p, m) => {
            p.rect(CX - 5, 233, 7, 9, [255, 240, 190]);
            glowAt(p, CX - 1, 238, 38, 32, [255, 196, 110], 0.55 + 0.25 * m.pulse);
        });
    }
    // A birch on the right with a blue jay in it, its leaves coming down: they shake with the middle of the song.
    const BX = 530;
    const birch = ramp('#e8e2d8');
    const shaking = [];
    paint(fg, limb([[BX, 262], [BX + 4, 180], [BX - 4, 92], [BX + 6, T]], [8, 6.6, 5, 4]), birch, { sh: 4, hi: 1 });
    for (let k = 0; k < 40; k++)
        fg.rect(BX - 5 + ((k * 7) % 9), T + 6 + k * 6.4, 3 + (k % 4), 1 + (k % 3 === 0 ? 1 : 0), hex('#3a3238'));
    paint(fg, limb([[BX, 128], [BX - 30, 112], [BX - 62, 116]], [3, 2, 1]), birch, { sh: 1, hi: 1 });
    for (let k = 0; k < 420; k++) {
        const [a, b] = [BX - 74 + q() * 170, T + q() ** 1.4 * (126 - T)];
        if (rough(a / 20, b / 14, 917, 2) < 0.45)
            continue;
        fg.rect(a, b, 3, 2, hex(['#f4c844', '#d4a02c', '#ffe67c', '#e8a030'][k % 4]));
        if (k % 2)
            shaking.push([round(a), round(b), k]);
    }
    c.live.push((p, m) => {
        const v = m.on ? m.mids : 0.1;
        for (const [a, b, k] of shaking) {
            const g = sin(m.clock * (3 + (k % 5) * 0.4) + k);
            p.rect(a + round(g * 3 * v), b + (g > 0.3 ? 1 : 0), g > 0 ? 3 : 2, g > 0 ? 1 : 2, t(hex(g > 0.2 ? '#fff0a0' : '#c8902a')), 0.35 + 0.65 * v);
        }
    });
    c.touch.push({ id: 'jay', kind: 'poke', x: BX - 62, y: 92, w: 32, h: 28 });
    c.live.push((p, m) => {
        const s = m.since('jay');
        const up = s < 3.4 ? sin((s / 3.4) * PI) : 0;
        const [x, y] = [BX - 46 - up * 90, 112 - up * 46];
        const blue = ramp(t(hex('#3f7cd0')));
        const flap = up ? sin(m.clock * 24) * 7 : 0;
        const bob = m.on && !up ? round(m.dip * 2) : 0;
        p.line(x + 5, y - 3 + bob, x + 15, y + 3, blue[1]);
        paint(p, blob([[x - 6, y - 6 + bob], [x, y - 9 + bob], [x + 7, y - 4 + bob], [x + 2, y + 1]]), blue, { sh: 1, hi: 1 });
        p.rect(x - 4, y - 3 + bob, 5, 3, t([236, 238, 244]));
        if (up)
            paint(p, poly([[x - 2, y - 6], [x + 7, y - 5], [x + 4, y - 9 - flap]]), blue, { sh: 1, hi: 1 });
        paint(p, ell(round(x - 6), round(y - 9 + bob), 3), blue, { sh: 0, hi: 1 });
        p.line(x - 5, y - 13 + bob, x - 2, y - 11 + bob, blue[2]);
        p.rect(x - 11, y - 9 + bob, 3, 1, INK);
        p.set(x - 7, y - 10 + bob, INK);
    });
    c.front.push((p, m) => {
        for (let k = 0; k < 16; k++) {
            const u = mod(m.clock * (0.05 + (k % 5) * 0.008) + k * 0.37, 1);
            const x = L + mod(k * 97 + sin(u * 9 + k) * 22 + u * 60, R - L);
            p.rect(x, 20 + u * 250, sin(u * 22 + k) > 0 ? 3 : 2, 2, t(hex(['#f4c844', '#e8432c', '#d0702a', '#c81e24'][k % 4])), min(1, (1 - u) * 6));
        }
    });
    overhang(c, -1, tones('#8c1a24', '#c81e24', '#e8432c', '#f07848', '#5a1418'), { n: 380, wide: 116, tall: 78 });
    overhang(c, 1, tones('#8c1a24', '#c81e24', '#e8432c', '#f07848', '#5a1418'), { n: 260, wide: 80, tall: 50 });
}
// --- the eclipse ------------------------------------------------------------------------------------------
/** The corona, for a disc of radius `r`: pearl close in, three long streamers and some short ones, brushes at the poles. */
function corona(r) {
    const n = round(r * 4.4);
    const [xs, ys, vs] = [[], [], []];
    const ARMS = [[-0.62, 1, 0.3], [0.36, 0.72, 0.34], [2.5, 1.05, 0.36], [3.7, 0.55, 0.3], [1.5, 0.4, 0.24], [-1.7, 0.44, 0.22]];
    for (let j = -n; j <= n; j++)
        for (let i = -n; i <= n; i++) {
            const d = hypot(i, j) / r;
            if (d < 1.01 || d > 4.4)
                continue;
            const a = atan2(j, i);
            let reach = 0.36;
            for (const [at, long, wide] of ARMS) {
                const off = abs(mod(a - at + PI, PI * 2) - PI);
                // (They narrow as they go out.)
                reach += long * max(0, 1 - (off / wide) * (0.55 + 0.3 * d)) ** 1.2 * 1.5;
            }
            const comb = 0.78 + 0.44 * noise((a + 4) * 22, d * 0.5, 3);
            const v = min(1, 1.5 * Math.exp(-(d - 1) / (reach * 0.55)) * comb * min(1, (4.4 - d) * 0.6));
            // Far out it's only every other pixel, then every fourth.
            if (v < 0.04 || (v < 0.34 && (i + j) & 1) || (v < 0.12 && j & 1))
                continue;
            xs.push(i);
            ys.push(j);
            vs.push(v < 0.12 ? v * 2.4 : v < 0.34 ? v * 1.5 : v);
        }
    return { x: Int16Array.from(xs), y: Int16Array.from(ys), v: Float32Array.from(vs) };
}
export function eclipse(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    // At midday it's the darkest it will be until night: stars overhead, and a sunset all the way round.
    const noon = time === 'day';
    const h = daylight(c, {
        dawn: { sky: ['#5a6e9c', '#94a0b8', '#d4b4ac', '#f4cca0', '#fbe6c0'], amb: [214, 200, 200] }, day: { sky: ['#0c0c1e', '#1a1a30', '#33263a', '#5c3638', '#a85e38', '#f0a04c', '#ffd488'], cloud: '#6a4038', far: '#4a3440', amb: [122, 108, 122], fig: [200, 184, 190], rim: [255, 206, 150], rimA: 0.65, sun: [255, 214, 150] },
        dusk: { sky: ['#2a3468', '#6a5488', '#c8707c', '#f0985c', '#ffd084'] }, night: {},
    }[time]);
    const dark = time !== 'dawn';
    const night = time === 'night';
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[156, 288], [324, 288], [44, 290], [500, 292]];
    c.wall = [];
    c.gear = [302, 284];
    const SUN = 23;
    sky(c, L, T, R - L, 176 - T, { sun: [236, 58], r: SUN, hour: h, clouds: 0, stars: 1.5, arc: { x0: 128, x1: 344, hz: 160, top: 100 } });
    c.heaven.eclipse = true;
    if (noon)
        for (const [x, y, s] of [[352, 78, 2], [120, 42, 2], [70, 24, 1], [402, 30, 1], [-20, 52, 1], [470, 58, 1], [540, 22, 1], [208, 18, 1], [-90, 20, 1], [620, 44, 1]]) {
            // Venus and Jupiter come out, and the brightest stars.
            bg.rect(x, y, s, s, [240, 246, 255]);
            if (s > 1)
                for (const [i, j] of [[-1, 0], [2, 0], [0, -1], [0, 2]])
                    bg.set(x + i, y + j, [170, 200, 230], 0.6);
        }
    if (noon) {
        // Stars at midday, and the Milky Way behind it all.
        const r = rng(c.seed + 19);
        for (let k = 0; k < (R - L) * 0.5; k++) {
            const v = r() ** 1.4;
            bg.set(L + r() * (R - L), T + v * (134 - T), k % 7 ? [236, 230, 244] : [255, 214, 170], (1 - v) * (0.4 + 0.6 * r()));
        }
        milkyWay(c, 290, 210, 128, 34);
    }
    if (night)
        milkyWay(c, 60, -60, 150, 40);
    clouds(c, { cols: noon ? ['#2a1a22', '#6a3c30', '#ffb870'] : DECK[time], cover: noon ? 0.5 : night ? 0 : 0.34, to: 150, low: true, size: 104, seed: 47 });
    const crown = corona(SUN);
    /** The diamond on the ring: how bright, and where round the edge. It shines as the last of the sun goes and the first comes back; and, in the middle, once in a long while with the song. */
    const diamond = (m) => {
        const { aside, total } = eclipsed(c.now);
        const edge = max(0, 1 - abs(abs(aside) - 0.1) / 0.1);
        const f = m.on ? mod(m.t, 32) : mod(m.clock * 0.9, 32);
        const now = total > 0.6 && f < 6 ? sin((f / 6) * PI) ** 2 * (0.6 + 0.4 * m.energy) : 0;
        return edge > now ? { v: edge, a: aside > 0 ? PI - 0.25 : -0.25 } : { v: now, a: (m.on ? floor(m.t / 32) : floor((m.clock * 0.9) / 32)) % 2 ? -0.6 : PI + 0.3 };
    };
    within(c, (p, m) => {
        const { total } = eclipsed(c.now);
        const [cx, cy] = [round(c.now.x), round(c.now.y)];
        if (total > 0.02) {
            // It breathes with the song: the streamers reach with the bass and the middle, the ring with the beat.
            const near = total * (0.88 + 0.12 * m.pulse);
            const far = total * (0.42 + 0.95 * (m.on ? 0.65 * m.bass + 0.35 * m.mids : 0.35 + 0.1 * sin(m.clock * 0.6)));
            glowAt(p, cx, cy, 130, 104, [255, 150, 90], total * (0.3 + 0.24 * m.mids + 0.12 * m.pulse));
            // The moon, blacker than anything.
            p.circle(cx, cy, SUN - 1, [7, 6, 14], total);
            const { x, y, v } = crown;
            for (let i = 0; i < v.length; i++) {
                const q = v[i];
                screen(p, cx + x[i], cy + y[i], q > 0.72 ? [255, 252, 244] : q > 0.34 ? [246, 232, 222] : [226, 208, 214], min(1, q * (q > 0.5 ? near : far + (near - far) * q * 2)));
            }
            // Fire along its edge: a ring of it, with prominences.
            for (let k = 0; k < 150; k++) {
                const a = (k / 150) * PI * 2;
                const hot = noise(k / 9, m.clock * 0.25, 922);
                p.set(cx + cos(a) * (SUN + 0.6), cy + sin(a) * (SUN + 0.6), hot > 0.6 ? [255, 150, 120] : [255, 236, 206], total * (0.7 + 0.3 * m.dip));
                if (hot > 0.76)
                    p.rect(cx + cos(a) * (SUN + 2), cy + sin(a) * (SUN + 2), 1, 1, [255, 110, 130], total);
            }
        }
        const { v, a } = diamond(m);
        if (v < 0.03)
            return;
        const [dx, dy] = [cx + cos(a) * SUN, cy + sin(a) * SUN];
        glowAt(p, dx, dy, 60, 50, [255, 180, 96], v);
        glowAt(p, dx, dy, 22, 20, [255, 250, 230], v);
        for (let j = -4; j <= 4; j++)
            for (let i = -4; i <= 4; i++)
                if (i * i + j * j <= 17 * v)
                    p.set(dx + i, dy + j, [255, 255, 246], v);
        // Its flare: long and level, and a few at a slant.
        for (const [lean, long, k] of [[0, 190, 1], [0.012, 170, 0.8], [-0.2, 86, 0.6], [0.24, 92, 0.6], [0.9, 40, 0.5], [-0.8, 44, 0.5]])
            for (const e of [-1, 1])
                for (let d = 3; d < long * (0.5 + 0.5 * v); d++)
                    screen(p, dx + e * d * cos(lean), dy + e * d * sin(lean), [255, 210, 140], v * k * (1 - d / long) ** 1.6);
    });
    if (night || noon)
        within(c, (p, m) => starlight(p, m, { x0: L, x1: R, top: T, below: () => (night ? 140 : 96), n: 90, seed: 921, from: c.from, to: c.to }));
    const hz = noon ? hex('#c87a48') : mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.5);
    const at = (v, far = 0) => dye(v, h.amb, hz, far);
    // A volcano, white to its shoulders.
    range(bg, c, {
        top: along([[-400, 158], [-120, 152], [-60, 142], [-10, 124], [28, 102], [50, 88], [60, 82], [70, 81], [78, 86], [100, 100], [138, 124], [190, 144], [260, 154], [480, 158], [1000, 152]]), to: 182, cols: at(tones('#26324c', '#3c4a64', '#5a6880', '#8490a0'), noon ? 0.16 : 0.34), side: h.side, seed: 923,
        snow: () => 128, snowCols: at(tones('#7e90b4', '#a8b8d4', '#d4deee', '#f6f9fd'), noon ? 0.05 : 0.18), sx: 9, sy: 30,
    });
    distance(c, 0.03);
    const FIR = tones('#0c1c1a', '#16302a', '#24483a', '#3c6a4c', '#5e8c60');
    const stand = (base, n, tall, far, seed, rise, under = 46) => {
        const cols = at(FIR, far);
        for (let k = 0; k < n; k++) {
            const x = L - 10 + ((k + speck(k, 1, seed)) / n) * (R - L + 20);
            fir(bg, round(x), round(base - rise(x)), (tall + rise(x) * 0.9) * (0.62 + speck(k, 2, seed) * 0.7), cols, h.side, seed + k);
        }
        for (let x = L; x < R; x++)
            for (let y = round(base - rise(x) - 3); y < base + under; y++)
                bg.set(x, y, tone(cols, 0.3 + (rough(x / 5, y / 4, seed + 1, 2) - 0.5) * 0.7, x, y));
    };
    stand(174, 130, 20, 0.36, 930, (x) => 8 * noise(x / 60, 1, 931));
    const fog = noon ? hex('#b0704c') : night ? [84, 98, 150] : mix(hz, [255, 255, 255], 0.3);
    within(c, vapour(c, { top: () => 154, foot: () => 186, col: fog, dim: mix(fog, h.amb, 0.3), thick: 0.05, seed: 933, drift: 2.4, size: 1.3 }));
    distance(c, 0.06);
    // A lake, with the whole of that sky in it.
    const bright = noon ? hex('#e89850') : mix(hex(h.sky[h.sky.length - 1]), hex(h.sky[h.sky.length - 2]), 0.4);
    const deep = noon ? hex('#2a1a28') : night ? hex('#101a40') : mix(hex(h.sky[1]), hex('#24384a'), 0.4);
    const SHORE = 184;
    sea(bg, c, { y0: SHORE - 4, y1: 252, far: bright, near: deep, rough: 0.5 });
    const was = painted(bg);
    stand(SHORE, 74, 26, 0.12, 940, (x) => max(0, abs(x - 236) - 60) * 0.11 + 4 * noise(x / 40, 1, 941), 1);
    reflect(c, was, { y0: SHORE, y1: 250, tint: deep, a: 0.34, squash: 1.1, wob: 4 });
    c.touch.push({ id: 'lake', kind: 'poke', x: 130, y: 192, w: 220, h: 40, far: true });
    // (Behind the firs to either side: they're nearer.)
    within(c, (p, m) => {
        swells(p, m, { x0: L, x1: R, y0: SHORE + 3, y1: 250, rows: 7, from: c.from, to: c.to, crest: mix(bright, [255, 255, 255], 0.25), trough: mix(deep, INK, 0.4), seed: 991 });
        glitter(p, m, { x0: L, x1: R, y0: SHORE + 2, y1: 246, n: 280, seed: 992, from: c.from, to: c.to, col: night ? [206, 218, 255] : [255, 232, 190] });
        ripples(p, L, R - L, SHORE + 1, 246, m, mix(bright, [255, 255, 255], 0.25), glint(c, h.sun));
        // The ring of light again, long and broken, in the water.
        const { total } = eclipsed(c.now);
        const v = max(total, diamond(m).v);
        if (v > 0.05)
            for (let j = 0; j < 58; j++) {
                const u = j / 58;
                const w = (7 + 26 * sin(min(1, u * 1.2) * PI) ** 0.8) * (0.7 + 0.3 * noise(j / 3, m.clock * 1.4, 943));
                const x = c.now.x + sin(j * 0.9 + m.clock * 2.2 + m.roll) * (1 + u * 4);
                p.rect(x - w, SHORE + 3 + j, w * 2, 1, [255, 224, 180], v * (0.5 - 0.36 * u) * (mod(j, 3) ? 1 : 0.4) * (0.8 + 0.3 * m.pulse));
                if (u > 0.2 && u < 0.72)
                    p.rect(x - w * 0.5, SHORE + 3 + j, w, 1, deep, 0.6 * total);
            }
        const s = m.since('lake');
        if (s < 3)
            for (const e of [0, 0.4, 0.8])
                if (s > e)
                    for (let g = 0; g < 70; g++)
                        p.set(240 + cos(g * 0.09) * (s - e) * 40, 212 + sin(g * 0.09) * (s - e) * 9, [255, 236, 206], 0.6 * (1 - s / 3));
    });
    within(c, vapour(c, { top: () => 180, foot: () => 200, col: fog, dim: mix(fog, h.amb, 0.4), thick: 0.0, seed: 945, drift: 4 }));
    distance(c, 0.11);
    // Taller ones, nearer, to either side of the view.
    {
        const cols = at(noon ? tones('#0c0c14', '#14181c', '#20282a', '#303c38', '#465448') : FIR, 0.03);
        for (let k = 0; k < 40; k++) {
            const u = (k + speck(k, 1, 950)) / 40;
            const x = L - 10 + u * (R - L + 20);
            if (x > 84 && x < 392)
                continue;
            const near = min(1, max(0, (x < 240 ? 84 - x : x - 392) / 120));
            fir(bg, round(x), 246, 66 + near * 74 + speck(k, 2, 950) * 34, cols, h.side, 951 + k);
        }
    }
    birds(c, 116, noon ? 7 : 4, noon ? [16, 10, 18] : [40, 50, 70]);
    c.rate = 0.32;
    // --- the clearing ---
    const brow = (x) => 237 + 4 * noise(x / 50, 2, 960) + (rough(x / 8, 1, 961, 2) - 0.5) * 4 - max(0, abs(x - 240) - 160) * 0.02;
    soil(fg, c, { y0: brow, cols: tones('#1e2a1a', '#324226', '#4a5e30', '#6a7e3e', '#8e9c54'), horizon: 172, seed: 962, grit: 0.004 });
    const q = rng(c.seed + 83);
    const FERN = [tones('#16301c', '#264c28', '#3e7038', '#66984c', '#98c068'), tones('#24381c', '#3e5a28', '#648038', '#92a850')];
    growing(c, () => {
        for (let k = 0; k < (R - L) / 3.4; k++) {
            const x = L + q() * (R - L);
            const y = brow(x) + q() * (B - brow(x));
            if ((abs(x - 240) < 76 && y > 240) || (x > 370 && x < 560 && y > 246 && y < 272))
                continue;
            tuft(fg, x, y, 0.45 + (y - 226) / 78, FERN[k % 2], q, 11);
        }
    });
    c.live.push((p, m) => blades(p, m, { on: c, x0: L, x1: R, foot: (x) => brow(x) + 4, deep: 56, n: 170, tall: 20, cols: ['#3e7038', '#66984c', '#92a850'].map((v) => t(hex(v))), seed: 993, from: c.from, to: c.to, not: (x, y) => abs(x - 240) < 76 || (x > 370 && x < 560 && y < 272) }));
    // Reeds along the water, dark against it.
    growing(c, () => {
        for (let k = 0; k < (R - L) / 7; k++) {
            const x = L + q() * (R - L);
            if (x > 372 && x < 566)
                continue;
            const y = brow(x) + 2;
            for (let g = 0; g < 4; g++)
                fg.line(x + g * 2, y, x + g * 2 + (q() - 0.5) * 9, y - 9 - q() * 15, hex(['#1e2c1c', '#2c4024', '#46602e'][g % 3]));
        }
    });
    // To the right: the cabin. Logs, a mossy roof, a porch, smoke.
    const HX = 470;
    const log = ramp('#8a5a3a');
    const inside = c.is('cabin', dark);
    c.touch.push({ id: 'cabin', kind: 'flip', x: HX - 66, y: 176, w: 136, h: 74 });
    shadow(fg, HX, 254, 84, 0.4);
    for (let y = 178; y < 250; y += 8)
        paint(fg, box(HX - 68, y, 138, 8), log, { sh: 2, hi: 2 });
    for (const e of [-69, 66])
        for (let y = 182; y < 252; y += 8)
            paint(fg, ell(HX + e + 1, y, 4), ramp('#c89a68'), { sh: 1, hi: 1 });
    paint(fg, box(HX - 76, 250, 154, 7), ramp('#7a5a44'), { sh: 2, hi: 1 });
    const wood = ramp('#5a3a2c');
    const glass = inside ? [255, 214, 130] : at(tones('#4a6070'))[0];
    for (const x of [HX - 54, HX + 32]) {
        paint(fg, box(x - 3, 192, 32, 32), wood, { sh: 1, hi: 1 });
        fg.rect(x, 195, 26, 26, glass);
        fg.rect(x + 12, 195, 2, 26, wood[2]);
        fg.rect(x, 207, 26, 2, wood[2]);
    }
    paint(fg, box(HX - 14, 192, 28, 58), wood, { sh: 2, hi: 1 });
    paint(fg, box(HX - 10, 196, 20, 24), ramp(inside ? '#ffd682' : '#5a6a74'), { sh: 0, hi: 0 });
    fg.rect(HX - 1, 196, 2, 24, wood[1]);
    fg.rect(HX + 8, 228, 2, 3, hex('#e8c050'));
    // The roof, out over the porch.
    for (let j = 0; j < 50; j++) {
        const w = 92 - j * 0.62;
        for (let i = -round(w); i <= w; i++) {
            const moss = rough((HX + i) / 11, j / 6, 964, 3) + (50 - j) * 0.002 > 0.53;
            const shingle = mod(j, 5) === 0 || mod(i + (floor(j / 5) % 2) * 4, 8) === 0;
            fg.set(HX + i, 184 - j, tone(moss ? tones('#24401f', '#3e6430', '#66904a', '#9cbc68') : tones('#2e2830', '#4a4248', '#6c6062', '#94847c'), 0.55 - (shingle ? 0.26 : 0) + (rough((HX + i) / 4, j / 3, 965, 2) - 0.5) * 0.6 + (j > 47 ? 0.3 : 0) - (j < 3 ? 0.3 : 0), HX + i, 184 - j));
        }
    }
    for (const x of [HX - 82, HX + 80])
        paint(fg, limb([[x, 256], [x, 184]], [3, 2.6]), log, { sh: 1, hi: 1 });
    paint(fg, box(HX + 34, 118, 18, 32), ramp('#7a7470'), { sh: 3, hi: 1 });
    for (let k = 0; k < 14; k++)
        fg.rect(HX + 36 + ((k * 7) % 13), 121 + k * 2, 4, 1, hex('#565050'));
    if (inside) {
        c.lights.push({ x: HX, y: 232, rx: 150, ry: 80, col: [255, 192, 110], a: dark ? 1 : 0.25 });
        c.emit.push((p) => {
            for (const x of [HX - 54, HX + 32])
                for (let y = 195; y < 221; y++)
                    for (let i = 0; i < 26; i++)
                        if (abs(i - 12.5) > 1 && y !== 207 && y !== 208)
                            p.set(x + i, y, mix([255, 226, 150], [240, 150, 80], (y - 195) / 40));
            p.rect(HX - 46, 210, 8, 11, [120, 66, 40]);
        });
        c.live.push((p, m) => {
            for (const x of [HX - 41, HX + 45])
                glowAt(p, x, 210, 32, 28, [255, 200, 110], 0.4 + 0.3 * m.pulse);
            glowAt(p, HX, 208, 26, 26, [255, 200, 110], 0.35 + 0.2 * m.pulse);
        });
    }
    c.live.push((p, m) => {
        for (let k = 0; k < 9; k++) {
            const u = mod(m.clock * 0.08 + k / 9, 1);
            const r = 2 + u * 9;
            const [x, y] = [HX + 43 + sin(u * 5 + m.clock * 0.3) * 6 + u * 26, 116 - u * 92];
            for (let j = -r; j <= r; j++)
                for (let i = -r; i <= r; i++)
                    if (i * i + j * j <= r * r && (1 - u) * 0.6 > bayer(round(x + i), round(y + j)))
                        p.set(x + i, y + j, t([206, 210, 220]), 0.5);
        }
    });
    // To the left: a fire, and people on a log with paper glasses on, looking up.
    const FX = 56;
    for (let k = 0; k < 11; k++)
        boulder(fg, FX - 22 + k * 4.4, 264 + sin(k * 1.9) * 3, 4.6, 4.4, tones('#2a282e', '#46424a', '#6a6468', '#928a88'), h.side, 970 + k);
    const fire = c.is('fire', dark);
    c.touch.push({ id: 'fire', kind: 'flip', x: FX - 22, y: 230, w: 44, h: 36 });
    if (fire) {
        c.lights.push({ x: FX, y: 250, rx: 150, ry: 90, col: [255, 150, 70], a: dark ? 1.1 : 0.3 });
        c.live.push((p, m) => campfire(p, FX, 262, m, 0.9));
    }
    else
        for (const e of [-1, 1])
            paint(fg, limb([[FX - 10 * e, 262], [FX + 10 * e, 258]], [2.4, 2.4]), ramp('#6a4a38'), { sh: 1 });
    const bole = ramp('#7a5a42');
    paint(fg, limb([[-104, 262], [2, 258]], [8, 8]), bole, { sh: 5, hi: 2 });
    paint(fg, ell(4, 258, 5, 8), ramp('#c8a070'), { sh: 1, hi: 1 });
    for (let k = 0; k < 60; k++)
        fg.rect(-108 + q() * 104, 250 + q() * 5, 4, 2, hex(['#3e6430', '#66904a', '#9cbc68'][k % 3]));
    c.touch.push({ id: 'crowd', kind: 'poke', x: -100, y: 202, w: 96, h: 54 });
    c.live.push((p, m) => {
        const PEOPLE = [['#c8483f', '#f0c8a8', '#4a2f22', 'long', 'one'], ['#e0b04a', '#8d5636', '#2b2333', 'short', 'up'], ['#4f86b8', '#d9a07a', '#c8662c', 'bun', 'fold']];
        PEOPLE.forEach(([top, skin, hair, hairStyle, arms], k) => {
            const x = -84 + k * 32;
            const wow = m.since('crowd') < 2.5;
            extra(p, x, 262 - (k % 2), { top, bottom: '#3a3f5c', skin, hair, hairStyle, arms: wow || (m.energy > 0.7 && k !== 2) ? 'up' : arms === 'up' ? 'fold' : arms, shade: shadeOf(c) }, m.t + k, 0.6 * m.energy, m.pace);
            // Their glasses: silver film in white card. (Off, for the few minutes one may look.)
            if (noon)
                return;
            if (night)
                return;
            p.rect(x - 7, 228 - (k % 2), 14, 5, t([240, 240, 236]));
            for (const e of [-5, 2])
                p.rect(x + e, 229 - (k % 2), 4, 3, t(hex('#e8a040')));
        });
        paint(p, limb([[-104, 263], [0, 259]], [5, 5]), ramp(t(hex('#7a5a42'))), { sh: 3, hi: 1 });
    });
    // A colander held up to the light throws a hundred little suns, each with a bite out of it.
    c.live.push((p) => {
        const { aside, dark: gone, total } = eclipsed(c.now);
        if (c.now.kind !== 'sun' || gone < 0.04 || total > 0.4 || c.now.seen < 0.02)
            return;
        for (let k = 0; k < 26; k++) {
            const [x, y] = [150 + (k % 9) * 7 + floor(k / 9) * 3, 262 + floor(k / 9) * 6];
            for (let j = -2; j <= 2; j++)
                for (let i = -2; i <= 2; i++)
                    if (i * i + j * j <= 5 && (i + aside * 4.6) ** 2 + (j - aside) ** 2 > 5)
                        p.set(x + i, y + j * 0.7, [255, 246, 200], 0.75);
        }
    });
    // A camera on a tripod, pointed where everyone's looking.
    c.touch.push({ id: 'camera', kind: 'poke', x: 356, y: 214, w: 34, h: 54 });
    for (const e of [-11, 0, 11])
        paint(fg, limb([[372, 236], [372 + e, 268 - abs(e) * 0.2]], [1.4, 1.2]), ramp('#3a3a46'), { sh: 0, hi: 1 });
    paint(fg, box(364, 225, 17, 11), ramp('#2a2a34'), { sh: 1, hi: 1 });
    paint(fg, limb([[366, 228], [350, 214]], [4.4, 5.4]), ramp('#e8e4dc'), { sh: 2, hi: 1 });
    c.live.push((p, m) => {
        p.rect(377, 228, 3, 2, mod(floor(m.t), 2) ? [255, 60, 60] : [110, 30, 36]);
        if (m.since('camera') < 0.5)
            glowAt(p, 350, 213, 26, 22, [255, 255, 255], 0.6 * (1 - m.since('camera') / 0.5));
    });
    // An owl that thinks it's night.
    const PX = 196;
    c.touch.push({ id: 'owl', kind: 'poke', x: PX - 14, y: 196, w: 28, h: 34 });
    paint(fg, limb([[PX, 250], [PX - 1, 226]], [6, 5]), bole, { sh: 3, hi: 1 });
    c.live.push((p, m) => {
        const s = m.since('owl');
        const awake = dark || s < 4;
        const fea = ramp(t(hex('#a08468')));
        const turn = awake ? round(sin(m.clock * 0.6) * 2) : 0;
        const y = 226 - (s < 0.4 ? round(4 * sin((s / 0.4) * PI)) : 0);
        paint(p, blob([[PX - 8, y], [PX - 9, y - 14], [PX, y - 20], [PX + 9, y - 14], [PX + 8, y]]), fea, { sh: 3, hi: 1 });
        for (let i = 0; i < 9; i++)
            p.rect(PX - 5 + ((i * 4) % 10), y - 9 + ((i * 3) % 7), 2, 1, fea[i % 2 ? 1 : 4]);
        for (const e of [-1, 1]) {
            paint(p, poly([[PX + e * 8, y - 16], [PX + e * 8, y - 24], [PX + e * 2, y - 18]]), fea, { sh: 0, hi: 0 });
            paint(p, ell(PX + e * 4 + turn, y - 14, 3), ramp(t(hex('#e8d8b8'))), { sh: 0, hi: 0, line: false });
            if (awake) {
                p.rect(PX + e * 4 + turn - 1, y - 15, 3, 3, hex('#ffc83c'));
                p.set(PX + e * 4 + turn, y - 14, INK);
            }
            else
                p.rect(PX + e * 4 - 2, y - 14, 4, 1, INK);
        }
        p.rect(PX + turn, y - 12, 1, 3, t(hex('#e8a040')));
        if (m.on && awake && mod(m.near, 8) === 0)
            p.text(PX + 12, y - 28 - m.dip * 3, 'HOO', [230, 236, 250], 0.4 + 0.6 * m.dip);
    });
    if (time !== 'dawn')
        c.front.push((p, m) => fireflies(p, m, { x0: L, x1: R, y0: 180, y1: 262, n: noon ? 14 : 30, seed: 980, from: c.from, to: c.to }));
    // Great trunks, close by, and ferns at their feet.
    for (const e of [-1, 1]) {
        const x = (e < 0 ? c.edge.l : c.edge.r) - e * 34;
        for (let y = T; y < B; y++)
            for (let i = -22; i <= 22; i++) {
                const furrow = noise((x + i) / 2.2, y / 26, 990) + (noise((x + i) / 5, y / 60, 991) - 0.5);
                c.close.set(x + i, y, rough((x + i) / 9, y / 13, 992, 2) > 0.62 ? tone(tones('#2c4a24', '#4a7034', '#7a9c50'), furrow, x + i, y) : tone(tones('#2a1e1c', '#4a3630', '#6e5244', '#947460'), furrow * 0.8 + (i / 22) * h.side * 0.2, x + i, y));
            }
        for (let k = 0; k < 26; k++) {
            const u = q();
            const fx = x - e * (6 + u * 58);
            const up = 52 * (0.4 + q() * 0.6) * (1.1 - u * 0.6);
            paint(c.close, limb([[fx, B + 4], [fx - e * 6, B - up * 0.7], [fx - e * (10 + q() * 16), B - up * 0.8]], [2.2, 1.8, 0.5]), ramp(['#3e7038', '#264c28', '#66984c'][k % 3]), { sh: 1, hi: 1, line: false });
        }
    }
}
