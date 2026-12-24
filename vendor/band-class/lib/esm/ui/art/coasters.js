/**
 * Band Class art — a theme park that isn't anywhere: five roller coasters from
 * five parks on one skyline, each from photographs of the real one. From the
 * back: Kingda Ka's green top hat; Twisted Colossus, blue and green racing
 * through white timber; Takabisha, black, its drop curling back under itself;
 * Wildcat's Revenge, crimson on tan timber, and its underflip; and Mystic
 * Timbers in the trees. The trains keep their own time (rails.ts); it's the
 * lights along the tracks that play the music, and the riders who feel it.
 */
import { hex, mix } from '../pixel';
import { ramp, rough, speck, tone, vivid } from './canvas';
import { bar } from './lights';
import { clouds, dye, folk, leafy, tinter, tones } from './land';
import { along, loopOf, runOf, trackThrough, trainAt } from './rails';
import { daylight, isDark, sky } from './scenery';
import { INK, blob, box, distance, ell, extra, flat, glowAt, laid, limb, mod, moved, paint, poly, shadow, within } from './stage';
const { abs, cos, floor, max, min, round, PI } = Math;
const DECK = {
    dawn: ['#8a80aa', '#d09ab0', '#ffd8bc'], day: ['#a8b8cc', '#dfe6ec', '#ffffff'], dusk: ['#7a4478', '#d0607c', '#ffb87a'], night: ['#12153a', '#20244e', '#363a70'],
};
const low = (t) => t === 'dawn' || t === 'dusk';
const CAR = 5;
function built({ pts, zones, turns = [], left, rolls = [], hidden = [], ...rest }) {
    const track = trackThrough(pts);
    const at = (k) => track.marks[k < 0 ? track.marks.length + k : k];
    const ride = { ...rest, track, train: rest.cars * CAR, zones: zones.map((z) => ({ ...z, from: at(z.from), to: at(z.to) })) };
    const flips = turns.map(at);
    const over = rolls.map(([a, b]) => [at(a), at(b)]);
    return {
        ...ride,
        run: runOf(ride),
        hidden: hidden.map(([a, b]) => [at(a), at(b)]),
        up: (s) => {
            const way = (flips.filter((q) => s >= q).length % 2 ? -1 : 1) * (left ? -1 : 1);
            const roll = over.find(([a, b]) => s > a && s < b);
            return roll ? way * cos(((s - roll[0]) / (roll[1] - roll[0])) * PI * 2) : way;
        },
    };
}
/** Kingda Ka, Six Flags Great Adventure: 0 to 128 mph, 456 feet straight up, a quarter turn over the top and straight down again. */
export const kingdaKa = built({
    name: 'KINGDA KA', scale: 1.38, trains: 1, cars: 5, wait: 7,
    pts: [[150, 198], [186, 198], [260, 198], [334, 198], [364, 196], [379, 188], [385, 170], [386, 120], [386, 40], [387, 18], [393, 8], [400, 18], [401, 40], [401, 120], [402, 168], [408, 187], [420, 191], [434, 178], [446, 155], [457, 145], [468, 155], [480, 178], [494, 193], [512, 198], [620, 198]],
    zones: [{ kind: 'launch', from: 0, to: 3, a: 23, v: 80 }, { kind: 'brake', from: 23, to: 24, v: 6, a: 1.1 }],
});
/** Twisted Colossus, Six Flags Magic Mountain: two trains out together on two tracks. `side`: 0 the blue, 1 the green behind it. */
const colossus = (side) => {
    const [i, j] = [side * 5, side * -3];
    return built({
        name: 'TWISTED COLOSSUS', scale: 2.75, trains: 1, cars: 8, wait: 5 + side * 0.35,
        pts: [[-44, 199], [-30, 193], [62, 101], [72, 93], [82, 95], [91, 116], [100, 160], [108, 187], [118, 193], [128, 180], [138, 150], [147, 137], [156, 148], [165, 175], [174, 187], [183, 178], [192, 158], [201, 150], [210, 160], [219, 184], [228, 197]].map(([x, y], k) => [x + i, y + (k > 1 && k < 19 ? j : 0) - (side && k > 8 && k < 18 ? 4 : 0)]).concat([[222, 201], [100, 202], [-44, 201]]),
        zones: [{ kind: 'chain', from: 0, to: 4, v: 13 }, { kind: 'brake', from: 20, to: 23, v: 26, a: 0.5 }],
        turns: [20], hidden: [[20, 23]],
    });
};
export const colossusBlue = colossus(0);
export const colossusGreen = colossus(1);
/** Takabisha, Fuji-Q Highland: launched into its loops, then straight up a tower and down a drop of 121 degrees. */
export const takabisha = built({
    name: 'TAKABISHA', scale: 2.4, trains: 3, cars: 2, wait: 3,
    pts: [
        [430, 199], [440, 199], [474, 198], ...loopOf(496, 197, 27, 1, 10), [524, 192], [535, 168], [543, 146], [551, 137], [559, 148], [565, 176], [561, 196],
        [540, 200], [490, 200], [462, 197], [451, 184], [449, 150], [449, 108], [452, 96], [460, 91], [469, 94], [472, 102], [469, 113], [463, 128], [461, 142], [464, 162], [472, 184], [482, 194],
        ...loopOf(497, 195, 18, 1, 8), [518, 188], [526, 170], [534, 163], [542, 172], [549, 192], [543, 201], [500, 202], [430, 201],
    ],
    zones: [{ kind: 'launch', from: 0, to: 2, a: 62, v: 66 }, { kind: 'brake', from: 18, to: 21, v: 30, a: 1 }, { kind: 'chain', from: 21, to: 27, v: 17 }, { kind: 'brake', from: 46, to: 49, v: 16, a: 1 }],
    turns: [18, 21, 46], hidden: [[0, 1], [47, 49]],
});
/** Wildcat's Revenge, Hersheypark: crimson rails on the old Wildcat's timber, and the first underflip there ever was. */
export const wildcat = built({
    name: "WILDCAT'S REVENGE", scale: 2.2, trains: 2, cars: 6, wait: 5,
    pts: [[436, 206], [424, 200], [342, 122], [331, 113], [320, 112], [311, 121], [304, 150], [297, 182], [287, 200], [275, 196], [265, 172], [255, 151], [245, 146], [235, 153], [227, 172], [221, 195], [228, 205], [240, 201], [252, 184], [264, 174], [276, 183], [288, 200], [302, 198], [315, 181], [328, 172], [341, 181], [354, 200], [372, 205], [436, 206]],
    zones: [{ kind: 'chain', from: 0, to: 4, v: 10 }, { kind: 'brake', from: 27, to: 28, v: 14, a: 0.9 }],
    left: true, turns: [16], rolls: [[10, 14]], hidden: [[27, 28]],
});
/** Mystic Timbers, Kings Island: out into the trees, never far off the ground, never slowing down. */
export const mystic = built({
    name: 'MYSTIC TIMBERS', scale: 2.1, trains: 2, cars: 6, wait: 5,
    pts: [[22, 207], [10, 201], [-56, 143], [-68, 136], [-81, 136], [-94, 143], [-105, 162], [-112, 185], [-119, 201], [-113, 208], [-100, 203], [-89, 187], [-79, 181], [-69, 188], [-57, 203], [-45, 201], [-35, 190], [-26, 186], [-17, 192], [-6, 205], [22, 207]],
    zones: [{ kind: 'chain', from: 0, to: 4, v: 9 }, { kind: 'brake', from: 19, to: 20, v: 9, a: 1 }],
    left: true, turns: [9], hidden: [[19, 20]],
});
export const COASTERS = [kingdaKa, colossusBlue, colossusGreen, takabisha, wildcat, mystic];
// --- what they're made of -------------------------------------------------------------------
const seen = (r, s) => !r.hidden.some(([a, b]) => s >= a && s <= b);
/** Timber under a track, down to `ground`: posts, ledgers and braces, one frame behind another. `every`: px between posts. */
function timber(p, rides, ground, cols, side, every, more = 0) {
    const top = new Map();
    for (const r of rides)
        for (let s = 0; s <= r.track.length; s++)
            if (seen(r, s)) {
                const [x, y] = [round(r.track.x[s]), round(r.track.y[s])];
                top.set(x, min(top.get(x) ?? Infinity, y));
            }
    const xs = [...top.keys()].sort((a, b) => a - b);
    const [first, last] = [xs[0], xs[xs.length - 1]];
    for (let x = first; x <= last; x++) {
        const y0 = top.get(x);
        if (y0 === undefined)
            continue;
        for (let y = y0 + 2; y < ground; y++) {
            const [i, j] = [mod(x, every), mod(y - ground, every + 2)];
            const lit = side > 0 ? 0.1 : -0.02;
            let v = -1;
            if (i === 0)
                v = 0.86 + lit;
            else if (j === 0)
                v = 0.74;
            // Braces, crossing from bay to bay.
            else if (abs(i / every - j / (every + 2)) < 0.6 / every)
                v = 0.6;
            else if (mod(floor(x / every) + floor((y - ground) / (every + 2)), 2) && abs(1 - i / every - j / (every + 2)) < 0.6 / every)
                v = 0.5;
            // The frames behind, in shade.
            else if (mod(x + 3, every) === 0 || mod(y - ground + 4, every + 2) === 0)
                v = 0.24;
            else if (more && mod(x * 3 + y * 2, 7) === 0)
                v = 0.1;
            if (v >= 0)
                p.set(x, y, cols[max(0, min(cols.length - 1, round(v * (cols.length - 1))))]);
        }
    }
}
function rails(p, r, { cols, deep, ties, rail }) {
    const t = r.track;
    for (let s = 0; s <= t.length; s++) {
        if (!seen(r, s))
            continue;
        const a = along(t, s);
        const up = r.up(s) < 0 ? -1 : 1;
        const [nx, ny] = [a.dy * up, -a.dx * up];
        // The spine's below, away from the riders; the rail they run on catches the light.
        if (deep)
            p.set(a.x - nx * 2, a.y - ny * 2, cols[0]);
        p.set(a.x - nx, a.y - ny, cols[deep ? 1 : 0]);
        if (ties && s % ties === 0)
            p.set(a.x - nx * 2, a.y - ny * 2, cols[1]);
        p.set(a.x, a.y, cols[a.dy < -0.3 || abs(a.dx) > 0.75 ? 3 : 2]);
    }
    if (rail)
        for (const z of r.zones)
            if (z.kind === 'chain')
                for (let s = floor(z.from) + 8; s < z.to; s++) {
                    const a = along(t, s);
                    if (abs(a.dx) < 0.2)
                        continue;
                    p.set(a.x, a.y - 5, rail);
                    if (s % 5 === 0)
                        for (let j = 1; j < 5; j++)
                            p.set(a.x, a.y - j, rail);
                }
}
/** Columns from a track down to the ground, each braced by another leaning in. */
function columns(p, r, at, ground, cols) {
    for (const [s, lean] of at) {
        const a = along(r.track, s);
        for (let y = round(a.y) + 2; y < ground; y++) {
            p.set(a.x, y, cols[3]);
            p.set(a.x + 1, y, cols[1]);
        }
        if (lean)
            p.line(a.x, a.y + 3, a.x + lean, ground, cols[2]);
    }
}
const SKIN = ['#eec1a0', '#c98a64', '#8d5636', '#5e3a26', '#d9a07a'].map(hex);
const TOPS = ['#e2574c', '#f0c653', '#4fa3c7', '#f4f0ea', '#8a4aa8', '#5cb87a', '#f07ab0'].map(hex);
function trains(p, r, m, l, light, dark) {
    for (let n = 0; n < r.trains; n++) {
        const { s: mid, v } = trainAt(r.run, m.clock, (n * r.run.time) / r.trains);
        for (let k = r.cars - 1; k >= 0; k--) {
            const s = mid + ((r.cars - 1) / 2 - k) * CAR;
            if (s < 1 || s > r.track.length - 1 || !seen(r, s))
                continue;
            const a = along(r.track, s);
            const up = r.up(s);
            const [nx, ny] = [a.dy * up, -a.dx * up];
            const front = k === 0;
            for (let j = 1; j <= 2; j++)
                for (let i = -2; i <= 1.5; i += 0.5)
                    p.set(a.x + a.dx * i + nx * j, a.y + a.dy * i + ny * j, light(front && i > 0.4 ? l.nose : l.car[j === 1 ? 1 : 3]));
            // Two rows of them. Hands go up over every drop, and everybody's when the music's loud.
            const falling = a.dy > 0.45 && v > 20;
            for (const [i, q] of [[-1.2, 0], [0.6, 1]]) {
                const who = n * 31 + k * 2 + q;
                const [x, y] = [a.x + a.dx * i, a.y + a.dy * i];
                p.set(x + nx * 3, y + ny * 3, light(TOPS[who % 7]));
                p.set(x + nx * 4, y + ny * 4, light(SKIN[(who * 3) % 5]));
                const keen = 0.3 + 0.1 * (who % 5);
                if (falling || (m.on && m.energy > keen)) {
                    const wave = m.on ? round(m.dip) : 0;
                    p.set(x + nx * 5 - a.dx, y + ny * 5 - a.dy, light(SKIN[(who * 3) % 5]));
                    if (falling || wave)
                        p.set(x + nx * 6 - a.dx, y + ny * 6 - a.dy, light(SKIN[(who * 3) % 5]));
                }
            }
            if (dark && front)
                glowAt(p, a.x + a.dx * 3, a.y + a.dy * 3, 8, 7, [255, 246, 214], 0.75);
        }
    }
}
/** Lights the length of a track: runs of them, chasing along it a step to the beat, each stretch as bright as its part of the music. */
function chase(p, r, m, cols) {
    const every = 4;
    const n = floor(r.track.length / every);
    // Eight lights to a run; it moves on four with each beat, and rests as it lands.
    const go = m.on ? floor(m.t) * 4 + 4 * min(1, (m.t - floor(m.t)) * 1.6) : m.clock * 3;
    for (let k = 0; k < n; k++) {
        const s = k * every;
        if (!seen(r, s))
            continue;
        const u = mod(k - go, 8) / 8;
        const own = m.on ? 0.35 + 0.65 * bar(m, floor((k / n) * 12), 12) : 0.45;
        const v = min(1, 0.32 + 1.1 * own * u ** 1.6);
        const x = r.track.x[s];
        const y = r.track.y[s];
        const col = mix(cols[0], cols[1], (k % 16) / 15);
        p.rect(x, y - 1, 2, 2, mix(col, [255, 255, 255], 0.55 * u ** 3), v);
        if (u > 0.55)
            glowAt(p, x, y, 6, 6, col, 0.9 * own * u);
    }
}
// --- the park --------------------------------------------------------------------------------
export function themepark(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    const h = daylight(c);
    const dark = isDark(time);
    const t = tinter(c);
    c.outdoors = true;
    c.floor = [[150, 286], [336, 286], [30, 290], [500, 290]];
    c.wall = [];
    c.gear = [302, 284];
    const sun = time === 'day' ? [250, 34] : time === 'night' ? [262, 40] : [250, 120];
    sky(c, L, T, R - L, 200 - T, { sun, r: 13, hour: h, clouds: 0 });
    clouds(c, { cols: DECK[time], cover: time === 'night' ? 0.08 : 0.5, to: 160, low: low(time), hole: { x: sun[0], y: sun[1], r: 18 } });
    const hz = mix(hex(h.sky[h.sky.length - 1]), hex(h.far), 0.5);
    const lights = c.is('ride-lights', time !== 'day');
    c.touch.push({ id: 'ride-lights', kind: 'flip', x: 372, y: 6, w: 42, h: 90, far: true });
    const leaves = tones('#1f3a1e', '#33562a', '#4f7a38', '#7ba04a', '#b0c866');
    const gold = tones('#4a3a18', '#76602a', '#a4863a', '#ccac50', '#ead27c');
    const woods = (y, s, step, far, seed, from = L, to = R) => {
        for (let x = from - 6, k = 0; x < to + 6; x += step, k++)
            leafy(bg, x, y + ((k * 5) % 4), s * (0.75 + ((k * 37) % 10) * 0.05), dye((k * 7 + seed) % 5 === 0 ? gold : leaves, h.amb, hz, far), h.side, seed + k, { full: 0.75 });
    };
    const at = (v, far) => dye(v, h.amb, hz, far);
    const lit = (far) => (v) => mix(t(v), hz, far);
    // --- Kingda Ka, over everything ---
    woods(206, 26, 13, 0.55, 700);
    const kk = at(tones('#2c4a50', '#4a6e74', '#729698', '#a4c0be'), 0.3);
    // Its tower: four legs, tapering, ringed and braced all the way up.
    for (let y = 12; y < 204; y++) {
        const w = 6 + ((y - 12) / 192) * 13;
        for (const [e, k] of [[-1, 3], [1, 1], [-0.42, 2], [0.42, 0]])
            for (const o of [0, 1])
                bg.set(393.5 + e * w + o, y, kk[k]);
        const j = mod(y - 12, 12);
        if (j === 0)
            for (let x = -w; x <= w; x++)
                bg.set(393.5 + x, y, kk[2]);
        else
            for (const e of [-1, 1])
                bg.set(393.5 + e * w * (1 - j / 6), y, kk[1]);
    }
    rails(bg, kingdaKa, { cols: at(tones('#1c5a2c', '#2c8a3e', '#46b454', '#8ae084'), 0.16), ties: 4 });
    columns(bg, kingdaKa, [[kingdaKa.track.marks[17], 6], [kingdaKa.track.marks[19], 9], [kingdaKa.track.marks[21], 6]], 204, kk);
    within(c, (p, m) => trains(p, kingdaKa, m, { car: ramp('#2a6a8a'), nose: hex('#f0b43c') }, lit(0.14), dark));
    if (lights)
        within(c, (p, m) => {
            chase(p, kingdaKa, m, [[90, 255, 140], [40, 220, 220]]);
            // The tower fills up with the song.
            const v = m.on ? 0.15 + 0.85 * max(bar(m, 0, 3), m.energy) : 0.3 + 0.05 * Math.sin(m.clock);
            for (let k = 0; k < 16; k++) {
                const y = 200 - k * 12;
                const on = max(0, min(1, v * 16 - k));
                const w = 6 + ((y - 12) / 192) * 13;
                if (on)
                    for (let x = -w; x <= w; x += 2)
                        p.set(393.5 + x, y, mix([60, 255, 150], [255, 240, 120], k / 15), 0.25 + 0.75 * on);
                if (on > 0.5 && k % 2 === 0)
                    glowAt(p, 393, y, w + 8, 9, mix([60, 255, 150], [255, 240, 120], k / 15), 0.35 * on);
            }
            glowAt(p, 393, 8, 12, 10, [255, 70, 60], 0.35 + 0.5 * m.pulse);
        });
    distance(c, 0.1);
    // --- Twisted Colossus, and Takabisha ---
    woods(210, 24, 12, 0.34, 740);
    const white = at(tones('#7c8698', '#a4aebc', '#ccd4dc', '#eef2f4', '#ffffff'), 0.12);
    timber(bg, [colossusGreen, colossusBlue], 208, white, h.side, 7, 1);
    rails(bg, colossusGreen, { cols: at(tones('#1a5a2c', '#2a8a3c', '#3cae4c', '#7ede74'), 0.08), deep: true, rail: white[3] });
    rails(bg, colossusBlue, { cols: at(tones('#143e78', '#1f5cae', '#2f80d8', '#7ab8f4'), 0.08), deep: true, rail: white[4] });
    within(c, (p, m) => {
        trains(p, colossusGreen, m, { car: ramp('#2f6fc0'), nose: hex('#d8b050') }, lit(0.06), dark);
        trains(p, colossusBlue, m, { car: ramp('#e07028'), nose: hex('#e8c868') }, lit(0.06), dark);
    });
    if (lights)
        within(c, (p, m) => {
            chase(p, colossusGreen, m, [[80, 255, 120], [170, 255, 90]]);
            chase(p, colossusBlue, m, [[70, 150, 255], [90, 230, 255]]);
            // Its white timber takes up the colours, from the ground.
            for (let k = 0; k < 6; k++)
                glowAt(p, -14 + k * 42, 200, 26, 16 + 44 * bar(m, k, 6), k % 2 ? [90, 255, 130] : [80, 150, 255], 0.22 + 0.3 * bar(m, k, 6));
        });
    const grey = at(tones('#4c525c', '#767e88', '#a2aab2', '#ccd2d6'), 0.1);
    // Takabisha's tower: a ladder of steel up one side, a strut out to hold the drop.
    for (let y = 88; y < 208; y++) {
        for (const [x, k] of [[441, 1], [442, 3], [447, 0], [448, 2]])
            bg.set(x, y, grey[k]);
        if (mod(y, 8) === 0)
            for (let x = 441; x < 449; x++)
                bg.set(x, y, grey[3]);
        else
            bg.set(mod(floor(y / 8), 2) ? 441 + mod(y, 8) : 448 - mod(y, 8), y, grey[1]);
    }
    bg.line(448, 100, 470, 96, grey[2]);
    bg.line(448, 112, 466, 104, grey[1]);
    bg.line(448, 118, 480, 208, grey[3]);
    const mk = takabisha.track.marks;
    columns(bg, takabisha, [[mk[7], -8], [mk[9], 0], [mk[14], -7], [mk[15], 8], [mk[16], 9], [mk[41], 0], [mk[43], 7]], 208, grey);
    rails(bg, takabisha, { cols: at(tones('#141418', '#26262e', '#3a3a46', '#6c6c7c'), 0.08), ties: 3 });
    within(c, (p, m) => trains(p, takabisha, m, { car: ramp('#c8342c'), nose: hex('#f4f0ea') }, lit(0.06), dark));
    if (lights)
        within(c, (p, m) => chase(p, takabisha, m, [[190, 120, 255], [255, 110, 200]]));
    distance(c, 0.2);
    if (!dark) {
        // The sun on polished rail: it glitters with the highs, and what's on the crest of a hill is brightest.
        const shiny = [colossusGreen, colossusBlue, takabisha, wildcat].flatMap((r, n) => Array.from({ length: 16 }, (_, k) => ({ r, s: floor(((k + 0.5) / 16) * r.track.length), k: n * 16 + k })));
        c.liveBg.push((p, m) => {
            if (!m.on)
                return;
            for (const { r, s, k } of shiny) {
                const v = m.highs * max(0, Math.sin(m.clock * 1.6 + k * 2.4));
                if (v < 0.12 || !seen(r, s))
                    continue;
                const [x, y] = [r.track.x[s], r.track.y[s] - 1];
                for (const [i, j, q] of [[0, 0, 1], [1, 0, 0.7], [-1, 0, 0.7], [0, 1, 0.6], [0, -1, 0.7], [2, 0, 0.3], [-2, 0, 0.3]])
                    p.set(x + i, y + j, [255, 255, 250], min(1, v * 1.5) * q);
            }
        });
    }
    // --- Wildcat's Revenge ---
    woods(212, 22, 11, 0.18, 780);
    const tan = at(tones('#4c4438', '#7a6c56', '#a8967a', '#d0bf9e', '#e8dabc'), 0.06);
    timber(bg, [wildcat], 212, tan, h.side, 6, 1);
    // Dark steel round what the timber couldn't hold: the drop, and the underflip.
    const iron = at(tones('#1c222c', '#2e3846', '#465264', '#64748a'), 0.05);
    for (const [x0, x1, y0] of [[236, 256, 141], [303, 321, 107]]) {
        for (const x of [x0, x1])
            for (let y = y0; y < 212; y++)
                for (const o of [0, 1])
                    bg.set(x + o, y, iron[o ? 1 : 3]);
        for (const y of [y0, y0 + 26, y0 + 50])
            for (let x = x0; x <= x1; x++)
                for (const o of [0, 1])
                    bg.set(x, y + o, iron[o ? 0 : 2]);
        bg.line(x0, y0 + 26, x1, y0 + 50, iron[1]);
    }
    rails(bg, wildcat, { cols: at(tones('#6a1020', '#9c1a2e', '#d02c40', '#ff7a7a'), 0.03), deep: true, rail: tan[3] });
    within(c, (p, m) => trains(p, wildcat, m, { car: ramp('#4a4e5a'), nose: hex('#d8d4d0') }, lit(0.02), dark));
    if (lights)
        within(c, (p, m) => {
            chase(p, wildcat, m, [[255, 70, 60], [255, 170, 60]]);
            for (let k = 0; k < 5; k++)
                glowAt(p, 246 + k * 40, 206, 24, 12 + 36 * bar(m, k + 1, 6), [255, 90, 60], 0.18 + 0.28 * bar(m, k + 1, 6));
        });
    distance(c, 0.35);
    // --- Mystic Timbers, half lost in the trees ---
    const pine = at(tones('#4e3a20', '#7e602e', '#ae8a44', '#d2b064', '#ecd492'), 0.02);
    timber(bg, [mystic], 214, pine, h.side, 6);
    rails(bg, mystic, { cols: at(tones('#2a1a18', '#46302a', '#6a4a3c', '#a07a5c'), 0), rail: pine[4] });
    within(c, (p, m) => trains(p, mystic, m, { car: ramp('#4a7a50'), nose: hex('#e8d8a8') }, t, dark));
    if (lights)
        within(c, (p, m) => chase(p, mystic, m, [[255, 190, 90], [255, 236, 170]]));
    for (const [x, s] of [[-138, 44], [-122, 30], [-96, 20], [-52, 22], [-34, 18], [6, 26], [20, 34], [206, 20], [222, 26], [438, 28], [452, 22]])
        leafy(bg, x, 216, s, dye(x % 3 ? leaves : gold, h.amb, hz, 0.04), h.side, 820 + x, { full: 0.7 });
    for (let x = 480; x < R + 20; x += 15)
        leafy(bg, x, 216, 20 + mod(x * 7, 16), dye(mod(x, 4) ? leaves : gold, h.amb, hz, 0.06), h.side, 860 + x, { full: 0.75 });
    for (let x = L - 10; x < -146; x += 15)
        leafy(bg, x, 216, 34 + mod(x * 5, 18), dye(mod(x, 4) ? leaves : gold, h.amb, hz, 0.04), h.side, 900 + x, { full: 0.75 });
    c.rate = 0.55;
    // --- the midway ---
    // Paved: courses of brick, a paler band every so often, worn here and there.
    const brick = tones('#8a7a72', '#a0908a', '#b4a69c', '#c8bcb0', '#dad0c4');
    for (let y = 214; y < B; y++) {
        const z = (y - 176) / 60;
        const course = 34 / z;
        const row = floor(course);
        for (let x = L; x < R; x++) {
            const u = (x - 240) / z / 15 + (row % 2) * 0.5;
            const joint = u - floor(u) < 0.07 / z || course - row < 0.035 * course;
            fg.set(x, y, tone(brick, 0.5 + (speck(floor(u) + 200, row, 71) - 0.5) * 0.34 + (row % 6 === 0 ? 0.26 : 0) - (joint ? 0.24 : 0) + (rough(x / 40, y / 12, 72, 2) - 0.5) * 0.3, x, y));
        }
    }
    laid(c, 176, 214);
    // A white fence along the back, and a sign at the way in to each ride.
    for (let x = L; x < R; x++) {
        fg.rect(x, 208, 1, 1, hex('#f4f0ea'));
        fg.rect(x, 213, 1, 1, hex('#cfc8c0'));
        if (mod(x, 4) === 0)
            fg.rect(x, 206, 1, 9, hex('#e4dfd8'));
    }
    const SIGNS = [
        [mystic.name, -32, '#4a3420', '#f0d89a'], [colossusBlue.name, 74, '#1f5cae', '#ffffff'], [kingdaKa.name, 176, '#1f6a34', '#ffe27a'],
        [wildcat.name, 330, '#8a1626', '#f8ead0'], [takabisha.name, 468, '#1c1c24', '#ff6a4a'],
    ];
    for (const [name, x, back, ink] of SIGNS) {
        const w = name.length * 4 + 7;
        for (const e of [-1, 1])
            fg.rect(x + e * (w / 2 - 4), 200, 2, 18, hex('#5a4a44'));
        paint(fg, box(round(x - w / 2), 194, w, 11), ramp(back), { sh: 1, hi: 1 });
        c.emit.push((p) => p.text(round(x - w / 2) + 4, 197, name, dark && lights ? hex(ink) : t(hex(ink))));
        if (dark && lights)
            c.lights.push({ x, y: 210, rx: w * 0.8, ry: 26, col: [255, 226, 170], a: 0.7 });
    }
    // Pennants along it: the wind in them is the bass.
    const MASTS = [20, 128, 232, 284, 412, 528, -124, -190];
    for (const x of MASTS)
        if (x > L && x < R)
            fg.rect(x, 168, 1, 40, hex('#d8d4cc'));
    c.live.push((p, m) => {
        for (const [k, x] of MASTS.entries()) {
            if (x < c.from - 30 || x > c.to + 6)
                continue;
            const wind = m.on ? 0.25 + m.bass : 0.45;
            const col = ramp(mix(t([vivid(pal.primary, 0.5), hex('#f0c653'), vivid(pal.accent, 0.5)][k % 3]), [24, 24, 60], dark ? 0.4 : 0));
            for (let i = 0; i < 18; i++) {
                const y = 169 + (1 - min(1, wind)) * i * 0.75 + wind * 2.4 * (i / 18) * Math.sin(i * 0.5 - m.clock * 6 + k);
                p.rect(x + 1 + i, y, 1, max(1, 9 - i * 0.48), col[Math.sin(i * 0.5 - m.clock * 6 + k) > 0.2 ? 3 : 2]);
            }
        }
    });
    // The shed Mystic Timbers is said to be about.
    paint(fg, box(-112, 180, 50, 36), ramp('#6a4c34'), { sh: 3, hi: 1 });
    for (let x = -110; x < -64; x += 4)
        fg.rect(x, 184, 1, 31, hex('#4e3626'));
    paint(fg, poly([[-117, 182], [-87, 168], [-57, 182]]), ramp('#7c7470'), { sh: 2, hi: 1 });
    paint(fg, box(-110, 184, 46, 13), ramp('#4a3020'), { sh: 1, hi: 1 });
    fg.text(-108, 185, 'MIAMI RIVER', hex('#f4ecdc'));
    fg.text(-105, 191, 'LUMBER CO', hex('#f4ecdc'));
    fg.rect(-94, 200, 14, 16, hex('#2a1c18'));
    c.live.push((p, m) => {
        // Whatever's in there wakes with the bass.
        const v = m.on ? m.bass : 0.15 + 0.1 * Math.sin(m.clock * 0.8);
        for (let k = 0; k < 3; k++)
            p.rect(-92 + k * 4, 201, 2, 15, [255, 60, 40], 0.15 + 0.7 * v);
        glowAt(p, -87, 209, 18, 14, [255, 70, 40], (dark ? 0.7 : 0.3) * v);
    });
    // Popcorn, and lamps down the midway.
    moved(c, 30, () => {
        paint(fg, box(538, 206, 34, 26), ramp('#d83040'), { sh: 2, hi: 1 });
        for (let x = 541; x < 570; x += 8)
            fg.rect(x, 208, 4, 22, hex('#f8f0e4'));
        paint(fg, box(541, 184, 28, 22), ramp('#f4e6b0'), { sh: 1, hi: 1 });
        paint(fg, blob([[534, 184], [538, 174], [572, 174], [576, 184]]), ramp('#d83040'), { sh: 2, hi: 1 });
        for (const x of [546, 565]) {
            paint(fg, ell(x, 233, 4), ramp('#3a3440'), { sh: 1, hi: 1 });
            fg.set(x, 233, hex('#c8c0b8'));
        }
        c.live.push((p, m) => {
            for (let k = 0; k < 26; k++) {
                const jump = k % 4 ? 0 : m.on ? 12 * m.highs * abs(Math.sin(m.clock * 7 + k * 1.3)) + 3 * m.pulse : 2 * abs(Math.sin(m.clock * 2 + k));
                p.rect(543 + mod(k * 11, 24), 203 - (k % 4) * 2 - jump, 2, 2, k % 3 ? [255, 246, 214] : [250, 214, 130]);
            }
        });
    });
    const LAMPS = [-30, 126, 392, 512, -170, 640, 780, 900];
    for (const x of LAMPS) {
        if (x < L || x > R)
            continue;
        fg.rect(x, 178, 2, 44, hex('#3c4a48'));
        fg.rect(x - 2, 220, 6, 3, hex('#2c3836'));
        paint(fg, limb([[x - 7, 180], [x + 1, 175], [x + 9, 180]], [1, 1, 1]), ramp('#3c4a48'), { sh: 0, hi: 0, line: false });
        if (dark && lights)
            c.lights.push({ x: x + 1, y: 226, rx: 62, ry: 36, col: [255, 220, 160], a: 0.9 });
    }
    c.live.push((p, m) => {
        for (const x of LAMPS) {
            if (x < c.from - 20 || x > c.to + 20)
                continue;
            for (const e of [-7, 9]) {
                flat(p, ell(x + e, 182, 3), dark && lights ? [255, 244, 210] : t(hex('#f4f0e4')));
                if (dark && lights)
                    glowAt(p, x + e, 182, 14, 13, [255, 224, 160], 0.55 + 0.25 * m.pulse);
            }
        }
        // Everybody else, off to the next queue.
        for (let k = 0; k < 11; k++) {
            const d = k % 2 ? 1 : -1;
            const x = L + mod(d * m.clock * (6 + (k % 4) * 1.6) + k * 97, R - L + 40) - 20;
            folk(p, round(x), 224 + (k % 4) * 3, 22 + (k % 3), k + 1, 1 + (floor(m.clock * 3.4 + k) % 2), t);
        }
    });
    c.live.push((p, m) => {
        const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
        extra(p, -22, 258, { top: '#4fa3c7', bottom: '#8a7a5a', skin: '#eec1a0', hair: '#a04a2c', hairStyle: 'short', arms: m.energy > 0.45 ? 'up' : 'one', shade }, m.t, 0.5 * m.energy, m.pace);
        extra(p, 2, 262, { top: '#f0c653', bottom: '#4a5a8a', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: m.energy > 0.55 ? 'up' : 'glass', shade }, m.t + 1, 0.5 * m.energy, m.pace);
        extra(p, 552, 240, { top: '#d83040', bottom: '#f4f0ea', skin: '#d9a07a', hair: '#f4f0ea', hairStyle: 'cap', arms: 'glass', shade }, m.t, 0.3 * m.energy, m.pace);
    });
    // A bench.
    shadow(fg, 470, 262, 24, 0.3);
    for (const x of [452, 486])
        paint(fg, box(x, 248, 3, 14), ramp('#3c4a48'), { sh: 1, hi: 0 });
    for (const y of [238, 243, 249])
        paint(fg, box(448, y, 45, 4), ramp(y === 249 ? '#a8784a' : '#94683e'), { sh: 1, hi: 1 });
    // Bunting overhead, close to.
    for (const [x0, d] of [[c.edge.l, 1], [c.edge.r, -1]])
        for (let k = 0; k < 6; k++) {
            const y = round(T + 54 - ((k * 18 + 9) / 108) ** 0.7 * 60);
            const x = x0 + d * (k * 18 + 9);
            c.close.line(x - 9, y + (d > 0 ? 4 : -4), x + 9, y + (d > 0 ? -4 : 4), INK);
            paint(c.close, poly([[x - 7, y + 1], [x + 7, y + 1], [x, y + 17]]), ramp([vivid(pal.primary, 0.5), hex('#f0c653'), vivid(pal.accent, 0.5)][k % 3]), { sh: 3, hi: 1 });
        }
}
