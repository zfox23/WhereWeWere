/**
 * Band Class art — four rooms after the backdrops of Liv Erickson's Alter Ego
 * Band Class, with permission: a skate park where it's always summer, a
 * saloon on the frontier, a nursery, and a nest high in the pines.
 */
import { hex, mix, rng } from '../pixel';
import { beam, rough, speck, tone, vivid } from './canvas';
import { laid, leaning, INK, blob, boards, box, ell, extra, flat, glowAt, limb, mod, motes, paint, passing, plant, poly, ramp, shadow, wire } from './stage';
import { BOOKS, HOURS, bigText, birds, curtains, daylight, hills, indoorLight, isDark, pine, sky, snooze, window_ } from './scenery';
import { tinter, tones } from './land';
const { round, abs, sin, cos, sqrt, max, min, floor } = Math;
// --- the skate park ---------------------------------------------------------------------
/** The bowl's floor, and how far in from the core's sides the ramps start. */
const FLAT = 232;
const RAMP = 86;
const LIP = 24;
/** The concrete's height at x: flat, curving up to a deck at either side. */
function concrete(x) {
    const d = max(0, x < 240 ? LIP + RAMP - x : x - (480 - LIP - RAMP));
    return d >= RAMP ? FLAT - RAMP + 4 : FLAT - (RAMP - sqrt(RAMP * RAMP - d * d));
}
export function skatepark(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c);
    const dark = isDark(time);
    const lit = tinter(c);
    c.outdoors = true;
    c.floor = [[150, 284], [340, 286], [112, 292], [376, 292]];
    c.wall = [[150, 168], [330, 168]];
    sky(c, L, T, R - L, 150 - T, { sun: [350, time === 'day' ? 40 : 104], r: 14 });
    // The sea at the end of the street, and the palms along it.
    const far = hex(h.far);
    for (let y = 128; y < 160; y++)
        bg.rect(L, y, R - L, 1, mix(mix(hex('#2f8a9a'), far, 0.35), hex(h.sky[h.sky.length - 1]), max(0, 1 - (y - 128) / 14) * 0.7));
    hills(bg, L, R, 126, 132, 10, mix(far, hex('#5a5a8a'), 0.3), 5, h.side);
    birds(c, 60, 4);
    const trunks = [];
    for (let x = -20, k = 0; x > L - 30; x -= 74, k++)
        trunks.push([x, 74 + (k % 3) * 12, k + 9]);
    for (const [x, s, k] of [[52, 92, 1], [118, 70, 2], [206, 82, 3], [288, 66, 4], [404, 96, 5], [452, 74, 6]])
        trunks.push([x, s, k]);
    for (let x = 516, k = 0; x < R + 30; x += 74, k++)
        trunks.push([x, 74 + (k % 3) * 14, k + 19]);
    const bark = ramp(mix(lit(hex('#8a6048')), far, 0.25));
    const frond = ramp(mix(lit(hex('#3a8a5c')), far, 0.18));
    for (const [x, s, k] of trunks)
        paint(bg, limb([[x, 156], [x + (k % 2 ? 4 : -4), 156 - s * 0.55], [x + (k % 2 ? 9 : -9), 156 - s]], [2.6, 2, 1.6]), bark, { sh: 1, hi: 1 });
    c.liveBg.push((p, m) => {
        for (const [x, s, k] of trunks) {
            const [px, py] = [x + (k % 2 ? 9 : -9), 156 - s];
            const sway = sin(m.clock * 0.8 + k) * 1.6 + (m.on ? sin(Math.PI * m.t) * 1.8 * m.energy : 0);
            for (let q = 0; q < 7; q++) {
                const a = -0.3 - (q / 6) * 2.54;
                const len = s * 0.3;
                paint(p, limb([[px, py], [px + cos(a) * len * 0.6 + sway * 0.4, py + sin(a) * len * 0.5 - 2], [px + cos(a) * len + sway, py + sin(a) * len * 0.42 + len * 0.34]], [1.8, 2.2, 0.8]), frond, { sh: 1, hi: 1, line: false });
            }
        }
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
    for (let x = L; x < R; x += 34 + r() * 30)
        paint(fg, blob([[x - 16, 190], [x - 9, 176 + r() * 8], [x + 8, 172 + r() * 8], [x + 20, 184], [x + 12, 202], [x - 8, 204]]), ramp(mix(cans[floor(r() * 6)], wall[2], 0.5)), { sh: 3, hi: 1, line: false });
    const words = ['WHOA', 'ZAP', 'OLLIE', 'YEAH', 'KICK', 'SUN'];
    for (let x = floor(L / 74) * 74 - 6, k = 0; x < R; x += 74, k++)
        if (x < 100 || x > 270)
            tag(x, 172 + (mod(k, 3) === 1 ? 9 : mod(k, 3) === 2 ? 3 : 0), words[mod(k, 6)], cans[mod(k * 5 + 1, 6)], 3);
    tag(160, 174, 'STAY LOUD', hex('#fff6e0'), 3);
    // --- the concrete: a bowl, its coping, the ground out to us ---
    const con = tones('#5a5868', '#7c7a8a', '#9c98a6', '#bab6c0', '#dad6dc');
    for (let x = L; x < R; x++) {
        const y0 = round(concrete(x));
        const d = max(0, x < 240 ? LIP + RAMP - x : x - (480 - LIP - RAMP));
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
        const x = s < 0 ? LIP : 480 - LIP;
        paint(fg, limb([[x, FLAT - RAMP + 3], [x - s * -2, FLAT - RAMP + 3]], [3, 3]), ramp('#c8ccd8'), { sh: 1, hi: 1 });
        // The deck's rail, and boards leaning on it.
        for (let q = 14; q < (s < 0 ? LIP - L : R - 456); q += 26)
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
    for (const x of [96, 172])
        paint(fg, box(x, 240, 3, 16), ramp('#8a94a8'), { sh: 1, hi: 1 });
    paint(fg, limb([[88, 240], [184, 240]], [2, 2]), ramp('#d8dce6'), { sh: 1, hi: 1 });
    // Somebody's boombox on the ledge.
    const [BX, BY] = [318, 236];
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
    });
    // The floodlight over it all.
    const flood = c.is('flood', dark);
    paint(fg, box(296, 34, 4, FLAT - 30), ramp('#5a6478'), { sh: 1, hi: 1 });
    paint(fg, poly([[276, 24], [320, 24], [316, 38], [280, 38]]), ramp('#5a6478'), { sh: 2, hi: 1 });
    c.touch.push({ id: 'flood', kind: 'flip', x: 272, y: 20, w: 52, h: 60 });
    if (flood)
        c.lights.push({ x: 270, y: 230, rx: 230, ry: 120, col: [255, 236, 190], a: dark ? 1.3 : 0.4 });
    c.live.push((p, m) => {
        for (let k = 0; k < 4; k++)
            p.rect(281 + k * 9, 34, 7, 3, flood ? [255, 250, 226] : lit(hex('#8a94a8')));
        if (!flood)
            return;
        glowAt(p, 298, 36, 50, 26, [255, 240, 190], 0.6 + 0.2 * m.pulse);
        beam(p, [[280, 38], [316, 38], [430, 292], [110, 292]], [255, 240, 200], dark ? 0.16 : 0.07, 0.6);
    });
    // Two on the ramps, to and fro all day; louder, higher.
    c.touch.push({ id: 'skater', kind: 'poke', x: 0, y: 130, w: 110, h: 90 }, { id: 'skater', kind: 'poke', x: 370, y: 130, w: 110, h: 90 });
    c.live.push((p, m) => {
        for (const [k, col] of [cans[0], cans[3]].entries()) {
            const a = m.clock * (0.95 - k * 0.12) + m.roll * 0.05 + k * 2.4;
            const x = 240 + sin(a) * (206 - k * 14);
            const up = max(0, abs(sin(a)) - 0.9) * 10;
            const air = up * (6 + 26 * m.energy + (m.since('skater') < 3 ? 20 : 0));
            const y = concrete(x) - 2 - air;
            const lean = -(x - 240) * 0.05 * (0.4 + up);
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
}
// --- the saloon -------------------------------------------------------------------------
export function saloon(c) {
    const { bg, fg, L, R, T, pal, time } = c;
    const amb = { dawn: [176, 142, 142], day: [226, 200, 168], dusk: [148, 100, 88], night: [104, 72, 74] };
    const h = indoorLight(c, amb);
    const lit = tinter(c);
    c.floor = [[166, 286], [330, 288], [128, 292], [372, 294]];
    c.wall = [[150, 50], [330, 50]];
    // --- the frontier, through the doors and the window ---
    const land = (x, w) => {
        sky(c, x, 40, w, 130, { sun: [x + w * 0.6, time === 'day' ? 66 : 122], r: 9, clouds: 1, arc: { x0: 20, x1: 460, hz: 122, top: 58 } });
        const mesa = ramp(mix(hex('#a8543c'), hex(h.far), time === 'day' ? 0.2 : time === 'night' ? 0.84 : 0.5));
        for (const [u, half, tall] of [[0.2, 17, 34], [0.62, 26, 24], [0.98, 16, 40]]) {
            paint(bg, poly([[x + w * u - half - 5, 152], [x + w * u - half, 150 - tall], [x + w * u + half, 150 - tall], [x + w * u + half + 5, 152]]), mesa, { sh: 5, hi: 1, line: false });
            for (let q = 5; q < tall; q += 7)
                bg.rect(x + w * u - half - 1, 150 - tall + q, half * 2 + 3, 1, mesa[1]);
        }
        for (let y = 148; y < 216; y++)
            for (let i = x; i < x + w; i++)
                bg.set(i, y, tone(tones('#5a2a20', '#8a4630', '#b46a42', '#d89460', '#f0bc84').map((v) => mix(v, hex(h.far), time === 'day' ? 0.08 : time === 'night' ? 0.78 : 0.4)), 0.62 - (y - 148) * 0.003 + (rough(i / 14, y / 4, 6) - 0.5) * 0.7, i, y));
    };
    land(36, 78);
    land(350, 104);
    const cactus = (x, y, s) => {
        const g = ramp(mix(hex('#4a7a4a'), hex(h.far), time === 'day' ? 0.05 : 0.45));
        paint(bg, limb([[x, y], [x, y - s]], [s * 0.1, s * 0.09]), g, { sh: 1, hi: 1 });
        paint(bg, limb([[x, y - s * 0.4], [x - s * 0.26, y - s * 0.44], [x - s * 0.26, y - s * 0.74]], [s * 0.06, s * 0.07, s * 0.06]), g, { sh: 1, hi: 1 });
        paint(bg, limb([[x, y - s * 0.55], [x + s * 0.24, y - s * 0.58], [x + s * 0.24, y - s * 0.86]], [s * 0.06, s * 0.06, s * 0.05]), g, { sh: 1, hi: 1 });
    };
    cactus(98, 182, 40);
    cactus(374, 176, 30);
    cactus(436, 190, 46);
    // The train: now and then by itself, or for whoever touches the window.
    c.touch.push({ id: 'train', kind: 'poke', x: 350, y: 90, w: 104, h: 80 });
    c.liveBg.push((p, m) => {
        const s = passing(m, 'train', 26, 11, 6);
        if (!Number.isFinite(s))
            return;
        const dim = (v) => mix(hex(v), hex(h.far), time === 'day' ? 0.1 : 0.45);
        const x = 330 + s * 17;
        p.rect(330, 155, 140, 1, dim('#3a2620'));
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
    window_(c, 40, 48, 70, 166, hex('#6a3e26'), { bars: [0, 0], sill: false });
    for (let y = 214; y < 222; y++)
        fg.rect(36, y, 78, 1, hex('#5a3420'));
    c.touch.push({ id: 'doors', kind: 'poke', x: 40, y: 108, w: 70, h: 70 });
    c.live.push((p, m) => {
        const s = m.since('doors');
        const push = s < 3 ? sin(s * 6) * (1 - s / 3) * 0.7 : 0;
        const idle = m.on ? sin(Math.PI * m.t) * 0.1 : sin(m.clock * 0.8) * 0.04;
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
    window_(c, 354, 62, 96, 90, hex('#6a3e26'), { bars: [1, 1] });
    curtains(c, 'curtains', 354, 62, 96, 90, mix(pal.primary, hex('#8a2a34'), 0.45));
    // Daylight on the boards, in from the street.
    if (time !== 'night') {
        c.lights.push({ x: 90, y: 230, rx: 150, ry: 80, col: h.sun, a: time === 'day' ? 0.7 : 0.55 });
        c.live.push((p, m) => {
            const to = leaning(c, 78);
            beam(p, [[42, 60], [108, 60], [136 + to, 296], [14 + to, 296]], h.sun, 0.18 * c.now.a, 0.5);
            motes(p, 60, 80, 130, 200, 22, m.clock, h.sun, 0.7, 3.5);
        });
    }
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
    c.live.push((p, m) => {
        // Round and round, whatever happens. Louder, a nod with it.
        const loop = mod(m.on ? m.t / 2 : m.clock * 0.6, 1);
        extra(p, 236, 197, { top: '#e8e2d4', bottom: '#2c2834', skin: '#d9a07a', hair: '#4a2f22', hairStyle: 'short', arms: 'glass', shade: { ambient: c.figure.ambient, rim: c.figure.rim.col, a: 0.5, side: 1 } }, m.t, m.energy > 0.35 ? 0.8 : 0.4);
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
            const slide = w === 1 ? round(6 * m.pulse * m.energy) : 0;
            paint(p, box(x + slide, 178, 6, 8), ramp(lit(hex('#e8c078'))), { sh: 1, hi: 1 });
            p.rect(x + slide, 177, 6, 2, lit(hex('#fffaf0')));
        }
        glowAt(p, 306, 180, 12, 10, [255, 220, 150], 0.2);
    });
    // --- the piano that plays without anybody ---
    const PX = 392;
    paint(fg, box(PX, 168, 72, 56), ramp('#5a3020'), { sh: 4, hi: 1 });
    paint(fg, box(PX - 4, 164, 80, 6), ramp('#7a4a2c'), { sh: 2, hi: 1 });
    fg.rect(PX + 22, 172, 28, 16, hex('#241410'));
    paint(fg, box(PX - 4, 194, 80, 10), ramp('#7a4a2c'), { sh: 2, hi: 1 });
    for (const x of [PX, PX + 66])
        paint(fg, box(x, 204, 6, 22), ramp('#5a3020'), { sh: 1, hi: 1 });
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
                p.rect(PX - 1 + k * 3, 197, 3, 4, lit(hex('#d8c8a8')));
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
    // Lamps on a wagon wheel.
    const wheel = c.is('wheel', time !== 'day');
    c.touch.push({ id: 'wheel', kind: 'flip', x: 190, y: 0, w: 100, h: 44 });
    if (wheel)
        c.lights.push({ x: 240, y: 90, rx: 210, ry: 150, col: [255, 190, 108], a: 1.15 }, { x: 240, y: 264, rx: 180, ry: 60, col: [255, 186, 110], a: 0.7 });
    c.live.push((p, m) => {
        const s = (m.on ? sin((Math.PI * m.t) / 2) * 1.8 : sin(m.clock * 0.6)) + (m.since('wheel') < 2 ? sin(m.since('wheel') * 8) * (2 - m.since('wheel')) * 2 : 0);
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
            glowAt(p, x, yy - 8, 16, 14, [255, 190, 100], 0.55 + 0.2 * m.pulse);
        }
    });
    // A card table that's been left in a hurry.
    shadow(fg, 78, 292, 38, 0.24);
    paint(fg, box(75, 266, 6, 26), ramp('#5a3420'), { sh: 1, hi: 1 });
    paint(fg, ell(78, 262, 38, 9), ramp('#7a4a2c'), { sh: 2, hi: 1 });
    paint(fg, ell(78, 260, 33, 7), ramp('#3f7a56'), { sh: 1, hi: 0 });
    for (const [x, y, k] of [[62, 257, 0], [70, 260, 1], [90, 257, 0], [98, 260, 1], [80, 263, 0]]) {
        fg.rect(x, y, 6, 4, hex('#fbf6ea'));
        fg.rect(x + 2, y + 1, 2, 2, k ? INK : hex('#c8303a'));
    }
    for (let k = 0; k < 4; k++)
        paint(fg, ell(84, 256 - k * 2, 4, 1.6), ramp([pal.accent, pal.primary, pal.secondary, hex('#f4ecd8')][k]), { sh: 0, hi: 0 });
    // Wanted: whoever this is.
    paint(fg, box(334, 128, 14, 20), ramp('#ecd9a8'), { sh: 1, hi: 0 });
    fg.rect(336, 130, 10, 2, INK);
    fg.rect(338, 134, 6, 6, hex('#b08a5a'));
    fg.rect(337, 133, 8, 2, hex('#5a3a26'));
    fg.rect(336, 143, 10, 1, hex('#8a6a44'));
}
// --- the nursery --------------------------------------------------------------------------
export function nursery(c) {
    const { bg, fg, L, R, T, pal, time } = c;
    const h = indoorLight(c, { dawn: [196, 170, 196], day: [246, 238, 232], dusk: [160, 124, 150], night: [92, 84, 136] });
    const lit = tinter(c);
    c.floor = [[166, 290], [322, 290], [126, 294], [384, 294]];
    c.wall = [[196, 44], [250, 40]];
    // The window: roofs a long way down, and clouds going by.
    sky(c, 40, 34, 104, 108, { sun: [116, time === 'day' ? 54 : 66], r: 10, clouds: 2, stars: 1.6 });
    hills(bg, 36, 148, 128, 144, 10, mix(hex('#6f9a72'), hex(HOURS[time].far), 0.5), 2, 1);
    c.liveBg.push((p, m) => {
        for (let k = 0; k < 2; k++) {
            const x = 26 + mod(m.clock * (2.4 + k) + k * 62, 140);
            const y = 84 + k * 24;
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
            }
            else
                for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]])
                    fg.set(x + 8 + a, y + 8 + b, mix(wr[4], [255, 246, 214], 0.5), abs(a) + abs(b) > 1 ? 0.6 : 1);
        }
    fg.rect(L, 160, R - L, 56, mix(wr[1], wr[2], 0.4));
    for (let x = floor(L / 14) * 14; x < R; x += 14)
        fg.rect(x, 162, 1, 52, wr[1]);
    paint(fg, box(L - 2, 156, R - L + 4, 5), ramp('#f4ece4'), { sh: 1, hi: 1 });
    paint(fg, box(L - 2, 210, R - L + 4, 8), ramp('#f4ece4'), { sh: 2, hi: 1 });
    boards(c, 218, 146, hex('#c8a27a'), 16);
    window_(c, 40, 34, 104, 108, hex('#f4ece4'));
    curtains(c, 'curtains', 40, 34, 104, 108, mix(hex('#ffb8d0'), pal.primary, 0.3));
    c.lights.push({ x: 150, y: 210, rx: 180, ry: 120, col: h.sun, a: time === 'night' ? 0.25 : 0.5 });
    c.live.push((p, m) => {
        const to = leaning(c, 80);
        beam(p, [[46, 40], [138, 40], [156 + to, 296], [30 + to, 296]], h.sun, (c.now.kind === 'sun' ? 0.2 : 0.09) * c.now.a, 0.55);
        motes(p, 60, 60, 150, 220, 18, m.clock, h.sun, 0.6, 2.5);
    });
    // A shelf of friends.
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
        for (const [k, [x, col, ear]] of [[226, '#5a8ac8', 1], [248, '#c89a6a', 0], [270, '#f0e6da', 2]].entries()) {
            const s = m.since('bears') - k * 0.15;
            const hop = s > 0 && s < 0.5 ? round(6 * sin((s / 0.5) * Math.PI)) : m.on ? round(1.4 * max(0, 1 - mod(m.t + k * 0.5, 1) * 2)) : 0;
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
    // --- the mobile over the crib ---
    c.touch.push({ id: 'mobile', kind: 'poke', x: 338, y: 24, w: 92, h: 62 });
    c.live.push((p, m) => {
        const x = 384;
        const spin = m.t * 0.32 + (m.since('mobile') < 6 ? (6 - m.since('mobile')) ** 2 * -0.14 : 0) + (m.on ? 0 : m.clock * 0.1);
        p.rect(x, c.T, 1, 34 - c.T, lit(hex('#e8e0ec')));
        paint(p, ell(x, 34, 5, 3), ramp(lit(hex('#f4ece4'))), { sh: 1, hi: 1 });
        const hung = [0, 1, 2, 3, 4].map((k) => ({ k, a: spin + (k / 5) * Math.PI * 2 })).sort((a, b) => sin(a.a) - sin(b.a));
        for (const { k, a } of hung) {
            const [ex, ey] = [x + cos(a) * 36, 37 + sin(a) * 5];
            const bob = m.on ? sin(Math.PI * m.t + k) * 2.4 * m.energy : sin(m.clock + k) * 0.8;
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
    // --- the crib, and who's in it ---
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
    // A moon for a night light, on a chest; a machine that makes the sea.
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
        const col = moon ? mix([255, 214, 132], [255, 250, 220], 0.4 + 0.4 * m.pulse) : lit(hex('#f0e4c8'));
        paint(p, ell(276, 157, 11).and((x, y) => (x - 281) ** 2 + (y - 154) ** 2 > 70), ramp(col), { sh: moon ? 0 : 2, hi: 1, line: !moon });
        p.rect(270, 168, 12, 2, lit(hex('#a07c58')));
        if (moon)
            glowAt(p, 274, 157, 44, 38, [255, 206, 120], 0.5 + 0.14 * m.pulse);
        paint(p, box(292, 160, 14, 10), ramp(lit(hex('#e8eef4'))), { sh: 2, hi: 1 });
        for (let k = 0; k < 5; k++)
            p.rect(294 + k * 2, 165 - round((1.5 + 2 * (m.on ? m.mids : 0.4)) * (0.5 + 0.5 * sin(k * 1.3 + m.clock * 3))), 1, 2, hex('#6ab4e8'));
    });
    // Somewhere to rock: it does, by itself, a very little.
    c.touch.push({ id: 'chair', kind: 'poke', x: 46, y: 176, w: 74, h: 80 });
    shadow(fg, 84, 262, 38, 0.2);
    c.live.push((p, m) => {
        const s = m.since('chair');
        const a = (m.on ? sin((Math.PI * m.t) / 2) * 3 * (0.3 + 0.7 * m.energy) : sin(m.clock * 0.9) * 1.2) + (s < 4 ? sin(s * 4) * (4 - s) * 1.6 : 0);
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
    // A rug like a cloud, blocks, a ball.
    const rug = ell(200, 282, 24, 9).or(ell(236, 279, 40, 13)).or(ell(276, 283, 28, 9));
    paint(fg, rug, ramp(mix(hex('#e8e2f4'), pal.secondary, 0.12)), { sh: 3, hi: 1 });
    for (const [x, y, col, s] of [[132, 262, '#ff7a6b', 'A'], [144, 262, '#4a90d8', 'B'], [138, 251, '#ffd23f', 'C']]) {
        paint(fg, box(x, y, 11, 11), ramp(col), { sh: 2, hi: 1 });
        fg.text(x + 4, y + 3, s, [255, 255, 255]);
    }
    for (let x = 512; x < R; x += 60)
        plant(fg, x, 222, 34, pal.accent, hex('#6fb06a'), x);
    for (let x = -30; x > L; x -= 60)
        plant(fg, x, 222, 34, pal.primary, hex('#6fb06a'), x);
}
// --- the nest in the pines -------------------------------------------------------------------
export function pinenest(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c, time === 'day' ? { sky: ['#5f86b8', '#97b8d0', '#d2dcc8', '#f6ecc4'], far: '#a4bcb4' } : {});
    const lit = tinter(c);
    c.outdoors = true;
    c.floor = [[158, 284], [326, 284], [118, 290], [372, 290]];
    c.wall = [[180, 92], [300, 84]];
    sky(c, L, T, R - L, 220 - T, { sun: [150, time === 'day' ? 54 : 88], r: 13, clouds: 2, arc: { x0: 96, x1: 388, hz: 150, top: 112 } });
    const far = hex(h.far);
    hills(bg, L, R, 128, 190, 26, mix(far, hex(h.sky[1]), 0.35), 3, h.side);
    // Pines behind pines behind pines, a mist lying between them.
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
    wood(168, 54, 15, 0.25);
    wood(196, 82, 22, 0.5);
    wood(236, 124, 34, 0.78);
    birds(c, 52, 3);
    c.liveBg.push((p, m) => {
        // The mist drifts through.
        for (let k = 0; k < 5; k++) {
            const x = L - 90 + mod(m.clock * (3 + k) + k * 143, R - L + 180);
            const y = 158 + k * 15;
            for (let i = -60; i <= 60; i++)
                for (let j = -4; j <= 4; j++) {
                    const v = 1 - (i / 60) ** 2 - (j / 5) ** 2;
                    if (v > 0)
                        p.set(x + i, y + j, mist, 0.3 * v);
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
    // Two trunks going up out of sight.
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
    trunk(44, 44);
    trunk(452, 52);
    for (let x = 560; x < R + 30; x += 120)
        trunk(x, 40);
    for (let x = -70; x > L - 30; x -= 120)
        trunk(x, 40);
    const needles = (x, y, d, len) => {
        paint(fg, limb([[x, y], [x + d * len * 0.6, y - 6], [x + d * len, y + 2]], [3, 2.2, 1.2]), ramp(bark[2]), { sh: 1, hi: 1 });
        const g = ramp('#2f6a48');
        for (let k = 0.15; k < 1; k += 0.13)
            for (const s of [-1, 1])
                paint(fg, poly([[x + d * len * k, y - 5 * sin(k * 3)], [x + d * (len * k + 15), y - 5 * sin(k * 3) + s * (13 - k * 5)], [x + d * (len * k + 7), y - 5 * sin(k * 3)]]), g, { sh: 1, hi: 1, line: false });
    };
    needles(64, 40, 1, 66);
    needles(62, 104, 1, 44);
    needles(428, 30, -1, 74);
    needles(22, 66, -1, 40);
    // --- the nest: sticks every way, down, three eggs, and whoever minds them ---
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
        const bob = m.on ? round(2.2 * m.pulse * m.energy) : 0;
        const y = round(NY - hop + bob);
        const flap = s < 1.4 ? abs(sin(s * 14)) * 12 : m.energy > 0.75 && m.on ? 5 * m.pulse : 0;
        for (const e of [-1, 1])
            paint(p, blob([[NX + e * 12, y - 32], [NX + e * (21 + flap), y - 22 - flap], [NX + e * (19 + flap * 0.8), y - 4 - flap * 0.4], [NX + e * 11, y]]), ramp(f[1]), { sh: 2, hi: 1 });
        paint(p, blob([[NX - 17, y], [NX - 18, y - 24], [NX - 14, y - 42], [NX, y - 47], [NX + 14, y - 42], [NX + 18, y - 24], [NX + 17, y]]), f, { sh: 4, hi: 1 });
        const chest = blob([[NX - 10, y], [NX - 11, y - 18], [NX, y - 24], [NX + 11, y - 18], [NX + 10, y]]);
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
    // Lanterns strung between the trunks.
    const on = c.is('lanterns', isDark(time));
    const line = wire(fg, [66, 62], [428, 58], 34, 46);
    const hung = line.length ? line : [[130, 88], [190, 94], [250, 96], [310, 92]];
    c.touch.push({ id: 'lanterns', kind: 'flip', x: 96, y: 78, w: 270, h: 30 });
    if (on)
        for (const [x, y] of hung)
            c.lights.push({ x, y: y + 20, rx: 90, ry: 110, col: [255, 196, 110], a: 0.62 });
    c.live.push((p, m) => {
        hung.forEach(([x, y], k) => {
            const s = (m.on ? sin(Math.PI * m.t + k) * 2 * m.energy : sin(m.clock * 0.8 + k) * 0.9);
            const col = [pal.accent, hex('#ffd27a'), pal.primary, hex('#f4ecd8')][k % 4];
            p.line(x, y, x + s, y + 4, INK);
            const sh = ell(round(x + s), round(y + 10), 6, 7);
            paint(p, sh, ramp(on ? mix(vivid(col, 0.7), [255, 236, 180], 0.4 + 0.3 * m.pulse) : lit(col)), { sh: on ? 1 : 2, hi: 1, line: !on });
            p.rect(x + s - 2, y + 3, 5, 1, INK);
            p.rect(x + s - 2, y + 17, 5, 1, INK);
            if (on)
                glowAt(p, x + s, y + 10, 26, 24, [255, 200, 120], 0.45 + 0.2 * m.pulse);
        });
    });
    // Ferns and mushrooms on the bough; the mushrooms have their own light after dark.
    const caps = [[96, 254, 6], [106, 258, 4], [336, 262, 5], [420, 262, 7], [432, 266, 4]];
    for (const [x, y, s] of caps) {
        paint(fg, box(x - 1, y - s, 3, s), ramp('#f0e6da'), { sh: 1, hi: 0 });
        paint(fg, blob([[x - s, y - s], [x - s * 0.6, y - s * 1.9], [x + s * 0.6, y - s * 1.9], [x + s, y - s]]), ramp(mix(hex('#d8504a'), pal.accent, 0.3)), { sh: 1, hi: 1 });
        fg.rect(x - 2, y - s * 1.5, 2, 1, hex('#fff6ea'));
    }
    for (const [x, k] of [[76, 1], [140, 2], [364, 3], [404, 4]])
        for (let a = 0; a < 6; a++) {
            const an = -0.5 - a * 0.42;
            paint(fg, limb([[x, top(x) + 6], [x + cos(an) * 9, top(x) - 4 + sin(an) * 4], [x + cos(an) * 17, top(x) + 1 + sin(an) * 2]], [1.2, 1.8, 0.7]), ramp(mix(hex('#5a9a4c'), hex('#8ac06a'), (k + a) % 3 / 3)), { sh: 1, hi: 1, line: false });
        }
    c.live.push((p, m) => {
        if (isDark(time))
            for (const [x, y, s] of caps)
                glowAt(p, x, y - s * 1.4, 14, 11, [130, 255, 220], 0.3 + 0.4 * m.bass * m.pulse);
        // Light down through the branches, and needles coming down in it.
        if (time !== 'night')
            for (const [x, w] of [[130, 22], [206, 14], [262, 26]])
                beam(p, [[x, T], [x + w, T], [x + w + 18 + leaning(c, 60), 286], [x - 18 + leaning(c, 60), 286]], h.sun, (0.09 + 0.05 * m.mids) * c.now.a, 0.4);
        for (let k = 0; k < 16; k++) {
            const v = mod(m.clock * (0.05 + (k % 4) * 0.012) + k * 0.137, 1);
            const x = L + mod(k * 71.3, R - L) + sin(m.clock * 0.9 + k) * 9;
            p.line(x, T + v * (262 - T), x + 2, T + v * (262 - T) + 1, lit(hex(k % 3 ? '#c8883a' : '#8aa04a')));
        }
        motes(p, 80, 70, 320, 180, 20, m.clock, time === 'night' ? [190, 255, 170] : h.sun, time === 'night' ? 0.8 : 0.45, 3);
    });
}
