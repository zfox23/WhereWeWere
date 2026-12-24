/**
 * Band Class art — great indoor places, off the user's photographs: a cave in
 * Kentucky, Grand Central's main hall, the holiday train show in the
 * Botanical Garden's glasshouse, the lobby of the opera, and a shop full of
 * colored vinyl.
 */
import { hex, mix, rng } from '../pixel';
import { bayer, beam, noise, rough, screen, speck, tone, vivid } from './canvas';
import { CITY } from './city';
import { swing } from './dance';
import { bar } from './lights';
import { hang } from './prints';
import { block, boulder, dye, fir, folk, leafy, soil, tinter, tones } from './land';
import { bigText, cat, indoorLight, isDark, lamp, sky, table, window_ } from './scenery';
import { INK, blob, boards, box, distance, ell, extra, floor3d, glowAt, laid, leaning, limb, mod, motes, paint, passing, plant, poly, ramp, shadow, sunbeam, wire } from './stage';
const { abs, cos, floor, hypot, max, min, round, sin, sqrt, PI } = Math;
const lit = (c) => ({ ambient: c.figure.ambient, rim: c.figure.rim.col, a: c.figure.rim.a, side: c.figure.rim.side });
/** Cut a hole in the foreground, to what's outside. */
const clear = (p, x, y) => {
    const [i, j] = [round(x + p.ox), round(y + p.oy)];
    if (i >= 0 && j >= 0 && i < p.w && j < p.h)
        p.data[(j * p.w + i) * 4 + 3] = 0;
};
// --- the cave --------------------------------------------------------------------------------------
export function cave(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    indoorLight(c, { dawn: [122, 104, 104], day: [136, 120, 108], dusk: [114, 92, 90], night: [92, 80, 96] }, { fig: { dawn: [226, 204, 192], day: [232, 216, 196], dusk: [222, 194, 180], night: [206, 188, 196] }, rim: { dawn: [255, 214, 150], day: [255, 220, 160], dusk: [255, 196, 130], night: [255, 206, 140] }, side: 1 });
    c.dark = true;
    c.floor = [[150, 286], [346, 288], [22, 290], [470, 290]];
    c.wall = [];
    c.gear = [304, 284];
    c.beyond = 150;
    const t = tinter(c);
    const ROCK = tones('#1e1814', '#3a2e26', '#5c4c3e', '#84705a', '#ae9a7e', '#d6c6a8', '#f4ead4');
    const OCHRE = tones('#2a160a', '#4e2c10', '#7c4a1a', '#ac6e26', '#d89a3c', '#f6c868');
    const RUST = tones('#200a08', '#451410', '#74241a', '#a63c24', '#d86838', '#f8a45c');
    // --- outside: down some steps from a wood ---
    const [mx, my] = [-104, 138];
    sky(c, mx - 204, T, 408, 130 - T, { sun: [mx + 10, 60], r: 8, clouds: 3, arc: { x0: mx - 40, x1: mx + 40, hz: 126, top: 78 } });
    const outside = isDark(time) ? (time === 'night' ? [90, 104, 160] : [200, 150, 150]) : [255, 255, 250];
    distance(c, 0.05);
    const GREEN = dye(tones('#1c3a1c', '#2e5a26', '#4c8232', '#80b048', '#bcd870'), outside);
    for (let k = 0; k < 20; k++)
        leafy(bg, mx - 196 + k * 20, 168, 62 + speck(k, 1, 3) * 34, GREEN, 1, 1000 + k, { full: 0.5 });
    for (let x = mx - 204; x < mx + 204; x++)
        for (let y = 156; y < 236; y++)
            bg.set(x, y, tone(GREEN, 0.5 + (rough(x / 5, y / 4, 1001, 3) - 0.5) * 1.2, x, y));
    distance(c, 0.3);
    // --- the way on: more of it, lit from below, with people walking off into it ---
    const [px, py] = [292, 162];
    for (let y = 92; y < 236; y++)
        for (let x = px - 172; x < px + 172; x++) {
            const e = hypot((x - px - 12) / 34, (y - py + 4) / 13);
            const up = y < py + 2 + 9 * rough(x / 14, 3, 1015, 3) + abs(x - px - 12) * 0.05;
            const bed = up ? rough(e * 4 + 5, x / 60, 1010, 2) : 0;
            const near = min(1, max(0, 1.7 - abs(e - 1.5) * 0.62));
            if (e < 1)
                bg.set(x, y, tone([INK, ROCK[0], ROCK[1], OCHRE[2]], 0.3 + (1 - e) * 0.6, x, y));
            else
                bg.set(x, y, tone(up ? ROCK : OCHRE.slice(0, 5), up ? 0.1 + near * 0.44 + (bed - 0.5) * 0.9 + (mod(e * 2.6 + rough(x / 30, 1, 1014, 2) * 2, 1) < 0.16 ? -0.2 : 0) + (rough(x / 5, y / 3, 1011, 2) - 0.5) * 0.5 : 0.3 + min(0.2, (y - py) / 200) + (rough(x / 5, y / 2, 1012, 3) - 0.5) * 0.8, x, y));
        }
    // The path, going round a corner.
    for (let y = py + 6; y < 236; y++) {
        const v = (y - py - 6) / 60;
        const mid = px + 4 - 26 * sin(v * 2.6) * (1 - v * 0.4);
        const w = 5 + v * 34;
        for (let i = -w; i <= w; i++)
            bg.set(mid + i, y, tone(tones('#7a6a52', '#a49070', '#ccb890'), 0.5 + (rough((mid + i) / 6, y / 3, 1013, 2) - 0.5) * 0.7, round(mid + i), y));
        if (y % 5 === 0)
            for (const e of [-1, 1])
                bg.rect(mid + e * w, y - 5 - v * 6, 1, 6 + v * 6, hex('#3a3028'));
    }
    c.liveBg.push((p, m) => {
        for (let k = 0; k < 7; k++) {
            const u = mod(k / 7 + m.clock * 0.014 * (k % 2 ? 1 : -1), 1);
            const y = py + 8 + u * 44;
            const v = (y - py - 6) / 60;
            folk(p, px + 4 - 26 * sin(v * 2.6) * (1 - v * 0.4) + (k % 2 ? 1 : -1) * (2 + v * 14), y, 9 + v * 26, k, 1 + (floor(m.clock * 2.4 + k) % 2), (q) => mix(q, [60, 44, 30], 0.45));
        }
        glowAt(p, px - 40, py - 14, 40, 30, [255, 244, 214], 0.35 + 0.3 * bar(m, 2, 7));
        glowAt(p, px + 48, py - 12, 40, 30, [255, 214, 140], 0.35 + 0.3 * bar(m, 4, 7));
    });
    c.rate = 0.42;
    // --- the chamber: a low wide vault, bed on bed of limestone ---
    const ledge = (x) => 214 + 5 * noise(x / 40, 2, 1020) + (rough(x / 9, 1, 1021, 2) - 0.5) * 8 + max(0, abs(x - 240) - 220) * 0.03;
    /** 1 at the lip of the way on, more the nearer to us. */
    const far = (x, y) => hypot((x - px) / 74, (y - py) / 35) + (rough(x / 15, y / 11, 1022, 3) - 0.5) * 0.34;
    const mouth = (x, y) => hypot((x - mx) / 50, (y - my) / (y < my ? 56 : 90)) + (rough(x / 13, y / 12, 1023, 3) - 0.5) * 0.3;
    const [sx, sw] = [540, 62];
    const pit = (x, y) => abs(x - sx) / (sw * (0.8 + 0.24 * noise(y / 40, 3, 1024))) + (rough(x / 12, y / 30, 1025, 2) - 0.5) * 0.24;
    const LAMPS = [[-26, 206, [255, 240, 208]], [66, 204, [255, 236, 200]], [178, 198, [255, 244, 220]], [402, 198, [255, 206, 120]], [462, 206, [255, 170, 70]], [650, 206, [255, 236, 200]], [780, 206, [255, 200, 120]], [-196, 206, [255, 220, 160]]];
    for (let y = T; y < 246; y++)
        for (let x = L; x < R; x++) {
            if (y > ledge(x))
                continue;
            const [f, o, s] = [far(x, y), mouth(x, y), pit(x, y)];
            if (f < 1 || o < 1)
                continue;
            if (s < 1) {
                // The great shaft: water has fluted its walls from top to bottom.
                const a = (x - sx) / sw;
                const flute = noise(x / 4.4 + 0.8 * sin(y / 40), y / 90, 1026) + 0.5 * noise(x / 1.8, y / 50, 1027) - 0.75;
                const ring = abs(mod(y + 7 * a * a * 3, 27) - 13) < 1.2 ? -0.16 : 0;
                fg.set(x, y, tone(a < -0.1 + 0.3 * noise(y / 30, 1, 1028) ? RUST : OCHRE, 0.62 + flute * 0.95 + ring - abs(a) * 0.36 - max(0, y - 150) / 190, x, y));
                continue;
            }
            // The beds run level far off, and arch over us as they come.
            const e = min(f, 6);
            const lie = e * 5.5 + 0.7 * (rough(x / 50, y / 30, 1030, 2) - 0.5) * 3;
            const bed = floor(lie);
            const inBed = lie - bed;
            const light = LAMPS.reduce((q, [lx, ly]) => max(q, 1 - hypot((x - lx) / 108, (y - ly) / 210)), 0);
            const v = 0.27 + light * 0.58 + (speck(bed, 1, 1031) - 0.5) * 0.3 * (0.4 + light) + (inBed < 0.14 ? -0.22 : inBed > 0.86 ? 0.12 : 0) + (rough(x / 13, y / 8, 1032) - 0.5) * 0.5 + (f < 1.12 || o < 1.12 ? 0.18 : 0) - (s < 1.1 ? 0.2 : 0) - max(0, 40 - y) * 0.003;
            const warm = x > 350 ? min(1, (x - 350) / 70) * (x < 640 ? 1 : max(0, 1 - (x - 640) / 60)) : 0;
            fg.set(x, y, tone(warm > bayer(x, y) ? OCHRE : ROCK, v, x, y));
        }
    // Names in candle smoke, two hundred years old.
    fg.text(116, 116, 'J.B. 1839', ROCK[1], 0.8);
    fg.text(434, 104, 'M + E', OCHRE[1], 0.9);
    // Steps down from the wood, a rail either side; and what light there is with them.
    const day = { dawn: [255, 208, 170], day: [244, 252, 236], dusk: [255, 170, 120], night: [120, 140, 230] }[time];
    for (let y = 172; y < 226; y++) {
        const v = (y - 172) / 54;
        const w = 26 + v * 26;
        const f = mod(v ** 0.8 * 9, 1);
        for (let i = -w; i <= w; i++)
            fg.set(mx + i, y, mix(hex(f < 0.4 ? '#cfc8ba' : f < 0.54 ? '#4a4440' : '#8a8478'), hex('#5a6a3c'), rough((mx + i) / 6, y / 4, 1035, 2) > 0.62 ? 0.5 : 0));
    }
    for (const e of [-1, 1]) {
        paint(fg, limb([[mx + e * 25, 154], [mx + e * 53, 206]], [1.3, 1.8]), ramp('#a8a8a8'), { sh: 1, hi: 1 });
        for (const u of [0, 0.5, 1])
            fg.line(mx + e * (25 + 28 * u), 154 + 52 * u, mx + e * (25 + 28 * u), 174 + 48 * u, hex('#7a7a7a'));
    }
    c.lights.push({ x: mx, y: 196, rx: 130, ry: 110, col: day, a: time === 'night' ? 0.5 : 0.9 });
    c.live.push((p, m) => {
        beam(p, [[mx - 34, 100], [mx + 34, 100], [mx + 86, 262], [mx - 40, 262]], day, time === 'night' ? 0.1 : 0.24, 0.8);
        if (time !== 'night')
            motes(p, mx - 50, 110, 130, 130, 18, m.clock, day, 0.8, 2);
    });
    // --- the floor: trodden earth, a concrete path, fallen rock ---
    soil(fg, c, { y0: ledge, cols: OCHRE.slice(0, 5), horizon: 168, seed: 1040, grit: 0.02 });
    const road = (y) => ({ x: 292 - (y - 200) * 0.62, w: 34 + (y - 204) * 1.1 });
    for (let y = 208; y < B; y++) {
        const { x, w } = road(y);
        for (let i = -round(w); i <= w; i++)
            if (y > ledge(x + i) - 2)
                fg.set(x + i, y, tone(tones('#6a5a46', '#8e7c60', '#b4a080', '#d0c09c'), 0.52 + (rough((x + i) / (4 + (y - 200) / 8), y / 4, 1041, 3) - 0.5) * 0.9 - (abs(i) > w - 2 ? 0.35 : 0), round(x + i), y));
    }
    laid(c, 168, ledge);
    const q = rng(c.seed + 29);
    for (let k = 0; k < (R - L) / 7; k++) {
        const x = L + q() * (R - L);
        const y = 222 + q() ** 0.7 * (B - 226);
        const { x: rx, w } = road(y);
        if (abs(x - rx) < w + 6 || (abs(x - mx) < 62 && y < 250))
            continue;
        boulder(fg, x, y, 4 + q() * (y - 206) * 0.22, 3 + q() * (y - 206) * 0.17, x > 330 ? OCHRE : ROCK.slice(0, 6), k % 2 ? 1 : -1, 1050 + k);
    }
    // A rail along the path.
    for (const e of [-1, 1])
        for (let k = 0; k < 4; k++) {
            const [y, y2] = [214 + k * k * 5 + k * 5, 214 + (k + 1) * (k + 1) * 5 + (k + 1) * 5];
            const [a, b] = [road(y), road(y2)];
            const up = 14 + (y - 210) * 0.3;
            const x = a.x + e * (a.w + 3);
            if (e > 0 && k > 2)
                continue;
            paint(fg, box(round(x) - 1, y - up, 3, up), ramp('#6a5a4a'), { sh: 1, hi: 1 });
            if (k < 3)
                paint(fg, limb([[x, y - up + 2], [b.x + e * (b.w + 3), y2 - 14 - (y2 - 210) * 0.3 + 2]], [1.2, 1.5]), ramp('#8a7a64'), { sh: 1, hi: 0, line: false });
        }
    // Iron stairs down the shaft, flight over flight.
    const iron = tones('#3a1410', '#8a3420', '#d8683c');
    const flights = [[[sx - 34, 20], [sx + 30, 62]], [[sx + 30, 62], [sx - 34, 106]], [[sx - 34, 106], [sx + 30, 150]], [[sx + 30, 150], [sx - 36, 198]]];
    for (const [a, b] of flights) {
        for (let k = 0; k <= 60; k++) {
            const [x, y] = [a[0] + ((b[0] - a[0]) * k) / 60, a[1] + ((b[1] - a[1]) * k) / 60];
            fg.rect(x, y, 2, 3, iron[1]);
            fg.rect(x, y - 12, 2, 1, iron[2]);
            if (k % 10 === 0)
                fg.rect(x, y - 12, 1, 12, iron[1]);
            if (k % 4 === 0)
                fg.rect(x - 1, y - 1, 5, 1, iron[2]);
        }
        fg.rect(b[0] - 8, b[1], 17, 3, iron[2]);
    }
    for (const x of [sx - 42, sx + 38])
        for (let y = T; y < 214; y++)
            fg.rect(x, y, 2, 1, iron[1]);
    c.live.push((p, m) => {
        // Down they go, and round, and down.
        for (let k = 0; k < 4; k++) {
            const u = mod(m.clock * 0.018 + k / 4, 1) * 4;
            const [a, b] = flights[floor(u)];
            const v = u - floor(u);
            folk(p, a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v, 17, k + 3, 1 + (floor(m.clock * 2.4 + k) % 2), (w) => mix(w, [200, 90, 50], 0.3));
        }
        glowAt(p, sx, 80, 70, 90, [255, 130, 60], 0.2 + 0.22 * (m.on ? bar(m, 1, 7) : 0.3));
        glowAt(p, sx, 206, 60, 30, [255, 90, 60], 0.3 + 0.2 * m.pulse);
    });
    // Lamps on the floor throw light up the walls: each its own part of the music.
    const on = c.is('uplights');
    c.touch.push({ id: 'uplights', kind: 'flip', x: 120, y: 60, w: 110, h: 140 });
    for (const [x, y] of LAMPS) {
        paint(fg, box(x - 6, y + 8, 13, 7), ramp('#3a3436'), { sh: 1, hi: 1 });
        if (on)
            c.lights.push({ x, y: y - 10, rx: 120, ry: 190, col: [255, 236, 200], a: 0.5 });
    }
    c.live.push((p, m) => {
        if (!on)
            return;
        LAMPS.forEach(([x, y, col], k) => {
            if (x < c.from - 110 || x > c.to + 110)
                return;
            const v = m.on ? bar(m, k, LAMPS.length) : 0.42 + 0.06 * sin(m.clock * 0.8 + k);
            const own = m.on ? mix(col, vivid([pal.accent, pal.primary][k % 2], 0.68), 0.32) : col;
            // (Up the wall and over the roof: the louder, the further.)
            glowAt(p, x, y - 16, 40, 44, own, 0.3 + 0.4 * v);
            glowAt(p, x, y - 50 - 40 * v, 54, 60 + 60 * v, own, 0.12 + 0.42 * v);
            p.rect(x - 4, y + 7, 9, 2, [255, 252, 236]);
        });
    });
    // Crystal in the rock: it glints with the highs, a long way up and all along.
    c.live.push((p, m) => {
        for (let k = 0; k < 90; k++) {
            const x = L + speck(k, 1, 1055) * (R - L);
            if (x < c.from || x > c.to)
                continue;
            const v = (m.on ? m.highs : 0.25) * max(0, sin(m.clock * 1.5 + k * 2.4)) ** 2;
            const y = 14 + speck(k, 2, 1055) * 178;
            if (v < 0.08 || abs(x - mx) < 60 || (abs(x - 300) < 80 && y > 120))
                continue;
            p.set(x, y, [236, 246, 255], min(1, v * 1.6));
            for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]])
                p.set(x + i, y + j, [200, 226, 255], 0.6 * v);
        }
    });
    // Where they boiled earth for gunpowder: log vats, a wooden pipe, a lantern left burning.
    const VX = 34;
    const timber = ramp('#8a6438');
    shadow(fg, VX, 258, 48, 0.4);
    for (let r = 0; r < 5; r++) {
        paint(fg, box(VX - 44, 254 - r * 8 - 7, 84, 8), timber, { sh: 2, hi: 1 });
        for (const x of [VX - 46, VX + 38])
            paint(fg, ell(x + 2, 254 - r * 8 - 3, 4), ramp('#c0945a'), { sh: 1, hi: 1 });
    }
    paint(fg, limb([[VX - 70, 226], [VX + 62, 208]], [4, 4]), timber, { sh: 2, hi: 1 });
    const lampOn = c.is('lantern');
    c.touch.push({ id: 'lantern', kind: 'flip', x: VX - 12, y: 186, w: 24, h: 32 });
    paint(fg, box(VX - 6, 199, 12, 15), ramp('#5a4a3a'), { sh: 1, hi: 1 });
    fg.rect(VX - 4, 202, 8, 9, lampOn ? hex('#ffe6a0') : hex('#5a6066'));
    if (lampOn) {
        c.lights.push({ x: VX, y: 214, rx: 100, ry: 70, col: [255, 186, 96], a: 0.9 });
        c.live.push((p, m) => {
            const f = 0.5 + 0.2 * noise(m.clock * 5, 1, 3) + 0.25 * m.pulse;
            p.rect(VX - 4, 202, 8, 9, [255, 236, 170]);
            glowAt(p, VX, 206, 36, 32, [255, 186, 96], f);
        });
    }
    // The guide, in a broad hat; and a pool with rings in it, one for each drop.
    c.live.push((p, m) => {
        extra(p, 104, 252, { top: '#6a6a48', bottom: '#4a4636', skin: '#c98f68', hair: '#c8a870', hairStyle: 'cap', arms: 'one', shade: lit(c) }, m.t, 0.4 * m.energy, m.pace);
        p.rect(92, 215, 26, 2, t(hex('#c8a870')));
        p.rect(116, 214, 5, 8, [255, 240, 190]);
        glowAt(p, 118, 218, 26, 24, [255, 206, 120], 0.6 + 0.2 * m.pulse);
    });
    const [wx, wy] = [424, 266];
    for (let y = wy - 9; y < wy + 10; y++)
        for (let x = wx - 50; x < wx + 50; x++)
            if (hypot((x - wx) / 44, (y - wy) / 8) + (rough(x / 10, y / 4, 1060, 2) - 0.5) * 0.3 < 1)
                fg.set(x, y, tone(tones('#0c1a20', '#16323a', '#2a5a60', '#5a9a94'), 0.4 + (rough(x / 12, y / 2, 1061, 2) - 0.5) * 0.9 + (y < wy - 5 ? -0.2 : 0), x, y));
    c.touch.push({ id: 'pool', kind: 'poke', x: wx - 46, y: wy - 12, w: 92, h: 24 });
    c.live.push((p, m) => {
        for (let n = 0; n < 3; n++) {
            const a = mod(m.roll * 0.5 + n / 3, 1);
            const x = wx - 20 + n * 18;
            if (a < 0.5)
                p.rect(x, 60 + a * a * 4 * (wy - 60), 1, 4, [200, 236, 240], 0.9);
            const r = mod(a - 0.5, 1);
            for (let e = 0; e < 36; e++)
                p.set(x + cos(e * 0.175) * r * 26, wy + sin(e * 0.175) * r * 5, [190, 236, 236], 0.7 * (1 - r));
        }
        // Blind fish, white as paper: they come up if you trail a hand.
        const s = m.since('pool');
        for (let k = 0; k < 3; k++) {
            const a = m.clock * 0.4 + k * 2.1;
            const [x, y] = [wx + cos(a) * 28, wy + sin(a) * 4];
            const d = sin(a) > 0 ? -1 : 1;
            p.rect(x - 3, y, 6, 2, [240, 230, 236], s < 5 ? 0.95 : 0.45);
            p.rect(x - d * 5, y + sin(m.clock * 8 + k), 2, 2, [240, 230, 236], s < 5 ? 0.9 : 0.4);
        }
    });
    // Bats, out of the shaft and over our heads.
    c.touch.push({ id: 'bats', kind: 'poke', x: sx - 60, y: 10, w: 120, h: 150 });
    c.front.push((p, m) => {
        const s = passing(m, 'bats', 24, 5, 15);
        if (s > 5)
            return;
        for (let k = 0; k < 14; k++) {
            const u = s / 5 - k * 0.018;
            if (u < 0)
                continue;
            const x = sx - u * 760 + sin(k * 3 + u * 14) * 22;
            const y = 120 - sin(u * PI) * 74 + ((k * 23) % 60) - 20 + sin(m.clock * 5 + k) * 5;
            const w = floor(m.clock * 16 + k) % 2;
            for (const e of [-1, 1])
                p.line(x, y, x + e * 6, y + (w ? -4 : 3), INK);
            p.rect(x - 1, y - 1, 3, 3, INK);
        }
    });
    // Stone let down from the roof, close by.
    for (const [e, x, w, len] of [[-1, 40, 15, 120], [-1, 68, 9, 66], [-1, 90, 6, 40], [1, 44, 16, 104], [1, 76, 8, 58]])
        for (let j = 0; j < len; j++) {
            const half = w * (1 - j / len) ** 0.75;
            const at = (e < 0 ? c.edge.l : c.edge.r) - e * x;
            for (let i = -round(half); i <= half; i++)
                c.close.set(at + i, T + j, tone(ROCK, 0.42 - (i / max(1, half)) * 0.26 + (rough((at + i) / 3, j / 9, 1070, 2) - 0.5) * 0.6, round(at + i), j));
        }
    for (const [e, x, w, hh] of [[-1, 34, 56, 40], [1, 40, 60, 46], [1, 96, 22, 16]])
        boulder(c.close, (e < 0 ? c.edge.l : c.edge.r) - e * x, B + 8, w, hh, OCHRE, -e, 1080 + w);
}
// --- Grand Central ------------------------------------------------------------------------------------------
export function grandcentral(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = indoorLight(c, { dawn: [206, 176, 160], day: [244, 226, 196], dusk: [198, 156, 128], night: [160, 130, 112] }, { side: 1, rim: { night: [255, 210, 140] } });
    const dark = isDark(time);
    const t = tinter(c);
    c.floor = [[146, 286], [344, 288], [30, 290], [478, 290]];
    c.wall = [];
    c.gear = [304, 284];
    c.beyond = 150;
    // Outside the great windows: only sky, and the tops of things.
    sky(c, L - 150, T, R - L + 300, 176 - T, { sun: [240, 80], r: 10, clouds: 7, arc: { x0: 60, x1: 420, hz: 168, top: 110 } });
    for (let x = L - 150, k = 0; x < R + 150; k++) {
        const w = 18 + floor(speck(k, 1, 1101) * 22);
        block(bg, 178, x, w, 30 + speck(k, 2, 1101) * 60, ['flat', 'tank', 'step', 'flat'][k % 4], { ...CITY[time], mist: 0.3 }, h.side, 1102 + k);
        x += w + 3;
    }
    c.rate = 0.12;
    const STONE = tones('#6e5434', '#96764a', '#bc9a64', '#dcbe88', '#f4deb0');
    const GOLD = tones('#6a4414', '#a0701c', '#d8a434', '#f8d470', '#fff2b8');
    // --- the ceiling: the heavens in gold on green ---
    const SKY = tones('#16403c', '#1f564e', '#2c6e62', '#3f8a78');
    const CORNICE = 66;
    const vault = (x) => CORNICE - 14 - 34 * max(0, 1 - ((mod(x + 25, 130) - 65) / 44) ** 2) ** 0.5;
    for (let y = T; y < 246; y++)
        for (let x = L; x < R; x++) {
            // Each bay has its window, arched at the top; between them, pillars.
            const u = mod(x + 25, 130) - 65;
            if (y < vault(x)) {
                fg.set(x, y, tone(SKY, 0.62 - (CORNICE - y) / 170 + (rough(x / 40, y / 30, 1110, 2) - 0.5) * 0.5, x, y));
                continue;
            }
            const inner = y > 74 ? abs(u) < 34 : hypot(u, (y - 74) * 1) < 34;
            if (inner && y < 164) {
                const bars = mod(u + 34, 11.4) < 1.5 || mod(y - 74, 15) < 1.5;
                if (bars)
                    fg.set(x, y, tone(tones('#4a3820', '#7a6038'), 0.5, x, y));
                else
                    clear(fg, x, y);
                continue;
            }
            const rim = y > 74 ? abs(u) - 34 : hypot(u, y - 74) - 34;
            const seam = mod(y, 13) < 1 || mod(x + (floor(y / 13) % 2) * 15, 30) < 1;
            let v = 0.58 + (rough(x / 20, y / 16, 1111, 3) - 0.5) * 0.3 - (seam ? 0.16 : 0) + (abs(u) > 52 ? (u > 0 ? -0.1 : 0.12) : 0);
            if (rim < 7 && y < 166)
                v = rim < 2 ? 0.3 : rim > 5.5 ? 0.35 : 0.84 + (mod(floor(y / 5) + floor(x / 5), 2) ? 0.1 : -0.1);
            fg.set(x, y, tone(STONE, v, x, y));
        }
    // Rosettes along the edge of the vault, a bulb in each.
    const bulbs = [];
    for (let x = floor(L / 13) * 13; x < R; x += 13) {
        const y = round(vault(x)) + 3;
        paint(fg, ell(x, y, 3), [GOLD[0], GOLD[1], GOLD[2], GOLD[3], GOLD[4]], { sh: 1, hi: 1 });
        bulbs.push([x, y]);
    }
    // The zodiac.
    const SIGNS = [
        { x: 80, y: -4, name: 'orion', stars: [[0, 0], [16, 2], [6, 14], [10, 15], [14, 16], [2, 29], [20, 28], [0, 0]] },
        { x: 206, y: -2, name: 'crab', stars: [[0, 10], [12, 14], [20, 4], [12, 14], [24, 24], [36, 30]] },
        { x: 330, y: -4, name: 'bull', stars: [[0, 0], [14, 12], [28, 2], [14, 12], [18, 24], [34, 28], [44, 20]] },
        { x: -50, y: -2, name: 'fish', stars: [[0, 4], [12, 0], [18, 10], [8, 14], [0, 4], [30, 22], [44, 18], [50, 26]] },
        { x: 466, y: 0, name: 'ram', stars: [[0, 14], [12, 4], [26, 2], [36, 10], [40, 24]] },
        { x: 596, y: -4, name: 'twins', stars: [[0, 0], [4, 14], [0, 28], [4, 14], [18, 14], [16, 0], [18, 14], [22, 28]] },
        { x: 730, y: -2, name: 'lion', stars: [[0, 18], [10, 6], [24, 10], [38, 8], [46, 24], [24, 26], [0, 18]] },
    ];
    for (const s of SIGNS)
        for (let k = 1; k < s.stars.length; k++)
            fg.line(s.x + s.stars[k - 1][0], s.y + s.stars[k - 1][1], s.x + s.stars[k][0], s.y + s.stars[k][1], GOLD[1], 0.55);
    c.touch.push({ id: 'zodiac', kind: 'poke', x: 60, y: T, w: 360, h: 34 - T });
    c.live.push((p, m) => {
        const swept = m.since('zodiac');
        SIGNS.forEach((s, n) => s.stars.forEach(([x, y], k) => {
            // A sign to a beat, its stars one after another.
            const v = swept < 3 ? max(0, 1 - abs(swept * 260 - s.x - x) / 60) : m.on ? (mod(floor(m.t), SIGNS.length) === n ? 0.35 + 0.65 * m.pulse : 0.16 + 0.3 * m.highs * speck(k, floor(m.clock * 3), n)) : 0.25 + 0.25 * sin(m.clock + k + n);
            p.rect(s.x + x - 1, s.y + y - 1, 2, 2, GOLD[4], 0.5 + 0.5 * v);
            if (v > 0.2)
                glowAt(p, s.x + x, s.y + y, 8, 8, [255, 226, 130], v);
        }));
    });
    // --- under the windows: a gallery, then gilt ticket windows ---
    paint(fg, box(L - 2, 164, R - L + 4, 6), ramp('#d8b880'), { sh: 2, hi: 1 });
    for (let x = floor(L / 6) * 6; x < R; x += 6)
        fg.rect(x, 170, 3, 11, STONE[mod(x / 6, 2) ? 3 : 2]);
    paint(fg, box(L - 2, 181, R - L + 4, 4), ramp('#c8a468'), { sh: 1, hi: 1 });
    for (let x = floor((L + 25) / 130) * 130 - 25; x < R; x += 130) {
        for (const i of [14, 52, 90]) {
            paint(fg, box(x + i, 188, 28, 30), [GOLD[0], GOLD[1], GOLD[2], GOLD[3], GOLD[4]], { sh: 1, hi: 1 });
            fg.rect(x + i + 3, 191, 22, 22, hex('#5a3a1c'));
            c.emit.push((p) => {
                for (let y = 191; y < 213; y++)
                    for (let j = 0; j < 22; j++)
                        if (j % 4 !== 0)
                            p.set(x + i + 3 + j, y, mix([255, 226, 150], [230, 150, 70], (y - 191) / 26), 0.86);
            });
        }
    }
    // The board: what leaves, and when.
    c.touch.push({ id: 'board', kind: 'poke', x: 290, y: 184, w: 96, h: 26 });
    paint(fg, box(288, 182, 100, 30), ramp('#1e2430'), { sh: 1, hi: 1 });
    const GOING = ['VERSE', 'CHORUS', 'BRIDGE', 'ENCORE', 'CODA', 'HOME'];
    c.live.push((p, m) => {
        const flip = m.since('board') < 1.4 ? floor(m.clock * 15) : 0;
        for (let r = 0; r < 4; r++) {
            const k = mod(floor(m.clock / 9) + r + flip, 6);
            p.text(293, 185 + r * 6, `${5 + r}:${['04', '17', '29', '41', '52', '58'][k]}`, [255, 190, 90]);
            p.text(317, 185 + r * 6, GOING[k], [255, 226, 160]);
            p.text(352, 185 + r * 6, `TRK ${11 + k * 3}`, [255, 190, 90]);
        }
        glowAt(p, 338, 196, 62, 26, [255, 190, 90], 0.18 + 0.1 * m.pulse);
    });
    // A flag, let down from the ceiling.
    c.live.push((p, m) => {
        for (let j = 0; j < 58; j++)
            for (let i = 0; i < 34; i++) {
                const w = round(sin(j * 0.09 + m.clock * 0.9) * (m.on ? 0.7 + 2.2 * m.bass : 1.4));
                p.set(500 + i + w, 60 + j, t(i < 15 && j < 26 ? ((i + (j % 6 < 3 ? 0 : 2)) % 5 === 2 && j % 3 === 1 ? [250, 250, 250] : hex('#2a3a72')) : mod(floor(i / 2.7), 2) ? [246, 242, 236] : hex('#b8242c')));
            }
        p.rect(498, 58, 39, 2, GOLD[2]);
    });
    // Great globes of bare bulbs.
    const globes = c.is('globes');
    const HUNG = [[-114, 92], [40, 88], [300, 88], [430, 92], [690, 92], [820, 92]];
    c.touch.push({ id: 'globes', kind: 'flip', x: 22, y: 66, w: 36, h: 48 });
    for (const [x, y] of HUNG) {
        fg.line(x, T, x, y - 20, GOLD[0]);
        fg.line(x + 1, T, x + 1, y - 20, GOLD[2]);
        paint(fg, ell(x, y, 13, 15), [GOLD[0], GOLD[1], GOLD[2], GOLD[3], GOLD[4]], { sh: 4, hi: 2 });
        for (let r = -2; r <= 2; r++)
            fg.rect(x - 12, y + r * 6, 25, 1, GOLD[1]);
        paint(fg, ell(x, y + 17, 3), [GOLD[0], GOLD[1], GOLD[2], GOLD[3], GOLD[4]], { sh: 1, hi: 1 });
        if (globes)
            c.lights.push({ x, y: y + 60, rx: 130, ry: 130, col: [255, 208, 130], a: dark ? 0.55 : 0.2 });
    }
    c.live.push((p, m) => {
        HUNG.forEach(([x, y], n) => {
            if (x < c.from - 40 || x > c.to + 40)
                return;
            const v = m.on ? bar(m, n, HUNG.length) : 0.5;
            for (let r = -2; r <= 2; r++)
                for (let k = 0; k < 7; k++) {
                    const a = ((k + (r & 1) * 0.5) / 7) * PI - PI / 2;
                    const [bx, by] = [x + sin(a) * 14 * sqrt(max(0.1, 1 - (r / 3) ** 2)), y + r * 6];
                    // They fill from the bottom up, as a glass does.
                    const full = globes ? max(0.25, min(1, v * 5.6 - (2 - r) + 0.6)) : 0;
                    p.rect(bx - 1, by - 1, 2, 2, globes ? mix([255, 190, 100], [255, 254, 236], full) : t(hex('#c8b890')));
                }
            if (globes)
                glowAt(p, x, y, 40, 40, [255, 206, 120], (0.35 + 0.4 * v) * (dark ? 1 : 0.7));
        });
        if (globes)
            bulbs.forEach(([x, y], k) => {
                if (x < c.from || x > c.to)
                    return;
                const v = m.on ? (mod(k - floor(m.t * 2), 5) === 0 ? 1 : 0.4) : 0.55;
                p.rect(x - 1, y - 1, 2, 2, mix([255, 196, 110], [255, 252, 230], v));
            });
    });
    // Sun, in at the windows, as everybody has seen it.
    const beams = [40, 170, 300, 430].map((x) => {
        const light = sunbeam(c, () => {
            const lean = leaning(c, 120);
            return { x: x - 32, y: 70, w: 64, foot: [x - 20 + lean, x + 62 + lean], end: 284, fade: 0.5 };
        }, h.sun);
        return light;
    });
    // --- the floor, and everybody crossing it ---
    floor3d(c, fg, 218, 128, (u, v) => {
        const [i, j] = [floor(u / 26), floor(v / 13)];
        const gap = mod(u, 26) < 0.8 || mod(v, 13) < 0.5;
        const base = tone(tones('#a4825a', '#bc9a70', '#d0b088', '#e2c6a0'), 0.5 + (speck(i, j, 1120) - 0.5) * 0.5 + (rough(u / 9, v / 7, 1121, 2) - 0.5) * 0.7, i, j);
        return gap ? mix(base, hex('#6a4c30'), 0.55) : base;
    });
    const KX = 152;
    const [A, Z] = [max(L, -240), min(R, 760)];
    const crowd = (p, m, from, till) => {
        for (let k = from; k < till; k++) {
            const d = k % 2 ? 1 : -1;
            const row = (k * 7) % 5;
            const s = 27 + row * 3.4;
            const x = A - 20 + mod(k * 137 + d * m.clock * (9 + (k % 5) * 2.2), Z - A + 40);
            const y = 219 + row * 4.4;
            shadow(p, x, y, 6, 0.2);
            folk(p, x, y, s, k, 1 + (floor(m.clock * 3.4 + k) % 2), t);
            if (k % 4 === 1) {
                p.rect(x - d * 9 - 2, y - 9, 6, 9, t([pal.accent, hex('#3a5a7a'), hex('#7a3a3a')][k % 3]));
                p.line(x - d * 7, y - 9, x - d * 3, y - 14, INK);
            }
        }
    };
    c.live.push((p, m) => crowd(p, m, 0, 13));
    // The information booth, and the clock that everybody meets under.
    c.touch.push({ id: 'clock', kind: 'poke', x: KX - 16, y: 138, w: 32, h: 36 });
    const brass = [GOLD[0], GOLD[1], GOLD[2], GOLD[3], GOLD[4]];
    const marble = ramp('#d8bc90');
    c.live.push((p, m) => {
        for (let i = -40; i <= 40; i++)
            p.set(KX + i, 246, [20, 12, 26], 0.4 * (1 - abs(i) / 44));
        const s = (v) => t(v);
        for (let i = -36; i <= 36; i++) {
            const a = i / 36;
            const y0 = 243 + 3 * sqrt(max(0, 1 - a * a));
            for (let j = 0; j < 23; j++)
                p.set(KX + i, y0 - j, s(marble[abs(a) > 0.86 ? 1 : a > 0.4 ? 1 : a < -0.4 ? 3 : mod(i, 12) < 1 ? 1 : 2]));
            p.rect(KX + i, y0 - 25, 1, 3, s(marble[3]));
            // Lit glass, with somebody in there who knows.
            const g = mod(i, 9) < 1 ? s(GOLD[1]) : mix([255, 240, 200], [255, 206, 130], abs(a));
            p.rect(KX + i, y0 - 48, 1, 23, g);
            p.rect(KX + i, y0 - 52, 1, 5, s(GOLD[abs(a) > 0.7 ? 1 : 3]));
        }
        extra(p, KX - 8, 243, { top: '#2a3a5a', skin: '#8d5636', hair: '#2b2333', hairStyle: 'cap', arms: 'fold' }, m.t, 0.4 * m.energy, m.pace);
        for (let i = -36; i <= 36; i++) {
            const y0 = 243 + 3 * sqrt(max(0, 1 - (i / 36) ** 2));
            p.rect(KX + i, y0 - 25, 1, 3, s(marble[3]));
            for (let j = 0; j < 22; j++)
                p.set(KX + i, y0 - j, s(marble[abs(i) > 31 ? 1 : i > 14 ? 1 : i < -14 ? 3 : mod(i, 12) < 1 ? 1 : 2]));
        }
        p.text(KX - 21, 193, 'INFORMATION', INK);
        paint(p, poly([[KX - 9, 192], [KX - 4, 180], [KX + 4, 180], [KX + 9, 192]]), ramp(s(brass[2])), { sh: 2, hi: 1 });
        paint(p, ell(KX, 168, 13), ramp(s(brass[2])), { sh: 3, hi: 1 });
        const rung = m.since('clock');
        paint(p, ell(KX, 168, 9), ramp('#fff4d4'), { sh: 0, hi: 0 });
        for (let k = 0; k < 12; k++)
            p.set(KX + sin(k * 0.5236) * 7.4, 168 - cos(k * 0.5236) * 7.4, INK);
        const a = m.roll * (PI / 30) + (rung < 2 ? sin(rung * PI) * 4 : 0);
        for (const [len, turn] of [[6.6, a], [4, a / 12 + 2.4]])
            p.line(KX, 168, KX + sin(turn) * len, 168 - cos(turn) * len, INK);
        paint(p, ell(KX, 153, 3, 4), ramp(s(brass[3])), { sh: 1, hi: 1 });
        glowAt(p, KX, 168, 40, 36, [255, 232, 170], 0.36 + 0.3 * m.pulse);
        // (The booth's own light is the bass's; the clock's is the beat's.)
        glowAt(p, KX, 208, 60, 34, [255, 214, 140], m.on ? 0.14 + 0.42 * m.bass : 0.26);
        if (rung < 2.4)
            for (let r = 0; r < 3; r++)
                for (let e = 0; e < 50; e++) {
                    const u = rung * 26 - r * 9;
                    if (u > 14)
                        p.set(KX + cos(e * 0.126) * u, 168 + sin(e * 0.126) * u, GOLD[4], 0.7 * (1 - rung / 2.4));
                }
    });
    c.live.push((p, m) => {
        crowd(p, m, 13, 18);
        // (The light goes over all of them.)
        for (const light of beams)
            light(p, time === 'day' ? 0.3 : 0.34);
        if (time !== 'night')
            motes(p, L, 80, R - L, 150, 34, m.clock, h.sun, 0.7, 2 + 4 * m.energy);
    });
    // The cellist, in a dinner jacket, by the rail.
    const CX = 404;
    c.touch.push({ id: 'cellist', kind: 'poke', x: CX - 24, y: 204, w: 50, h: 66 });
    const cello = ramp(t(hex('#c8642a')));
    c.live.push((p, m) => {
        const v = m.since('cellist') < 5 ? 1 : 0.25 + 0.75 * m.energy;
        const k = m.on || m.since('cellist') < 5 ? swing(m.t) * v : sin(m.clock * 0.8) * 0.5;
        shadow(p, CX, 268, 20, 0.3);
        p.rect(CX - 11, 250, 22, 3, t(hex('#4a3a34')));
        for (const e of [-10, 9])
            p.rect(CX + e, 253, 2, 14, t(hex('#4a3a34')));
        extra(p, CX, 262, { top: '#1e1c28', bottom: '#1e1c28', skin: '#d9a07a', hair: '#3a2a24', hairStyle: 'short', arms: 'fold', shade: lit(c) }, m.t, 0.4 * v, m.pace);
        p.rect(CX - 1, 239, 3, 3, t([246, 244, 240]));
        p.rect(CX - 3, 239, 7, 2, INK);
        paint(p, blob([[CX + 1, 242], [CX + 9, 240], [CX + 15, 245], [CX + 13, 251], [CX + 18, 259], [CX + 13, 267], [CX + 3, 267], [CX - 1, 259], [CX + 4, 251]]), cello, { sh: 3, hi: 2 });
        paint(p, limb([[CX + 9, 244], [CX + 4, 222]], [1.6, 1.3]), ramp(t(hex('#3a2418'))), { sh: 0, hi: 0 });
        p.line(CX + 9, 262, CX + 4, 224, t([240, 226, 190]));
        for (const e of [-3, 4])
            p.line(CX + 8 + e, 252, CX + 8 + e, 257, cello[0]);
        p.rect(CX + 9, 267, 1, 4, INK);
        // The bow, over and back with the beat.
        p.line(CX - 14 + k * 9, 251, CX + 26 + k * 9, 257, t([250, 240, 216]));
        p.line(CX - 14 + k * 9, 250, CX + 26 + k * 9, 256, t(hex('#5a3420')));
        paint(p, ell(round(CX - 12 + k * 9), 250, 2), ramp(t(hex('#d9a07a'))), { sh: 0, hi: 0 });
    });
    paint(fg, blob([[CX + 34, 268], [CX + 30, 252], [CX + 36, 240], [CX + 35, 224], [CX + 42, 222], [CX + 44, 240], [CX + 52, 252], [CX + 48, 268]]), ramp('#2a2a34'), { sh: 4, hi: 1 });
    paint(fg, poly([[CX - 48, 266], [CX - 26, 266], [CX - 29, 260], [CX - 45, 260]]), ramp('#5a3a2c'), { sh: 1, hi: 1 });
    for (let k = 0; k < 5; k++)
        fg.rect(CX - 44 + k * 4, 260 + (k % 2), 2, 2, hex('#f0d060'));
    // Marble stairs, up to the gallery, away to the left; and further on, a bench.
    const S = -92;
    for (let k = 0; k < 13; k++) {
        const [y, x0, x1] = [252 - k * 6, S - 84 + k * 3, S + 62 - k * 5];
        fg.rect(x0, y - 6, x1 - x0, 3, STONE[4]);
        fg.rect(x0, y - 3, x1 - x0, 3, STONE[1]);
    }
    for (const [a, b] of [[[S + 66, 244], [S + 4, 166]]]) {
        for (let k = 0; k <= 60; k++) {
            const [x, y] = [a[0] + ((b[0] - a[0]) * k) / 60, a[1] + ((b[1] - a[1]) * k) / 60];
            if (k % 5 === 0)
                paint(fg, limb([[x, y], [x, y + 14]], [1.8, 2]), ramp('#dcbe88'), { sh: 1, hi: 1 });
            fg.rect(x - 1, y - 3, 3, 5, STONE[3]);
            fg.rect(x - 1, y - 4, 3, 1, STONE[4]);
        }
    }
    paint(fg, box(S + 60, 226, 14, 32), ramp('#dcbe88'), { sh: 3, hi: 1 });
    paint(fg, ell(S + 67, 221, 7), ramp('#e8cc98'), { sh: 2, hi: 1 });
    table(fg, 556, 262, 70, 16, hex('#7a4a2c'));
    c.live.push((p, m) => extra(p, 592, 262, { top: '#c8483f', bottom: '#3a3f5c', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'bun', arms: 'glass', shade: lit(c) }, m.t, 0.3 * m.energy, m.pace));
    // Close by: a pillar, and a brass rail.
    for (const e of [-1, 1]) {
        const x = (e < 0 ? c.edge.l : c.edge.r) - e * 38;
        paint(c.close, box(round(x - 20), T, 40, B - T), ramp('#c8a468'), { sh: 12, hi: 3 });
        for (const y of [40, 120, 200])
            c.close.rect(x - 20, y, 40, 2, hex('#7a5a34'));
    }
}
// --- the holiday train show ---------------------------------------------------------------------------------
const BARK = tones('#24140c', '#46281a', '#6e442a', '#98683e', '#c4925a', '#e4bc84');
/** A building made of bark, twigs and seeds, lit from inside: `kind` says which. Its foot is at y. */
function twiggy(p, x, y, w, h, kind, seed, on) {
    const windows = [];
    const wall = (x0, w0, y0, h0) => {
        for (let j = 0; j < h0; j++)
            for (let i = 0; i < w0; i++) {
                const win = i > 1 && i < w0 - 2 && mod(i, 5) > 1 && mod(i, 5) < 4 && mod(j, 7) > 2 && j < h0 - 2;
                p.set(x0 + i, y0 - j, win ? (on ? [255, 206, 110] : BARK[0]) : tone(BARK, 0.52 + (mod(i, 5) < 1 ? 0.14 : 0) + (mod(j, 7) === 0 ? 0.18 : 0) + (rough((x0 + i) / 2, (y0 - j) / 5, seed, 2) - 0.5) * 0.7 - (i > w0 * 0.7 ? 0.14 : 0), x0 + i, y0 - j));
                if (win && mod(i, 5) === 2 && mod(j, 7) === 3)
                    windows.push([x0 + i, y0 - j]);
            }
        p.rect(x0 - 1, y0 - h0, w0 + 2, 2, BARK[4]);
    };
    const spire = (cx, y0, w0, h0) => {
        for (let j = 0; j < h0; j++)
            for (let i = -(w0 / 2) * (1 - j / h0); i <= (w0 / 2) * (1 - j / h0); i++)
                p.set(cx + i, y0 - j, tone(BARK, 0.5 + (mod(j, 4) < 1 ? -0.24 : 0.1) - (i / w0) * 0.4, round(cx + i), y0 - j));
        p.rect(cx, y0 - h0 - 2, 1, 3, BARK[5]);
    };
    const x0 = round(x - w / 2);
    if (kind === 'tower') {
        wall(x0, w, y, h);
        spire(x, y - h, w * 0.7, h * 0.16);
    }
    else if (kind === 'step') {
        wall(x0, w, y, h * 0.55);
        wall(round(x - w * 0.33), round(w * 0.66), y - h * 0.55, h * 0.28);
        wall(round(x - w * 0.18), round(w * 0.36), y - h * 0.83, h * 0.17);
        spire(x, y - h, w * 0.2, h * 0.16);
    }
    else if (kind === 'church') {
        wall(x0, w, y, h * 0.46);
        for (let j = 0; j < h * 0.2; j++)
            p.rect(x - w * 0.24 * (1 - j / (h * 0.2)), y - h * 0.46 - j, w * 0.48 * (1 - j / (h * 0.2)), 1, BARK[3]);
        for (const e of [-1, 1]) {
            wall(round(x + e * w * 0.36 - 4), 8, y, h * 0.62);
            spire(x + e * w * 0.36, y - h * 0.62, 9, h * 0.4);
        }
        paint(p, ell(round(x), round(y - h * 0.42), 4), ramp(on ? '#ffb060' : '#6a4a3a'), { sh: 0, hi: 0 });
        p.rect(x - 3, y - 11, 6, 11, on ? [255, 190, 90] : BARK[0]);
    }
    else {
        wall(x0, w, y, h * 0.6);
        for (let j = 0; j < h * 0.4; j++)
            p.rect(x0 - 2 + j * 0.9, y - h * 0.6 - j, w + 4 - j * 1.8, 1, tone(BARK, 0.36 + (mod(j, 3) < 1 ? -0.2 : 0.1), 1, j));
    }
    return windows;
}
/** A model train, its engine at (x, y) by `at(d)`: `d` px back along the track. */
function train(p, at, cars, body, stripe, light, steamy, m) {
    for (let k = cars; k >= 0; k--) {
        const [x, y] = at(k * 25).map(round);
        const col = ramp(light(k === 0 && steamy ? hex('#2a2a34') : body));
        p.rect(x - 11, y - 1, 22, 1, [10, 8, 16], 0.5);
        for (const e of [-8, -3, 4, 8])
            p.rect(x + e - 1, y - 3, 3, 3, INK);
        if (k === 0 && steamy) {
            paint(p, box(x - 10, y - 14, 9, 11), col, { sh: 1, hi: 1 });
            paint(p, box(x - 2, y - 11, 13, 8), col, { sh: 2, hi: 1 });
            p.rect(x + 6, y - 15, 3, 5, col[1]);
            p.rect(x - 8, y - 12, 4, 4, [255, 220, 140]);
            p.rect(x + 11, y - 9, 2, 2, [255, 246, 210]);
            glowAt(p, x + 14, y - 8, 14, 8, [255, 240, 190], 0.6);
            for (let q = 0; q < 5; q++) {
                const u = mod(m.roll * 0.5 + q / 5, 1);
                const r = 1 + u * 4;
                for (let j = -r; j <= r; j++)
                    for (let i = -r; i <= r; i++)
                        if (i * i + j * j <= r * r && (1 - u) * 0.8 > bayer(round(x + i), round(y + j)))
                            p.set(x + 7 - u * 16 + i, y - 17 - u * 13 + j, [240, 240, 246], 0.8);
            }
            continue;
        }
        paint(p, box(x - 11, y - 13, 22, 10), col, { sh: 2, hi: 1 });
        p.rect(x - 10, y - 7, 20, 2, light(stripe));
        for (let q = 0; q < 4; q++)
            p.rect(x - 9 + q * 5, y - 11, 3, 3, [255, 232, 160]);
        if (k < cars)
            p.rect(x - 14, y - 4, 3, 1, INK);
        if (k === 0)
            p.rect(x + 11, y - 9, 2, 2, [255, 246, 210]);
    }
}
export function trainshow(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = indoorLight(c, { dawn: [198, 178, 190], day: [238, 240, 232], dusk: [166, 132, 140], night: [106, 98, 134] }, { side: 1 });
    const dark = isDark(time);
    const t = tinter(c);
    c.floor = [[146, 288], [340, 288], [20, 292], [486, 292]];
    c.wall = [];
    c.gear = [304, 284];
    c.beyond = 150;
    // Out past the glass it's January.
    sky(c, L - 150, T, R - L + 300, 190 - T, { sun: [330, 40], r: 10, clouds: 9, arc: { x0: 40, x1: 440, hz: 150, top: 118 } });
    const out = { dawn: [226, 200, 214], day: [255, 255, 255], dusk: [196, 150, 176], night: [92, 104, 164] }[time];
    distance(c, 0.05);
    for (let x = L - 150, k = 0; x < R + 150; x += 17, k++)
        fir(bg, x, 176, 44 + speck(k, 1, 1201) * 46, dye(tones('#2a3e44', '#3e5a5c', '#5e7e78', '#8aa89c'), out), h.side, 1202 + k, !dark);
    for (let x = L - 150; x < R + 150; x++)
        for (let y = 170; y < 200; y++)
            bg.set(x, y, tone(dye(tones('#b8c4dc', '#dce4f0', '#ffffff'), out), rough(x / 14, y / 5, 1203, 2), x, y));
    c.liveBg.push((p, m) => {
        for (let k = 0; k < 170; k++) {
            const u = mod(m.clock * (0.05 + (k % 5) * 0.012) + k * 0.618, 1);
            p.rect(L - 150 + mod(k * 53 + sin(m.clock * 0.6 + k) * 9 + u * 40, R - L + 300), T + u * (186 - T), k % 4 ? 1 : 2, k % 4 ? 1 : 2, dye([[255, 255, 255]], out)[0], 0.9);
        }
    });
    c.rate = 0.14;
    // --- the palm house: white ribs, and glass ---
    const RIB = ramp('#e8ece8');
    const EAVES = 150;
    for (let y = T; y < EAVES + 40; y++)
        for (let x = L; x < R; x++) {
            const u = (x - 240) / (1 + max(0, EAVES - y) / 190);
            const arc = mod((EAVES - y) + 0.0016 * (x - 240) ** 2, 27);
            const rib = mod(u + 17, 34) < 2 || arc < 2;
            const beamed = mod(u + 17, 136) < 5 || (y > EAVES - 6 && y < EAVES);
            if (beamed)
                fg.set(x, y, RIB[mod(u + 17, 136) < 1.4 ? 3 : 2]);
            else if (rib)
                fg.set(x, y, RIB[1]);
        }
    for (const [x, y, w, a] of [[60, 60, 40, 0.12], [360, 30, 60, 0.1], [520, 90, 40, 0.1]])
        for (let j = 0; j < 70; j++)
            for (let i = 0; i < w; i++)
                if (mod(i + j, 3) === 0)
                    fg.set(x + i + j * 0.6, y + j - 30, [255, 255, 255], a);
    // Palms and ferns, up to the roof.
    const LEAF = tones('#10281a', '#1e4426', '#326834', '#549044', '#8cbc5c');
    const palm = (p, x, y, s, seed) => {
        paint(p, limb([[x, y], [x + 3 * s, y - 60 * s]], [4 * s, 3 * s]), ramp('#7a5c44'), { sh: 2, hi: 1 });
        for (let k = 0; k < 13; k++) {
            const a = -PI * (0.04 + 0.92 * (k / 12)) + (speck(k, 1, seed) - 0.5) * 0.2;
            const len = (38 + speck(k, 2, seed) * 18) * s;
            for (let d = 0; d < len; d++) {
                const u = d / len;
                const [i, j] = [x + 3 * s + cos(a) * d, y - 60 * s + sin(a) * d * 0.9 + u * u * 30 * s];
                const w = 7 * s * sin(min(1, u * 1.1 + 0.1) * PI) ** 0.7;
                for (const e of [-1, 1])
                    if (d % 2 === 0)
                        p.line(i, j, i + cos(a) * 3, j + e * w * 0.6 + w * 0.7, LEAF[1 + ((k + (e > 0 ? 0 : 1)) % 3)]);
                p.set(i, j, LEAF[4]);
            }
        }
    };
    for (const [x, s] of [[-164, 1.4], [-36, 1.1], [500, 1.3], [636, 1.5], [790, 1.3], [900, 1.4]])
        palm(fg, x, 200, s, x + 1210);
    // --- the garden: rocks and moss, banked up at the back ---
    const bank = (x) => 178 + 8 * noise(x / 46, 2, 1220) + (rough(x / 9, 1, 1221, 2) - 0.5) * 9 - 14 * max(0, 1 - abs(x - 90) / 90);
    const MOSS = tones('#1c3416', '#345a20', '#588430', '#8cb048', '#c0d874');
    for (let x = L; x < R; x++)
        for (let y = round(bank(x)); y < 254; y++) {
            const rock = rough(x / 13, y / 9, 1222, 3) > 0.62;
            fg.set(x, y, rock ? tone(tones('#4a4640', '#6e6a60', '#989284', '#c4bcaa'), rough(x / 4, y / 4, 1223, 2), x, y) : tone(MOSS, 0.5 + (rough(x / 4, y / 3, 1224, 3) - 0.5) * 1.2 - (y - bank(x)) * 0.002, x, y));
        }
    const windows = [];
    const homes = c.is('homes', true);
    c.touch.push({ id: 'homes', kind: 'flip', x: 50, y: 110, w: 90, h: 70 });
    // New York, in bark.
    for (const [x, y, w, hh, kind] of [[34, 184, 21, 58, 'tower'], [60, 180, 26, 86, 'step'], [118, 182, 24, 70, 'tower'], [142, 188, 26, 46, 'house'], [-14, 190, 36, 34, 'house'], [402, 196, 44, 70, 'church'], [446, 196, 42, 40, 'house'], [-120, 194, 40, 44, 'house'], [-160, 190, 26, 74, 'step'], [690, 194, 46, 72, 'church'], [742, 192, 26, 76, 'tower'], [840, 192, 40, 44, 'house']])
        windows.push(...twiggy(fg, x, y, w, hh, kind, 1230 + x, homes));
    // One of them all glass.
    for (let j = 0; j < 112; j++) {
        const w = 11 - j * 0.05;
        for (let i = -round(w); i <= w; i++)
            fg.set(92 + i, 184 - j, abs(i) > w - 1 || mod(j, 14) < 1 ? BARK[4] : mix(homes ? [255, 224, 150] : hex('#a8b8b4'), hex('#8ac0c0'), 0.3 + 0.4 * noise(i / 3, j / 9, 1240)));
    }
    fg.rect(92, 62, 1, 11, BARK[5]);
    windows.push(...Array.from({ length: 16 }, (_, k) => [88 + (k % 3) * 4, 180 - k * 6]));
    // Liberty, on her rock.
    const gilt = ramp('#c89a48');
    paint(fg, box(176, 192, 17, 15), ramp('#8a6a44'), { sh: 2, hi: 1 });
    paint(fg, poly([[179, 192], [181, 170], [188, 170], [190, 192]]), gilt, { sh: 2, hi: 1 });
    paint(fg, ell(185, 166, 3), gilt, { sh: 1, hi: 1 });
    for (let k = 0; k < 5; k++)
        fg.line(185, 163, 180 + k * 2.4, 158 + abs(k - 2), gilt[3]);
    paint(fg, limb([[188, 173], [192, 158]], [1.6, 1.2]), gilt, { sh: 1, hi: 1 });
    // The golden glasshouse, with a dome of its own, and poinsettias in front of it.
    const GX = 326;
    const honey = tones('#8a5a1c', '#c89034', '#f0c45c', '#ffe49c', '#fff6d4');
    const bubble = (x, y, r, hh) => {
        for (let j = 0; j < hh; j++)
            for (let i = -r; i <= r; i++) {
                const roof = j > hh * 0.42;
                const w = roof ? r * sqrt(max(0, 1 - ((j - hh * 0.42) / (hh * 0.58)) ** 2)) : r;
                if (abs(i) > w)
                    continue;
                const a = Math.asin(max(-1, min(1, i / max(1, w))));
                const rib = mod(a * 4.2, 1) < 0.16 || mod(j, 7) < 1;
                fg.set(x + i, y - j, homes ? tone(honey, rib ? 0.22 : 0.66 - (i / r) * 0.2 + (roof ? 0.1 : 0), x + i, y - j) : tone(tones('#5a4a34', '#8a7450', '#b8a478', '#dccca4'), rib ? 0.2 : 0.6, x + i, y - j));
            }
        paint(fg, ell(x, round(y - hh - 1), 2), ramp('#f0c45c'), { sh: 0, hi: 1 });
    };
    for (const e of [-1, 1]) {
        for (let i = 14; i < 36; i++)
            for (let j = 0; j < 15; j++)
                fg.set(GX + e * i, 204 - j, homes ? tone(honey, mod(i, 4) < 1 || j > 12 ? 0.2 : 0.62, i, j) : BARK[mod(i, 4) < 1 ? 1 : 3]);
        bubble(GX + e * 44, 204, 13, 30);
    }
    bubble(GX, 204, 19, 52);
    for (let x = GX - 74; x < GX + 74; x += 11) {
        const y = 214 + (mod(x, 3) * 2);
        for (let k = 0; k < 9; k++) {
            const a = (k / 9) * PI * 2 + x;
            const red = ramp(x % 4 === 0 ? '#f0a0a0' : '#d81e2c');
            paint(fg, limb([[x, y], [x + cos(a) * 6.4, y + sin(a) * 4.4]], [1.7, 0.6]), red, { sh: 0, hi: k % 2, line: false });
        }
        fg.rect(x - 1, y - 1, 2, 2, hex('#f4d850'));
        for (const e of [-6, 5])
            fg.rect(x + e, y + 4, 4, 2, LEAF[3]);
    }
    // --- the bridges, of twigs; and the lines ---
    const deck = 142;
    const [B0, B1] = [186, 470];
    for (const x of [226, 420]) {
        for (let y = 104; y < 200; y++)
            for (let i = -9; i <= 9; i++) {
                const leg = abs(i) > 5;
                const arch = y > 116 && y < 138 && !leg;
                if ((y > deck + 5 && !leg && mod(y, 20) > 3) || arch)
                    continue;
                fg.set(x + i, y, tone(BARK, 0.52 + (mod(y, 5) < 1 ? -0.2 : 0.06) - (i / 9) * 0.2 + (speck(x + i, y, 1250) - 0.5) * 0.4, x + i, y));
            }
        fg.rect(x - 11, 102, 23, 3, BARK[4]);
    }
    const cableAt = (x) => (x < 226 ? 104 + ((226 - x) / 40) * 36 : x > 420 ? 104 + ((x - 420) / 50) * 36 : 104 + 32 * (1 - ((x - 323) / 97) ** 2));
    for (let x = B0; x <= B1; x++) {
        const y = cableAt(x);
        fg.rect(x, y, 1, 2, BARK[3]);
        if (mod(x, 7) === 0)
            for (let j = y + 2; j < deck; j++)
                fg.set(x, j, BARK[2], 0.9);
        for (let j = 0; j < 8; j++)
            fg.set(x, deck + j, tone(BARK, j < 2 ? 0.8 : mod(x + j * 2, 9) < 2 || mod(x - j * 2, 9) < 2 ? 0.6 : 0.1, x, deck + j));
    }
    // An arched iron one, right over the path to the left.
    for (let x = -110; x <= 10; x++) {
        const u = (x + 50) / 60;
        const y = 128 + u * u * 34;
        for (let j = 0; j < 3; j++)
            fg.set(x, y + j, BARK[j === 0 ? 5 : 3]);
        if (mod(x, 8) === 0)
            for (let j = y + 3; j < 162; j++)
                fg.set(x, j, BARK[3]);
        fg.rect(x, 162, 1, 4, BARK[mod(x, 5) < 1 ? 2 : 4]);
    }
    for (const x of [-112, 8])
        paint(fg, box(x - 4, 150, 9, 48), ramp('#7a5a3c'), { sh: 2, hi: 1 });
    /** The low line, winding along the front of it all. */
    const low = (x) => 236 + 4 * sin(x / 52) + 2 * sin(x / 21);
    for (let x = L; x < R; x++) {
        if (mod(x, 6) < 3)
            fg.rect(x, low(x) - 1, 1, 4, BARK[1]);
        for (const j of [0, 2])
            fg.set(x, low(x) + j - 1, hex('#b8bcc4'));
    }
    // --- the path, where people stand ---
    const edge = (x) => 250 + (rough(x / 9, 2, 1260, 2) - 0.5) * 3;
    for (let x = L; x < R; x++)
        for (let y = 246; y < 253; y++)
            fg.set(x, y, tone(BARK, 0.46 + (mod(x, 12) < 1 ? -0.3 : 0) + (rough(x / 2, y / 8, 1261, 2) - 0.5) * 0.8 + (y < 248 ? 0.2 : 0), x, y));
    soil(fg, c, { y0: (x) => edge(x) + 3, cols: tones('#6a625c', '#8c847a', '#aea498', '#ccc2b2'), horizon: 170, seed: 1262, grit: 0.004 });
    // A stream with a pool, down through the rocks.
    c.live.push((p, m) => {
        for (let k = 0; k < 26; k++) {
            const u = mod(k / 26 + m.roll * 0.05 + m.clock * 0.05, 1);
            const x = 214 + sin(u * 7) * 10 - u * 26;
            const y = 196 + u * 32;
            p.rect(x, y, 4 + u * 5, 1, t([206, 232, 240]), 0.8);
        }
    });
    // Lights in every window: they come up with the music, block by block.
    c.live.push((p, m) => {
        if (!homes)
            return;
        windows.forEach(([x, y], k) => {
            if (k % 2 || x < c.from || x > c.to)
                return;
            const v = m.on ? bar(m, floor(mod(x, 91) / 13), 7) * (0.7 + 0.3 * speck(k, 1, 1270)) : 0.4 + 0.12 * sin(m.clock * 1.4 + k);
            p.rect(x, y, 2, 2, mix([255, 196, 96], [255, 252, 226], v));
            if (k % 4 === 0)
                glowAt(p, x, y, 9, 9, [255, 196, 100], v * (dark ? 0.9 : 0.45));
        });
        glowAt(p, GX, 180, 74, 40, [255, 214, 120], (0.2 + 0.3 * m.pulse) * (dark ? 1 : 0.55));
    });
    if (homes)
        c.lights.push({ x: GX, y: 206, rx: 120, ry: 70, col: [255, 206, 120], a: dark ? 0.8 : 0.15 }, { x: 90, y: 180, rx: 110, ry: 80, col: [255, 196, 110], a: dark ? 0.7 : 0.1 });
    // The trains.
    c.touch.push({ id: 'whistle', kind: 'poke', x: 200, y: 224, w: 220, h: 18 }, { id: 'whistle', kind: 'poke', x: B0, y: 126, w: B1 - B0, h: 18 });
    const [A, Z] = [max(L, -240), min(R, 780)];
    c.live.push((p, m) => {
        const go = m.clock * 22 + m.ran.energy * 16;
        // Over the bridge, and back in through a tunnel at either end.
        const u = mod(go * 0.8, 520) - 60;
        for (const [from, till] of [[B0 - 4, B1 + 4]])
            train(p, (d) => {
                const x = B0 - 40 + u - d;
                return x < from + 12 || x > till - 12 ? [-9999, 0] : [x, deck];
            }, 3, hex('#b8342c'), hex('#f0d8a0'), t, false, m);
        const w = mod(go * 0.62 + 160, 330) - 60;
        train(p, (d) => {
            const x = 10 - w + d;
            return x < -108 || x > 8 ? [-9999, 0] : [x, 163];
        }, 2, hex('#2f6a4c'), hex('#e8c060'), t, false, m);
        const span = Z - A + 240;
        const x0 = A - 20 + mod(go * 1.3, span);
        train(p, (d) => [x0 - d, low(x0 - d)], 5, hex('#24508a'), hex('#e8e4d8'), t, true, m);
        const s = m.since('whistle');
        if (s < 1.6)
            p.text(x0 + 14, low(x0) - 26 - s * 8, 'TOOT', [255, 250, 230], 1 - s / 1.6);
        else if (m.on && mod(m.near, 16) === 0)
            p.text(x0 + 14, low(x0) - 26, 'TOOT', [255, 250, 230], m.dip);
    });
    // Visitors: a little one on somebody's shoulders, and one who's been told not to touch.
    c.live.push((p, m) => {
        extra(p, 470, 274, { top: '#3a5a7a', bottom: '#3a3f5c', skin: '#f0c8a8', hair: '#4a2f22', hairStyle: 'short', arms: 'fold', shade: lit(c) }, m.t, 0.4 * m.energy, m.pace);
        extra(p, 470, 238, { top: '#d8483f', bottom: '#4a5a7a', skin: '#f0c8a8', hair: '#c8662c', hairStyle: 'bun', arms: m.energy > 0.4 || m.since('whistle') < 3 ? 'up' : 'one', shade: lit(c) }, m.t, 0.6 * m.energy, m.pace);
        extra(p, 508, 276, { top: '#8a5a9a', bottom: '#3a3440', skin: '#8d5636', hair: '#2b2333', hairStyle: 'long', arms: 'glass', shade: lit(c) }, m.t + 1, 0.4 * m.energy, m.pace);
        extra(p, -62, 276, { top: '#e0b04a', bottom: '#3a4a5a', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'cap', arms: 'one', shade: lit(c) }, m.t, 0.5 * m.energy, m.pace);
    });
    paint(fg, box(62, 256, 51, 13), ramp('#1f5a4a'), { sh: 1, hi: 1 });
    fg.text(67, 260, 'PLEASE LOOK', hex('#f0e8c8'));
    for (const x of [70, 100])
        fg.rect(x, 269, 2, 7, hex('#3a3436'));
    // Fronds, close by.
    for (const e of [-1, 1])
        for (let k = 0; k < 11; k++) {
            const x = (e < 0 ? c.edge.l : c.edge.r) - e * 26;
            const a = 0.1 + 0.1 * k;
            const len = 62 + speck(k, e, 1280) * 34;
            for (let d = 0; d < len; d++) {
                const u = d / len;
                const [i, j] = [x - e * cos(a) * d, B + 6 - sin(a) * d * 1.05 + u * u * 16];
                const w = 7 * sin(min(1, u + 0.12) * PI);
                for (const q of [-1, 1])
                    if (d % 3 === 0)
                        c.close.line(i, j, i - e * 3, j + q * w, LEAF[1 + (k % 3)]);
                c.close.set(i, j, LEAF[3]);
            }
        }
}
// --- the opera -----------------------------------------------------------------------------------------------------
export function opera(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = indoorLight(c, { dawn: [210, 176, 170], day: [248, 232, 214], dusk: [206, 160, 140], night: [172, 136, 126] }, { side: 1, rim: { night: [255, 214, 150] } });
    const dark = isDark(time);
    const t = tinter(c);
    c.floor = [[140, 286], [346, 288], [26, 290], [486, 290]];
    c.wall = [];
    c.gear = [304, 284];
    c.beyond = 150;
    // Out over the plaza: towers, and the fountain.
    sky(c, L - 150, T, R - L + 300, 190 - T, { sun: [240, 60], r: 10, clouds: 6, arc: { x0: 40, x1: 440, hz: 150, top: 104 } });
    distance(c, 0.05);
    for (let x = L - 150, k = 0; x < R + 150; k++) {
        const w = 16 + floor(speck(k, 1, 1301) * 20);
        block(bg, 190, x, w, 46 + speck(k, 2, 1301) * 70, ['flat', 'step', 'tank', 'flat', 'spire'][k % 5], { ...CITY[time], mist: 0.3 }, h.side, 1302 + k);
        x += w + 2;
    }
    for (let y = 168; y < 200; y++)
        for (let x = L - 150; x < R + 150; x++)
            bg.set(x, y, tone(dye(tones('#8a8480', '#aca49c', '#ccc4b8'), dark ? [110, 100, 140] : [250, 240, 230]), rough(x / 14, y / 4, 1303, 2), x, y));
    c.liveBg.push((p, m) => {
        // Its jets are the song.
        for (let k = 0; k < 23; k++) {
            const v = m.on ? bar(m, k < 12 ? k : 22 - k, 12) : 0.3 + 0.1 * sin(m.clock + k);
            const x = 196 + k * 4;
            for (let j = 0; j < 8 + v * 40; j++)
                p.rect(x + sin(j * 0.4 + m.clock * 8 + k) * 0.5, 182 - j, 1, 1, dark ? [255, 236, 190] : [255, 255, 255], 0.85 * (1 - j / (12 + v * 44)));
        }
        glowAt(p, 240, 172, 60, 30, [255, 230, 170], (dark ? 0.6 : 0.2) + 0.2 * m.pulse);
    });
    c.rate = 0.1;
    const PALE = tones('#8a7260', '#b89e84', '#dcc8a8', '#f2e4c8', '#fff8e6');
    const RED = tones('#2c0408', '#520810', '#86101a', '#b41c26', '#dc3a3a', '#f8705c');
    const GOLD = tones('#5a3610', '#98681c', '#d8a03c', '#f8d078', '#fff0b8');
    // --- five great arches of glass ---
    for (let y = T; y < 232; y++)
        for (let x = L; x < R; x++) {
            const u = mod(x + 10, 100) - 50;
            const open = abs(u) < 41 && (y > 40 ? true : hypot(u, y - 40) < 41);
            if (open && y < 198) {
                if (mod(u + 41, 16.4) < 1.6 || mod(y, 34) < 2)
                    fg.set(x, y, GOLD[mod(u + 41, 16.4) < 0.8 ? 2 : 1]);
                else
                    clear(fg, x, y);
            }
            else
                fg.set(x, y, tone(PALE, 0.58 - (abs(u) - 41) * (u > 0 ? 0.034 : -0.03) + (rough(x / 14, y / 20, 1310, 2) - 0.5) * 0.24, x, y));
        }
    // The balcony: one long white curve, with a brass rail, and people leaning on it.
    const BAL = (x) => 96 + 20 * cos((x - 240) / 150);
    const upstairs = (x) => round(BAL(x));
    c.live.push((p, m) => {
        for (let k = 0; k < 14; k++) {
            const x = -190 + k * 66 + (k % 3) * 9;
            if (x < c.from - 30 || x > c.to + 30)
                continue;
            const looks = { top: ['#1e1c28', '#a82a3a', '#2a4a7a', '#e8e0d0', '#5a3a6a', '#1f5a4a'][k % 6], skin: ['#f0c8a8', '#8d5636', '#d9a07a', '#5e3a26'][k % 4], hair: ['#2b2333', '#c8662c', '#e0bd6a', '#a3a3ab'][k % 4], hairStyle: ['short', 'long', 'bun'][k % 3], arms: k % 2 ? 'glass' : 'fold', shade: lit(c) };
            extra(p, x, upstairs(x) + 12, looks, m.t + k, 0.4 * m.energy, m.pace);
        }
        // (In front of them, the balcony.)
        for (let x = max(c.from, L); x < min(c.to, R); x++) {
            const y = upstairs(x);
            p.rect(x, y - 14, 1, 2, t(GOLD[3]));
            if (mod(x, 4) < 2)
                p.rect(x, y - 12, 1, 12, t(GOLD[mod(x, 8) < 4 ? 2 : 1]));
            for (let j = 0; j < 15; j++)
                p.set(x, y + j, t(PALE[j < 2 ? 4 : j < 9 ? 3 : j < 13 ? 2 : 1]));
            p.rect(x, y + 15, 1, 2, t(PALE[0]));
        }
    });
    // --- the stairs: up the middle, then round to either side ---
    const CX = 240;
    const half = (y) => 62 + ((y - 168) / 64) ** 1.5 * 46;
    // Two arms of it, sweeping up behind to the balcony.
    for (const e of [-1, 1])
        for (let k = 0; k < 150; k++) {
            const u = k / 150;
            const a = u * PI * 0.5;
            const [x, y] = [CX + e * (40 + sin(a) * 118), 170 - (1 - cos(a)) * 48 - u * 6];
            const wide = 24 - u * 8;
            for (let j = 0; j < wide; j++)
                fg.set(x + e * j * 0.2, y + j, mod(k, 10) < 2 ? RED[1] : tone(RED, 0.62 - j * 0.012 + (mod(k, 10) < 5 ? 0.16 : 0), round(x), round(y + j)));
            for (let j = 0; j < 12; j++)
                fg.set(x + e * wide * 0.2, y + wide + j, PALE[j < 2 ? 4 : j < 8 ? 3 : 1]);
            fg.rect(x, y - 13, 1, 2, GOLD[3]);
            if (k % 5 === 0)
                fg.rect(x, y - 11, 1, 11, GOLD[1]);
        }
    for (let y = 168; y < 238; y++) {
        const w = half(y);
        const f = mod((y - 168) ** 1.12 / 6.4, 1);
        for (let i = -round(w); i <= w; i++)
            fg.set(CX + i, y, abs(i) > w - 5 ? tone(PALE, i * 1 > 0 ? 0.5 : 0.86, CX + i, y) : tone(RED, (f < 0.42 ? 0.74 : f < 0.56 ? 0.1 : 0.42) + (rough((CX + i) / 7, y / 3, 1311, 2) - 0.5) * 0.3 + (abs(i) > w - 9 ? -0.2 : 0), CX + i, y));
    }
    for (const e of [-1, 1]) {
        // White parapets that curl at the foot, brass along the top.
        for (let y = 150; y < 238; y++) {
            const w = half(max(168, y + 16)) - 2;
            for (let i = 0; i < 9; i++)
                fg.set(CX + e * (w + i), y + 4, tone(PALE, 0.9 - i * 0.08 + (e > 0 ? -0.1 : 0), round(CX + e * (w + i)), y));
            fg.rect(CX + e * w, y - 8, 2, 2, GOLD[3]);
            if (y % 7 === 0)
                fg.rect(CX + e * w, y - 6, 1, 11, GOLD[1]);
        }
        paint(fg, ell(CX + e * 116, 236, 12, 8), ramp('#f0e0c4'), { sh: 3, hi: 1 });
        paint(fg, ell(CX + e * 116, 233, 5, 3), ramp('#c8b090'), { sh: 1, hi: 0 });
    }
    // Red walls under the balcony, a bar one side, a shop of scores the other.
    for (const [a, b] of [[L, 92], [388, R]])
        for (let x = max(L, a); x < min(R, b); x++)
            for (let y = 152; y < 236; y++) {
                const u = mod(x + 10, 100) - 50;
                if (abs(u) > 41)
                    continue;
                fg.set(x, y, y < 156 ? PALE[4] : tone(RED, 0.4 + (rough(x / 5, y / 16, 1312, 2) - 0.5) * 0.4 + (mod(x, 9) < 1 ? -0.14 : 0), x, y));
            }
    const drinks = -58;
    paint(fg, box(drinks - 44, 206, 88, 40), ramp('#6a2c24'), { sh: 4, hi: 1 });
    paint(fg, box(drinks - 48, 201, 96, 6), ramp('#f0e0c4'), { sh: 1, hi: 1 });
    for (let r = 0; r < 2; r++)
        for (let k = 0; k < 11; k++)
            paint(fg, box(drinks - 38 + k * 7, 166 + r * 16, 4, 10), ramp(['#3f7a4c', '#c8a23a', '#a83c34', '#d8e0d8'][(k + r) % 4]), { sh: 1, hi: 1, line: false });
    for (const r of [0, 1])
        fg.rect(drinks - 40, 176 + r * 16, 80, 2, GOLD[2]);
    c.live.push((p, m) => {
        extra(p, drinks, 214, { top: '#f4f0ea', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'short', arms: 'fold', shade: lit(c) }, m.t, 0.4 * m.energy, m.pace);
        paint(p, box(drinks - 48, 201, 96, 6), ramp(t(hex('#f0e0c4'))), { sh: 1, hi: 1 });
        p.rect(drinks - 43, 207, 86, 9, t(hex('#6a2c24')));
        for (let k = 0; k < 6; k++) {
            // A tower of coupes; the bubbles go up on the beat.
            const x = drinks + 18 + (k < 3 ? k * 7 : k < 5 ? 3 + (k - 3) * 7 : 7);
            const y = 201 - (k < 3 ? 0 : k < 5 ? 8 : 16);
            p.rect(x - 2, y - 7, 6, 2, [255, 226, 140]);
            p.rect(x, y - 5, 1, 4, [236, 240, 246]);
            p.rect(x - 1, y - 1, 3, 1, [236, 240, 246]);
            const u = mod(m.roll * 0.5 + k * 0.3, 1);
            p.set(x + (k % 2), y - 8 - u * 7, [255, 250, 220], 1 - u);
        }
    });
    const bill = 536;
    for (let k = 0; k < 3; k++) {
        const x = bill - 40 + k * 30;
        paint(fg, box(x, 168, 25, 44), ramp('#d8a03c'), { sh: 1, hi: 1 });
        fg.rect(x + 3, 171, 19, 38, [hex('#14233f'), pal.primary, hex('#2c0c14')][k]);
        if (k === 0) {
            paint(fg, ell(x + 12, 184, 6), ramp('#f4e8c0'), { sh: 2, hi: 0, line: false });
            fg.rect(x + 7, 196, 11, 8, hex('#0c1424'));
        }
        if (k === 1)
            paint(fg, blob([[x + 12, 178], [x + 18, 188], [x + 12, 200], [x + 6, 188]]), ramp(pal.accent), { sh: 2, hi: 1 });
        if (k === 2)
            for (let j = 0; j < 5; j++)
                fg.line(x + 5, 176 + j * 4, x + 20, 178 + j * 4, hex('#d8a03c'));
        fg.rect(x + 5, 204, 15, 2, hex('#f8f0dc'));
    }
    // --- chandeliers: stars of crystal, sent up like fireworks ---
    const crystals = c.is('crystals');
    const STARS = [[240, 44, 25], [104, 26, 17], [376, 26, 17], [-40, 40, 20], [520, 40, 20], [-190, 26, 18], [668, 28, 18], [810, 40, 20]];
    c.touch.push({ id: 'crystals', kind: 'flip', x: 212, y: 16, w: 56, h: 56 });
    for (const [x, y] of STARS) {
        fg.rect(x, T, 1, y - T, GOLD[1]);
        if (crystals)
            c.lights.push({ x, y: y + 70, rx: 130, ry: 150, col: [255, 226, 170], a: dark ? 0.55 : 0.16 });
    }
    c.live.push((p, m) => STARS.forEach(([x, y, r], n) => {
        if (x < c.from - 40 || x > c.to + 40)
            return;
        for (let k = 0; k < 38; k++) {
            const a = k * 2.39996;
            const z = 0.45 + 0.55 * speck(k, n, 1320);
            const v = crystals ? (m.on ? bar(m, k % 12, 12) : 0.4 + 0.16 * sin(m.clock * 1.6 + k)) : 0;
            const len = r * z * (crystals ? 0.72 + 0.4 * v : 0.8);
            const [i, j] = [x + cos(a) * len, y + sin(a) * len];
            p.line(x, y, i, j, crystals ? mix(GOLD[2], [255, 250, 230], 0.4) : t(GOLD[1]), 0.6);
            const gem = crystals ? mix([255, 226, 170], [255, 255, 255], v) : t([210, 214, 226]);
            p.rect(i - 1, j - 1, 3, 3, gem);
            if (crystals && k % 4 === 0)
                glowAt(p, i, j, 8, 8, k % 8 ? [255, 236, 190] : vivid(pal.accent, 0.74), 0.8 * v);
            if (crystals && v > 0.8)
                for (const [q, w] of [[-3, 0], [3, 0], [0, -3], [0, 3]])
                    p.set(i + q, j + w, [255, 255, 255], v);
        }
        paint(p, ell(x, y, 3), ramp(crystals ? '#fff4d0' : '#c8b078'), { sh: 0, hi: 1 });
        if (crystals)
            glowAt(p, x, y, r * 2.4, r * 2.2, [255, 226, 160], (0.3 + 0.24 * m.pulse) * (dark ? 1 : 0.7));
    }));
    // --- the carpet, and the interval ---
    floor3d(c, fg, 236, 150, (u, v, x, y) => tone(RED, 0.48 + (rough(u / 12, v / 9, 1330, 3) - 0.5) * 0.4 + (hypot(mod(u, 22) - 11, mod(v, 11) - 5.5) < 1.6 ? 0.22 : 0), x, y));
    c.live.push((p, m) => {
        // Up and down the stairs, in their best.
        for (let k = 0; k < 7; k++) {
            const u = mod(m.clock * 0.022 * (k % 2 ? 1 : -1) + k / 7, 1);
            const y = 176 + u * 58;
            const x = CX + ((k * 37) % 90) * (0.5 + u * 0.8) - 36 - u * 30;
            const s = 24 + u * 12;
            folk(p, x, y, s, k + 1, 1 + (floor(m.clock * 2 + k) % 2), t);
            if (k % 3 === 0)
                for (let j = 0; j < s * 0.46; j++)
                    p.rect(x - 2 - j * 0.34, y - s * 0.46 + j, 5 + j * 0.68, 1, t([pal.accent, hex('#e8d0a0'), hex('#2a4a8a')][(k / 3) % 3]));
        }
    });
    // Somebody's down on one knee.
    const PX = 428;
    c.touch.push({ id: 'ring', kind: 'poke', x: PX - 28, y: 220, w: 60, h: 52 });
    c.live.push((p, m) => {
        const s = m.since('ring');
        const yes = s < 6;
        extra(p, PX + 14, 268, { top: '#f4ead8', bottom: '#f4ead8', skin: '#f0c8a8', hair: '#d8a45c', hairStyle: 'long', arms: yes ? 'up' : 'fold', shade: lit(c) }, m.t, yes ? 1 : 0.3 * m.energy, m.pace);
        for (let j = 0; j < 14; j++)
            p.rect(PX + 14 - 4 - j * 0.6, 254 + j, 9 + j * 1.2, 1, t(PALE[j > 11 ? 2 : 4]));
        // (Kneeling: half their height is on the carpet.)
        paint(p, limb([[PX - 14, 266], [PX - 6, 256], [PX - 2, 267]], [3, 3.2, 2.6]), ramp(t(hex('#2a3454'))), { sh: 1, hi: 0 });
        paint(p, limb([[PX - 12, 256], [PX - 20, 266]], [3, 2.6]), ramp(t(hex('#2a3454'))), { sh: 1, hi: 0 });
        paint(p, blob([[PX - 17, 240], [PX - 7, 240], [PX - 7, 258], [PX - 17, 258]]), ramp(t(hex('#2f4a80'))), { sh: 2, hi: 1 });
        paint(p, ell(PX - 12, 231, 8), ramp(t(hex('#d9a07a'))), { sh: 2, hi: 0 });
        paint(p, blob([[PX - 21, 232], [PX - 20, 224], [PX - 12, 220], [PX - 4, 224], [PX - 4, 229], [PX - 14, 227]]), ramp(t(hex('#2b2333'))), { sh: 2, hi: 0 });
        p.rect(PX - 8, 231, 1, 3, INK);
        paint(p, limb([[PX - 8, 244], [PX + 1, 243]], [2.2, 1.8]), ramp(t(hex('#2f4a80'))), { sh: 0, hi: 0 });
        p.rect(PX + 1, 239, 4, 4, t(hex('#5a1420')));
        p.rect(PX + 2, 238, 2, 1, [255, 255, 255]);
        glowAt(p, PX + 3, 238, 12, 12, [255, 255, 240], 0.5 + 0.5 * (yes ? 1 : m.dip));
        if (yes)
            for (let k = 0; k < 26; k++) {
                const u = min(1, s / 3 + speck(k, 1, 1340) * 0.2);
                const a = k * 2.4;
                p.rect(PX + cos(a) * u * 60, 214 + sin(a) * u * 30 + u * u * 46, 3, 2, [pal.accent, GOLD[3], hex('#f8a0b0'), pal.primary][k % 4], 1 - s / 6);
            }
    });
    c.live.push((p, m) => {
        extra(p, 24, 268, { top: '#1e1c28', bottom: '#1e1c28', skin: '#8d5636', hair: '#a3a3ab', hairStyle: 'short', arms: 'glass', shade: lit(c) }, m.t, 0.5 * m.energy, m.pace);
        extra(p, 54, 270, { top: '#a82a5a', bottom: '#a82a5a', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'bun', arms: 'glass', shade: lit(c) }, m.t + 1, 0.5 * m.energy, m.pace);
        for (let j = 0; j < 14; j++)
            p.rect(54 - 4 - j * 0.6, 256 + j, 9 + j * 1.2, 1, t(hex(j > 11 ? '#7a1c40' : '#c0346a')));
    });
    // Curtains, close by, with a gold fringe.
    for (const e of [-1, 1]) {
        const x = (e < 0 ? c.edge.l : c.edge.r);
        for (let y = T; y < B; y++) {
            const w = 62 + 16 * cos((y - T) / 90) - (y > 170 ? 10 * sin((y - 170) / 40) : 0);
            for (let i = 0; i < w; i++)
                c.close.set(x - e * i, y, tone(RED, 0.5 + 0.34 * sin(i * 0.42 + 0.02 * y) - (i / w) * 0.1, round(x - e * i), y));
            c.close.rect(x - e * w - (e < 0 ? 0 : 2), y, 2, 1, GOLD[y % 4 < 2 ? 3 : 1]);
        }
    }
}
// --- the record shop -----------------------------------------------------------------------------------------------
/** A sleeve, `s` px square: a few shapes in two or three colors, never the same twice. */
function sleeve(p, x, y, s, seed, cols) {
    const k = (n) => speck(seed, n, 1401);
    const [a, b, d] = [cols[floor(k(1) * cols.length)], cols[floor(k(2) * cols.length)], cols[floor(k(3) * cols.length)]];
    p.rect(x, y, s, s, mix(a, INK, 0.1));
    const kind = floor(k(4) * 7);
    for (let j = 1; j < s - 1; j++)
        for (let i = 1; i < s - 1; i++) {
            const [u, v] = [(i / s) * 2 - 1, (j / s) * 2 - 1];
            const on = kind === 0 ? hypot(u, v) < 0.6 : kind === 1 ? abs(u + v) < 0.35 : kind === 2 ? v > 0.2 + 0.3 * sin(u * 4 + k(5) * 6) : kind === 3 ? mod(hypot(u, v) * 4, 1) < 0.5 : kind === 4 ? abs(u) < 0.5 - v * 0.4 && v > -0.6 : kind === 5 ? mod(i, 6) < 3 : hypot(u - 0.2, v + 0.2) < 0.4 || v > 0.5;
            if (on)
                p.set(x + i, y + j, kind === 2 && v > 0.6 ? d : b);
        }
    p.rect(x, y, s, 1, mix(a, [255, 255, 255], 0.35));
    p.rect(x, y + s - 1, s, 1, mix(a, INK, 0.5));
    p.rect(x + s - 1, y, 1, s, mix(a, INK, 0.4));
}
/** A record, `r` px across half of it, turned by `a`. */
function disc(p, x, y, r, col, label, a, squash = 1) {
    const g = ramp(col);
    for (let j = -r; j <= r; j++)
        for (let i = -r; i <= r; i++) {
            const d = hypot(i, j);
            if (d > r + 0.3)
                continue;
            if (d < 1) {
                p.set(x + i, y + j * squash, INK);
                continue;
            }
            if (d < r * 0.34) {
                p.set(x + i, y + j * squash, mix(label, INK, mod(Math.atan2(j, i) - a, PI * 2) < 1.2 ? 0.25 : 0));
                continue;
            }
            // Light lies across the grooves in two wedges, which stay put while it turns; a scuff goes round with it.
            const th = Math.atan2(j, i);
            const shine = max(0, cos(2 * (th + 0.7))) ** 6;
            const scuff = abs(mod(th - a, PI * 2) - 1) < 0.07;
            p.set(x + i, y + j * squash, shine > 0.5 ? g[4] : shine > 0.16 ? g[3] : d > r - 1 ? g[0] : scuff ? g[3] : g[floor(d) % 3 === 0 ? 1 : 2]);
        }
}
export function records(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = indoorLight(c, { dawn: [198, 170, 170], day: [240, 224, 206], dusk: [176, 134, 134], night: [128, 100, 126] }, { side: 1 });
    const dark = isDark(time);
    const t = tinter(c);
    c.floor = [[146, 286], [346, 288], [22, 290], [482, 290]];
    c.wall = [];
    c.gear = [304, 284];
    c.beyond = 150;
    // The street, past the window at the left.
    const [WX, WY, WW, WH] = [-126, 62, 106, 116];
    sky(c, WX - 150, T, WW + 300, 160 - T, { sun: [WX + 60, 70], r: 9, clouds: 3, arc: { x0: WX - 10, x1: WX + WW + 10, hz: 150, top: 92 } });
    for (let x = WX - 150, k = 0; x < WX + WW + 150; k++) {
        const w = 28 + floor(speck(k, 1, 1410) * 18);
        block(bg, 182, x, w, 74 + speck(k, 2, 1410) * 40, k % 3 ? 'flat' : 'tank', { ...CITY[time], mist: 0.1, wall: dye(tones('#5c2a22', '#863c2c', '#ae543a', '#cc7450'), time === 'night' ? [120, 110, 160] : [255, 240, 230]) }, h.side, 1411 + k);
        x += w + 1;
    }
    bg.rect(WX - 150, 176, WW + 300, 20, dye([hex('#6a6670')], time === 'night' ? [110, 110, 160] : [255, 255, 255])[0]);
    c.liveBg.push((p, m) => {
        for (let k = 0; k < 5; k++)
            folk(p, WX - 140 + mod(k * 77 + (k % 2 ? 1 : -1) * m.clock * 9, WW + 280), 184, 34, k + 2, 1 + (floor(m.clock * 3 + k) % 2), (v) => (time === 'night' ? mix(v, [40, 40, 90], 0.5) : v));
    });
    c.rate = 0.4;
    const VINYL = [hex('#f08020'), hex('#2a6ad8'), hex('#d8283c'), hex('#8a3ad0'), hex('#28a868'), hex('#f0c020'), hex('#e85a9c'), hex('#20a8c0')];
    const COVERS = [...VINYL, pal.primary, pal.secondary, pal.accent, hex('#f0e6d0'), hex('#1e2030'), hex('#c8a878'), hex('#3a5a4a'), hex('#e8604a')];
    // --- the walls: dark green, tongue and groove, then sleeves from here to the ceiling ---
    const WALL = tones('#12242a', '#1c363c', '#284a50', '#386268');
    for (let y = T; y < 222; y++)
        for (let x = L; x < R; x++)
            fg.set(x, y, tone(WALL, 0.5 + (mod(x, 11) < 1 ? -0.26 : 0) + (rough(x / 9, y / 22, 1420, 2) - 0.5) * 0.4, x, y));
    window_(c, WX, WY, WW, WH, hex('#d8c8a8'), { bars: [2, 1] });
    // Sleeves on rails.
    const shelf = ramp('#a87848');
    const rack = (x0, n, y0, rows) => {
        for (let r = 0; r < rows; r++) {
            for (let k = 0; k < n; k++) {
                sleeve(fg, x0 + k * 27, y0 + r * 32, 24, x0 * 7 + r * 31 + k, COVERS);
            }
            paint(fg, box(x0 - 4, y0 + r * 32 + 24, n * 27 + 5, 4), shelf, { sh: 1, hi: 1 });
        }
    };
    rack(-14, 4, 72, 4);
    rack(372, 6, 72, 4);
    for (let x = 640; x < R; x += 150)
        rack(x, 5, 40, 5);
    for (let x = -300; x > L - 150; x -= 150)
        rack(x, 5, 40, 5);
    // Colored records, hung in the middle where the light's best.
    const hung = [];
    for (let r = 0; r < 3; r++)
        for (let k = 0; k < 7 - (r % 2); k++)
            hung.push({ x: 124 + (r % 2) * 18 + k * 36, y: 40 + r * 35, r: 15, k: k + r * 3 });
    for (const q of hung)
        for (let i = -15; i <= 15; i++)
            fg.rect(q.x + i + 2, q.y + sqrt(max(0, 225 - i * i)) - 2, 1, 4, [6, 14, 18], 0.4);
    c.touch.push({ id: 'spin', kind: 'poke', x: 106, y: 22, w: 268, h: 108 });
    c.live.push((p, m) => hung.forEach((q, n) => {
        // Each has its own part of the music: it turns, and lights up from behind.
        const v = m.on ? bar(m, n % 7, 7) : 0.12;
        const s = m.since('spin');
        const a = m.roll * 0.5 + n + (s < 3 ? 18 * (1 - (1 - s / 3) ** 3) : 0);
        if (v > 0.3)
            glowAt(p, q.x, q.y, 27, 27, vivid(VINYL[q.k % 8], 0.6), (v - 0.2) * (dark ? 0.9 : 0.5));
        disc(p, q.x, q.y, q.r, t(VINYL[q.k % 8]), t(COVERS[(q.k * 5 + 9) % COVERS.length]), a);
        // The light in its grooves shimmers with the highs.
        const g = m.on ? m.highs * (0.6 + 0.4 * sin(m.clock * 2 + n * 1.7)) : 0;
        if (g > 0.08)
            for (const e of [0, PI])
                for (const r of [8, 11, 13])
                    for (let k = -3; k <= 3; k++)
                        screen(p, q.x + cos(-0.8 + e + k * 0.07) * r, q.y + sin(-0.8 + e + k * 0.07) * r, [255, 255, 250], g * (1 - abs(k) / 4));
    }));
    // Neon, over it all.
    const neon = c.is('neon');
    c.touch.push({ id: 'neon', kind: 'flip', x: 176, y: 136, w: 130, h: 30 });
    c.live.push((p, m) => {
        const col = vivid(pal.accent, 0.66);
        const v = neon ? 0.7 + 0.3 * m.pulse : 0.14;
        bigText(p, 190, 142, 'SIDE B', mix(hex('#4a4a56'), mix(col, [255, 255, 255], 0.4), v), 4);
        if (!neon)
            return;
        glowAt(p, 238, 152, 90, 36, col, 0.4 + 0.3 * m.pulse);
    });
    if (neon)
        c.lights.push({ x: 238, y: 170, rx: 170, ry: 90, col: vivid(pal.accent, 0.62), a: dark ? 0.7 : 0.18 });
    hang(fg, 336, 146, 'jelly', hex('#c89a4a'));
    // --- bins of them, down the shop ---
    const wood = ramp('#b8844c');
    boards(c, 220, 140, hex('#8a5c3c'), 15);
    const bin = (x, y, w, seed) => {
        shadow(fg, x + w / 2, y + 1, w / 2 + 6, 0.36);
        paint(fg, box(x, y - 30, w, 30), wood, { sh: 4, hi: 1 });
        for (let k = 1; k < w / 30; k++)
            fg.rect(x + k * 30, y - 29, 1, 28, wood[1]);
        // Tops of sleeves, leaning; the front one of each row shows its face.
        for (let k = 0; k * 30 + 26 < w; k++) {
            for (let j = 0; j < 9; j++)
                fg.rect(x + 3 + k * 30, y - 47 + j * 1.6, 25, 2, COVERS[floor(speck(k, j, seed) * COVERS.length)]);
            sleeve(fg, x + 3 + k * 30, y - 34, 25, seed + k * 3, COVERS);
        }
        paint(fg, box(x - 2, y - 22, w + 4, 22), wood, { sh: 3, hi: 1 });
        for (let k = 0; k * 30 + 26 < w; k++) {
            fg.rect(x + 7 + k * 30, y - 15, 18, 7, hex('#f4ecd8'));
            fg.text(x + 9 + k * 30, y - 14, ['JAZZ', 'SOUL', 'ROCK', 'FOLK', 'DUB', 'DISCO', 'POP', 'ODD'][mod(seed + k * 3, 8)].slice(0, 5), INK);
        }
    };
    bin(-8, 244, 92, 1430);
    bin(376, 244, 122, 1440);
    // Somebody going through them.
    c.live.push((p, m) => {
        extra(p, 122, 252, { top: '#4f86b8', bottom: '#3a3f5c', skin: '#8d5636', hair: '#2b2333', hairStyle: 'short', arms: 'fold', shade: lit(c) }, m.t, 0.6 * m.energy, m.pace);
        // The flick of a sleeve, on every other beat.
        const u = m.on ? mod(m.t, 2) / 2 : mod(m.clock, 2.4) / 2.4;
        const j = u < 0.3 ? u / 0.3 : 1;
        p.rect(54, 196 + j * 12, 25, 3, COVERS[mod(floor(m.on ? m.t / 2 : m.clock / 2.4), COVERS.length)], j < 1 ? 1 : 0);
        extra(p, 520, 254, { top: '#e0b04a', bottom: '#5a3a4a', skin: '#f0c8a8', hair: '#c8662c', hairStyle: 'long', arms: 'glass', shade: lit(c) }, m.t + 1, 0.5 * m.energy, m.pace);
    });
    // The counter to the right: a turntable, an orange record on it, close enough to see it turn.
    const TX = 596;
    paint(fg, box(TX - 52, 214, 110, 42), ramp('#3a5a5e'), { sh: 5, hi: 1 });
    for (let k = 0; k < 5; k++)
        paint(fg, box(TX - 48 + k * 21, 220, 18, 30), ramp('#3a5a5e'), { sh: 1, hi: 1 });
    paint(fg, box(TX - 56, 208, 118, 7), ramp('#c89458'), { sh: 2, hi: 1 });
    const deck = c.is('deck');
    c.touch.push({ id: 'deck', kind: 'flip', x: TX - 36, y: 184, w: 58, h: 24 });
    paint(fg, box(TX - 36, 199, 60, 9), ramp('#ece8e0'), { sh: 2, hi: 1 });
    c.live.push((p, m) => {
        for (let j = -4; j <= 4; j++)
            for (let i = -24; i <= 24; i++)
                if ((i / 24.5) ** 2 + (j / 4.4) ** 2 <= 1)
                    p.set(TX - 8 + i, 197 + j, t(hex('#d8d4cc')));
        disc(p, TX - 8, 195, 22, t(hex('#f08020')), t(hex('#f8f0dc')), deck ? m.roll * 1.6 : 0, 0.17);
        p.rect(TX - 9, 192, 2, 3, t(hex('#c8c8d0')));
        const on = deck ? 1 : 0;
        p.line(TX + 19, 192, TX + 6 + (1 - on) * 11, 195 - (deck ? (m.dip > 0.5 ? 1 : 0) : 2), t(hex('#2a2a32')));
        p.rect(TX + 17, 190, 5, 6, t(hex('#4a4a54')));
        if (deck)
            for (let k = 0; k < 3; k++) {
                const a = mod(m.roll * 0.25 + k / 3, 1);
                p.text(TX - 14 + k * 10 + sin(a * 6 + k) * 4, 184 - a * 34, 'J', vivid(k % 2 ? pal.accent : pal.primary, 0.7), (1 - a) * 0.9);
            }
        extra(p, TX + 44, 222, { top: '#2a2a36', skin: '#d9a07a', hair: '#5a3a8a', hairStyle: 'bun', arms: 'fold', shade: lit(c) }, m.t, 0.6 * m.energy, m.pace);
        paint(p, box(TX + 26, 208, 36, 7), ramp(t(hex('#c89458'))), { sh: 2, hi: 1 });
        p.rect(TX + 28, 215, 30, 9, t(hex('#3a5a5e')));
    });
    cat(c, 'bside', TX - 44, 208, hex('#3a3440'), 1);
    // A listening post by the window: a chair, headphones, somebody a long way off.
    const HX = -96;
    paint(fg, box(HX - 20, 238, 44, 24), ramp(mix(pal.primary, hex('#5a3a4a'), 0.4)), { sh: 4, hi: 1 });
    paint(fg, box(HX - 24, 216, 10, 46), ramp(mix(pal.primary, hex('#5a3a4a'), 0.4)), { sh: 3, hi: 1 });
    c.live.push((p, m) => {
        extra(p, HX + 4, 254, { top: '#f0e6d0', bottom: '#4a5a7a', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'short', arms: 'down', shade: lit(c) }, m.t, 0.5 * m.energy, m.pace);
        const y = 222 + (m.dip > 0.5 ? 1 : 0);
        for (let a = 0; a < 20; a++)
            p.set(HX + 4 + cos(PI + (a / 19) * PI) * 11, y - 3 + sin(PI + (a / 19) * PI) * 11, t(VINYL[2]));
        for (const e of [-11, 10])
            p.rect(HX + 3 + e, y - 4, 4, 8, t(VINYL[2]));
    });
    plant(fg, -150, 262, 44, hex('#d86a4a'), hex('#4d9a5b'), 5);
    lamp(c, 'pendant', 60, 44, 'hang', hex('#e8a03c'), { a: 0.8 });
    lamp(c, 'pendant-2', 430, 44, 'hang', hex('#e8a03c'), { a: 0.8 });
    // A string of bulbs along the ceiling.
    for (let x = floor(L / 150) * 150; x < R; x += 150)
        for (const [k, [a, b]] of wire(fg, [x, 10], [x + 150, 10], 9, 17).entries()) {
            fg.rect(a - 1, b, 2, 3, hex('#f4d890'));
            c.live.push((p, m) => {
                if (a < c.from || a > c.to)
                    return;
                const v = m.on ? (mod(k + floor(m.t), 3) === 0 ? 0.35 + 0.35 * m.pulse + 0.3 * m.highs : 0.2 + 0.5 * m.highs) : 0.4;
                p.rect(a - 1, b, 2, 3, mix([255, 206, 120], [255, 252, 230], v));
                glowAt(p, a, b + 1, 11, 10, VINYL[k % 8], v * (dark ? 0.9 : 0.4));
            });
        }
    // Close by: the end of a bin.
    for (const e of [-1, 1]) {
        const x = (e < 0 ? c.edge.l : c.edge.r) - e * 44;
        for (let k = 0; k < 6; k++)
            paint(c.close, poly([[x - 30 + k * 2, B - 62 + k * 7], [x + 30 + k * 2, B - 62 + k * 7], [x + 30 + k * 2, B], [x - 30 + k * 2, B]]), ramp(COVERS[(k * 5 + (e > 0 ? 3 : 0)) % COVERS.length]), { sh: 3, hi: 1 });
        paint(c.close, box(x - 36, B - 22, 78, 24), wood, { sh: 4, hi: 1 });
    }
}
