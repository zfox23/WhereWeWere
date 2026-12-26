/**
 * Band Class art — Paris, from the top floor of the Musée d'Orsay: a dark
 * gallery behind one of the station's two great glass clocks, with the city
 * seen through the dial. The dial is off photographs of it (backwards, from in
 * here); so is the view: the Tuileries, the rue de Rivoli, the Opéra's roof,
 * Montmartre. It faces north by north-east, so no sun crosses it: only at a
 * midsummer dawn does it come in, low, from the right. The paintings are made
 * up. What's hidden in it is a day in December 1783, off the prints of it.
 */
import { hex, mix, rng, Px } from '../pixel';
import { bayer, dots, noise, rough, screen, speck, tone } from './canvas';
import { bar } from './lights';
import { clouds, dye, tinter, tones } from './land';
import { cat, indoorLight, snooze } from './scenery';
import { INK, blob, boards, box, distance, ell, extra, glowAt, limb, mod, moved, paint, poly, ramp, secret, shadow, within } from './stage';
const { abs, atan2, cos, floor, hypot, max, min, round, sin, sqrt, PI } = Math;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => clamp01(v) ** 2 * (3 - 2 * clamp01(v));
// --- the dial ----------------------------------------------------------------------
/** The middle of the dial, and its radius; where the wall meets the floor; how high our eyes are. */
const CX = 240;
const CY = 93;
const DIAL = 92;
const FOOT = 200;
const EYE = 118;
/** How long what's hidden waits for the next touch (s). */
const SOON = 20;
/** What's at a place on the dial: nothing (outside it), clear glass, milky glass, iron. */
const [CLEAR, MILK, IRON] = [1, 2, 3];
const HALF = DIAL + 2;
const SIDE = HALF * 2 + 1;
/** Each numeral's strokes as read from the street: where each is at its foot and at its top, and how thick. */
const STROKES = ['I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'].map((s) => {
    const wide = (q) => (q === 'I' ? 4.4 : 8.6);
    const all = [...s].reduce((a, q) => a + wide(q), 0);
    let x = -all / 2;
    return [...s].flatMap((q) => {
        const [a, b] = [x + 1, x + wide(q) - 1.4];
        x += wide(q);
        const mid = (a + b) / 2;
        if (q === 'I')
            return [[mid, mid, 2.1]];
        return q === 'V' ? [[mid, a, 2.1], [mid, b, 1.1]] : [[b, a, 2.1], [a, b, 1.1]];
    });
});
/** What holds the dial up, inside: a girder across it, and a cross of iron. Which part of it is at (x, y), 0 to 1 dark to light; 0 is none. */
function girders(x, y) {
    if (y >= 26 && y < 42 && x >= 146 && x <= 334)
        return y < 28 ? 0.92 : y > 39 ? 0.8 : y === 38 || y === 28 ? 0.05 : y > 32 && y < 35 && mod(x - 152, 9) < 2 ? 0.7 : 0.34 + (rough(x / 12, y / 5, 293, 2) - 0.5) * 0.4;
    if (y < 42 || y > 172)
        return 0;
    if (hypot(x - CX, y - CY) < 6.5)
        return 0.4;
    for (const e of [-1, 1]) {
        const off = (x - CX) * e - (y - CY) * 0.985;
        if (abs(off) < 3.4)
            return off > 2 ? (e > 0 ? 0.8 : 0.3) : off < -2 ? (e > 0 ? 0.12 : 0.7) : 0.24;
    }
    return 0;
}
let dialMade = null;
/** The dial from inside: everything on it runs the other way round. */
function theDial() {
    if (dialMade)
        return dialMade;
    const kind = new Uint8Array(SIDE * SIDE);
    const bare = new Uint8Array(SIDE * SIDE);
    const pane = new Uint8Array(SIDE * SIDE);
    const out = new Float32Array(SIDE * SIDE);
    for (let j = 0; j < SIDE; j++)
        for (let i = 0; i < SIDE; i++) {
            const [x, y] = [i - HALF, j - HALF];
            const r = hypot(x, y);
            const u = r / DIAL;
            if (u > 1.004)
                continue;
            const at = j * SIDE + i;
            // Hours, the way the clock tells them: from in here they run anticlockwise.
            const h = mod((-atan2(x, -y) / (2 * PI)) * 12, 12);
            const k = mod(round(h), 12);
            pane[at] = k;
            out[at] = u;
            /** How far (px) round from the middle of the numeral, as read from the street. */
            const s = (h - round(h)) * (PI / 6) * r;
            const spoke = (0.5 - abs(h - round(h))) * (PI / 6) * r;
            let what = CLEAR;
            if (u > 0.965)
                what = IRON;
            else if (u > 0.885) {
                // The minutes: a dot for each, a lozenge every five.
                const q = mod(h * 5, 1);
                const d = min(q, 1 - q) * (PI / 30) * r;
                const v = abs(u - 0.925) * DIAL;
                if (mod(round(h * 5), 5) === 0 ? d / 2 + v / 3 < 1 : hypot(d, v) < 1.5)
                    what = IRON;
            }
            else if (u > 0.865)
                what = IRON;
            else if (u > 0.69) {
                what = MILK;
                const up = (u - 0.69) / 0.175;
                if (up > 0.06 && up < 0.94)
                    for (const [foot, top, w] of STROKES[mod(k + 11, 12)]) {
                        const off = abs(s - (foot + (top - foot) * up));
                        if (off < w / 2 + (up < 0.16 || up > 0.84 ? 1.1 : 0))
                            what = IRON;
                    }
            }
            else if (u > 0.632)
                what = IRON;
            else if (u > 0.608)
                what = MILK;
            else if (u > 0.592)
                what = IRON;
            else if (abs(r - 18) < 0.9 || r < 7)
                what = IRON;
            if (u < 0.885 && r > 6 && spoke < 0.75)
                what = IRON;
            for (const b of [0.6, 0.876])
                if (hypot(spoke, r - b * DIAL) < 2.3)
                    what = IRON;
            // (What holds it up is on our side of it, and hides whatever's behind.)
            bare[at] = what;
            kind[at] = girders(x + CX, y + CY) ? IRON : what;
        }
    return (dialMade = { kind, bare, pane, out });
}
const kindAt = (d, x, y) => {
    const [i, j] = [round(x) - CX + HALF, round(y) - CY + HALF];
    return i < 0 || j < 0 || i >= SIDE || j >= SIDE ? 0 : d.kind[j * SIDE + i];
};
/** Where light through the dial lands on the floor: for (x, y) of the floor, the place on the dial it came by. `side`: how far over it leans for each px down, `reach`: how far in. */
function through(x, y, side, reach) {
    // The wall's ten metres off, and 40 px of it a metre.
    const z = (10 * (FOOT - EYE)) / (y - EYE);
    const up = (10 - z) / reach;
    return [CX + ((x - CX) * z) / 10 + up * side * 40, FOOT - up * 40];
}
/** The hour hand's time, by how far round the day it is: morning, afternoon, a late sunset, past midnight. */
const TIMES_TOLD = [5.84, 9.06, 21.58, 24.5, 29.84];
/** Which time of the day it is just now, 0 (dawn) to 3 (night) and on. */
function hourNow(c) {
    const u = (1 - c.now.lean) / 2;
    return c.now.kind === 'sun' ? u * 2.8 - 0.4 : 2.4 + u * 1.2;
}
function told(hour) {
    const h = mod(hour, 4);
    const i = floor(h);
    return TIMES_TOLD[i] + (TIMES_TOLD[i + 1] - TIMES_TOLD[i]) * (h - i);
}
/** Paint a scene in dabs, big ones first and small ones over them. */
function dabs(w, h, scene, seed, size = 2.7) {
    const out = [];
    const q = rng(seed);
    for (const [step, long] of [[size * 1.7, 7], [size, 4]]) {
        const row = [];
        for (let y = 0; y < h; y += step)
            for (let x = 0; x < w; x += step) {
                const [px, py] = [min(w - 1, max(0, x + (q() - 0.3) * step)), min(h - 1, max(0, y + (q() - 0.3) * step))];
                const [col, a] = scene(px / w, py / h);
                const lean = a + (q() - 0.5) * 0.5;
                const v = (q() - 0.5) * 46;
                row.push({ x: px, y: py, dx: cos(lean), dy: sin(lean), col: [col[0] + v + (q() - 0.5) * 16, col[1] + v, col[2] + v + (q() - 0.5) * 20].map((n) => max(0, min(255, n))), long: long * (0.6 + q() * 0.7), k: row.length });
            }
        // (In no order, or the brush would be seen to go in rows.)
        row.sort((a, b) => speck(a.k, 1, seed) - speck(b.k, 1, seed));
        out.push(...row);
    }
    return out;
}
/** One dab, `on` px along the way it was brushed, as bright as `k`, kept inside its canvas (w by h at x, y). */
function dab(p, x, y, w, h, d, on, k) {
    const col = [d.col[0] * k, d.col[1] * k, d.col[2] * k];
    for (let i = -d.long / 2; i <= d.long / 2; i++) {
        const [a, b] = [d.x + d.dx * (i + on), d.y + d.dy * (i + on)];
        if (a >= 0 && b >= 0 && a < w && b < h)
            p.set(x + floor(a), y + floor(b), col);
        if (d.long > 4 && a >= 0 && b + 1 >= 0 && a < w && b + 1 < h)
            p.set(x + floor(a), y + floor(b) + 1, col);
    }
}
const at3 = (a, b, c, v) => (v < 0.5 ? mix(a, b, v * 2) : mix(b, c, v * 2 - 1));
const [P1, P2, P3, P4] = [hex('#1f4a6e'), hex('#3f7f9a'), hex('#8fb8d0'), hex('#d8c8dc')];
const PADS = [[0.2, 0.36, 0.13], [0.46, 0.27, 0.09], [0.74, 0.34, 0.14], [0.33, 0.62, 0.17], [0.68, 0.66, 0.19], [0.93, 0.56, 0.11], [0.08, 0.76, 0.13], [0.48, 0.9, 0.16], [0.86, 0.88, 0.15]];
/** A pond in a garden, late in the afternoon, with somebody's red boat at the edge of it. */
const waterGarden = (u, v) => {
    const n = rough(u * 5, v * 11, 41, 3);
    // The sky lies in the middle of it; willows hang at both sides, upside down.
    const deep = clamp01(abs(u - 0.54) * 2.1 + (n - 0.5) * 0.9 - v * 0.12);
    let col = mix(at3(P4, P3, P2, deep), P1, max(0, deep - 0.7) * 2);
    let a = 0.05;
    if (mod(u * 13 + n * 2, 1) < 0.36 && deep > 0.5)
        [col, a] = [mix(hex('#2f6a54'), hex('#7aa860'), n), 1.5];
    if (v < 0.14 + 0.05 * sin(u * 9))
        [col, a] = [mix(hex('#2c5a3c'), hex('#94b45c'), rough(u * 14, v * 20, 42, 2)), 1.2];
    for (const [x, y, r] of PADS) {
        const d = hypot((u - x) / r, (v - y) / (r * 0.42));
        if (d < 1)
            [col, a] = [mix(hex('#4f8a62'), hex('#a8cc8c'), clamp01(0.7 - (v - y) * 6 + (n - 0.5))), 0.1];
        const f = hypot((u - x - r * 0.2) / (r * 0.34), (v - y + r * 0.12) / (r * 0.3));
        if (f < 1)
            [col, a] = [f < 0.45 ? hex('#fff0c4') : mix(hex('#f29ab4'), hex('#fbe0ea'), n), 1.5];
    }
    const b = (v - 0.17) / 0.1;
    if (u > 0.05 && u < 0.36 && b > 0 && b < 1 - ((u - 0.2) / 0.17) ** 2 * 0.7)
        [col, a] = [b < 0.3 ? hex('#f4c48a') : hex('#c8402f'), 0];
    return [col, a];
};
/** A stage from the wings, all gaslight. (Who's on it is drawn live.) */
const stageLight = (u, v) => {
    const n = rough(u * 6, v * 6, 51, 3);
    if (v > 0.66)
        return [mix(at3(hex('#8a5a34'), hex('#d49a54'), hex('#ffe2a0'), clamp01(1.2 - hypot(u - 0.52, (v - 0.86) * 1.6) * 1.9 + (n - 0.5) * 0.5)), INK, 0.04), 0.16];
    const flat = mod(u * 3.2 + sin(v * 7) * 0.12, 1);
    const col = at3(hex('#1c3a40'), hex('#3f7a62'), hex('#b8b06a'), clamp01(0.35 + (n - 0.5) * 1.3 + (flat < 0.3 ? 0.25 : 0) + (v - 0.3) * 0.5));
    return u < 0.13 || u > 0.9 ? [mix(hex('#5a1a2c'), hex('#b8443c'), clamp01(n + sin(u * 90) * 0.24)), 1.5] : [col, 1.1 + n];
};
/** Poppies on a hill, and a little train going over behind it. */
const poppies = (u, v) => {
    const n = rough(u * 7, v * 9, 61, 3);
    const hill = 0.52 - 0.16 * sin(u * 2.6 + 0.3);
    if (v < hill)
        return [at3(hex('#6fa4dc'), hex('#c4dcf0'), hex('#fdf0dc'), clamp01(v / hill + (n - 0.5) * 1.1)), 0.2 + n * 0.6];
    const f = speck(floor(u * 26), floor(v * 17), 62);
    if (f > 0.72 - (v - hill) * 0.4)
        return [mix(hex('#c42a24'), hex('#ff7a4a'), n), 0.8];
    return [at3(hex('#4a7a3c'), hex('#94aa4c'), hex('#e8d47c'), clamp01(n * 1.3 - (v - hill) * 0.7)), -1.2 + n * 0.5];
};
/** Boats coming in under cliffs, the sun just gone. */
const evening = (u, v) => {
    const n = rough(u * 6, v * 8, 71, 3);
    if (v < 0.5) {
        if (u > 0.6 + v * 0.3 + (n - 0.5) * 0.1 && v > 0.12)
            return [at3(hex('#4a3a6a'), hex('#a8688a'), hex('#f4b890'), clamp01(1.1 - u + (n - 0.5))), 1.4];
        return [at3(hex('#4a5aa8'), hex('#d8809a'), hex('#ffd890'), clamp01(v * 2 + (n - 0.5) * 0.4)), 0.1];
    }
    const sail = abs(u - 0.26) < (0.76 - v) * 0.36 && v < 0.74;
    if (sail)
        return [hex('#fff0d0'), 1.5];
    return [at3(hex('#2a3a7a'), hex('#6a6aa8'), hex('#ffb884'), clamp01(1 - abs(u - 0.4) * 2.2 + (n - 0.5) * 1.4)), 0.05];
};
/** A cat, sitting for its portrait. */
const sitter = (u, v) => {
    const n = rough(u * 6, v * 6, 81, 3);
    const head = hypot((u - 0.5) / 0.27, (v - 0.4) / 0.2) < 1 || (abs(abs(u - 0.5) - 0.18) < (v - 0.12) * 0.55 && v > 0.12 && v < 0.32);
    const body = hypot((u - 0.5) / 0.38, (v - 0.92) / 0.4) < 1;
    if (head && abs(abs(u - 0.5) - 0.11) < 0.035 && abs(v - 0.39) < 0.03)
        return [hex('#f4e060'), 0];
    if (abs(v - 0.62) < 0.05 && abs(u - 0.5) < 0.3)
        return [mix(hex('#f4f0ea'), hex('#c8c0d0'), n), 0.3];
    if (head || body)
        return [mix(hex('#2c2834'), hex('#7a7488'), clamp01(n * 0.9 + (0.5 - u) * 0.6)), atan2(v - 0.4, u - 0.5)];
    return [at3(hex('#4a2a2c'), hex('#8a4a34'), hex('#c88a4c'), clamp01(n + 0.3 - v * 0.4)), 0.8 + n * 2];
};
/** This view through this clock, as it was: windmills on the hill, and something in the air. (The balloon's drawn live.) */
const thatDay = (u, v) => {
    const d = hypot((u - 0.5) * 1.24, v - 0.5);
    if (d > 0.47)
        return [mix(hex('#241a20'), hex('#5a4038'), rough(u * 8, v * 8, 91, 2)), atan2(v - 0.5, u - 0.5) + 1.5];
    if (d > 0.41)
        return [hex('#17141c'), atan2(v - 0.5, u - 0.5) + 1.5];
    const hill = 0.64 - 0.1 * max(0, 1 - ((u - 0.36) / 0.2) ** 2);
    if (v < hill)
        return [at3(hex('#7ab0d8'), hex('#bcd8e4'), hex('#fdeed4'), clamp01(v * 1.4 + (rough(u * 5, v * 8, 92, 2) - 0.5) * 0.8)), 0.1];
    return [v < 0.7 ? mix(hex('#7a8a5c'), hex('#b8b48a'), speck(floor(u * 30), 1, 93)) : mix(hex('#4a6a3c'), hex('#c8b88a'), speck(floor(u * 40), floor(v * 30), 94)), 0.1];
};
const HANGING = [
    { id: 'small', x: -102, y: 92, w: 42, h: 34, scene: thatDay, seed: 9, size: 2 },
    { id: 'pond', x: -40, y: 78, w: 92, h: 62, scene: waterGarden, seed: 4 },
    { id: 'dancers', x: 412, y: 76, w: 88, h: 64, scene: stageLight, seed: 5 },
    { id: 'train', x: 543, y: 88, w: 54, h: 40, scene: poppies, seed: 6, size: 2.3 },
    { id: 'evening', x: -198, y: 82, w: 66, h: 48, scene: evening, seed: 7 },
    { id: 'cat-sitting', x: 632, y: 74, w: 48, h: 62, scene: sitter, seed: 8 },
    { id: 'evening', x: 760, y: 82, w: 74, h: 52, scene: evening, seed: 17 },
    { id: 'pond', x: 872, y: 80, w: 84, h: 58, scene: waterGarden, seed: 14 },
];
/** A pigeon, looking right. */
const BIRD = ['.....11.', '.....1nb', '....2n..', '.02221..', '0011122.', '..0111..', '...p.p..'];
/** One of the three dancers, painted: her foot at (x, y), `s` px tall, turned by `turn`, one arm `up`. */
function dancer(p, x, y, s, turn, up, sash, k) {
    const t = (v) => [v[0] * k, v[1] * k, v[2] * k];
    const wide = 0.45 + 0.55 * abs(cos(turn));
    const [skin, white, blue] = [t([232, 176, 146]), t([252, 250, 246]), t([168, 192, 222])];
    const hip = y - s * 0.44;
    for (const e of [-1, 1])
        p.line(x + e * 1.4 * wide, hip, x + e * 2 * wide * cos(turn), y - (e > 0 ? up * 3 : 0), skin);
    for (let j = 0; j < s * 0.24; j++) {
        const half = (2.5 + j * 1.15) * wide + up * 1.2;
        for (let i = -half; i <= half; i++)
            p.set(x + i, hip - 1 + j * 0.8, speck(round(x + i), j, 5) > 0.42 ? white : speck(round(i), j, 6) > 0.5 ? blue : t(mix(sash, [255, 255, 255], 0.55)));
    }
    p.rect(x - 1.6 * wide, y - s * 0.7, 3.4 * wide, s * 0.26, white);
    p.rect(x - 1.6 * wide, y - s * 0.5, 3.4 * wide, 2, t(sash));
    for (const e of [-1, 1]) {
        const lift = e > 0 ? up : up * 0.5;
        const el = [x + e * 5 * wide, y - s * (0.62 + lift * 0.18)];
        p.line(x + e * 1.5 * wide, y - s * 0.68, el[0], el[1], skin);
        p.line(el[0], el[1], x + e * (5 - lift * 3) * wide, y - s * (0.6 + lift * 0.52), skin);
    }
    p.rect(x, y - s * 0.74, 1, 2, skin);
    p.rect(x - 1, y - s * 0.74 - 3, 3, 3, skin);
    p.rect(x - 1, y - s * 0.74 - 4, 3, 2, t([74, 44, 34]));
    p.rect(x + (cos(turn) > 0 ? -1 : 0), y - s * 0.74 - 6, 2, 2, t([74, 44, 34]));
}
// --- the city --------------------------------------------------------------------------
/** Sacré-Cœur from the south: the long white domes, and the bell tower at the back of them. */
const BASILICA = [
    '............W............',
    '....W.......W............',
    '....W......WWm...........',
    '...WWm.....WWm...........',
    '...WWm....WWWmm..........',
    '...WWm....WWWmm..........',
    '...WWm...WWWWmms.........',
    '...WWm...WWWWmms.........',
    '...WWm...WWWWmms.........',
    '...WdmW..WWWWmms.........',
    '...WWWm..smmmsss..W......',
    '...WdmmW.WdWdmds.WWm.....',
    '...WdWWm.WdWdmds.WWm.....',
    '...WWWWm.WWWWmms.WWm.....',
    '...WdWdmsmmmmsssWdmsm....',
    '..WWWWWmWWWWWmmmWWmmsm...',
    '..WdWdmmWdWWdmmmWdmmsms..',
    '.WWWWWmmWWWWWmmmWWmmmsss.',
    '.WdWWdmmWddWddmmWddmdsds.',
    'WWWWWWmmWddWddmmWddmmssss',
];
/** Its foot in the middle at (x, y). */
function sacreCoeur(p, x, y, cols, side) {
    dots(p, x - 12, y - BASILICA.length, BASILICA, side > 0 ? { W: cols[1], m: cols[3], s: cols[2], d: cols[0] } : { W: cols[3], m: cols[2], s: cols[1], d: cols[0] });
}
/** The rue de Rivoli: one long front of cream stone behind the trees, slate and zinc over it, chimneys along the top. Returns its windows. */
function rivoli(p, from, till, foot, wall, roof, glass, brick, side) {
    const panes = [];
    for (let x = from, k = 0; x < till; k++) {
        const w = 46 + floor(speck(k, 1, 211) * 34);
        const up = round(speck(k, 2, 211) * 1.6);
        for (let i = 0; i < w; i++) {
            const X = x + i;
            const end = min(i, w - 1 - i);
            // The roof: steep, with a window for every maid.
            const top = foot - 17 - up + max(0, 2 - end);
            for (let y = top; y < foot - 11; y++)
                p.set(X, y, tone(roof, 0.62 - (y - top) * 0.05 + (rough(X / 5, y / 2, 212, 2) - 0.5) * 0.5 + (i > w * 0.5 ? -0.04 : 0.04) * side, X, y));
            for (let y = foot - 11; y <= foot; y++)
                p.set(X, y, tone(wall, 0.66 + (rough(X / 7, y / 3, 213, 2) - 0.5) * 0.4 - (y > foot - 3 ? 0.36 : 0), X, y));
            p.set(X, foot - 11, wall[wall.length - 1]);
            if (end > 0 && mod(i, 3) === 1) {
                p.set(X, top + 3, glass);
                for (const y of [foot - 9, foot - 8, foot - 6, foot - 5]) {
                    p.set(X, y, mix(wall[1], glass, 0.7));
                    if (y === foot - 8 || y === foot - 5)
                        panes.push([X, y]);
                }
                panes.push([X, top + 3]);
            }
            // (Shops and hotels, under the arcade.)
            if (mod(i, 4) < 2 && end > 0)
                p.rect(X, foot - 2, 1, 2, mix(wall[0], glass, 0.5));
        }
        for (let i = 5; i < w - 3; i += 7 + floor(speck(k, i, 214) * 6)) {
            const h = 2 + round(speck(i, k, 215) * 2);
            p.rect(x + i, foot - 17 - up - h, 3, h + 1, brick);
            p.rect(x + i, foot - 18 - up - h, 1, 1, mix(brick, INK, 0.5));
        }
        x += w + 3;
    }
    return panes;
}
/** Trees in a mass along the bottom of something: the tops from `top(x)`, down to `to`. */
export function greenery(p, from, till, top, to, cols, seed, side, size = 6) {
    for (let x = from; x < till; x++) {
        const y0 = top(x) + (rough(x / size, 3, seed, 2) - 0.5) * size * 1.3;
        for (let y = round(y0); y < to; y++) {
            const n = rough(x / size, y / (size * 0.8), seed + 1, 3);
            const l = rough((x - side * 1.4) / size, (y + 1.6) / (size * 0.8), seed + 1, 3);
            p.set(x, y, tone(cols, 0.5 + (n - l) * 3.4 + (0.5 - n) * 0.5 - (y - y0) * 0.012 + (y - y0 < 1.5 ? 0.2 : 0), x, y));
        }
    }
}
// --- the first of December, 1783 -------------------------------------------------------
let thenMade = null;
/** What the clock looks out on when it's been turned back far enough: a winter noon, and half of Paris in the garden. */
function thatNoon() {
    if (thenMade)
        return thenMade;
    const p = new Px(SIDE, SIDE);
    p.ox = HALF - CX;
    p.oy = HALF - CY;
    const [L, R] = [CX - HALF, CX + HALF];
    const sky = tones('#7fa8cc', '#9cc0da', '#c0d6de', '#e6dfd0', '#fbe8c8');
    for (let y = CY - HALF; y <= CY + HALF; y++)
        for (let x = L; x <= R; x++) {
            const far = 200 / (EYE + 34 - min(y, EYE));
            const n = rough(((x - 240) * far) / 46 + 3, far * 5, 301, 4);
            p.set(x, y, n > 0.53 + bayer(x, y) * 0.05 ? tone(tones('#b4a8bc', '#dccfce', '#f8ecda', '#fffaf0'), 1.7 - n * 1.9, x, y) : tone(sky, (y - CY + HALF) / (EYE - CY + HALF), x, y));
        }
    // Montmartre, a village with its mills; nothing white on top of it for another hundred years.
    const hill = (x) => EYE - 1 - 13 * max(0, 1 - ((x - 212) / 60) ** 2) - 2 * noise(x / 9, 2, 302);
    const LAND = tones('#5c6a5e', '#7c8868', '#a4a67e', '#ccc498', '#e8dcb4');
    for (let x = L; x <= R; x++)
        for (let y = round(hill(x)); y < EYE + 4; y++)
            p.set(x, y, tone(LAND, 0.55 + (rough(x / 5, y / 2, 303, 2) - 0.5) * 0.9, x, y));
    for (let k = 0; k < 46; k++) {
        const x = 168 + speck(k, 1, 304) * 96;
        const y = hill(x) + 3 + speck(k, 2, 304) * 9;
        p.rect(x, y, 3, 2, tones('#f0e6d2', '#d8c8b0', '#c8b49c')[k % 3]);
        p.rect(x, y - 1, 3, 1, hex(k % 2 ? '#a8583c' : '#6a6474'));
    }
    // The faubourg Saint-Honoré, before the rue de Rivoli: gables, garden walls, a church.
    for (let x = L, k = 0; x <= R; k++) {
        const w = 5 + floor(speck(k, 1, 305) * 7);
        const h = 7 + floor(speck(k, 2, 305) * 6);
        const wall = tones('#e8dcc4', '#d4c4a8', '#f2e8d4', '#c4b49c')[k % 4];
        for (let i = 0; i < w; i++) {
            p.rect(x + i, 134 - h, 1, h, mix(wall, [120, 100, 110], i > w - 3 ? 0.24 : 0));
            const g = min(i, w - 1 - i);
            p.rect(x + i, 134 - h - min(4, g + 1), 1, min(4, g + 1), hex(k % 3 ? '#7a7488' : '#a8603f'));
            if (i % 3 === 1 && g > 0)
                for (let j = 3; j < h - 1; j += 3)
                    p.set(x + i, 134 - h + j, hex('#6a6478'));
        }
        if (k % 3 === 0)
            p.rect(x + 2, 134 - h - 6, 2, 4, hex('#a8644a'));
        x += w;
    }
    p.rect(247, 114, 5, 14, hex('#e0d4bc'));
    for (let j = 0; j < 9; j++)
        p.rect(249.5 - j * 0.28, 106 + j, max(1, j * 0.6), 1, hex('#6a7488'));
    // Bare trees in rows, and everybody under them, on the terraces, up the trees.
    for (let x = L; x <= R; x++)
        for (let y = 134; y <= CY + HALF; y++)
            p.set(x, y, tone(tones('#a89878', '#c8b68e', '#e0d0a6', '#f0e4c0'), 0.6 + (rough(x / 7, y / 2.4, 306, 2) - 0.5) * 0.7, x, y));
    for (let k = 0; k < 26; k++) {
        const x = L + (k + 0.5) * (SIDE / 26);
        const bark = mix(hex('#6a5a5e'), hex('#a08c86'), speck(k, 1, 307));
        p.line(x, 142, x, 130, bark);
        for (let e = -4; e <= 4; e++)
            p.line(x, 134, x + e * 0.9, 121 + abs(e) * 1.1 + speck(k, e + 5, 308) * 3, bark, 0.75);
    }
    const DRESS = tones('#c8344a', '#3a5aa0', '#e8c04a', '#f4efe6', '#4a7a58', '#8a4a80', '#2c2a38', '#e88a6a');
    for (let k = 0; k < 620; k++) {
        const v = speck(k, 2, 309) ** 0.8;
        const y = 138 + v * 48;
        const x = L + speck(k, 1, 309) * SIDE;
        const s = 1 + v * 1.4;
        p.rect(x, y - 2 * s, s, s, hex(k % 5 ? '#f0cdb0' : '#e8e4e8'));
        if (k % 3 === 0)
            p.rect(x - 0.6, y - 2 * s - 1, s + 1, 1, hex('#2c2430'));
        p.rect(x - (k % 2 ? 0.5 : 0), y - s, s + (k % 2 ? 1 : 0), s * 1.6, DRESS[k % 8]);
    }
    return (thenMade = p);
}
/** Monsieur Charles and Monsieur Robert, going up: rose and straw gores tied with green ribbon, a net over the top half, and a blue and gold car like a little ship. */
function charliere(p, x, y, r, clock) {
    const [ROSE, STRAW, GREEN] = tones('#ee9aa8', '#f6e29a', '#4f9a7c');
    for (let j = -r; j <= r; j++)
        for (let i = -r; i <= r; i++) {
            const d = hypot(i, j) / (r + 0.3);
            if (d > 1)
                continue;
            const g = (Math.asin(max(-1, min(1, i / (sqrt(max(0, 1 - (j / (r + 0.3)) ** 2)) * r + 0.6)))) / PI + 0.5) * 8;
            let col = mod(g, 1) < 0.17 ? GREEN : floor(g) % 2 ? ROSE : STRAW;
            if (j < -1 && (mod(i + j, 4) === 0 || mod(i - j, 4) === 0))
                col = mix(col, hex('#8a6a4c'), 0.55);
            if (abs(j + 1) < 1)
                col = hex('#fff6dc');
            p.set(x + i, y + j, mix(col, i < -r * 0.2 ? [255, 255, 246] : [84, 50, 90], max(0, i < -r * 0.2 ? 0.3 - d * 0.2 : d * 0.42 - 0.12)));
        }
    const car = y + r * 1.62;
    for (let e = -4; e <= 4; e++)
        p.line(x + e * r * 0.24, y + r * sqrt(max(0, 1 - (e * 0.24) ** 2)) - 1, x + e * r * 0.12, car, hex('#6a5668'), 0.8);
    for (const [e, coat] of [[-2, '#c8344a'], [3, '#5a4a80']]) {
        p.rect(x + e, car - 4, 2, 2, hex('#f0cdb0'));
        p.rect(x + e, car - 5, 2, 1, INK);
        p.rect(x + e - 0.5, car - 2, 3, 3, hex(coat));
    }
    for (let i = -8; i <= 8; i++) {
        const rise = (i / 8) ** 2 * 3.4;
        p.rect(x + i, car - rise, 1, 1, hex('#ffd874'));
        p.rect(x + i, car - rise + 1, 1, 3.6 - rise * 0.5, hex(i % 3 ? '#3a78b8' : '#e8b44a'));
    }
    // Flags, one in each hand.
    for (const [e, col] of [[-1, [250, 248, 240]], [1, [216, 60, 70]]]) {
        p.line(x + e * 5, car - 3, x + e * 9, car - 8, hex('#6a4a3a'));
        for (let i = 0; i < 6; i++)
            p.rect(x + e * (9 + i), car - 9 + sin(clock * 7 + i * 0.9) * 1.1, 1, 3, col);
    }
}
// --- the room --------------------------------------------------------------------------
/** Cut a hole in the foreground, to what's outside. */
export const clear = (p, x, y) => {
    const [i, j] = [round(x + p.ox), round(y + p.oy)];
    if (i >= 0 && j >= 0 && i < p.w && j < p.h)
        p.data[(j * p.w + i) * 4 + 3] = 0;
};
export function orsay(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const dial = theDial();
    const night = time === 'night';
    const late = time === 'dusk' || night;
    indoorLight(c, { dawn: [112, 94, 116], day: [126, 128, 146], dusk: [122, 96, 112], night: [98, 90, 128] }, { fig: { dawn: [226, 198, 204], day: [226, 226, 236], dusk: [232, 200, 198], night: [184, 180, 214] }, rim: { dawn: [255, 206, 150], day: [232, 244, 255], dusk: [255, 176, 140], night: [255, 214, 140] }, side: 1 });
    const t = tinter(c);
    c.floor = [[92, 288], [388, 290], [56, 292], [424, 292]];
    c.wall = [[86, 70], [386, 72]];
    c.gear = [304, 284];
    c.beyond = 150;
    const side = time === 'dusk' ? -1 : 1;
    const hour = {
        dawn: { sky: ['#39508c', '#7a78b0', '#d49aa8', '#f8c09a', '#ffe4b0'], amb: [236, 204, 200], haze: hex('#f0b8a4'), cloud: ['#8a6a9c', '#e8a0a0', '#ffe0b8'], cover: 0.5 },
        day: { sky: ['#3a7ecb', '#62a6e2', '#9ccdf0', '#d2eaf4'], amb: [255, 252, 244], haze: hex('#c4deee'), cloud: ['#94a8c4', '#e4ebf2', '#ffffff'], cover: 0.74 },
        dusk: { sky: ['#2b2c70', '#64468e', '#c0608c', '#f48e6c', '#ffcb84'], amb: [214, 156, 160], haze: hex('#e08c84'), cloud: ['#5a3c7c', '#c4607e', '#ffac7c'], cover: 0.62 },
        night: { sky: ['#070b26', '#10173f', '#232552', '#40335e', '#6e4a5c'], amb: [92, 92, 138], haze: hex('#5a4460'), cloud: ['#14183c', '#2c2c56', '#5a4560'], cover: 0.4 },
    }[time];
    // --- the sky, over Paris ---
    const stops = hour.sky.map(hex);
    for (let y = T; y < EYE + 10; y++)
        for (let x = L; x < R; x++) {
            const v = max(0, min(0.999, y / EYE)) * (stops.length - 1);
            const i = floor(v);
            bg.set(x, y, mix(stops[i], stops[i + 1], floor((v - i) * 5 + bayer(x, y)) / 5));
        }
    if (night)
        for (let k = 0; k < 90; k++)
            bg.set(40 + speck(k, 1, 221) * 400, speck(k, 2, 221) * 92, [226, 226, 255], 0.35 + 0.5 * speck(k, 3, 221));
    clouds(c, { cols: hour.cloud, cover: hour.cover, to: EYE, low: time !== 'day', seed: 41, size: 40 });
    within(c, (p, m) => {
        // Over it, now and then, the light on top of the tower that can't be seen from here goes round.
        if (night)
            for (const o of [0, 0.5]) {
                const a = mod(m.clock / 14 + o, 1);
                if (a > 0.3)
                    continue;
                const u = a / 0.3;
                const way = -1.25 + u * 1.5;
                for (let d = 60; d < 420; d += 1) {
                    const [x, y] = [-30 + cos(way) * d, 170 + sin(way) * d];
                    if (y > EYE || y < 0)
                        continue;
                    const half = 1.5 + d * 0.016;
                    for (let i = -half; i <= half; i++)
                        screen(p, x, y + i, [210, 220, 255], 0.3 * sin(u * PI) * (1 - abs(i) / half));
                }
            }
        if (!late)
            return;
        for (let k = 0; k < 34; k++) {
            const x = 50 + speck(k, 1, 222) * 380;
            const v = m.on ? m.highs * (0.4 + 0.6 * speck(k, floor(m.clock * 4), 223)) : 0.25 + 0.2 * sin(m.clock * 1.3 + k);
            p.set(x, 4 + speck(k, 2, 222) * 84, [255, 252, 236], v * (night ? 1 : 0.6));
            if (v > 0.5 && k % 3 === 0)
                for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
                    p.set(x + i, 4 + speck(k, 2, 222) * 84 + j, [220, 226, 255], v * 0.5);
        }
    });
    distance(c, 0.02);
    // --- Montmartre, and what stands up out of the roofs ---
    const lay = (cols, far) => dye(cols, hour.amb, hour.haze, far);
    const hill = (x) => EYE + 1 - 13.5 * max(0, 1 - ((x - 214) / (x < 214 ? 78 : 58)) ** 2) - 3 * noise(x / 12, 1, 231);
    const GREEN = lay(tones('#2c4a44', '#3f6450', '#5c8460', '#86a878'), 0.34);
    for (let x = L; x < R; x++)
        for (let y = round(hill(x)); y < EYE + 14; y++)
            bg.set(x, y, tone(GREEN, 0.5 + (rough(x / 4, y / 2, 232, 2) - 0.5) * 1.1, x, y));
    const HOUSE = lay(tones('#b8aea8', '#d8d0c4', '#efe8dc', '#fffaf0'), 0.2);
    const ROOF = lay(tones('#6e7488', '#8a92a6', '#a8b0be'), 0.24);
    const lamps = [];
    const roofs = Array.from({ length: 560 }, (_, k) => ({ x: L + speck(k, 1, 233) * (R - L), d: speck(k, 2, 233), k })).sort((a, b) => a.d - b.d);
    for (const { x, d, k } of roofs) {
        const y = hill(x) + 3 + d * (EYE + 5 - hill(x));
        // (The top of the hill's all garden.)
        if (d < 0.2 && abs(x - 215) < 24)
            continue;
        const w = 2 + floor(speck(k, 3, 233) * 3);
        const h = 2 + floor(speck(k, 4, 233) * 3);
        for (let i = 0; i < w; i++)
            bg.rect(x + i, y - h, 1, h, HOUSE[(i > w / 2 === side > 0 ? 2 : 0) + (k % 2)]);
        bg.rect(x, y - h - 1, w, 1, ROOF[k % 3]);
        if (k % 3 === 0)
            lamps.push([x + 1, y - 1]);
    }
    // Floodlit at night, and the first thing to catch the sun.
    const WHITE = night ? tones('#4c3c5c', '#9a7a72', '#d0a878', '#ffe6b0') : time === 'day' ? tones('#a4aac0', '#d4d6de', '#f4f0ea', '#ffffff') : time === 'dawn' ? tones('#a07a94', '#d8a4a4', '#ffd4b0', '#fff4d8') : tones('#7a5880', '#c08092', '#f8b498', '#ffe0b4');
    sacreCoeur(bg, 215, round(hill(215)) + 3, WHITE, night ? -1 : side);
    // The Opéra Garnier, green with age, Apollo on top; the column in the place Vendôme.
    const COPPER = lay(tones('#3a6a64', '#549084', '#7cb8a4', '#aee0c8'), 0.16);
    for (let i = -15; i <= 15; i++)
        for (let j = 0; j < 8 - abs(i) * 0.36; j++)
            bg.set(152 + i, EYE + 1 - j, tone(COPPER, 0.6 + (i / 15) * side * 0.3 - (mod(i, 4) === 0 ? 0.2 : 0), 152 + i, EYE - j));
    for (let i = -8; i <= 8; i++)
        for (let j = 0; j < 6 * sqrt(max(0, 1 - (i / 8.4) ** 2)); j++)
            bg.set(171 + i, EYE + 2 - j, tone(COPPER, 0.62 + (i / 8) * side * 0.34, 171 + i, EYE - j));
    bg.rect(152, EYE - 10, 1, 4, hex('#e8c060'));
    bg.rect(262, EYE - 9, 2, 14, lay(tones('#5a7a6c'), 0.1)[0]);
    bg.rect(262, EYE - 11, 1, 2, lay(tones('#3a5a50'), 0.1)[0]);
    within(c, (p, m) => {
        if (!late)
            return;
        for (const [i, [x, y]] of lamps.entries()) {
            if (x < 30 || x > 450)
                continue;
            const v = night ? 0.55 : 0.3;
            p.set(x, y, i % 4 ? [255, 210, 130] : [255, 240, 200], v + 0.4 * (m.on ? m.mids * speck(i, floor(m.roll / 4), 234) : 0));
        }
        if (night)
            glowAt(p, 215, hill(215) - 6, 26, 20, [255, 190, 110], 0.2);
    });
    distance(c, 0.04);
    // --- the rue de Rivoli ---
    const panes = rivoli(bg, L - 22, R, 133, lay(tones('#a8937e', '#cdbb9e', '#e9dcc0', '#fbf3de'), 0.1), lay(tones('#4e5870', '#69758e', '#8a96ac', '#b4becc'), 0.12), lay(tones('#46506a'), 0.1)[0], lay(tones('#a86a4e'), 0.16)[0], side);
    within(c, (p, m) => {
        // Its windows are the middle of the song's: more of them lit, the more of it there is.
        const on = time === 'night' ? 0.34 : time === 'dusk' ? 0.42 : 0;
        const heard = m.on ? m.mids : 0.15 + 0.08 * sin(m.clock * 0.3);
        for (const [k, [x, y]] of panes.entries()) {
            if (x < 30 || x > 450)
                continue;
            const q = speck(k, floor(m.roll / 8 + speck(k, 1, 241)), 242);
            if (on) {
                if (q < on * 0.6 + heard * 0.5)
                    p.rect(x, y - 1, 1, 2, k % 5 ? [255, 214, 130] : [255, 244, 206], 0.95);
            }
            else if (q < heard * 0.4)
                p.rect(x, y - 1, 1, 2, time === 'dawn' ? [255, 226, 170] : [255, 255, 255], 0.9);
        }
        if (late)
            for (let x = 36; x < 450; x += 12)
                glowAt(p, x, 131, 7, 5, [255, 196, 110], 0.4);
    });
    distance(c, 0.07);
    // --- the Tuileries: clipped trees, gravel, the round pond; the big wheel that comes for the summer ---
    const LEAF = lay(tones('#1f3a30', '#2f5838', '#4a7c42', '#74a650', '#a8cc6c'), 0.06);
    const HEDGE = lay(tones('#1d3630', '#2a5038', '#3f7042', '#5f9450'), 0.1);
    const SAND = lay(tones('#c4b494', '#dccdaa', '#efe4c6'), 0.06);
    greenery(bg, L, R, (x) => 129 + (mod(x, 60) < 4 ? 2 : 0), 135, HEDGE, 251, side, 3.4);
    for (let x = L; x < R; x++) {
        for (let y = 135; y < 156; y++)
            bg.set(x, y, y < 139 ? tone(SAND, 0.6 + (rough(x / 5, y, 252, 2) - 0.5) * 0.7, x, y) : tone(lay(tones('#4a7a44', '#6a9c4e', '#94bc64'), 0.06), 0.5 + (rough(x / 9, y / 2, 253, 2) - 0.5) * 0.8, x, y));
        if (mod(x, 5) === 0)
            bg.rect(x, 134, 1, 3, HEDGE[0]);
    }
    const POND = 222;
    for (let i = -26; i <= 26; i++)
        for (let j = -2; j <= 2; j++)
            if ((i / 26) ** 2 + (j / 2.4) ** 2 < 1)
                bg.set(POND + i, 140 + j, tone(lay(tones('#5a86a4', '#8ab4cc', '#d8ecf2'), 0.1), 0.5 + (rough(i / 4, j, 254, 2) - 0.5), i + POND, j));
    for (let k = 0; k < 15; k++)
        bg.rect(52 + k * 28, 134, 1, 5, lay(tones('#f4f0ea'), 0)[0]);
    const WHEEL = { x: 270, y: 113, r: 21, n: 24 };
    c.touch.push({ id: 'wheel', kind: 'poke', x: WHEEL.x - 20, y: WHEEL.y - 22, w: 42, h: 42, far: true });
    const steel = time === 'day' ? tones('#4a5a78', '#6a7c9c', '#f8fafc') : lay(tones('#8a94a8', '#c4ccd8', '#f6f8fc'), 0.04);
    for (const e of [-7, 7])
        bg.line(WHEEL.x, WHEEL.y, WHEEL.x + e, 138, steel[1]);
    within(c, (p, m) => {
        const s = m.since('wheel');
        const hint = m.since('small');
        // (Once the little painting's been looked at, it goes backwards for a while.)
        const turned = -m.clock * 0.1 - 2 * PI * (s < 6 ? 1 - (1 - s / 6) ** 2 : 0) + (hint < SOON ? 6 * PI * smooth(hint / SOON) : 0);
        const { x, y, r, n } = WHEEL;
        for (let k = 0; k < 96; k++) {
            const a = (k / 96) * 2 * PI;
            p.set(x + cos(a) * r, y + sin(a) * r, steel[k % 2 ? 2 : 1]);
            if (k % 2)
                p.set(x + cos(a) * (r - 3), y + sin(a) * (r - 3), steel[1], 0.8);
        }
        for (let k = 0; k < n; k++) {
            const a = (k / n) * 2 * PI + turned;
            const [i, j] = [cos(a), sin(a)];
            if (k % 2 === 0)
                p.line(x, y, x + i * r, y + j * r, steel[1], 0.55);
            p.rect(x + i * (r + 1.5) - 0.5, y + j * (r + 1.5), 2, 2, late ? mix(steel[0], [255, 255, 255], 0.2) : steel[2]);
            const v = s < 6 ? (mod(k - floor(s * 14), 6) < 2 ? 1 : 0.3) : hint < SOON ? (mod(k + floor(hint * 9), 6) < 2 ? 1 : 0.25) : m.on ? 0.2 + 0.8 * m.highs * (mod(k + floor(m.roll), 3) === 0 ? 1 : 0.5) : 0.4;
            const col = mix([255, 236, 190], k % 3 ? [255, 160, 210] : [130, 220, 255], late ? 0.5 : 0.2);
            const lit = late ? v : v * 0.45;
            for (let q = 5; q < r; q += 4)
                p.set(x + i * q, y + j * q, col, lit);
            if (late || v > 0.6)
                glowAt(p, x + i * r, y + j * r, 4, 4, col, lit * 0.8);
        }
        if (late)
            glowAt(p, x, y, r + 14, r + 12, [220, 190, 255], 0.2 + 0.2 * (s < 6 ? 1 : m.highs));
    });
    // The white balloon with a ring of light under it, that goes up over the pond on summer nights.
    c.touch.push({ id: 'balloon', kind: 'flip', x: (time === 'night') === c.is('balloon') ? 184 : 210, y: (time === 'night') === c.is('balloon') ? 58 : 118, w: 28, h: 38, far: true });
    within(c, (p, m) => {
        const flipped = !c.is('balloon');
        const h = mod(hourNow(c), 4);
        const usual = h < 2.2 ? 0 : h < 2.8 ? smooth((h - 2.2) / 0.6) : h < 3.4 ? 1 : 1 - smooth((h - 3.4) / 0.5);
        const s = m.since('balloon');
        const to = flipped ? 1 - usual : usual;
        const up = s < 2.6 ? 1 - to + (2 * to - 1) * smooth(s / 2.6) : to;
        // (Next, it says, when the wheel's been touched after the painting.)
        const tug = m.since('small') < SOON && m.since('small') >= m.since('wheel') && m.since('balloon') > m.since('wheel') ? 1 : 0;
        const x = POND - 23 * up + 1.2 * sin(m.clock * 0.35) * up + tug * 1.4 * sin(m.clock * 9);
        const y = 136 - 63 * up;
        const glow = (late ? 1 : 0.35) * (0.5 + 0.5 * (m.on ? m.bass : 0.5 + 0.2 * sin(m.clock * 0.9))) + tug * 0.5;
        if (up > 0.05)
            p.line(x, y + 17, POND, 139, [220, 222, 236], 0.42);
        const cloth = late ? tones('#5a5478', '#9a8ca4', '#e0cdc0', '#fff0d4') : lay(tones('#a0a8bc', '#ccd2dc', '#eef0f2', '#ffffff'), 0);
        for (let j = -9; j <= 10; j++) {
            const half = j < 2 ? 9.6 * sqrt(max(0, 1 - (j / 9.8) ** 2)) : 9.4 - (j - 2) * 0.72;
            for (let i = -round(half); i <= half; i++) {
                const v = late ? 0.26 + (j + 7) * 0.055 : 0.62 + (i / 10) * side * 0.5 - (j / 10) * 0.22;
                p.set(x + i, y + j, tone(cloth, v - (mod(i + 40, 4) === 0 ? 0.12 : 0), round(x + i), round(y + j)));
            }
        }
        for (const e of [-1, 1])
            p.line(x + e * 3, y + 10, x + e * 6, y + 14, [200, 200, 216], 0.8);
        // The ring: water and light, and no fire at all. The bass is in its mist.
        for (let i = -8; i <= 8; i++) {
            const q = sqrt(max(0, 1 - (i / 8.4) ** 2)) * 2;
            p.set(x + i, y + 15 + q, mix([255, 196, 96], [255, 250, 220], min(1, glow)), 0.55 + 0.45 * glow);
            p.set(x + i, y + 15 - q, [255, 200, 110], 0.35 + 0.4 * glow);
            const tall = (3 + 6 * glow) * (0.5 + 0.5 * noise(i / 3, m.clock * 2.2, 256));
            for (let j = 1; j < tall; j++)
                p.set(x + i * (1 + j * 0.02), y + 15 - j, [255, 226, 176], glow * 0.5 * (1 - j / tall));
        }
        glowAt(p, x, y + 14, 24, 19, [255, 190, 100], (late ? 0.6 : 0.2) * glow);
        if (up < 0.4 || late)
            glowAt(p, POND, 139, 28, 5, [255, 210, 130], (late ? 0.5 : 0.15) * glow);
    });
    distance(c, 0.1);
    // --- the near trees, the quay, the river ---
    greenery(bg, L, R, (x) => 141 - 5 * noise(x / 21, 2, 261) - 3 * noise(x / 8, 4, 261), 162, LEAF, 262, side, 7);
    const STONE = lay(tones('#8a7f74', '#aca08e', '#ccc0a8', '#e6dcc4'), 0.03);
    for (let x = L; x < R; x++)
        for (let y = 160; y < 172; y++)
            bg.set(x, y, tone(STONE, 0.6 + (rough(x / 9, y / 3, 263, 2) - 0.5) * 0.7 - (mod(x + (y >> 2) * 5, 11) < 1 || mod(y, 4) === 0 ? 0.16 : 0) - (y > 168 ? 0.2 : 0), x, y));
    greenery(bg, L, R, (x) => 158 + 8 * noise(x / 6, 7, 264) + (mod(x, 34) < 15 ? 0 : 9), 168, LEAF, 265, side, 4);
    const RIVER = { dawn: tones('#4a5a7c', '#7c7c98', '#c49aa0', '#ffd6a8'), day: tones('#2f5a58', '#4a7c70', '#74a48e', '#b8dcc8'), dusk: tones('#3a2c5a', '#6a4470', '#b8607c', '#ffaa7c'), night: tones('#0a1230', '#141d44', '#2c2c56', '#6a4a5a') }[time];
    for (let x = L; x < R; x++)
        for (let y = 172; y < 196; y++)
            bg.set(x, y, tone(RIVER, 0.5 + (rough(x / 11, y / 1.3, 266, 3) - 0.5) * 1.5, x, y));
    c.rate = 0.14;
    /** A tour boat: seconds into its pass. It comes by itself now and then. */
    const boat = (m) => {
        const s = m.since('boat');
        if (s < 9)
            return s / 9;
        const own = mod(m.clock + 12, 46) / 13;
        return own < 1 && s - 9 > own * 13 ? own : -1;
    };
    c.liveBg.push((p, m) => {
        // The river: the bass goes along it.
        const [x0, x1] = [150, 330];
        const gleam = time === 'day' ? [240, 252, 244] : time === 'night' ? [255, 200, 120] : [255, 224, 180];
        for (let k = 0; k < 70; k++) {
            const x = x0 + mod(speck(k, 1, 267) * 400 + m.clock * (3 + (k % 3)), x1 - x0);
            const y = 173 + speck(k, 2, 267) * 14;
            const v = m.on ? 0.15 + 0.85 * m.bass * (0.5 + 0.5 * sin(x * 0.12 - m.roll * 1.6)) : 0.35;
            p.rect(x, y, 3 + 5 * v, 1, gleam, 0.25 + 0.7 * v);
        }
        const u = boat(m);
        if (u < 0)
            return;
        const x = x0 - 60 + u * (x1 - x0 + 120);
        p.rect(x - 34, 174, 68, 5, t([240, 240, 246]));
        p.rect(x - 28, 171, 54, 4, [150, 200, 220]);
        for (let k = -26; k < 26; k += 4)
            p.rect(x + k, 172, 2, 2, [255, 226, 150]);
        glowAt(p, x, 172, 50, 12, [255, 230, 170], 0.8);
    });
    // --- the gallery: dark walls, an arch, the dial ------------------------------------------------
    // (Whitewash would shout down the paintings: it's the colour of slate, and of a plum.)
    const WALL = tones('#34334e', '#454463', '#585878', '#6e6e8e', '#8886a2');
    for (let y = T; y < FOOT; y++)
        for (let x = L; x < R; x++) {
            const n = rough(x / 26, y / 20, 271, 4);
            fg.set(x, y, tone(WALL, 0.56 + (n - 0.5) * 0.7 + (rough(x / 2.6, y / 2.2, 272, 2) - 0.5) * 0.24, x, y));
        }
    // A rail for hanging from, and a skirting board.
    fg.rect(L, 34, R - L, 1, WALL[4]);
    fg.rect(L, 35, R - L, 2, WALL[1]);
    fg.rect(L, 37, R - L, 1, WALL[0]);
    for (let x = L; x < R; x++)
        for (let y = 187; y < FOOT; y++)
            fg.set(x, y, tone(tones('#211f2e', '#302e42', '#45435a', '#5c5a72'), (y < 189 ? 0.95 : 0.52) - (y > 196 ? 0.3 : 0) + (rough(x / 14, y / 3, 273, 2) - 0.5) * 0.34, x, y));
    const boardsCol = { dawn: '#8a6650', day: '#8a6c58', dusk: '#8c6250', night: '#74586a' }[time];
    boards(c, FOOT, EYE, hex(boardsCol), 15);
    // Worn where everybody stands to look.
    for (let y = FOOT; y < min(B, 340); y++)
        for (let x = max(L, 60); x < min(R, 420); x++) {
            const w = 1 - hypot((x - CX) / 170, (y - 238) / 52);
            if (w > 0 && rough(x / 11, y / 3, 274, 3) * 0.9 + w * 0.3 > 0.66)
                fg.set(x, y, hex('#c8a884'), 0.12);
        }
    /** The floor as it is bare: light lies on that, and not on what stands there (or in its shadow). */
    const swept = new Uint32Array(fg.data.buffer).slice();
    let floorAt = new Uint8Array(0);
    const onFloor = (x, y) => floorAt[(y + fg.oy) * fg.w + x + fg.ox] === 1;
    // The arch it stands in, plastered white, deep enough to sit in.
    const ARCH = 122;
    const inArch = (x, y) => (y < CY - 4 ? hypot(x - CX, y - CY + 4) : abs(x - CX)) < ARCH;
    const PLASTER = tones('#4a4a60', '#74748a', '#a2a2b2', '#ccccd4', '#ecebee');
    for (let y = max(T, CY - 4 - ARCH - 3); y < FOOT; y++)
        for (let x = CX - ARCH - 4; x <= CX + ARCH + 4; x++) {
            const d = y < CY - 4 ? hypot(x - CX, y - CY + 4) : abs(x - CX);
            if (d > ARCH + 3)
                continue;
            if (d >= ARCH) {
                fg.set(x, y, tone(PLASTER, d < ARCH + 1 ? 0.8 : 0.2, x, y));
                continue;
            }
            const r = hypot(x - CX, y - CY);
            // The round of it nearest the glass has the light; the arch goes off into the room. What faces up is brightest.
            const n = (rough(x / 13, y / 11, 275, 3) - 0.5) * 0.3 + (rough(x / 3, y / 3, 277, 2) - 0.5) * 0.12;
            const up = (y - CY) / DIAL;
            const lip = DIAL + 13;
            if (r < lip)
                fg.set(x, y, tone(PLASTER, 0.72 + up * 0.3 - ((r - DIAL) / 13) * 0.2 + n, x, y));
            else if (r < lip + 1.6)
                fg.set(x, y, tone(PLASTER, 0.98, x, y));
            else
                fg.set(x, y, tone(PLASTER, 0.6 - 0.44 * clamp01((d - 92) / (ARCH - 92)) - 0.1 * up + n, x, y));
        }
    // The sill: worn pale along its edge, by elbows.
    for (let y = 187; y < FOOT; y++)
        for (let x = CX - ARCH; x <= CX + ARCH; x++) {
            if (hypot(x - CX, y - CY) < DIAL + 1)
                continue;
            fg.set(x, y, y < 191 ? tone(PLASTER, 1.02 - (y - 187) * 0.08 - abs(x - CX) / 300 + (rough(x / 6, y, 276, 2) - 0.5) * 0.3, x, y) : tone(tones('#1c1a26', '#2c2a3a', '#46445a', '#76748a'), (y === 191 ? 0.2 : 0.55) - (y > 197 ? 0.25 : 0) + (rough(x / 9, y / 3, 276, 2) - 0.5) * 0.4 - (mod(x - CX, 61) < 1 ? 0.3 : 0), x, y));
        }
    // The dial itself: cut the clear glass, and colour the rest when the lights are done.
    const dialOn = c.is('dial', true);
    const each = (f) => {
        for (let j = 0; j < SIDE; j++)
            for (let i = 0; i < SIDE; i++)
                if (dial.kind[j * SIDE + i])
                    f(CX - HALF + i, CY - HALF + j, j * SIDE + i);
    };
    const GLASS = {
        dawn: [tones('#a88ca4', '#d4aeb0', '#f4d0bc', '#ffe8cc'), tones('#c89a8c', '#f0c09a', '#ffdcac', '#fff0cc')],
        day: [tones('#a8b4c4', '#c4ced8', '#dce4e8', '#f2f6f4'), tones('#c0c4c4', '#dcdcd2', '#f2eedc', '#fffae8')],
        dusk: [tones('#6a5480', '#946c90', '#c08a9a', '#e4b0a4'), tones('#a4604e', '#cc8258', '#eca46c', '#ffc88c')],
        night: [tones('#121938', '#1c2550', '#2c3568', '#46507e'), tones('#6e4030', '#9a5e34', '#c88444', '#e8ac5c')],
    }[time][dialOn ? 1 : 0];
    const FORGED = { dawn: tones('#1e1826', '#2c2436', '#4a3e50'), day: tones('#14161f', '#20242f', '#3c4350'), dusk: tones('#1a1426', '#281e36', '#4c3850'), night: tones('#0b0a14', '#161320', '#33283a') }[time];
    each((x, y, at) => {
        if (dial.kind[at] === CLEAR)
            clear(fg, x, y);
    });
    c.emit.push((p) => each((x, y, at) => {
        const k = dial.kind[at];
        if (k === MILK)
            p.set(x, y, tone(GLASS, 0.62 + (rough(x / 17, y / 13, 281, 3) - 0.5) * 0.6 - (dial.out[at] - 0.77) * 1.2 + (y < CY ? 0.06 : -0.06), x, y));
        else if (k === IRON)
            p.set(x, y, tone(FORGED, dial.kind[at - SIDE] === IRON ? 0.3 : 0.86, x, y));
    }));
    const landing = (over, reach, to) => {
        const out = [];
        for (let y = FOOT + 1; y < min(B, to); y++)
            for (let x = max(L, -230); x < min(R, 520); x++) {
                const [u, v] = through(x, y, over, reach);
                const [i, j] = [round(u) - CX + HALF, round(v) - CY + HALF];
                if (i < 0 || j < 0 || i >= SIDE || j >= SIDE)
                    continue;
                const at = j * SIDE + i;
                const k = dial.bare[at];
                if (!k || k === IRON)
                    continue;
                out.push({ x, y, a: k === CLEAR ? 1 : 0.62, pane: dial.pane[at], out: dial.out[at] });
            }
        return out;
    };
    const pool = landing(0, 1.16, 312);
    const cast = { dawn: [255, 196, 170], day: [208, 228, 250], dusk: [255, 158, 140], night: dialOn ? [255, 186, 100] : [96, 110, 180] }[time];
    c.emit.push((p) => {
        // Soft at its edges, softer the further it's come.
        for (const o of pool) {
            const far = (o.y - FOOT) / 112;
            if (onFloor(o.x, o.y) && bayer(o.x, o.y) < 1.1 - far * 0.7)
                screen(p, o.x, o.y, cast, o.a * { dawn: 0.24, day: 0.36, dusk: 0.3, night: 0.34 }[time] * (1 - far * 0.45));
        }
    });
    c.lights.push({ x: CX, y: 118, rx: night ? 380 : 320, ry: 190, col: { dawn: [255, 208, 190], day: [226, 238, 255], dusk: [255, 170, 160], night: (dialOn ? [255, 188, 110] : [90, 104, 170]) }[time], a: night ? 1.05 : 0.95 }, { x: CX, y: 244, rx: 230, ry: 70, col: cast, a: 0.5 });
    // Each beat sends a ring of it out from the glass, over the plaster.
    const halo = [];
    for (let y = max(T, CY - ARCH - 4); y < 187; y++)
        for (let x = CX - ARCH + 1; x < CX + ARCH; x++) {
            const d = hypot(x - CX, y - CY) - DIAL;
            if (d > 1 && inArch(x, y) && !girders(x, y) && !(y >= 42 && abs(abs(x - CX) - 92) < 4))
                halo.push({ x, y, d });
        }
    c.live.push((p, m) => {
        const v = (m.on ? m.pulse : 0) * (dialOn ? 1 : 0.5);
        if (v < 0.03)
            return;
        const at = (1 - sqrt(min(1, m.pulse))) * 26;
        for (const o of halo) {
            const k = 1 - abs(o.d - at - 5) / 16;
            if (k > 0 && k * v > bayer(o.x, o.y) * 0.5)
                screen(p, o.x, o.y, cast, 0.42 * k * v);
        }
    });
    // The hands are outside, behind the glass: seen where it's clear, and as shadows where it's milky.
    // (Longer than usual to do it in: one looks to the left for the first, and back for the others.)
    const found = secret(c, ['small', 'wheel', 'balloon'], SOON);
    const LASTS = 14;
    /** How far the clock's been turned back, 0 to 1. */
    const back = (m) => {
        const s = found(m);
        return s < LASTS ? smooth(s / 1.1) * (1 - smooth((s - LASTS + 1.2) / 1.2)) : 0;
    };
    const scratch = new Px(SIDE, SIDE);
    c.live.push((p, m) => {
        const k = back(m);
        if (k <= 0)
            return;
        const s = found(m);
        scratch.data.set(thatNoon().data);
        [scratch.ox, scratch.oy] = [HALF - CX, HALF - CY];
        // Hats in the air.
        for (let q = 0; q < 26; q++) {
            const a = mod(m.clock * 0.7 + speck(q, 1, 291), 1);
            scratch.rect(160 + speck(q, 2, 291) * 160, 142 + speck(q, 3, 291) * 8 - 26 * a * (1 - a) * 2, 2, 1, q % 3 ? INK : [250, 246, 240]);
        }
        const up = smooth((s - 0.4) / 6.5);
        // The mills on the hill.
        for (const [x, n] of [[200, 0], [211, 1], [222, 2]]) {
            const y = 108 - [1, 4, 2][n];
            for (let j = 0; j < 8; j++)
                scratch.rect(x - 1.5 - j * 0.16, y - 8 + j, 3 + j * 0.34, 1, j < 2 ? hex('#6a5648') : j % 3 ? hex('#a08468') : hex('#c0a080'));
            const a = m.clock * 0.9 + n * 1.1;
            for (const e of [0, PI / 2, PI, PI * 1.5])
                for (let q = 1; q < 7.5; q += 0.5) {
                    scratch.set(x + cos(a + e) * q, y - 7 + sin(a + e) * q, hex('#5a463c'));
                    if (q > 2.5)
                        scratch.set(x + cos(a + e) * q - sin(a + e) * 1.1, y - 7 + sin(a + e) * q + cos(a + e) * 1.1, [255, 250, 236]);
                }
        }
        charliere(scratch, 270 + 6 * up + 1.2 * sin(m.clock * 0.6), round(128 - 51 * up), 14, m.clock);
        const d = scratch.data;
        each((x, y, at) => {
            if (dial.kind[at] !== CLEAR)
                return;
            const i = at * 4;
            p.set(x, y, [d[i], d[i + 1], d[i + 2]], k);
        });
    });
    c.touch.push({ id: 'hands', kind: 'sky', x: CX - 21, y: CY - 21, w: 42, h: 42 });
    const hand = (p, turn, long, tail, fat) => {
        // (Round the other way, from in here.)
        const [dx, dy] = [-sin(turn), -cos(turn)];
        for (let q = -tail; q <= long; q += 0.6) {
            const u = q / long;
            // A blade that swells, a ring near its tip, a weight on its tail.
            let half = q < 0 ? (q < -tail + 7 ? 3.4 * fat * sqrt(max(0, 1 - ((q + tail - 3.5) / 3.8) ** 2)) + 0.4 : 1.1) : u < 0.62 ? (0.9 + 1.7 * sin((u / 0.62) * PI)) * fat : 0.8 * fat;
            if (u > 0.66 && u < 0.86)
                half = 2.9 * fat * sqrt(max(0, 1 - ((u - 0.76) / 0.1) ** 2)) + 0.5;
            if (u > 0.9)
                half = (1 - u) * 11 * fat;
            for (let w = -half; w <= half; w += 0.6) {
                const [x, y] = [round(CX + dx * q - dy * w), round(CY + dy * q + dx * w)];
                const on = kindAt(dial, x, y);
                if (on === CLEAR)
                    p.set(x, y, FORGED[w * dx > half * 0.4 ? 2 : 0]);
                else if (on === MILK)
                    p.set(x, y, FORGED[1], 0.16);
            }
        }
    };
    c.live.push((p, m) => {
        const now = told(hourNow(c));
        let at = now;
        const s = found(m);
        if (s < LASTS) {
            // Back to a quarter to two, by way of some two hundred and forty years; and on again after.
            const then = now - 5 - mod(now - 5 - 13.75, 12);
            at = now + (then - now) * smooth(s / 2) * (1 - smooth((s - LASTS + 2) / 2));
        }
        // A minute on at each beat, and it springs back.
        hand(p, (at / 12) * 2 * PI, 50, 16, 1.3);
        hand(p, mod(at, 1) * 2 * PI + (m.on ? 0.075 * m.dip : 0), 77, 20, 1);
    });
    // Every pane is a bar of the song, lows from twelve o'clock on round to the highs; so is its light on the floor.
    const milk = [];
    each((x, y, at) => {
        if (dial.kind[at] === MILK && dial.out[at] > 0.68)
            milk.push({ x, y, a: 1, pane: dial.pane[at], out: (dial.out[at] - 0.69) / 0.175 });
    });
    const HEARD = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => {
        const u = k / 11;
        return u < 0.34 ? mix([255, 104, 60], [255, 176, 70], u / 0.34) : u < 0.7 ? mix([255, 176, 70], [255, 236, 170], (u - 0.34) / 0.36) : mix([255, 236, 170], [150, 214, 255], (u - 0.7) / 0.3);
    });
    c.touch.push({ id: 'boat', kind: 'poke', x: CX - 44, y: 150, w: 88, h: 34 });
    c.touch.push({ id: 'dial', kind: 'flip', x: CX - 82, y: 62, w: 26, h: 62 }, { id: 'dial', kind: 'flip', x: CX + 57, y: 62, w: 26, h: 62 });
    const levels = new Float32Array(12);
    const listen = (m) => {
        const k = back(m);
        const u = boat(m);
        for (let i = 0; i < 12; i++) {
            let v = m.on ? bar(m, i, 12) : 0.3 + 0.12 * sin(m.clock * 0.7 - i * 0.52);
            if (m.on && mod(floor(m.t), 12) === i)
                v = min(1, v + 0.5 * m.pulse);
            // Turned back, light runs round it the wrong way.
            if (k)
                v = max(v * (1 - k), k * (0.45 + 0.55 * (mod(i + floor(m.clock * 9), 4) === 0 ? 1 : 0)));
            // A boat goes by underneath, all floodlights: it comes up through the foot of the glass.
            if (u >= 0) {
                const over = abs(mod(-i + 6, 12) - 6 - (-2.6 + u * 5.2));
                const low = i >= 3 && i <= 9 ? abs(i - 6 - (2.8 - u * 5.6)) : over + 9;
                v = max(v, 1 - low * 0.42);
            }
            levels[i] = clamp01(v);
        }
    };
    c.live.push((p, m) => {
        listen(m);
        const a = (dialOn ? 1 : 0.4) * (time === 'day' ? 0.8 : 0.92);
        for (const o of milk) {
            const v = levels[o.pane];
            const in_ = v * 1.15 - o.out;
            if (in_ <= -0.12)
                continue;
            const k = min(1, in_ * 5 + 0.6);
            p.set(o.x, o.y, mix(HEARD[o.pane], [255, 252, 232], max(0, 0.42 - o.out * 0.5 + (v - 0.6) * 0.5)), a * k * (0.45 + 0.5 * v));
        }
    });
    c.live.push((p, m) => {
        // The floor: the bass fills all of it, slowly; how far it comes is how much energy there is.
        const reach = 214 + 98 * (m.on ? 0.3 + 0.7 * m.energy : 0.5 + 0.06 * sin(m.clock * 0.5));
        const swell = m.on ? m.bass : 0.2;
        const a = (dialOn ? 1 : 0.55) * (night ? 0.62 : time === 'day' ? 0.5 : 0.56);
        for (const o of pool) {
            if (o.y > reach || o.x < c.from || o.x > c.to || !onFloor(o.x, o.y))
                continue;
            const fade = min(1, (reach - o.y) / 30);
            const v = o.out > 0.63 && o.out < 0.88 ? levels[o.pane] : swell * 0.62;
            if (v < 0.06 || bayer(o.x, o.y) > 0.4 + v * 1.2)
                continue;
            const col = o.out > 0.63 && o.out < 0.88 ? HEARD[o.pane] : cast;
            screen(p, o.x, o.y, col, a * v * fade * 0.8);
        }
    });
    c.live.push((p, m) => {
        // (Turned back, it's a winter noon that comes in, whatever the hour was.)
        const k = back(m);
        if (k > 0)
            for (const o of pool)
                if (bayer(o.x, o.y) < 1 - (o.y - FOOT) / 190)
                    screen(p, o.x, o.y, [255, 240, 206], 0.4 * k * o.a);
    });
    c.live.push((p, m) => {
        // The minutes, round the rim: the highs go round them, sixty to the turn.
        const k0 = floor(m.roll * 4);
        for (let k = 0; k < 60; k++) {
            const a = ((k + 0.5) / 60) * 2 * PI;
            const [x, y] = [CX - sin(a) * 0.925 * DIAL, CY - cos(a) * 0.925 * DIAL];
            if (y > 21 && y < 47)
                continue;
            const run = mod(k0 - k, 15) / 15;
            const v = m.on ? m.highs * (0.3 + 0.7 * max(0, 1 - run * 1.6)) * (0.6 + 0.4 * speck(k, k0 >> 2, 292)) : 0.16 + 0.12 * sin(m.clock * 1.6 + k * 0.8);
            if (v < 0.05)
                continue;
            p.rect(x - 0.5, y - 0.5, 2, 2, [255, 255, 246], min(1, v * 1.5));
            glowAt(p, x, y, 7, 7, time === 'day' ? [255, 244, 190] : [255, 226, 160], v * (time === 'day' ? 0.75 : 0.9));
        }
    });
    // Pigeons, on the iron at the foot of the clear glass, outside.
    c.touch.push({ id: 'pigeons', kind: 'poke', x: 198, y: 126, w: 32, h: 20 });
    const GREY = tones('#5a6078', '#8a92a8', '#b8c0d0').map((v) => mix(t(v), hour.haze, 0.1));
    c.live.push((p, m) => {
        const s = m.since('pigeons');
        for (let k = 0; k < 4; k++) {
            const [x0, y0] = [[204, 134], [211, 138], [219, 141.5], [260, 141.5]][k];
            const go = clamp01((s - k * 0.12) / 4.2);
            const flying = go > 0 && go < 1;
            const a = go * 2 * PI;
            const x = x0 + (flying ? sin(a) * (34 - k * 5) + sin(a * 0.5) * 34 * (k === 3 ? -1 : 1) : 0);
            const y = y0 - (flying ? (1 - cos(a)) * (30 + k * 3) : 0);
            const put = (i, j, col) => {
                if (kindAt(dial, x + i, y + j) === CLEAR)
                    p.set(x + i, y + j, col);
            };
            const d = k % 2 ? 1 : -1;
            if (flying) {
                const w = floor(m.clock * 11 + k) % 2 ? -3 : 2;
                for (let i = -3; i <= 3; i++)
                    put(i, 0, GREY[1]);
                for (let i = 1; i <= 4; i++)
                    for (const e of [-1, 1])
                        put(e * i, (w * i) / 4, GREY[e > 0 ? 2 : 0]);
                continue;
            }
            const nod = m.on ? round(m.dip * (mod(m.near + k, 2) ? 1.4 : 0)) : mod(m.clock + k * 1.7, 3) < 0.2 ? 1 : 0;
            BIRD.forEach((row, j) => {
                for (let i = 0; i < row.length; i++)
                    if (row[i] !== '.')
                        put(d * (i - 4), j - 6 + (j < 3 && i > 3 ? nod : 0), row[i] === 'n' ? [110, 170, 150] : row[i] === 'b' ? [236, 176, 110] : row[i] === 'p' ? [226, 120, 110] : GREY[Number(row[i])]);
            });
        }
    });
    // --- what holds it up, inside, so in front of all that ---
    const metal = [...FORGED, mix(FORGED[2], cast, 0.3)];
    const beamPx = (p, x, y, v) => p.set(x, y, tone(metal, v, x, y));
    c.emit.push((p) => {
        for (let y = 26; y <= 172; y++)
            for (let x = 146; x <= 334; x++) {
                const v = girders(x, y);
                if (v)
                    beamPx(p, x, y, v);
            }
        paint(p, ell(CX, CY, 6), ramp(FORGED[2]), { sh: 2, hi: 1 });
        p.rect(CX - 1, CY - 1, 3, 3, FORGED[0]);
    });
    c.live.push((p, m) => {
        // On the lowest notes, a little of a hundred and twenty years' dust comes off it.
        const v = m.on ? m.bass : 0.12;
        for (let k = 0; k < 44; k++) {
            const a = mod(m.clock * (0.13 + (k % 5) * 0.022) + speck(k, 1, 294), 1);
            const x = 150 + speck(k, 2, 294) * 180 + sin(m.clock * 0.7 + k) * 3 * a;
            p.set(x, 42 + a * 130, time === 'day' ? [255, 255, 250] : [255, 224, 180], v * 1.1 * (1 - a) * (0.4 + 0.6 * speck(k, 3, 294)));
        }
    });
    for (const e of [-1, 1]) {
        const x = CX + e * 92;
        for (let y = 42; y < 192; y++)
            for (let i = -3; i <= 3; i++)
                if (!kindAt(dial, x + i, y) || abs(x + i - CX) > 88)
                    beamPx(fg, x + i, y, i === -e * 3 ? 0.9 : 0.3);
    }
    // A rail, so nobody leans on the time.
    c.live.push((p) => {
        p.rect(152, 160, 177, 1, mix(FORGED[2], [255, 255, 255], 0.35));
        p.rect(152, 161, 177, 1, FORGED[0]);
        for (const x of [152, 240, 328])
            p.rect(x, 161, 1, 31, FORGED[1]);
        for (let k = 0; k < 9; k++)
            p.line(170 + k * 3, 188, 182 + k * 3, 164, [255, 255, 255], 0.05);
    });
    // --- the paintings ------------------------------------------------------------------------------
    const lampsOn = c.is('gallery', time === 'day' || time === 'dusk');
    const shown = lampsOn ? 1 : { dawn: 0.6, day: 0.72, dusk: 0.52, night: 0.76 }[time];
    /** With the lamps out, they give a light of their own. */
    const alive = !lampsOn && time !== 'day';
    const OWN = { small: [255, 214, 140], pond: [110, 214, 226], dancers: [255, 184, 104], train: [255, 120, 92], evening: [176, 140, 255], 'cat-sitting': [255, 170, 90] };
    const GILT = ramp('#c8963c');
    const hung = HANGING.filter((o) => o.x + o.w > L - 10 && o.x < R + 10).map((o) => ({ ...o, dabs: dabs(o.w, o.h, o.scene, o.seed, o.size) }));
    const seen = new Set();
    for (const o of hung) {
        const f = o.w > 60 ? 8 : 6;
        // It hangs from the rail, and throws a shadow.
        for (const e of [0.25, 0.75])
            fg.rect(o.x + o.w * e, 37, 1, o.y - f - 37, hex('#8a7a58'));
        for (let i = 0; i < o.w + f * 2; i++)
            for (let j = 0; j < 5; j++)
                fg.set(o.x - f + 2 + i, o.y + o.h + f + j, [10, 6, 20], 0.42 * (1 - j / 5));
        // Carved and gilded: a bead round the outside, a deep curve with leaves in it, a fillet round the canvas.
        for (let j = -f; j < o.h + f; j++)
            for (let i = -f; i < o.w + f; i++) {
                const [q, w] = [min(i + f, o.w + f - 1 - i), min(j + f, o.h + f - 1 - j)];
                const d = min(q, w);
                if (d >= f)
                    continue;
                const across = w <= q;
                const lit = across ? (j < 0 ? 1 : -1) : i < 0 ? 0.5 : -0.5;
                const run = across ? i : j;
                const u = d / f;
                let v = u < 0.13 ? 0.3 : u < 0.28 ? (mod(run, 3) ? 0.82 : 0.3) : u > 0.86 ? 0.16 : u > 0.72 ? 0.9 : 0.52 + sin(((u - 0.28) / 0.44) * PI * 2) * 0.24 * lit;
                if (u >= 0.28 && u <= 0.72)
                    v += (abs(mod(run, 9) - 4.5) * 0.3 + abs(u - 0.5) * 6 < 1.5 ? 0.18 : -0.08) + (speck(i, j, 283) - 0.5) * 0.1;
                if (q < f * 1.5 && w < f * 1.5 && hypot(q - f * 0.62, w - f * 0.62) < f * 0.56)
                    v = 0.86 - hypot(q - f * 0.35, w - f * 0.35) * 0.09 - (hypot(q - f * 0.62, w - f * 0.62) < 1.2 ? 0.4 : 0);
                fg.set(o.x + i, o.y + j, tone(GILT, v, o.x + i, o.y + j));
            }
        // A lamp over it, on a brass arm.
        const lx = round(o.x + o.w / 2);
        const wide = min(17, round(o.w * 0.2));
        fg.rect(lx, o.y - f - 9, 1, 9, GILT[1]);
        paint(fg, box(lx - wide, o.y - f - 12, wide * 2 + 1, 4), GILT, { sh: 1, hi: 1 });
        if (lampsOn) {
            c.lights.push({ x: lx, y: o.y + o.h * 0.45, rx: o.w * 0.95 + 14, ry: o.h * 1.1 + 12, col: [255, 206, 140], a: 1.5 });
            c.lights.push({ x: lx, y: o.y - f - 4, rx: o.w * 0.6 + 8, ry: 30, col: [255, 214, 150], a: 0.9 });
            c.lights.push({ x: lx, y: 226, rx: o.w * 0.9, ry: 26, col: [255, 200, 130], a: 0.45 });
        }
        if (alive) {
            const col = OWN[o.id];
            const a = night ? 1 : 0.45;
            c.lights.push({ x: lx, y: o.y + o.h / 2, rx: o.w * 0.75 + 34, ry: o.h * 0.75 + 34, col, a: 0.9 * a }, { x: lx, y: 224, rx: o.w * 0.8 + 16, ry: 26, col, a: 0.6 * a });
        }
        c.emit.push((p) => {
            for (let j = 0; j < o.h; j++)
                for (let i = 0; i < o.w; i++)
                    p.set(o.x + i, o.y + j, o.scene(i / o.w, j / o.h)[0].map((v) => v * 0.88 * shown));
            for (const d of o.dabs)
                dab(p, o.x, o.y, o.w, o.h, d, 0, shown);
            if (lampsOn)
                p.rect(lx - wide + 1, o.y - f - 9, wide * 2 - 1, 1, [255, 246, 210]);
        });
        if (!seen.has(o.id) && o.x > -110 && o.x < 596) {
            seen.add(o.id);
            c.touch.push({ id: o.id, kind: 'poke', x: o.x - f, y: o.y - f, w: o.w + f * 2, h: o.h + f * 2 });
        }
    }
    c.touch.push({ id: 'gallery', kind: 'flip', x: 436, y: 52, w: 40, h: 14 }, { id: 'gallery', kind: 'flip', x: -14, y: 54, w: 40, h: 14 }, { id: 'gallery', kind: 'flip', x: 376, y: 140, w: 18, h: 24 });
    // The switch for them all, by the arch.
    paint(fg, box(379, 145, 11, 15), GILT, { sh: 1, hi: 1 });
    fg.rect(383, lampsOn ? 148 : 153, 3, 4, hex('#fff2cc'));
    paint(fg, box(-93, 136, 24, 9), ramp('#e8c878'), { sh: 0, hi: 0 });
    c.emit.push((p) => p.text(-88, 138, '1783', [70, 36, 20]));
    // On plinths: a heron in bronze, and somebody in marble whose name's come off.
    const plinth = (x, foot, w, top) => {
        shadow(fg, x + 3, foot, w + 5, 0.34);
        paint(fg, box(x - w, top, w * 2 + 1, foot - top), ramp('#9a98ae'), { sh: 4, hi: 1 });
        paint(fg, box(x - w - 2, top - 3, w * 2 + 5, 4), ramp('#b4b2c4'), { sh: 1, hi: 1 });
        paint(fg, box(x - w - 2, foot - 5, w * 2 + 5, 5), ramp('#8a889e'), { sh: 1, hi: 1 });
        for (let y = top + 3; y < foot - 6; y++)
            for (let i = -w + 2; i < w - 2; i++)
                if (rough((x + i) / 5, y / 9, 285, 3) > 0.62)
                    fg.set(x + i, y, hex('#c4c2d2'), 0.3);
    };
    plinth(80, 214, 10, 178);
    const verdigris = ramp('#5f8a78');
    const old = ramp('#7a6448');
    for (const e of [-2, 3])
        paint(fg, limb([[80 + e, 175], [81 + e * 0.6, 163], [80 + e * 0.4, 153]], [1.1, 0.9, 1.4]), old, { sh: 0, hi: 0 });
    paint(fg, blob([[68, 158], [70, 149], [80, 143], [89, 142], [91, 148], [84, 155], [74, 160]]), old, { sh: 3, hi: 2 });
    for (let k = 0; k < 5; k++)
        fg.line(71 + k * 2, 156 - k, 81 + k * 2, 148 - k, verdigris[k % 2 ? 2 : 3], 0.8);
    paint(fg, limb([[88, 146], [94, 139], [88, 130], [90, 121]], [3, 2, 1.7, 2]), old, { sh: 1, hi: 1 });
    paint(fg, ell(91, 119, 3, 3), old, { sh: 1, hi: 1 });
    paint(fg, poly([[93, 118], [104, 121], [93, 121]]), verdigris, { sh: 0, hi: 0 });
    fg.line(89, 117, 82, 119, verdigris[2]);
    fg.set(92, 119, INK);
    plinth(519, 212, 10, 172);
    const marble = ramp('#d4d0dc');
    moved(c, 11, () => {
        paint(fg, box(503, 163, 11, 7), marble, { sh: 2, hi: 1 });
        paint(fg, blob([[494, 164], [495, 153], [503, 149], [513, 149], [521, 153], [522, 164], [508, 168]]), marble, { sh: 3, hi: 2 });
        for (let k = 0; k < 4; k++)
            fg.line(498 + k * 5, 152 + (k & 1), 502 + k * 4, 164, marble[1], 0.8);
        paint(fg, limb([[508, 152], [508, 142]], [4, 3.6]), marble, { sh: 2, hi: 1 });
        paint(fg, blob([[501, 138], [501, 129], [508, 125], [515, 129], [515, 137], [511, 145], [505, 145]]), marble, { sh: 2, hi: 1 });
        paint(fg, blob([[499, 135], [499, 126], [508, 120], [517, 126], [517, 136], [513, 128], [504, 128]]), ramp('#b8b4c6'), { sh: 2, hi: 1 });
        for (const e of [-3, 3])
            fg.rect(507 + e, 135, 2, 1, marble[1]);
        fg.rect(508, 136, 1, 3, marble[1]);
        fg.rect(506, 141, 4, 1, marble[1]);
    });
    // The way out, for whoever's shut in.
    paint(fg, box(556, 56, 30, 11), ramp('#1f5a44'), { sh: 1, hi: 1 });
    c.emit.push((p) => p.text(560, 59, 'SORTIE', [196, 255, 214]));
    c.lights.push({ x: 571, y: 64, rx: 46, ry: 30, col: [90, 240, 160], a: late || time === 'dawn' ? 0.7 : 0.3 });
    for (const x of [61, 393]) {
        fg.rect(x, 122, 10, 13, hex('#e8e4ea'));
        for (let j = 0; j < 4; j++)
            fg.rect(x + 2, 125 + j * 2, j === 3 ? 3 : 6, 1, hex('#8a8698'));
    }
    c.live.push((p, m) => {
        // The brush never quite stopped: the middle of the song runs through the paint.
        for (const o of hung) {
            if (o.x + o.w < c.from || o.x > c.to)
                continue;
            const s = m.since(o.id);
            const go = (m.on ? 0.35 + 2.7 * m.mids : 0.6) + (s < 5 ? 3 * (1 - s / 5) : 0);
            for (let k = 0; k < o.dabs.length; k += 2) {
                const d = o.dabs[k];
                dab(p, o.x, o.y, o.w, o.h, d, go * sin(m.clock * 0.9 + d.k * 0.7 + d.x * 0.1), shown * (m.on ? 0.94 + 0.2 * m.mids : 1));
            }
        }
        if (alive)
            for (const o of hung) {
                if (o.x + o.w < c.from - 30 || o.x > c.to + 30)
                    continue;
                const v = (night ? 1 : 0.5) * (m.on ? 0.12 + 0.6 * m.mids : 0.2 + 0.06 * sin(m.clock * 0.7 + o.x));
                glowAt(p, o.x + o.w / 2, o.y + o.h / 2, round(o.w * 0.62 + 30), round(o.h * 0.62 + 30), OWN[o.id], v * 0.7);
                glowAt(p, o.x + o.w / 2, 218, round(o.w * 0.6 + 10), 17, OWN[o.id], v * 0.8);
            }
        // The little one: a balloon, painted; it bobs.
        const o = HANGING[0];
        const s = m.since('small');
        if (o.x + o.w > c.from) {
            const y = o.y + 13 - (s < 4 ? 5 * sin((s / 4) * PI) : 0) + 0.6 * sin(m.clock * 0.8);
            const lit = s < 12 ? 1.25 : 1;
            for (let j = -4; j <= 4; j++)
                for (let i = -4; i <= 4; i++)
                    if (i * i + j * j < 19)
                        p.set(o.x + 28 + i, y + j, (i & 1 ? [236, 140, 156] : [250, 230, 150]).map((v) => min(255, v * shown * lit)));
            p.rect(o.x + 26, y + 7, 5, 2, [60 * shown, 110 * shown, 180 * shown]);
            for (const e of [-3, 3])
                p.line(o.x + 28 + e, y + 3, o.x + 28 + e * 0.6, y + 7, [80 * shown, 60 * shown, 70 * shown]);
            // Mills, turning.
            for (const [i, j] of [[10, 18], [15, 16], [20, 18]]) {
                p.rect(o.x + i, o.y + j, 2, 4, [110 * shown, 84 * shown, 70 * shown]);
                const a = m.clock * 0.8 + i;
                for (const e of [0, PI / 2])
                    p.line(o.x + i + cos(a + e) * 3, o.y + j + sin(a + e) * 3, o.x + i - cos(a + e) * 3, o.y + j - sin(a + e) * 3, [250 * shown, 240 * shown, 220 * shown], 0.85);
            }
            if (s < 12)
                glowAt(p, o.x + 21, o.y + 17, 36, 30, [255, 220, 140], 0.4 * (1 - s / 12));
        }
        // Three dancers, who sway, and turn when they're touched.
        const D = HANGING[2];
        const spin = m.since('dancers');
        const foot = D.y + D.h - 8;
        [[0.27, 24, -5], [0.72, 23, -7], [0.5, 31, 0]].forEach(([u, tall, dy], k) => {
            const turning = spin - k * 0.25;
            const turn = turning > 0 && turning < 3 ? smooth(turning / 3) * 4 * PI : 0;
            const up = turn ? 1 : m.on ? 0.3 + 0.7 * (mod(m.near + k, 2) ? m.dip : m.mids * 0.6) : 0.4 + 0.2 * sin(m.clock * 0.8 + k * 2);
            dancer(p, D.x + D.w * u + (m.on ? sin(m.roll * PI + k) * 1.4 : 0), foot + dy, tall, turn, up, [pal.accent, hex('#e87a9a'), hex('#6a9ad0')][k], shown);
        });
        for (let k = 0; k < 9; k++) {
            p.rect(D.x + 5 + k * 9.6, D.y + D.h - 3, 4, 2, [255 * shown, 236 * shown, 170 * shown]);
            glowAt(p, D.x + 7 + k * 9.6, D.y + D.h - 6, 9, 9, [255, 210, 120], shown * (0.25 + 0.3 * (m.on ? m.mids : 0.4)));
        }
        // The train, over the hill and away, with its smoke.
        const H = HANGING[3];
        const go = m.since('train');
        const u = go < 5 ? go / 5 : mod(m.clock / 26, 1);
        if (H.x < c.to) {
            const x = H.x - 14 + u * (H.w + 26);
            const y = H.y + H.h * 0.4;
            const put = (i, j, w, h, col) => {
                for (let q = 0; q < w; q++)
                    if (x + i + q >= H.x && x + i + q < H.x + H.w)
                        p.rect(x + i + q, y + j, 1, h, col.map((v) => v * shown));
            };
            for (let k = 0; k < 9; k++)
                if (k * 2.4 < 22)
                    put(-k * 2.4, -6 - k * 0.8 - sin(m.clock * 2 + k), 3 + (k >> 2), 3 + (k >> 2), [246, 240, 236]);
            for (let k = 0; k < 3; k++)
                put(-12 + k * 6, -2, 5, 4, k === 2 ? [60, 60, 84] : [150, 80, 60]);
            put(5, -5, 1, 3, [50, 50, 70]);
        }
    });
    c.live.push((p, m) => {
        // Ripples from the pond get out of the frame, and along the wall.
        const o = HANGING[1];
        const s = m.since('pond');
        if (s < 5)
            for (let k = 0; k < 4; k++) {
                const r = s * 34 - k * 15;
                if (r < 6)
                    continue;
                const a = 0.6 * (1 - s / 5) * (1 - k * 0.2);
                for (let q = 0; q < 180; q++) {
                    const g = (q / 180) * 2 * PI;
                    const [x, y] = [o.x + o.w / 2 + cos(g) * r * 1.5, o.y + o.h / 2 + sin(g) * r * 0.72];
                    if (y > FOOT || (x > CX - ARCH && x < CX + ARCH))
                        continue;
                    p.rect(x, y, 2, 1, k % 2 ? [190, 226, 255] : [255, 214, 236], a);
                }
            }
        // Gold leaf: the highs catch on it.
        for (const [n, f] of hung.entries())
            for (let k = 0; k < 26; k++) {
                const round_ = 2 * (f.w + f.h + 20);
                const at = speck(k, n, 295) * round_;
                const [x, y] = at < f.w + 10 ? [f.x - 5 + at, f.y - 4] : at < f.w + f.h + 20 ? [f.x + f.w + 3, f.y - 5 + at - f.w - 10] : at < 2 * f.w + f.h + 30 ? [f.x - 5 + at - f.w - f.h - 20, f.y + f.h + 3] : [f.x - 4, f.y - 5 + at - 2 * f.w - f.h - 30];
                if (x < c.from || x > c.to)
                    continue;
                const v = (m.on ? m.highs * (speck(k, floor(m.clock * 5 + k * 0.3), 296) > 0.5 ? 1 : 0.2) : 0.3 * max(0, sin(m.clock * 1.1 + k * 2.3))) * (lampsOn ? 1 : 0.6);
                if (v < 0.08)
                    continue;
                p.rect(x - 1, y, 3, 1, [255, 250, 214], v);
                p.rect(x, y - 1, 1, 3, [255, 250, 214], v);
                glowAt(p, x, y, 5, 5, [255, 216, 120], v * 0.8);
            }
    });
    // Lamps on two bars overhead, as there are.
    for (const e of [-1, 1]) {
        for (let q = 0; q <= 1; q += 0.01)
            fg.rect(CX + e * (122 + 74 * q), 22 - 64 * q, 3, 3, q % 0.05 < 0.012 ? WALL[4] : WALL[0]);
        for (const q of [0.12, 0.42, 0.72]) {
            const [x, y] = [CX + e * (124 + 74 * q), 24 - 64 * q];
            paint(fg, limb([[x, y], [x - e * 5, y + 7]], [2.4, 3.4]), ramp('#3c3a4c'), { sh: 1, hi: 1 });
            c.emit.push((p) => p.rect(x - e * 6, y + 8, 4, 2, lampsOn ? [255, 240, 200] : [80, 78, 96]));
        }
    }
    // Turned right back, there's nothing to see by but candles.
    c.live.push((p, m) => {
        const k = back(m);
        if (k <= 0)
            return;
        for (const x of [-50, 62, 106, 374, 402, 510]) {
            p.rect(x - 1, 160, 3, 12, [240, 230, 206], k);
            p.rect(x - 4, 172, 9, 2, GILT[3], k);
            const f = noise(m.clock * 5, x, 297);
            paintFlame(p, x, 158, 5 + f * 2, k);
            glowAt(p, x, 154, 46, 44, [255, 184, 90], k * (0.55 + 0.25 * f));
        }
        for (let q = 0; q < 60; q++) {
            const a = mod(m.clock * 0.22 + speck(q, 1, 298), 1);
            const x = 30 + speck(q, 2, 298) * 420 + sin(m.clock + q) * 6;
            p.rect(x, 24 + a * 250, 2, 1, tones('#ee9aa8', '#f6e29a', '#fff6dc', '#7cc0a0')[q % 4], k * 0.9 * min(1, (1 - a) * 4));
        }
    });
    c.live.push((p, m) => {
        // The boat's light goes over the arch, and up the walls.
        const u = boat(m);
        if (u < 0)
            return;
        const x = 60 + u * 360;
        for (let y = max(T, -20); y < 120; y++) {
            const half = 14 + (120 - y) * 0.14;
            for (let i = -half; i <= half; i++) {
                const X = round(x + i + (120 - y) * (0.5 - u) * -0.7);
                if (kindAt(dial, X, y))
                    continue;
                const v = (1 - abs(i) / half) * (0.6 + 0.4 * sin(y * 0.24 + X * 0.1 + m.clock * 3)) * sin(u * PI);
                if (v > bayer(X, y) * 0.8)
                    screen(p, X, y, [255, 236, 190], 0.34 * v);
            }
        }
    });
    // --- who's here ---------------------------------------------------------------------------------
    const light = { ambient: c.figure.ambient.map((v) => v * (night ? 0.8 : 0.84)), rim: c.figure.rim.col, a: 0.46, side: 1 };
    const left = { ...light, side: 1 };
    const right = { ...light, side: -1 };
    // A bench of oiled oak; on it, by day, somebody who's come to draw. When we're shut, it's the cat's.
    const BX = 0;
    const oak = ramp('#9a6e48');
    shadow(fg, BX, 259, 46, 0.36);
    for (const x of [-38, -30, 28, 36])
        paint(fg, box(BX + x, 247, 4, 13), oak, { sh: 1, hi: 0 });
    paint(fg, box(BX - 44, 241, 89, 7), oak, { sh: 2, hi: 1 });
    for (let k = 0; k < 9; k++)
        fg.rect(BX - 40 + k * 9, 243 + (k % 3), 6, 1, oak[1], 0.6);
    if (time === 'day' || time === 'dusk') {
        c.touch.push({ id: 'bench', kind: 'poke', x: BX - 14, y: 208, w: 40, h: 50 });
        c.live.push((p, m) => {
            const s = m.since('bench');
            const show = s < 4.5 ? smooth(min(1, s / 0.4)) * smooth(min(1, (4.5 - s) / 0.4)) : 0;
            extra(p, BX + 4, 258, { top: '#d8a040', bottom: '#3c4668', skin: '#d9a07a', hair: '#4a2f22', hairStyle: 'bun', arms: show > 0.5 ? 'up' : 'glass', shade: left }, m.t, 0.5 * m.energy, m.pace);
            const [w, h] = [13 + 11 * show, 10 + 15 * show];
            const [x, y] = [round(BX + 6 - w / 2 + 2 * show), round(243 - 37 * show - 3 * (1 - show))];
            p.rect(x - 1, y - 1, w + 2, h + 2, t(hex('#6a4a34')));
            p.rect(x, y, w, h, t([250, 246, 236]));
            if (show > 0.8) {
                // It's whoever's playing.
                const [cx, cy] = [x + w / 2, y + 9];
                paint(p, ell(round(cx), round(cy), 5), ramp(t([224, 180, 150])), { sh: 1, hi: 0 });
                for (let i = -5; i <= 5; i++)
                    p.rect(cx + i, cy - 5 + abs(i) * 0.3, 1, 3, t(hex('#3a2a34')));
                for (const e of [-2, 2])
                    p.rect(cx + e, cy, 1, 2, INK);
                paint(p, poly([[cx - 6, y + h - 1], [cx - 4, cy + 6], [cx + 4, cy + 6], [cx + 6, y + h - 1]]), ramp(t(pal.primary)), { sh: 1, hi: 1 });
                p.line(cx - 6, y + h - 3, cx + 7, cy + 6, t(pal.accent));
            }
            else {
                p.line(x + 3, y + 3, x + 9, y + 5, t([120, 110, 130]));
                p.line(x + 4, y + 7, x + 8, y + 4, t([120, 110, 130]));
                const q = m.on ? sin(m.roll * PI * 2) * 2 : sin(m.clock * 4) * 1.5;
                p.line(x + 7 + q, y + 5, x + 11 + q, y - 1, t(pal.accent));
            }
        });
    }
    else
        cat(c, 'bench', BX + 8, 241, hex('#8a8496'));
    // The guard, on a chair by the wall. It's a long night.
    const GX = 554;
    c.touch.push({ id: 'guard', kind: 'poke', x: GX - 20, y: 200, w: 42, h: 58 });
    const beech = ramp('#b88a58');
    shadow(fg, GX, 257, 17, 0.36);
    for (const x of [-11, 9])
        paint(fg, box(GX + x, 214, 3, 43), beech, { sh: 1, hi: 0 });
    paint(fg, box(GX - 11, 215, 23, 5), beech, { sh: 1, hi: 1 });
    paint(fg, box(GX - 13, 242, 27, 5), ramp('#7a3a44'), { sh: 1, hi: 1 });
    c.live.push((p, m) => {
        const s = m.since('guard');
        const asleep = (night || time === 'dawn') && s > 5;
        const jump = s < 0.5 ? round(8 * sin((s / 0.5) * PI)) : 0;
        const nod = asleep ? 2 + round(sin(m.clock * 0.9)) : 0;
        extra(p, GX, 257 - jump + nod, { top: '#2c3a60', bottom: '#242838', skin: '#8d5636', hair: '#2b2333', hairStyle: 'cap', arms: s < 3 ? 'one' : 'fold', shade: right }, asleep ? 0 : m.t, asleep ? 0 : 0.45 * m.energy, m.pace);
        if (asleep) {
            const skin = ramp(hex('#8d5636'))[2].map((v, i) => (v * right.ambient[i]) / 255);
            for (const e of [-4, 4]) {
                p.rect(GX + e, 225 + nod, 2, 4, skin);
                p.rect(GX + e - 1, 228 + nod, 3, 1, INK);
            }
            snooze(p, GX + 12, 214, m.clock);
            snooze(p, GX + 16, 206, m.clock + 1.1);
        }
        // His torch, left on.
        if (night) {
            p.rect(GX - 25, 254, 8, 3, [70, 72, 90]);
            p.rect(GX - 27, 253, 2, 5, [255, 246, 200]);
            const v = 0.5 + 0.3 * (m.on ? m.pulse : 0.3);
            for (let q = 0; q < 58; q++)
                for (let j = -q * 0.13 - 1; j <= q * 0.13 + 1; j++)
                    if (bayer(GX - 28 - q, round(256 + j)) < v * (1 - q / 60) * 1.2)
                        screen(p, GX - 28 - q, 256 + j, [255, 240, 180], 0.55 * (1 - q / 60));
        }
    });
    if (time === 'day') {
        // A class, cross-legged, drawing what they see; and people with telephones.
        c.live.push((p, m) => {
            const kid = (x, y, top, hair, skin, k) => {
                const b = m.on ? round(1.2 * m.dip * m.energy * (mod(m.near + k, 2) ? 1 : 0.4)) : 0;
                shadow(p, x, y, 11, 0.3);
                const S = (v) => ramp(t(hex(v)));
                paint(p, blob([[x - 10, y], [x - 9, y - 5], [x, y - 7], [x + 9, y - 5], [x + 10, y]]), S('#4a5478'), { sh: 1, hi: 1 });
                paint(p, blob([[x - 6, y - 3], [x - 5, y - 12 + b], [x + 5, y - 12 + b], [x + 6, y - 3]]), S(top), { sh: 2, hi: 1 });
                paint(p, ell(x, y - 18 + b, 7), S(skin), { sh: 1, hi: 0 });
                paint(p, blob([[x - 8, y - 17 + b], [x - 7, y - 24 + b], [x, y - 27 + b], [x + 7, y - 24 + b], [x + 8, y - 17 + b], [x + 4, y - 21 + b], [x - 4, y - 21 + b]]), S(hair), { sh: 1, hi: 1 });
                for (const e of [-3, 3])
                    p.rect(x + e, y - 17 + b, 1, 2, INK);
                p.rect(x - 6, y - 5, 12, 6, t([250, 248, 240]));
                p.rect(x - 4, y - 3, 5, 1, t([pal.accent, pal.primary, hex('#4a8ad0')][k]));
                p.line(x + 3, y - 3, x + 7, y - 8, t(hex('#e8b040')));
            };
            kid(62, 266, '#d84a4a', '#2b2333', '#8d5636', 0);
            kid(88, 260, '#4a9a7a', '#c8662c', '#f0c8a8', 1);
            kid(108, 270, '#e8c04a', '#5a3a26', '#d9a07a', 2);
            extra(p, 120, 232, { top: '#4a6a9a', bottom: '#34384c', skin: '#f0c8a8', hair: '#e0bd6a', hairStyle: 'long', arms: 'one', shade: left }, m.t, 0.8 * m.energy, m.pace);
            p.rect(132, 194, 5, 8, INK);
            p.rect(133, 195, 3, 6, [150, 210, 250]);
            extra(p, 366, 234, { top: '#8a4a5a', bottom: '#2c3040', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'short', arms: 'fold', shade: right }, m.t + 1, 0.8 * m.energy, m.pace);
            extra(p, 398, 240, { top: '#e8e0d4', bottom: '#4a5a7a', skin: '#eec1a0', hair: '#a3a3ab', hairStyle: 'bun', arms: 'glass', shade: right }, m.t, 0.7 * m.energy, m.pace);
            extra(p, 462, 246, { top: '#3f8a86', bottom: '#3a3448', skin: '#d9a07a', hair: '#3a2a24', hairStyle: 'cap', arms: m.energy > 0.6 ? 'up' : 'down', shade: right }, m.t + 1, 0.8 * m.energy, m.pace);
        });
    }
    if (time === 'dawn') {
        // Before opening: the floor gets its polish.
        c.live.push((p, m) => {
            const a = m.clock * 0.26;
            const x = round(444 + 44 * sin(a));
            for (let i = -40; i <= 40; i++)
                if (bayer(x + i, 268) < 0.5)
                    p.rect(444 + i * 1.3, 270 + (i & 1), 2, 1, [255, 220, 190], 0.16);
            shadow(p, x - 22, 268, 14, 0.32);
            extra(p, x, 264, { top: '#3a8a78', bottom: '#2c4a5a', skin: '#b97a52', hair: '#2b2333', hairStyle: 'short', arms: 'glass', shade: right }, m.t, 0.6 * m.energy, m.pace);
            p.line(x - 6, 243, x - 19, 262, t([210, 212, 224]));
            paint(p, blob([[x - 33, 268], [x - 31, 260], [x - 22, 258], [x - 13, 260], [x - 11, 268]]), ramp(t(hex('#e07a3a'))), { sh: 2, hi: 1 });
            p.rect(x - 34, 267, 25, 3, t([80, 80, 96]));
            p.rect(x - 25, 261, 4, 2, m.on && m.pulse > 0.3 ? [255, 250, 200] : [255, 190, 90]);
        });
    }
    if (late) {
        // For the late opening there's a piano; after it, nobody's put it away.
        const [X, Y] = [444, 262];
        c.touch.push({ id: 'piano', kind: 'poke', x: X - 44, y: Y - 60, w: 84, h: 58 });
        const black = ramp('#4a4458');
        shadow(fg, X, Y + 1, 46, 0.4);
        for (const x of [-34, 4, 32])
            paint(fg, poly([[X + x - 2, Y - 18], [X + x + 3, Y - 18], [X + x + 2, Y], [X + x, Y]]), black, { sh: 1, hi: 1 });
        if (time === 'dusk')
            paint(fg, poly([[X - 36, Y - 32], [X - 30, Y - 58], [X + 14, Y - 62], [X + 34, Y - 50], [X + 38, Y - 32]]), ramp('#3a3448'), { sh: 3, hi: 1 });
        paint(fg, blob([[X - 42, Y - 18], [X - 42, Y - 31], [X, Y - 33], [X + 40, Y - 32], [X + 42, Y - 18], [X, Y - 16]]), black, { sh: 4, hi: 2 });
        fg.rect(X - 40, Y - 30, 78, 1, black[4]);
        paint(fg, box(X + 26, Y - 26, 20, 6), black, { sh: 1, hi: 1 });
        fg.rect(X + 27, Y - 26, 18, 3, hex('#f4f0ea'));
        paint(fg, box(X + 50, Y - 14, 20, 4), ramp('#6a3a3a'), { sh: 1, hi: 1 });
        for (const e of [52, 66])
            fg.rect(X + e, Y - 10, 2, 11, black[1]);
        c.live.push((p, m) => {
            const s = m.since('piano');
            const play = s < 5 || (time === 'dusk' && m.on);
            if (time === 'dusk')
                extra(p, X + 58, Y + 2, { top: '#22202e', bottom: '#22202e', skin: '#f0c8a8', hair: '#c8662c', hairStyle: 'long', arms: 'fold', shade: right }, m.t, s < 5 ? 0.9 : 0.7 * m.energy, m.pace);
            if (time === 'dusk') {
                // Candles would be nicer; the insurers said no.
                p.rect(X - 26, Y - 38, 1, 6, t([200, 180, 140]));
                p.rect(X - 29, Y - 41, 7, 3, [255, 236, 180]);
                glowAt(p, X - 25, Y - 36, 34, 22, [255, 206, 130], 0.4);
            }
            for (let k = 0; k < 9; k++) {
                const on = play && mod(floor(m.on ? m.roll * 4 : s * 8) * 5, 9) === k;
                if (on)
                    p.rect(X + 27 + k * 2, Y - 26, 2, 3, pal.accent);
                if (!play)
                    continue;
                const a = mod((m.on ? m.roll * 0.25 : s * 0.4) + k / 9, 1);
                const v = s < 5 ? 1 : 0.35 + 0.65 * m.mids;
                const [x, y] = [X + 24 - 66 * a + sin(a * 7 + k) * 5, Y - 34 - a * 54];
                const col = mix(k % 2 ? pal.accent : [255, 226, 160], [255, 255, 255], 0.3);
                p.rect(x, y, 3, 2, col, v * (1 - a));
                p.rect(x + 2, y - 5, 1, 6, col, v * (1 - a));
                if (k % 3 === 0)
                    p.rect(x + 3, y - 5, 2, 1, col, v * (1 - a));
            }
            if (time === 'dusk') {
                extra(p, 372, 236, { top: '#7a2a4a', bottom: '#5a1c3a', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: 'glass', shade: right }, m.t, 0.7 * m.energy, m.pace);
                extra(p, 100, 238, { top: '#2f4a5a', bottom: '#1f2a3a', skin: '#eec1a0', hair: '#a3a3ab', hairStyle: 'short', arms: 'glass', shade: left }, m.t + 1, 0.7 * m.energy, m.pace);
                extra(p, 70, 246, { top: '#c8a03c', bottom: '#4a3a5a', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'long', arms: m.energy > 0.6 ? 'up' : 'down', shade: left }, m.t, 0.8 * m.energy, m.pace);
            }
        });
    }
    // The one time the sun gets in: low, from the right, at the start of the day.
    let was = '';
    let sun = [];
    c.live.push((p, m) => {
        const h = mod(hourNow(c) + 1, 4) - 1;
        const a = smooth((h + 0.35) / 0.25) * (1 - smooth((h - 0.25) / 0.45));
        if (a > 0.02) {
            const key = `${round(h * 24)}`;
            if (key !== was) {
                was = key;
                sun = landing(0.95 - 0.5 * h, 1.5 - 0.5 * h, 330).filter((o) => onFloor(o.x, o.y));
            }
            const v = a * (0.62 + 0.12 * (m.on ? m.mids : 0.4));
            for (const o of sun)
                if (o.x >= c.from && o.x <= c.to)
                    screen(p, o.x, o.y, [255, 184, 112], o.a * v);
        }
        // Dust, in what light there is. It dances to the highs.
        const n = 84;
        for (let k = 0; k < n; k++) {
            const x = 96 + mod(speck(k, 1, 299) * 300 + m.clock * (1 + (k % 3)) + sin(m.clock * 0.5 + k) * 8, 290);
            const y = 50 + mod(speck(k, 2, 299) * 210 - m.clock * (2 + (k % 4)) - m.ran.energy * 5, 210);
            if (x < c.from || x > c.to)
                continue;
            const v = (m.on ? 0.16 + 0.84 * m.highs * (mod(k + m.near, 3) ? 0.45 : 1) : 0.4 + 0.3 * sin(m.clock * 1.3 + k * 2)) * (night ? 0.7 : 1);
            screen(p, x, y, late || time === 'dawn' ? [255, 226, 170] : [255, 255, 250], v);
            if (k % 4 === 0)
                glowAt(p, x, y, 4, 4, late || time === 'dawn' ? [255, 206, 140] : [236, 244, 255], v * 0.6);
        }
    });
    const now = new Uint32Array(fg.data.buffer);
    floorAt = Uint8Array.from(swept, (v, i) => (v === now[i] ? 1 : 0));
    // --- close to us: somebody in bronze, and the rope that says that's near enough ---------------------------
    const { close, edge } = c;
    const bronze = tones('#3a3440', '#5a4a48', '#86684c', '#b8925c', '#e8c888');
    const cast2 = (s, seed) => {
        for (let j = 0; j < s.h; j++)
            for (let i = 0; i < s.w; i++)
                if (s.bits[j * s.w + i]) {
                    const [x, y] = [s.x + i, s.y + j];
                    const rim = !s.has(x + 2, y) || !s.has(x + 1, y - 2) ? 0.42 : 0;
                    close.set(x, y, tone(bronze, 0.3 + rim + (rough(x / 9, y / 9, seed, 3) - 0.5) * 0.7, x, y));
                }
    };
    const E = edge.l + 44;
    // From behind: hair in a knot, a bare shoulder, drapery.
    cast2(blob([[E - 34, B + 4], [E - 32, 268], [E - 20, 250], [E - 6, 244], [E + 10, 246], [E + 24, 254], [E + 34, 272], [E + 38, B + 4]]), 401);
    cast2(limb([[E, 252], [E + 1, 234]], [8, 6]), 402);
    cast2(ell(E + 2, 220, 14, 16), 403);
    cast2(ell(E - 10, 212, 7, 7), 404);
    for (let k = 0; k < 7; k++)
        close.line(E - 24 + k * 8, 262 + (k % 3) * 4, E - 32 + k * 11, B, bronze[0]);
    for (let k = 0; k < 5; k++)
        close.line(E - 6 + k * 4, 207 + k, E - 9 + k * 2, 228, bronze[k % 2 ? 0 : 3], 0.6);
    const brass = ramp('#e0b050');
    const posts = [edge.r - 102, edge.r - 24];
    const velvet = ramp('#b83a50');
    for (const x of posts) {
        paint(close, limb(Array.from({ length: 15 }, (_, k) => [x + (78 * k) / 14, 252 + 24 * sin((k / 14) * PI)]), Array(15).fill(3.6)), velvet, { sh: 3, hi: 1 });
        paint(close, box(round(x - 2), 246, 5, B - 246), brass, { sh: 2, hi: 1 });
        paint(close, ell(round(x), 242, 5), brass, { sh: 2, hi: 2 });
        paint(close, box(round(x - 5), 250, 11, 4), brass, { sh: 1, hi: 1 });
    }
}
/** A candle's flame. */
function paintFlame(p, x, y, tall, a) {
    for (let j = 0; j < tall; j++) {
        const half = 1.6 * sin((1 - j / tall) * 2.4);
        for (let i = -half; i <= half; i++)
            p.set(x + i, y - j, j < 2 ? [255, 160, 70] : [255, 236, 170], a);
    }
}
