/**
 * Band Class art — the band room, with everyone in it, at the hour it really
 * is where the viewer is. What it's about is the chalkboard; either side of
 * that a doorway goes somewhere else: out to Band Camp, by the back door, and
 * up to the roof and the stars (which are out up there whatever the time).
 *
 * Its day: at dawn the blinds are down, there's mist in the yard, and the
 * chairs are still stacked; by day there are children out there; at dusk the
 * lights are on over the field; and at night there's a fire going at the camp
 * and the telescope has its cover off.
 *
 * What's behind glass, or through a doorway, has its own light: `outside`
 * paints it, and `through` what moves in it, behind whatever's in front.
 *
 * Hidden: the metronome, the clock and the bell, in that order (it says so on
 * the board), and a band of chalk marches off the board and round the walls.
 */
import { Px, hex, mix, rng, textWidth } from '../pixel';
import { bayer, beam, dots, ditherSky, noise, relight, rough, screen, speck, tone, vivid } from './canvas';
import { chalkMarquee, chalkText, outlineOf, planOf, wallHeight, DOORS, WINDOW_W } from './classroom';
import { leap, swing } from './dance';
import { FIG_X, FIG_Y, feelOf, figureFrame, seedOf } from './figure';
import { bar } from './lights';
import { bigText, pine } from './scenery';
import { INK, blob, box, ell, flat, glowAt, limb, mod, motes, paint, plant, poly, ramp, secret, shadow, wire } from './stage';
const LOOK = {
    dawn: { sky: ['#6b6bb8', '#d88fae', '#ffd2a4'], amb: [164, 144, 172], fig: [236, 216, 224], rim: [255, 196, 170], rimA: 0.5, side: -1, sun: [255, 184, 160], sunA: 0.62, lamps: 0, land: '#7a7f9a', leaf: '#5a6486' },
    day: { sky: ['#4d9be0', '#9dd3f3', '#e6f5f8'], amb: [226, 218, 208], fig: [255, 252, 246], rim: [255, 250, 226], rimA: 0.35, side: -1, sun: [255, 244, 206], sunA: 0.6, lamps: 0, land: '#6fae6a', leaf: '#3f8a4f' },
    dusk: { sky: ['#3a2c70', '#b34f86', '#ff9a62', '#ffd07c'], amb: [144, 106, 126], fig: [238, 202, 198], rim: [255, 160, 92], rimA: 0.65, side: -1, sun: [255, 146, 84], sunA: 0.95, lamps: 0.55, land: '#5a3f66', leaf: '#3f2c58' },
    night: { sky: ['#070b26', '#141c50', '#2c3476'], amb: [84, 74, 116], fig: [230, 208, 202], rim: [255, 206, 140], rimA: 0.5, side: 1, sun: [110, 130, 220], sunA: 0.3, lamps: 1, land: '#1b2b52', leaf: '#131d40' },
};
const CHALK = [230, 238, 226];
/** The marchers, two steps each: what they carry says who they are. */
const MARCHERS = [
    // The major, a drum, a tuba, a trumpet, cymbals.
    ['..###....#', '..###...#.', '...#...#..', '.#####.#..', '#.###.#...', '#.###.....', '..###.....'],
    ['..##......', '..##......', '.####.....', '#.##.####.', '#.###....#', '..##.####.', '..##......'],
    ['..##.####.', '..##.#..#.', '.#######..', '#.##..#...', '#.#####...', '..##......', '..##......'],
    ['..##......', '..##....#.', '.####..##.', '#.#######.', '..##...##.', '..##....#.', '..##......'],
    ['#.##.#....', '#.##.#....', '######....', '#.##.#....', '..##......', '..##......', '..##......'],
].map((body) => [
    [...body, '..#.#.....', '.#...#....', '.#...#....', '#....##...'],
    [...body, '..##......', '..##......', '..#.#.....', '..#.##....'],
]);
/** @param o `camp`: whether there's a camp to go to; without, that door is shut. */
export function buildClassroom(f, time, accents, visit, o = {}) {
    const is = (id, usual = true) => usual !== !!visit?.flipped[id];
    const touch = [];
    const live = [];
    const high = [];
    const k = LOOK[time];
    const p = new Px(f.w, f.h);
    p.oy = f.top;
    const W = f.w;
    const B = f.h - f.top;
    const FOOT = wallHeight(f);
    /** How much shorter the wall is than it was drawn for: what stands at its foot comes up by so much. */
    const up = 176 - FOOT;
    const plan = planOf(W);
    const { x: bx, w: bw } = plan.board;
    const lights = [];
    const mid = Math.round(W / 2);
    const col = (i) => accents[mod(i, accents.length)];
    const zone = (id, kind, x, y, w, h) => touch.push({ id, kind, x, y: y + f.top, w, h });
    /** What's drawn as it moves isn't in the picture when that's lit: it brings its own share of the light. */
    const lit = (c, more = 1) => (typeof c === 'string' ? hex(c) : c).map((v, i) => Math.min(255, (v * (k.fig[i] * 0.55 + k.amb[i] * 0.45) * more) / 255));
    // --- what's outside -----------------------------------------------------------------
    const isOut = new Uint8Array(f.w * f.h);
    /** As it was painted, to tell what's been put in front of it since. */
    const was = new Uint8ClampedArray(f.w * f.h * 4);
    const ownLight = (x, y, w, h) => {
        for (let Y = Math.max(0, y + f.top); Y < Math.min(f.h, y + h + f.top); Y++)
            for (let X = Math.max(0, x); X < Math.min(f.w, x + w); X++) {
                const i = Y * f.w + X;
                isOut[i] = 1;
                for (let c = 0; c < 3; c++)
                    was[i * 4 + c] = p.data[i * 4 + c];
            }
    };
    const outside = (x, y, w, h, draw) => {
        const q = new Px(w, h);
        [q.ox, q.oy] = [-x, -y];
        draw(q);
        for (let j = 0; j < h; j++)
            for (let i = 0; i < w; i++) {
                const at = (j * w + i) * 4;
                p.set(x + i, y + j, [q.data[at], q.data[at + 1], q.data[at + 2]]);
            }
        ownLight(x, y, w, h);
    };
    const through = (x, y, w, h, draw) => {
        const q = new Px(w, h);
        q.glass = true;
        [q.ox, q.oy] = [-x, -y];
        live.push((to, m, hovered) => {
            q.data.fill(0);
            draw(q, m, hovered);
            for (let j = 0; j < h; j++)
                for (let i = 0; i < w; i++) {
                    const at = (j * w + i) * 4;
                    const a = q.data[at + 3];
                    const [X, Y] = [x + i, y + j + f.top];
                    if (a && X >= 0 && Y >= 0 && X < f.w && Y < f.h && isOut[Y * f.w + X])
                        to.set(x + i, y + j, [q.data[at], q.data[at + 1], q.data[at + 2]], a / 255);
                }
        });
    };
    // --- the wall: old plaster over boards --------------------------------------------------
    const DADO = 121 - up;
    const plaster = ['#c9b392', '#d8c3a0', '#e2cfb0', '#e9d9bd', '#f0e3ca'].map(hex);
    const boarding = ramp('#5a8b87');
    for (let y = 0; y < DADO; y++)
        for (let x = 0; x < W; x++)
            p.set(x, y, tone(plaster, 0.5 + (rough(x / 26, y / 22, 3) - 0.5) * 0.9 - (y < 16 ? (16 - y) * 0.012 : 0), x, y));
    for (const [a, b, len] of [[0.11, 30, 26], [0.93, 70, 22], [0.36, 112 - up, 14]]) {
        // A crack or two.
        let [x, y] = [Math.round(W * a), b];
        for (let i = 0; i < len; i++) {
            p.set(x, y, plaster[0], 0.8);
            x += speck(i, b, 5) > 0.45 ? 1 : 0;
            y += speck(i, b, 6) > 0.4 ? 1 : 0;
        }
    }
    for (let x = 0; x < W; x++) {
        const n = Math.floor(x / 9);
        for (let y = DADO; y < FOOT; y++) {
            const v = 0.5 + (speck(n, 1) - 0.5) * 0.35 + (noise(x / 2.5, y / 16, 7) - 0.5) * 0.4;
            p.set(x, y, x % 9 === 0 ? boarding[0] : x % 9 === 1 ? boarding[3] : tone([boarding[1], boarding[2], boarding[2], boarding[3]], v, x, y));
        }
    }
    paint(p, box(-2, DADO - 3, W + 4, 6), ramp('#9a6239'), { sh: 2, hi: 1 });
    paint(p, box(-2, FOOT - 9, W + 4, 9), ramp('#7d4d34'), { sh: 3, hi: 1 });
    // The ceiling: boards, and beams across them.
    const top = ramp('#cdb78f');
    for (let y = -f.top; y < 2; y++)
        for (let x = 0; x < W; x++)
            p.set(x, y, mod(y, 9) === 0 ? top[1] : tone([top[1], top[2], top[2], top[3]], 0.5 + (speck(Math.floor((x + Math.floor(y / 9) * 37) / 64), Math.floor(y / 9), 11) - 0.5) * 0.4 + (noise(x / 9, y / 1.6, 12) - 0.5) * 0.35, x, y));
    for (let x = Math.round(mod(mid, 92) - 46); x < W; x += 92)
        paint(p, box(x - 4, -f.top - 2, 9, f.top + 6), ramp('#9a6f45'), { sh: 3, hi: 1 });
    paint(p, box(-2, 0, W + 4, 5), ramp('#b98a55'), { sh: 2, hi: 1 });
    // --- the floor ---------------------------------------------------------------------------
    const fl = ramp('#b57a48');
    const tones = [mix(fl[2], fl[1], 0.45), mix(fl[2], fl[1], 0.2), fl[2], mix(fl[2], fl[3], 0.35)];
    const rugY = FOOT + Math.min(74, (B - FOOT) * 0.42);
    const [rugW, rugH] = [Math.min(W * 0.42, 226), Math.min(50, (B - FOOT) * 0.26)];
    /** Its colours have had years of sun. */
    const rug = [mix(col(0), hex('#8a4f42'), 0.72), mix(col(1), hex('#d9b98a'), 0.78), mix(col(2), hex('#6f5a5a'), 0.7)];
    for (let y = FOOT; y < B; y++) {
        const near = y - FOOT + 210;
        const g = 200 / near;
        for (let x = 0; x < W; x++) {
            // A big old rug in the middle, worn where people stand.
            const r = Math.hypot((x - mid) / rugW, (y - rugY) / rugH);
            if (r < 1) {
                const round = (Math.atan2((y - rugY) / rugH, (x - mid) / rugW) / Math.PI + 1) / 2;
                // Rings, and between two of them a row of points.
                const u = (r - 0.66) / 0.18;
                const points = u > 0 && u < 1 && Math.abs(mod(round * 28, 1) - 0.5) * 2 < 1 - u;
                const band = r > 0.94 ? 0 : r > 0.89 ? 1 : r > 0.84 ? 2 : u > 0 ? (points ? 1 : 0) : r > 0.61 ? 2 : r > 0.57 ? 1 : r > 0.3 ? 0 : r > 0.26 ? 1 : 2;
                const weave = ((x >> 1) + y) & 1 ? 0.06 : 0;
                p.set(x, y, mix(mix(rug[band], tones[2], 0.24 + rough(x / 24, y / 12, 23) * 0.34), INK, weave + (r > 0.985 ? 0.3 : 0)));
                continue;
            }
            const u = (x - mid) * g;
            const b = Math.floor(u / 15);
            const v = 420 * g + mod(b * 53, 60);
            const seam = mod(v, 60) < (420 * 200) / near ** 2;
            const grain = (noise(u / 2.2, v / 9, b & 7) - 0.5) * 0.7;
            const c = mod(u, 15) < g || seam ? mix(fl[1], fl[0], 0.35) : tone(tones, 0.5 + (speck(b, Math.floor(v / 60), 9) - 0.5) * 0.7 + grain, x, y);
            p.set(x, y, r < 1.05 ? mix(c, INK, 0.22) : c);
        }
    }
    p.rect(0, FOOT, W, 3, INK, 0.32);
    p.rect(0, FOOT + 3, W, 3, INK, 0.12);
    // Bits of tape where someone always stands, and a page somebody dropped.
    for (let q = 0; q < Math.round((W * (B - FOOT)) / 9000); q++) {
        const [x, y] = [12 + speck(q, 1, 31) * (W - 24), FOOT + 26 + speck(q, 2, 31) * (B - FOOT - 40)];
        const c = q % 3 ? hex('#f0e3c8') : col(q);
        for (let i = -3; i <= 3; i++) {
            p.set(x + i, y + i * 0.6, c, 0.75);
            p.set(x + i, y - i * 0.6, c, 0.75);
        }
    }
    const page = [mid - rugW * 0.72, Math.min(B - 16, rugY + rugH * 1.05)];
    paint(p, poly([[page[0], page[1]], [page[0] + 15, page[1] - 3], [page[0] + 19, page[1] + 5], [page[0] + 3, page[1] + 8]]), ramp('#f4efe2'), { sh: 1 });
    for (let q = 0; q < 2; q++)
        p.line(page[0] + 5, page[1] + 2 + q * 3, page[0] + 15, page[1] + q * 3, INK, 0.45);
    // --- the board -----------------------------------------------------------------------------
    paint(p, box(bx - 7, 18, bw + 14, 92), ramp('#9a6239'), { sh: 3, hi: 2 });
    for (let x = bx - 6; x < bx + bw + 6; x++)
        for (const y of [20, 21, 22, 107, 108])
            if (noise(x / 7, y * 3, 5) > 0.62)
                p.set(x, y, hex('#7d4d2e'), 0.6);
    const slate = ['#234238', '#294a40', '#2c4f43', '#31574a'].map(hex);
    for (let y = 25; y < 103; y++)
        for (let x = bx; x < bx + bw; x++)
            p.set(x, y, tone(slate, 0.5 + (rough(x / 34, y / 12, 13) - 0.5) * 1.1, x, y));
    const wiped = rng(4);
    for (let q = 0; q < bw / 11; q++) {
        // Half-rubbed smears.
        const [x, y] = [bx + 4 + wiped() * (bw - 60), 29 + wiped() * 62];
        for (let i = 0; i < 50; i++)
            for (let j = 0; j < 8; j++)
                if (y + j - i * 0.08 < 102 && bayer(Math.round(x + i), Math.round(y + j)) < 0.12 * Math.sin((i / 50) * Math.PI))
                    p.set(x + i, y + j - i * 0.08, [255, 255, 255], 0.13);
    }
    p.rect(bx, 25, bw, 2, INK, 0.3);
    paint(p, box(bx - 7, 104, bw + 14, 6), ramp('#b57a48'), { sh: 2, hi: 1 });
    for (const [x, c] of [[24, '#f4f0e6'], [33, '#ffd166'], [41, '#f28aa0'], [49, '#8fd6c8']])
        p.rect(bx + x, 102, 6, 2, hex(c));
    paint(p, box(bx + 62, 98, 16, 6), ramp('#5a4a63'), { sh: 1, hi: 1 });
    zone('chalk', 'poke', bx + 20, 92, 62, 16);
    live.push((q, m) => {
        const s = m.since('chalk');
        // Two erasers' worth of it; and with the song, a little shaken loose from the ledge.
        const n = s < 2.6 ? 46 : 0;
        for (let i = 0; i < n; i++) {
            const [a, b] = [speck(i, 1, 41), speck(i, 2, 41)];
            const out = 1 - Math.exp(-s * (1.4 + b * 2));
            const [x, y] = [bx + 66 + (a - 0.5) * 118 * out, 98 - 40 * b * out + s * s * 5];
            const size = b > 0.6 ? 2 : 1;
            q.rect(x, y, size, size, lit(i % 5 ? '#ffffff' : ['#ffd166', '#f28aa0', '#8fd6c8'][i % 3]), 0.9 * (1 - s / 2.6));
        }
        for (let i = 0; i < Math.round(m.highs * bw * 0.16); i++) {
            const fall = mod(m.clock * (0.5 + speck(i, 3, 43) * 0.5) + speck(i, 4, 43), 1);
            q.set(bx + speck(i, Math.floor(m.clock * 0.7 + speck(i, 4, 43)), 44) * bw, 104 - fall * 15, lit('#ffffff'), m.highs * (1 - fall));
        }
    });
    // What's drawn on it, when nobody's playing: it's another for each hour.
    live.push((q, m) => {
        if (m.on)
            return;
        const c = lit(CHALK, 1.1);
        const [x, y] = [bx + 27, 79];
        if (time === 'dawn') {
            for (let a = 0; a <= 12; a++)
                q.set(x + 18 + Math.cos((a / 12) * Math.PI) * 9, y + 16 - Math.sin((a / 12) * Math.PI) * 9, c, 0.85);
            for (let a = 1; a < 6; a++)
                q.line(x + 18 + Math.cos((a / 6) * Math.PI) * 12, y + 16 - Math.sin((a / 6) * Math.PI) * 12, x + 18 + Math.cos((a / 6) * Math.PI) * 16, y + 16 - Math.sin((a / 6) * Math.PI) * 16, lit('#ffd166', 1.1), 0.8);
            q.rect(x, y + 17, 38, 1, c, 0.8);
        }
        else if (time === 'night') {
            for (let a = 0; a < 26; a++) {
                const r = -0.5 + (a / 25) * 4.2;
                q.set(x + 12 + Math.sin(r) * 8, y + 9 - Math.cos(r) * 8, c, 0.85);
                q.set(x + 16 + Math.sin(r) * 6, y + 8 - Math.cos(r) * 6, c, 0.6);
            }
            for (const [a, b] of [[30, 3], [38, 12], [27, 16]])
                for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]])
                    q.set(x + a + i, y + b + j, lit('#ffd166', 1.1), 0.9);
        }
        else {
            // A tune on a stave.
            for (let l = 0; l < 5; l++)
                q.rect(x, y + 2 + l * 4, Math.min(74, bw * 0.3), 1, c, 0.5);
            const notes = [[6, 13], [16, 9], [26, 5], [36, 11], [48, 3], [58, 7], [66, 1]].filter(([a]) => a < bw * 0.3 - 6);
            notes.forEach(([a, b], i) => {
                q.rect(x + a, y + b, 4, 3, c, 0.85);
                q.rect(x + a + 3, y + b - 9, 1, 10, c, 0.85);
                if (i % 2)
                    q.rect(x + a + 4, y + b - 9, 3, 1, c, 0.85);
            });
        }
        if (time === 'dusk') {
            // The match tonight.
            const g = bx + bw - 84;
            for (const [a, b, w, h] of [[0, 4, 1, 14], [26, 4, 1, 14], [0, 4, 27, 1]])
                q.rect(g + a, y + b, w, h, c, 0.8);
            for (let a = 0; a < 12; a++)
                q.set(g + 13 + Math.cos(a * 0.52) * 3, y + 14 + Math.sin(a * 0.52) * 3, lit('#ffd166', 1.1), 0.9);
        }
        else
            for (let i = 0; i < (bw > 220 ? 3 : 1); i++) {
                const a = bx + bw - (bw > 220 ? 96 : 50) + i * 22;
                for (let l = 0; l < 5; l++)
                    q.rect(a + l * 3, y + 1, 1, 16, c, 0.5);
                for (let l = 0; l < 5; l++)
                    q.rect(a, y + 1 + l * 4, 13, 1, c, 0.5);
                for (let l = 0; l < 3; l++)
                    q.rect(a + ((l * 5 + i * 4) % 4) * 3, y + 2 + ((l + i) % 4) * 4, 2, 2, lit(['#ffd166', '#f28aa0', '#8fd6c8'][i], 1.1));
            }
    });
    // And while somebody is: the song itself, in chalk, the low notes at the left.
    const columns = Math.floor((bw - 54) / 6);
    live.push((q, m) => {
        if (!m.on)
            return;
        for (let i = 0; i < columns; i++) {
            const high = Math.round(1 + bar(m, i, columns) * 23);
            const c = mix(['#ffd166', '#f4f0e6', '#8fd6c8', '#f28aa0'].map(hex)[Math.floor((i / columns) * 4)], lit('#ffffff'), 0.15);
            for (let j = 0; j < high; j++)
                for (let a = 0; a < 5; a++)
                    q.set(bx + 25 + i * 6 + a, 101 - j, c, (j === high - 1 ? 0.95 : 0.6) - (speck(i * 7 + a, j, 51) > 0.82 ? 0.3 : 0));
        }
    });
    // A metronome waits at the end of the ledge (its arm moves: drawClassroom).
    paint(p, poly([[bx + bw - 24, 104], [bx + bw - 20, 81], [bx + bw - 12, 81], [bx + bw - 8, 104]]), ramp('#8a4f33'), { sh: 2, hi: 1 });
    p.rect(bx + bw - 18, 86, 5, 13, hex('#efe0c0'));
    zone('metronome', 'poke', bx + bw - 27, 78, 24, 28);
    // The cup they won, at the other.
    const cup = (q, r) => {
        paint(q, blob([[bx + 5, 87], [bx + 16, 87], [bx + 14, 95], [bx + 7, 95]]), r, { sh: 2, hi: 1 });
        q.rect(bx + 9, 95, 3, 4, r[1]);
        q.rect(bx + 6, 99, 9, 3, hex('#3b2f3a'));
        for (const x of [bx + 3, bx + 17])
            q.rect(x, 88, 1, 4, r[1]);
    };
    cup(p, ramp('#e3ab3a'));
    zone('cup', 'poke', bx, 83, 20, 21);
    live.push((q, m) => {
        const s = m.since('cup');
        const a = Math.max(m.highs * (0.5 + 0.5 * Math.sin(m.clock * 5)), s < 2 ? 1 - s / 2 : 0);
        if (a < 0.08)
            return;
        const [x, y] = [bx + 8 + (s < 2 ? s * 4 : 0), 90];
        for (let i = -6; i <= 6; i++) {
            screen(q, x + i, y, [255, 246, 200], a * (1 - Math.abs(i) / 7));
            screen(q, x, y + i, [255, 246, 200], a * (1 - Math.abs(i) / 7));
        }
        if (s < 2)
            for (let i = 0; i < 16; i++)
                q.rect(bx + 10 + (speck(i, 1, 61) - 0.5) * 60 * Math.min(1, s * 1.6), 88 - Math.sin(Math.min(1, s / 1.6) * Math.PI) * 26 * speck(i, 2, 61) + s * s * 5, 2, 2, lit(col(i), 1.2), 1 - s / 2);
    });
    // Chime bars on a rail, all along under the board: each has its note.
    const bars = Math.floor(bw / 9);
    for (let i = 0; i < bars; i++)
        p.rect(bx + 1 + i * 9, 111, 7, 1, INK, 0.5);
    zone('chimes', 'poke', bx, 109, bw, 14);
    live.push((q, m) => {
        const s = m.since('chimes');
        for (let i = 0; i < bars; i++) {
            const u = i / Math.max(1, bars - 1);
            const run = s < 1.6 ? Math.max(0, 1 - Math.abs(s * 1.1 - u) * 6) : 0;
            const on = Math.max(run, m.on ? Math.max(0, m.mids * 1.25 - 0.18) * (mod(i * 5 + m.near * 3, 7) < 3 ? 1 : 0.12) : 0);
            const c = ramp(lit(mix(vivid(col(i), 0.58), hex('#e8e0d0'), 0.15)));
            const h = 8 - Math.round(u * 3);
            q.rect(bx + 1 + i * 9, 112, 7, h, c[2]);
            q.rect(bx + 1 + i * 9, 112, 7, 1, c[3]);
            q.rect(bx + 7 + i * 9, 112, 1, h, c[1]);
            if (on > 0.1) {
                q.rect(bx + 1 + i * 9, 112, 7, h, [255, 250, 226], Math.min(0.9, on));
                screen(q, bx + 4 + i * 9, 111, [255, 240, 190], on * 0.8);
            }
        }
    });
    // --- the back door, and Band Camp ------------------------------------------------------------
    const DOOR = 42;
    const post = ramp('#8a5a36');
    const doorway = (d) => ({ x: d.x + 4, y: DOOR + 4, w: d.w - 8, h: FOOT - DOOR - 4 });
    const jamb = (d, r) => {
        paint(p, box(d.x, DOOR, 4, FOOT - DOOR), r, { sh: 1, hi: 1 });
        paint(p, box(d.x + d.w - 4, DOOR, 4, FOOT - DOOR), r, { sh: 1, hi: 1 });
        paint(p, box(d.x - 2, DOOR - 2, d.w + 4, 6), r, { sh: 2, hi: 1 });
    };
    /** A board hung over a door: what's behind it. */
    const sign = (d, words, wood, ink) => {
        for (const x of [d.x + 7, d.x + d.w - 8])
            p.line(x, 14, x, 21, INK);
        paint(p, box(d.x - 1, 20, d.w + 2, 17), ramp(wood), { sh: 3, hi: 1 });
        for (const x of [d.x + 2, d.x + d.w - 4])
            p.rect(x, 22, 2, 2, hex('#f0d35c'));
        const big = textWidth(words) * 2 <= d.w - 6 ? 2 : 1;
        const x = d.x + Math.round((d.w - textWidth(words) * big) / 2);
        bigText(p, x + 1, big > 1 ? 25 : 27, words, INK, big, 0.5);
        bigText(p, x, big > 1 ? 24 : 26, words, hex(ink), big);
        // (A little light of its own, so that it can always be read.)
        if (time !== 'day')
            lights.push({ x: d.x + d.w / 2, y: f.top + 28, rx: d.w * 0.8, ry: 22, col: [255, 226, 170], a: time === 'dawn' ? 0.6 : 1 });
    };
    const open = o.camp !== false;
    {
        const d = plan.camp;
        const { x, y, w, h } = doorway(d);
        const end = y + h;
        const lake = y + Math.round(h * 0.44);
        const shore = lake + 15;
        if (open) {
            const fire = [x + w * 0.6, shore + 29];
            outside(x, y, w, h, (q) => {
                ditherSky(q, x, y, w, lake - y, k.sky.map(hex), 12);
                if (time === 'night') {
                    for (let i = 0; i < w * 0.9; i++)
                        q.set(x + speck(i, 1, 71) * w, y + speck(i, 2, 71) * (lake - y - 14), [236, 236, 255], 0.4 + speck(i, 3, 71) * 0.6);
                    paint(q, ell(x + w * 0.72, y + 11, 4), ramp('#efe8d2'), { sh: 1, hi: 0, line: false });
                }
                else if (time !== 'day')
                    flat(q, ell(x + w * 0.4, lake - 7, 5), [255, 244, 214]);
                else
                    for (const [a, b, s] of [[0.2, 12, 7], [0.75, 22, 5]])
                        flat(q, ell(x + w * a, y + b, s, 3), [255, 255, 255], 0.85);
                // Mountains, the far shore, and the lake.
                const far = mix(hex(k.land), hex(k.sky[k.sky.length - 1]), 0.45);
                for (let i = 0; i < w; i++) {
                    const t = Math.round(7 + 6 * noise(i / 9, 1, 72) + 5 * Math.sin(i / 11));
                    for (let j = 0; j < t; j++)
                        q.set(x + i, lake - 1 - j, mix(far, hex(k.sky[k.sky.length - 1]), (1 - j / t) * 0.4));
                }
                for (let i = 0; i < w; i += 3)
                    for (let j = 0; j < 4 + speck(i, 5, 72) * 4; j++)
                        q.rect(x + i + (j >> 2), lake - 1 - j, Math.max(1, 3 - (j >> 1)), 1, hex(k.leaf));
                for (let j = 0; j < shore - lake; j++)
                    for (let i = 0; i < w; i++)
                        q.set(x + i, lake + j, mix(mix(hex(k.sky[1]), hex(k.sky[k.sky.length - 1]), 0.5), hex(k.sky[0]), 0.25 + (j / (shore - lake)) * 0.5));
                // The near bank, and the path up to the step.
                const bank = ramp(k.land);
                for (let j = shore; j < end; j++)
                    for (let i = 0; i < w; i++) {
                        const u = (j - shore) / (end - shore);
                        const mids = x + w * (0.3 + 0.2 * u) + Math.sin(u * 5) * 3;
                        const path = Math.abs(x + i - mids) < 2 + u * w * 0.36;
                        q.set(x + i, j, path ? tone(['#8a6f52', '#a48763', '#b89a74'].map((c) => mix(hex(c), hex(k.leaf), { dawn: 0.45, day: 0, dusk: 0.55, night: 0.8 }[time])), rough(i / 5, j / 4, 75), x + i, j) : tone([bank[1], bank[2], bank[2], bank[3]], rough(i / 4, j / 3, 74), x + i, j));
                    }
                // A tent with a lamp in it.
                const [tx, ty] = [x + w * 0.7, shore + 5];
                flat(q, poly([[tx - 9, ty + 5], [tx, ty - 9], [tx + 9, ty + 5]]), mix(hex('#e0893a'), hex(k.leaf), time === 'day' ? 0.1 : 0.35));
                flat(q, poly([[tx - 3, ty + 5], [tx, ty - 6], [tx + 3, ty + 5]]), time === 'day' ? hex('#6a3f2a') : hex('#ffe6a4'));
                pine(q, x + 4, shore + 22, 46, hex(k.leaf));
                pine(q, x + w + 1, shore + 34, 58, mix(hex(k.leaf), INK, 0.25));
                // Stones round the fire, and a log to sit on.
                for (let a = 0; a < 7; a++)
                    q.rect(fire[0] + Math.cos(a * 0.9) * 6 - 1, fire[1] + Math.sin(a * 0.9) * 2.4, 2, 2, mix(hex('#8d8794'), hex(k.leaf), time === 'day' ? 0 : 0.4));
                q.line(fire[0] - 4, fire[1], fire[0] + 4, fire[1] - 2, hex('#5a3a2a'));
                if (time === 'dawn')
                    for (let j = lake - 4; j < shore + 14; j++)
                        for (let i = 0; i < w; i++)
                            if (bayer(x + i, j) < 0.75 * noise(i / 9, j / 4, 77))
                                q.set(x + i, j, [240, 226, 232], 0.6);
            });
            zone(DOORS.camp, 'poke', d.x - 2, 19, d.w + 4, FOOT - 19);
            through(x, y, w, h, (q, m, hovered) => {
                // Light on the water.
                for (let j = lake + 1; j < shore; j += 2)
                    for (let i = 0; i < w; i++)
                        if (Math.sin(i * 0.55 + j * 2.1 + m.clock * 1.3) > 0.86 - m.mids * 0.35)
                            q.set(x + i, j, time === 'night' ? [170, 190, 255] : [255, 250, 230], 0.55);
                const near = hovered === DOORS.camp;
                if (time === 'night' || time === 'dusk' || near) {
                    // The fire: it leaps with the low notes.
                    const tall = 5 + m.bass * 6 + (near ? 4 : 0) + Math.sin(m.clock * 9) * 1.2;
                    glowAt(q, fire[0], fire[1] - 3, 17 + Math.round(m.bass * 6), 15 + Math.round(m.bass * 5), [255, 150, 70], 0.75);
                    for (let i = -4; i <= 4; i++) {
                        const t = tall * (1 - Math.abs(i) / 5) * (0.75 + 0.25 * Math.sin(m.clock * 11 + i * 2.3));
                        for (let j = 0; j < t; j++)
                            q.set(fire[0] + i, fire[1] - 1 - j, j < t * 0.4 ? [255, 236, 150] : j < t * 0.75 ? [255, 166, 66] : [226, 84, 44]);
                    }
                    for (let i = 0; i < 4; i++) {
                        const rise = mod(m.clock * 0.45 + i * 0.27, 1);
                        q.set(fire[0] + Math.sin(m.clock * 2 + i * 2) * 4 * rise, fire[1] - 8 - rise * 34, [255, 190, 100], 1 - rise);
                    }
                }
                else {
                    // Smoke, from last night's.
                    for (let i = 0; i < 9; i++) {
                        const rise = mod(m.clock * 0.12 + i / 9, 1);
                        q.rect(fire[0] - 1 + Math.sin(rise * 6 + m.clock * 0.6) * 3 * rise, fire[1] - 3 - rise * 38, 2, 2, [236, 232, 236], 0.42 * (1 - rise));
                    }
                }
                if (time === 'night' || time === 'dusk')
                    for (let i = 0; i < 9; i++) {
                        const [a, b] = [m.clock * (0.12 + speck(i, 1, 81) * 0.1) + i * 2.4, m.clock * 0.17 + i * 1.3];
                        const on = m.on ? (mod(m.near + i, 2) ? m.pulse : 0.25) + m.highs * 0.5 : 0.5 + 0.5 * Math.sin(m.clock * 1.6 + i * 2);
                        if (on > 0.15)
                            q.rect(x + w * (0.5 + 0.46 * Math.sin(a)), lake + 26 + Math.sin(b) * 26, 2, 2, [226, 255, 130], Math.min(1, on));
                    }
            });
            // The door itself, swung out against the frame.
            paint(p, poly([[x, y], [x + Math.max(5, w * 0.17), y + 5], [x + Math.max(5, w * 0.17), end - 1], [x, end]]), ramp('#a8452f'), { sh: 1, hi: 1 });
            p.rect(x + 1, y + 58, 2, 3, hex('#f0d35c'));
            if (time === 'dusk' || time === 'night')
                lights.push({ x: d.x + d.w / 2, y: f.top + FOOT + 14, rx: 70, ry: 60, col: [255, 150, 80], a: 0.4 });
            else
                lights.push({ x: d.x + d.w / 2 + 14, y: f.top + FOOT + 20, rx: 74, ry: 74, col: k.sun, a: k.sunA });
        }
        else {
            const leaf = ramp('#a8452f');
            paint(p, box(x, y, w, h), leaf, { sh: 3, hi: 1 });
            for (const [a, b] of [[y + 8, 34], [y + 50, h - 58]])
                paint(p, box(x + 6, a, w - 12, b), ramp(leaf[1]), { sh: 2, hi: 1 });
            flat(p, ell(x + w - 5, y + 47, 2), hex('#f0d35c'));
            zone('door-shut', 'poke', d.x, 38, d.w, FOOT - 38);
            live.push((q, m) => {
                const s = m.since('door-shut');
                // Knock, knock.
                if (s < 1.2)
                    for (const [i, j] of [[0, 0], [1, 0.22]])
                        if (s > j)
                            for (let a = -5; a <= 5; a += 5)
                                q.line(x + w / 2 + a, y + 40 - 4 - i * 2, x + w / 2 + a * 1.8, y + 40 - 11 - i * 5, [255, 244, 210], 1 - s / 1.2);
            });
        }
        jamb(d, post);
        paint(p, box(d.x - 2, FOOT - 3, d.w + 4, 4), ramp('#6f6a72'), { sh: 1, hi: 1 });
        sign(d, 'CAMP', '#6a8a4a', '#fff2c4');
    }
    // --- the stairs, up to where the stars are ------------------------------------------------------
    {
        const d = plan.stars;
        const { x, y, w, h } = doorway(d);
        const end = y + h;
        const sill = y + Math.round(h * 0.36);
        /** Half as wide as it is here, by how far up the stairs: 0 at the foot, 1 at the top. */
        const half = (u) => w * (0.5 - 0.23 * u);
        const steps = 9;
        outside(x, y, w, h, (q) => {
            const night = ['#0b0a26', '#15123c', '#221c5a', '#2f2672'].map(hex);
            for (let j = 0; j < h; j++)
                for (let i = 0; i < w; i++)
                    q.set(x + i, y + j, tone(night, 0.18 + (j / h) * 0.55 + (rough(i / 7, j / 9, 91) - 0.5) * 0.5, x + i, y + j));
            // The way out at the top: the Milky Way, right across it.
            const [l, r] = [x + w / 2 - half(1), x + w / 2 + half(1)];
            for (let j = y + 3; j < sill; j++)
                for (let i = Math.round(l); i < r; i++) {
                    const milk = Math.exp(-(((i - l) / (r - l) - 0.2 - ((j - y) / (sill - y)) * 0.6) ** 2) * 14) * rough(i / 5, j / 5, 93);
                    q.set(i, j, tone([[7, 9, 34], [16, 18, 62], [52, 44, 112], [118, 92, 166]], milk * 1.15, i, j));
                    if (speck(i, j, 95) > 0.93 - milk * 0.12)
                        q.set(i, j, [240, 240, 255], 0.5 + speck(i, j, 96) * 0.5);
                }
            paint(q, box(Math.round(l) - 2, sill - 1, Math.round(r - l) + 4, 3), ramp('#4b4290'), { sh: 1, hi: 1 });
            for (let i = steps - 1; i >= 0; i--) {
                const [u0, u1] = [i / steps, (i + 1) / steps];
                const at = (u) => end - (end - sill - 2) * (1 - (1 - u) ** 1.35);
                const [y0, y1] = [at(u0), at(u1)];
                const r1 = ramp(mix(hex('#4a4392'), hex('#2b2560'), u0 * 0.5));
                for (let j = Math.round(y1); j < y0; j++) {
                    const v = (j - y1) / Math.max(1, y0 - y1);
                    const wide = half(u0 + (u1 - u0) * (1 - v));
                    q.rect(x + w / 2 - wide, j, wide * 2, 1, v < 0.42 ? r1[3] : r1[1]);
                }
                q.rect(x + w / 2 - half(u1), y1, half(u1) * 2, 1, r1[4]);
            }
            // A chart of them, pinned to the wall on the way.
            for (const [a, b] of [[0.06, 0.5], [0.1, 0.58], [0.05, 0.66], [0.94, 0.54], [0.91, 0.64]])
                q.set(x + w * a, y + h * b, [255, 230, 150]);
        });
        zone(DOORS.stars, 'poke', d.x - 2, 19, d.w + 4, FOOT - 19);
        through(x, y, w, h, (q, m, hovered) => {
            const near = hovered === DOORS.stars;
            const [l, r] = [x + w / 2 - half(1), x + w / 2 + half(1)];
            // They come out brighter for the high notes, and all at once for somebody at the door.
            for (let i = 0; i < 16; i++) {
                const [a, b] = [l + 1 + speck(i, 1, 97) * (r - l - 2), y + 5 + speck(i, 2, 97) * (sill - y - 9)];
                const on = Math.min(1, 0.25 + 0.3 * Math.sin(m.clock * (1 + speck(i, 3, 97)) + i * 2) + m.highs * 0.8 + (near ? 0.5 : 0));
                if (on < 0.2)
                    continue;
                const c = i % 3 ? [255, 255, 255] : [255, 226, 150];
                q.set(a, b, c, on);
                if (on > 0.6)
                    for (const [i2, j2] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
                        q.set(a + i2, b + j2, c, (on - 0.6) * 1.6);
            }
            // Lanterns up the wall, one for each few steps.
            for (let i = 0; i < 5; i++) {
                const u = (i + 0.6) / 5;
                const [a, b] = [x + w / 2 - half(u) - 1, end - 26 - (end - sill - 16) * (1 - (1 - u) ** 1.35)];
                const on = 0.55 + (m.on ? (mod(m.near, 5) === i ? 0.45 * m.pulse : 0) : 0) + (near ? 0.35 : 0);
                glowAt(q, a, b, 7, 7, [255, 206, 130], 0.55 * on);
                q.rect(a - 1, b - 1, 2, 3, [255, 236, 170], Math.min(1, on + 0.2));
            }
            const s = m.since('telescope');
            if (s < 1.6) {
                // One falls.
                const u = s / 1.1;
                for (let i = 0; i < 12; i++)
                    q.set(l + (u * 1.4 - 0.1) * (r - l) - i, y + 4 + u * 26 - i * 0.7, [255, 255, 255], (1 - i / 12) * (u < 1 ? 1 : 0));
            }
        });
        jamb(d, ramp('#4d5a8a'));
        sign(d, 'STARS', '#2c3170', '#ffe6a4');
        lights.push({ x: d.x + d.w / 2, y: f.top + FOOT + 10, rx: 64, ry: 60, col: [120, 120, 255], a: time === 'day' ? 0.22 : 0.5 });
        // The telescope. Its cover's off when it's of any use.
        const stand = plan.tight ? [d.x + d.w * 0.58, 112 - up] : [d.x + d.w + 6, 114 - up];
        paint(p, limb([[stand[0], stand[1]], [stand[0] - 7, FOOT + 5]], [1.2, 0.8]), ramp('#6a4630'), { sh: 0 });
        paint(p, limb([[stand[0], stand[1]], [stand[0] + 8, FOOT + 4]], [1.2, 0.8]), ramp('#6a4630'), { sh: 0 });
        paint(p, limb([[stand[0], stand[1]], [stand[0] + 1, FOOT + 8]], [1.2, 0.8]), ramp('#8a5f40'), { sh: 0 });
        zone('telescope', 'poke', stand[0] - 16, stand[1] - 20, 34, 30);
        const covered = time === 'day' || time === 'dawn';
        const brass = ramp(lit('#e0a63e', 1.1));
        const cloth = ramp(lit(mix(col(3), hex('#d8cdb8'), 0.55)));
        live.push((q, m) => {
            const s = m.since('telescope');
            const a = -0.62 + (s < 3 ? Math.sin(Math.min(1, s / 3) * Math.PI) * 0.55 : 0) + (m.on ? swing(m.t, 4) * 0.04 : 0);
            const at = (u, v) => [stand[0] + Math.cos(a) * u - Math.sin(a) * v, stand[1] - 2 + Math.sin(a) * u + Math.cos(a) * v];
            paint(q, poly([at(-13, -2), at(4, -2.6), at(4, 2.6), at(-13, 2)]), brass, { sh: 1, hi: 1 });
            paint(q, poly([at(3, -3.6), at(18, -4.4), at(18, 4.4), at(3, 3.6)]), brass, { sh: 2, hi: 1 });
            paint(q, poly([at(-16, -1.4), at(-12, -1.4), at(-12, 1.4), at(-16, 1.4)]), ramp(lit('#4a3a44')), { sh: 0 });
            if (covered && s > 3) {
                // A dust sheet over it: it hangs straight down, whichever way the thing points.
                const [a0, b0] = [at(-9, -3), at(20, -6)];
                paint(q, poly([a0, b0, [b0[0] + 2, b0[1] + 3], [b0[0] + 1, b0[1] + 20], [b0[0] - 7, b0[1] + 17], [b0[0] - 14, b0[1] + 25], [a0[0] + 2, a0[1] + 10], [a0[0] - 2, a0[1] + 13]]), cloth, { sh: 2, hi: 1 });
                for (const u of [0.35, 0.62, 0.82])
                    q.line(a0[0] + (b0[0] - a0[0]) * u, a0[1] + (b0[1] - a0[1]) * u + 4, a0[0] + (b0[0] - a0[0]) * u, a0[1] + (b0[1] - a0[1]) * u + 14, cloth[1]);
            }
            else {
                const shine = Math.max(m.highs * 0.7, s < 2 ? 1 - s / 2 : 0);
                for (let i = -4; i <= 4; i++)
                    screen(q, ...at(17, i), [220, 235, 255], shine);
            }
        });
    }
    // --- windows --------------------------------------------------------------------------------------
    plan.windows.forEach((x, i) => {
        const [y, w, h] = [22, WINDOW_W, 84];
        const land = ramp(k.land);
        outside(x, y, w, h, (q) => {
            ditherSky(q, x, y, w, h, k.sky.map(hex), 12);
            if (time === 'night') {
                for (let s = 0; s < 34; s++)
                    q.set(x + speck(s, i, 101) * w, y + speck(s, i, 102) * 50, [236, 236, 255], 0.4 + speck(s, i, 103) * 0.6);
                if (i === 0)
                    paint(q, ell(x + 50, 45, 8), ramp('#efe8d2'), { sh: 3, hi: 0, line: false });
            }
            else {
                if (i === 0)
                    flat(q, ell(x + 20, time === 'day' ? 44 : 72, time === 'day' ? 6 : 9), [255, 250, 222]);
                for (const [a, b, s] of [[0.7, 34, 10], [0.52, 38, 7], [0.16, 56, 8]])
                    flat(q, ell(x + w * a + i * 5, y + b - 14, s, s * 0.36), mix([255, 255, 255], hex(k.sky[1]), time === 'day' ? 0.1 : 0.45), 0.9);
            }
            // Hills, a street of houses, and the school field.
            for (let a = 0; a < w; a++) {
                const t = 79 - 6 * noise((a + i * 60) / 19, 2, 105) - 4 * Math.sin((a + i * 40) / 23);
                for (let b = Math.round(t); b < y + h; b++)
                    q.set(x + a, b, mix(land[2], hex(k.sky[k.sky.length - 1]), 0.42));
            }
            for (let n = 0; n < 5; n++) {
                const [a, t] = [x + n * 15 - 3 + i * 4, 82 - Math.round(speck(n, i, 107) * 5)];
                const wall = mix(hex(['#c98a6a', '#d8c39a', '#a8b0b8', '#c9a0a0'][(n + i) % 4]), hex(k.leaf), time === 'day' ? 0.12 : time === 'dawn' ? 0.45 : 0.72);
                q.rect(a, t, 11, 92 - t, wall);
                flat(q, poly([[a - 1, t], [a + 5, t - 5], [a + 12, t]]), mix(wall, INK, 0.45));
                if (time === 'night' || time === 'dusk')
                    for (const c of [2, 7])
                        if (speck(n, c + i, 108) > 0.35)
                            q.rect(a + c, t + 3, 2, 3, hex('#ffcf7a'));
            }
            for (let b = 90; b < y + h; b++)
                for (let a = 0; a < w; a++)
                    q.set(x + a, b, mod(a + b * 2, 24) < 12 ? tone([land[2], mix(land[2], land[3], time === 'night' ? 0.25 : 0.7)], rough(a / 5, b / 3, 109), x + a, b) : tone([mix(land[1], land[2], 0.4), land[2]], rough(a / 5, b / 3, 109), x + a, b));
            q.rect(x, 97, w, 1, [250, 248, 236], time === 'night' ? 0.25 : 0.6);
            // A big tree, close by.
            const tree = blob([[x + 54, 92], [x + 42, 84], [x + 44, 68], [x + 57, 58], [x + 71, 64], [x + 74, 84], [x + 64, 92]]);
            if (i % 2 === 0) {
                q.rect(x + 57, 88, 4, 16, mix(hex('#6a4630'), hex(k.leaf), time === 'day' ? 0.1 : 0.6));
                const lf = ramp(k.leaf);
                for (let b = tree.y; b < tree.y + tree.h; b++)
                    for (let a = tree.x; a < tree.x + tree.w; a++)
                        if (tree.has(a, b))
                            q.set(a, b, tone([lf[1], lf[2], lf[2], lf[3]], rough(a / 4, b / 4, 111) + (time === 'night' ? -0.1 : 0.06 - (b - 74) * 0.008), a, b));
            }
            else
                for (const [a, b, c, d] of [[46, 78, 1, 22], [64, 78, 1, 22], [46, 78, 19, 1]])
                    q.rect(x + a, b, c, d, [250, 250, 244], 0.9);
            if (time === 'dawn')
                for (let b = 74; b < y + h; b++)
                    for (let a = 0; a < w; a++)
                        if (bayer(x + a, b) < 0.9 * noise(a / 15, b / 5, 113 + i))
                            q.set(x + a, b, [244, 226, 230], 0.65);
            if (time === 'dusk') {
                // Lights up over the field.
                q.rect(x + 12, 52, 1, 46, INK);
                q.rect(x + 8, 49, 9, 4, hex('#3a3040'));
            }
        });
        const blind = `blind-${i}`;
        const usual = time === 'dawn' ? 58 : time === 'night' ? 30 : i % 2 ? 24 : 12;
        const down = is(blind) ? usual : usual > 40 ? 9 : 66;
        through(x, y, w, h, (q, m) => {
            if (time === 'day')
                for (let n = 0; n < 4; n++) {
                    // Break: somebody's always it.
                    const run = m.clock * (0.32 + 0.05 * n) + n * 1.9 + i;
                    const [a, b] = [x + 26 + Math.sin(run) * 21 + n * 2, 98 + n * 1.6];
                    const hop = Math.abs(Math.sin(m.clock * 6 + n * 2)) * 1.6;
                    q.rect(a, b - 5 - hop, 3, 4, hex(['#d8344e', '#ffd166', '#3f6fb8', '#f4f0e6'][n]));
                    q.rect(a, b - 8 - hop, 3, 3, hex(['#e8b48c', '#8a5a3c', '#f0c8a4', '#6a4230'][n]));
                    q.rect(a + (Math.sin(m.clock * 12 + n) > 0 ? 0 : 2), b - 1, 1, 2, INK);
                }
            if (time === 'day')
                q.rect(x + 30 + Math.sin(m.clock * 0.9 + i) * 16, 93 - Math.abs(Math.sin(m.clock * 2.4)) * 9, 2, 2, [255, 255, 255]);
            if (time === 'dusk') {
                const on = 0.7 + 0.3 * m.mids;
                q.rect(x + 9, 50, 7, 2, [255, 250, 220]);
                glowAt(q, x + 12, 51, 20, 15, [255, 244, 200], 0.8 * on);
                beam(q, [[x + 9, 52], [x + 16, 52], [x + 52, 106], [x - 4, 106]], [255, 244, 206], 0.4 * on, 0.5);
            }
            if (time === 'night')
                for (let n = 0; n < 8; n++) {
                    const on = 0.35 + 0.3 * Math.sin(m.clock * 1.4 + n * 2) + m.highs * 0.6;
                    if (on > 0.4)
                        for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]])
                            q.set(x + 6 + speck(n, i, 115) * (w - 12) + a, 28 + speck(n, i, 116) * 34 + b, [240, 244, 255], a || b ? on * 0.5 : on);
                }
            // The panes shake with the bass: what's reflected in them shifts.
            for (const [a, b] of [[10, 0], [44, 1]])
                for (let j = 0; j < 40; j++)
                    for (let t = 0; t < 4; t++) {
                        const off = Math.round(m.bass * 5 * (m.on ? 0.4 + 0.6 * m.pulse : 1));
                        q.set(x + a + 16 - j * 0.4 + t + off, y + 6 + j + b * 38, [255, 255, 255], 0.1 + 0.2 * m.bass);
                    }
        });
        const fr = ramp('#f0e6d2');
        for (const [a, b, c, e] of [[x - 6, 16, w + 12, 7], [x - 6, 105, w + 12, 5], [x - 6, 16, 7, 94], [x + w - 1, 16, 7, 94], [x + w / 2 - 1, 22, 3, 84], [x, 60, w, 3]])
            paint(p, box(a, b, c, e), fr, { sh: 1, hi: 1 });
        // A blind, let down so far; and its cord.
        const slat = ramp('#d8c39a');
        for (let b = 22; b < 22 + down; b += 3) {
            p.rect(x, b, w, 2, slat[2]);
            p.rect(x, b, w, 1, slat[3], 0.6);
            p.rect(x, b + 2, w, 1, slat[0]);
        }
        p.rect(x, 22 + down, w, 2, slat[1]);
        p.line(x + w - 8, 22 + down, x + w - 8, Math.min(100, 32 + down), slat[4]);
        zone(blind, 'flip', x, 20, w, 78);
        paint(p, box(x - 10, 110, w + 20, 5), fr, { sh: 2, hi: 1 });
        if (i % 2 === 0)
            plant(p, x + 13, 111, 17, hex('#c96f4a'), hex('#4f9a62'), i + 2);
        lights.push({ x: x + 35, y: f.top + 170, rx: 190, ry: 150, col: k.sun, a: k.sunA * (down > 40 ? 0.45 : 1) });
    });
    // --- what's hung and stood along it ----------------------------------------------------------------
    const lowLive = (d) => live.push((q, m, h) => {
        q.oy -= up;
        d(q, m, h);
        q.oy += up;
    });
    const low = (draw) => {
        p.oy = f.top - up;
        draw();
        p.oy = f.top;
    };
    const poster = (x, y, i) => {
        const [c1, c2] = [ramp(col(i)), ramp(col(i + 1))];
        paint(p, box(x, y, 30, 42), c1, { sh: 0, hi: 0 });
        if (i % 4 === 0) {
            paint(p, ell(x + 15, y + 17, 10), c2, { sh: 4, hi: 2 });
            flat(p, ell(x + 15, y + 17, 3), c1[0]);
        }
        else if (i % 4 === 1)
            for (let q = 0; q < 5; q++)
                p.rect(x + 4 + q * 5, y + 30 - ((q * 7) % 17) - 6, 3, ((q * 7) % 17) + 6, c2[2 + (q % 3)]);
        else if (i % 4 === 2)
            paint(p, poly([[x + 17, y + 4], [x + 8, y + 19], [x + 14, y + 19], [x + 11, y + 32], [x + 23, y + 14], [x + 16, y + 14], [x + 21, y + 4]]), c2, { sh: 2, hi: 1 });
        else
            for (let q = 0; q < 3; q++)
                paint(p, poly([[x + 3 + q * 5, y + 30], [x + 10 + q * 5, y + 9 + q * 4], [x + 17 + q * 5, y + 30]]), ramp(col(i + q + 1)), { sh: 2, hi: 0 });
        p.rect(x + 4, y + 35, 22, 1, [250, 244, 230]);
        p.rect(x + 7, y + 38, 16, 1, [250, 244, 230], 0.7);
        for (const [a, b] of [[1, 1], [27, 1]])
            p.rect(x + a, y + b, 2, 2, hex('#f0d35c'));
    };
    const things = {
        lockers: { w: 47, draw: (x) => {
                low(() => {
                    for (let q = 0; q < 3; q++) {
                        const lk = ramp(q % 2 ? '#d9774a' : '#e0a04a');
                        paint(p, box(x + q * 15, 88, 15, 84), lk, { sh: 2, hi: 1 });
                        for (let j = 0; j < 3; j++)
                            p.rect(x + q * 15 + 4, 94 + j * 3, 7, 1, lk[0]);
                        p.rect(x + q * 15 + 11, 128, 2, 5, lk[0]);
                        for (let j = 0; j < 9; j++)
                            p.set(x + q * 15 + 2 + speck(j, q, 121) * 11, 90 + speck(j, q, 122) * 78, lk[j % 2 ? 1 : 3]);
                        if (q === 1)
                            p.rect(x + q * 15 + 4, 112, 7, 7, col(2));
                        if (q === 0)
                            p.rect(x + 3, 142, 6, 9, col(4));
                    }
                    paint(p, blob([[x + 1, 88], [x + 3, 74], [x + 17, 72], [x + 25, 78], [x + 38, 78], [x + 40, 88]]), ramp('#3a3448'), { sh: 3, hi: 1 });
                });
                const id = `locker-${Math.round(x)}`;
                zone(id, 'poke', x, 88 - up, 45, 84);
                const coat = blob([[x + 34, 102], [x + 41, 102], [x + 43, 132], [x + 33, 132]]);
                const cr = ramp(lit(col(1)));
                lowLive((q2, m) => {
                    const s = m.since(id);
                    if (s > 3.4)
                        return;
                    // One swings open on what's inside: a coat, and a stack of music.
                    const swung = Math.min(1, s * 4, (3.4 - s) * 4);
                    q2.rect(x + 31, 90, 13, 80, lit('#3a2a30'));
                    q2.rect(x + 32, 100, 11, 1, lit('#c9ced8'));
                    paint(q2, coat, cr, { sh: 2 });
                    for (let j = 0; j < 6; j++)
                        q2.rect(x + 32, 164 - j * 3, 11, 2, lit(j % 2 ? '#f4efe2' : col(j)));
                    q2.rect(x + 45, 89, Math.max(2, 13 * swung), 82, lit('#c98a3a'));
                });
            } },
        shelf: { w: 48, draw: (x) => {
                low(() => {
                    paint(p, box(x, 90, 48, 82), ramp('#a9683a'), { sh: 3, hi: 1 });
                    const q = rng(x + 9);
                    for (const y of [94, 120, 146]) {
                        p.rect(x + 4, y, 40, 22, hex('#5a3530'));
                        for (let u = x + 5; u < x + 42;) {
                            const [w, h] = [2 + Math.floor(q() * 4), 12 + Math.floor(q() * 8)];
                            const cc = ramp(accents[Math.floor(q() * accents.length)]);
                            if (u + w < x + 44 && q() > 0.08) {
                                p.rect(u, y + 22 - h, w, h, cc[2]);
                                p.rect(u, y + 22 - h, 1, h, cc[3]);
                                p.rect(u + w - 1, y + 22 - h, 1, h, cc[1]);
                            }
                            u += w;
                        }
                    }
                    p.rect(x + 14, 89, 9, 2, hex('#b8862a'));
                    paint(p, box(x + 29, 77, 18, 13), ramp('#d8c39a'), { sh: 2 });
                    p.text(x + 31, 81, 'MICS', INK);
                });
                const id = `globe-${Math.round(x)}`;
                zone(id, 'poke', x + 5, 68 - up, 26, 24);
                const g = ell(x + 18, 80, 9);
                const sea = ramp(lit('#5a9ad0'));
                lowLive((q2, m) => {
                    const s = m.since(id);
                    const spun = m.clock * 3 + (s < 3 ? 84 * (1 - (1 - s / 3) ** 2) : 0);
                    paint(q2, g, sea, { sh: 3, hi: 2 });
                    for (let q = 0; q < 4; q++) {
                        const [lx, ly] = [Math.round(x + 4 + mod(q * 11 + spun, 28)), 76 + ((q * 5) % 9)];
                        for (let j = -3; j < 4; j++)
                            for (let i = -3; i < 4; i++)
                                if (i * i + j * j < 9 && g.has(lx + i - 1, ly + j) && g.has(lx + i + 1, ly + j + 1))
                                    q2.set(lx + i, ly + j, lit('#6fae6a'));
                    }
                });
            } },
        piano: { w: 84, draw: (x) => {
                low(() => {
                    const pn = ramp('#7a3f36');
                    paint(p, box(x, 118, 82, 54), pn, { sh: 4, hi: 2 });
                    paint(p, box(x - 2, 115, 86, 5), pn, { sh: 1, hi: 1 });
                    for (let j = 122; j < 134; j++)
                        for (let i = 4; i < 78; i++)
                            if (noise((x + i) / 9, j / 2, 131) > 0.62)
                                p.set(x + i, j, pn[1]);
                    paint(p, box(x - 2, 137, 86, 12), pn, { sh: 2, hi: 1 });
                    p.rect(x + 2, 139, 78, 6, [246, 240, 226]);
                    for (let q = 0; q < 26; q++) {
                        p.rect(x + 2 + q * 3, 139, 1, 6, [186, 176, 184]);
                        if (![2, 6, 9, 13, 16, 20, 23].includes(q))
                            p.rect(x + 3 + q * 3, 139, 2, 4, INK);
                    }
                    paint(p, poly([[x + 28, 135], [x + 30, 121], [x + 41, 123], [x + 52, 121], [x + 54, 135]]), ramp('#f4efe2'), { sh: 1 });
                    for (let q = 0; q < 4; q++)
                        for (const a of [32, 43])
                            p.rect(x + a, 124 + q * 3, 8, 1, INK, 0.5);
                });
                zone('piano', 'poke', x, 113 - up, 82, 58);
                lowLive((q2, m) => {
                    // Keys go down by themselves, with the song, or in a run when touched.
                    const s = m.since('piano');
                    const run = s < 1.6 ? Math.floor((s / 1.6) * 26) : -1;
                    for (let q = 0; q < 26; q++) {
                        const down = q === run || q === run - 1 || (m.on && m.mids > 0.25 && mod(q * 5 + m.near * 2, 9) < 1 + m.mids * 2.4);
                        if (down)
                            q2.rect(x + 3 + q * 3, 140, 2, 5, [255, 206, 110]);
                    }
                    if (s < 2.4)
                        for (let i = 0; i < 4; i++) {
                            const [a, b] = [x + 14 + i * 18 + Math.sin(s * 4 + i) * 3, 132 - s * 22 - i * 5];
                            q2.rect(a, b, 4, 3, lit(col(i), 1.3), 1 - s / 2.4);
                            q2.rect(a + 3, b - 8, 1, 9, lit(col(i), 1.3), 1 - s / 2.4);
                        }
                });
            } },
        amp: { w: 46, draw: (x) => {
                low(() => {
                    paint(p, box(x, 120, 44, 52), ramp('#3b3448'), { sh: 4, hi: 1 });
                    p.rect(x + 4, 132, 36, 36, hex('#231d30'));
                    for (let y = 133; y < 167; y += 2)
                        for (let q = 0; q < 18; q++)
                            p.set(x + 5 + q * 2 + ((y >> 1) & 1), y, hex('#4c4464'));
                    p.rect(x + 4, 124, 36, 5, hex('#c9a45a'));
                    for (let q = 0; q < 6; q++)
                        p.rect(x + 7 + q * 5, 125, 3, 3, INK);
                });
                const id = `amp-${Math.round(x)}`;
                zone(id, 'poke', x, 120 - up, 44, 52);
                lowLive((q2, m) => {
                    // The cone comes at you.
                    const s = m.since(id);
                    const kick = s < 0.8 ? 1 - s / 0.8 : 0;
                    const r = 8 + Math.round(7 * m.bass * (0.45 + 0.55 * m.pulse) + 6 * kick);
                    paint(q2, ell(x + 22, 150, r), ramp(lit('#5a5078', 1.2)), { sh: 2, hi: 1 });
                    flat(q2, ell(x + 22, 150, Math.max(2, r * 0.36)), lit('#8f86b4', 1.2));
                    q2.rect(x + 36, 125, 3, 3, m.pulse > 0.25 || s < 0.8 ? [255, 90, 80] : [130, 60, 60]);
                    if (s < 1)
                        for (let a = 0; a < 26; a++)
                            q2.set(x + 22 + Math.cos(a * 0.24) * (16 + s * 26), 150 + Math.sin(a * 0.24) * (16 + s * 20), [255, 236, 200], (1 - s) * 0.8);
                });
            } },
        guitar: { w: 30, draw: (x) => {
                low(() => {
                    paint(p, limb([[x + 8, 172], [x + 14, 150], [x + 20, 172]], [1, 1, 1]), ramp('#4c4058'), { sh: 0, line: false });
                    paint(p, limb([[x + 14, 142], [x + 14, 122]], [1.6, 1.4]), ramp('#5d3427'), { sh: 1 });
                    paint(p, blob([[x + 14, 138], [x + 22, 136], [x + 21, 146], [x + 26, 155], [x + 20, 165], [x + 8, 165], [x + 2, 155], [x + 7, 146], [x + 6, 136]]), ramp(col(3)), { sh: 3, hi: 2 });
                    flat(p, ell(x + 14, 152, 3), INK);
                    paint(p, box(x + 11, 116, 7, 7), ramp('#5d3427'), { sh: 1 });
                });
            } },
        drums: { w: 78, draw: (x) => {
                low(() => {
                    for (const [a, r] of [[19, 18], [57, 16]]) {
                        for (const b of [-r + 4, 0, r - 4])
                            paint(p, limb([[x + a + b * 0.8, 150], [x + a + b, 173]], [0.9, 0.9]), ramp('#8d8794'), { sh: 0 });
                        const copper = poly([[x + a - r, 134], [x + a + r, 134], [x + a + r * 0.72, 154], [x + a + r * 0.3, 161], [x + a - r * 0.3, 161], [x + a - r * 0.72, 154]]);
                        paint(p, copper, ramp('#c9703a'), { sh: 5, hi: 2 });
                        for (let i = 0; i < 12; i++)
                            p.set(x + a - r * 0.6 + speck(i, a, 141) * r * 1.2, 138 + speck(i, a, 142) * 14, hex('#f0a868'), 0.7);
                        paint(p, ell(x + a, 134, r, 4), ramp('#efe6d2'), { sh: 1, hi: 0 });
                    }
                });
                const id = `drums-${Math.round(x)}`;
                zone(id, 'poke', x, 126 - up, 76, 42);
                lowLive((q2, m) => {
                    // The skins give, and rings run out over them.
                    const s = m.since(id);
                    for (const [n, [a, r]] of [[19, 18], [57, 16]].entries()) {
                        const hit = Math.max(m.bass * (0.35 + (mod(m.near, 2) === n ? 0.65 * m.pulse : 0)), s < 1.4 && s > n * 0.25 ? 1 - (s - n * 0.25) / 1.2 : 0);
                        if (hit < 0.06)
                            continue;
                        for (let i = 0; i < 40; i++) {
                            const [cx, cy] = [Math.cos(i * 0.157), Math.sin(i * 0.157)];
                            for (const u of [0.35, 0.72])
                                q2.set(x + a + cx * r * u * (0.8 + hit * 0.3), 134 + cy * 3.4 * u, lit('#8a6a4a'), Math.min(1, hit * 1.3));
                        }
                        for (let i = 0; i < 7; i++)
                            q2.set(x + a + (speck(i, n, 143) - 0.5) * r * 1.5, 131 - hit * (4 + speck(i, n, 144) * 10), lit('#fff4dc', 1.2), hit);
                    }
                });
            } },
        cymbals: { w: 46, draw: (x) => {
                low(() => {
                    paint(p, limb([[x + 11, 172], [x + 11, 128]], [1, 0.8]), ramp('#8d8794'), { sh: 0 });
                    paint(p, limb([[x + 34, 172], [x + 34, 138]], [1, 0.8]), ramp('#8d8794'), { sh: 0 });
                    for (const a of [11, 34])
                        p.line(x + a - 6, 173, x + a + 6, 173, INK);
                });
                const id = `cymbals-${Math.round(x)}`;
                zone(id, 'poke', x - 3, 120 - up, 52, 28);
                const gold = ramp(lit('#e6b84a', 1.15));
                lowLive((q2, m) => {
                    const s = m.since(id);
                    const ring = Math.max(m.highs, s < 1.8 ? 1 - s / 1.8 : 0);
                    for (const [n, [a, b, r]] of [[11, 128, 13], [34, 138, 11]].entries()) {
                        const tilt = Math.sin(m.clock * 13 + n * 2) * ring * 3;
                        paint(q2, poly([[x + a - r, b + tilt], [x + a, b - 3], [x + a + r, b - tilt], [x + a, b + 2]]), gold, { sh: 1, hi: 1 });
                        for (let i = -r; i <= r; i += 2)
                            if (ring > 0.12)
                                screen(q2, x + a + i, b - 1 + (tilt * -i) / r, [255, 250, 214], ring * (0.4 + 0.6 * speck(i, Math.floor(m.clock * 14), 145)));
                    }
                });
            } },
        // Not put out yet, at dawn; the rest of the day, music stands.
        chairs: { w: 34, draw: (x) => {
                low(() => {
                    if (time === 'dawn')
                        for (let q = 0; q < 5; q++) {
                            const c = ramp(q % 2 ? col(1) : '#d9774a');
                            paint(p, box(x + 4 + q, 158 - q * 9, 20, 4), c, { sh: 1, hi: 1 });
                            paint(p, box(x + 21 + q, 140 - q * 9, 3, 20), c, { sh: 1 });
                            if (!q)
                                for (const a of [5, 21])
                                    p.rect(x + a, 161, 1, 12, hex('#c9ced8'));
                        }
                    else
                        for (const [q, a] of [[0, 8], [1, 23]]) {
                            p.rect(x + a, 132 + q * 5, 1, 38 - q * 5, hex('#3a3448'));
                            for (const b of [-5, 5])
                                p.line(x + a, 166, x + a + b, 173, hex('#3a3448'));
                            paint(p, poly([[x + a - 9, 134 + q * 5], [x + a - 7, 121 + q * 5], [x + a + 8, 121 + q * 5], [x + a + 10, 134 + q * 5]]), ramp('#4c4458'), { sh: 1, hi: 1 });
                            p.rect(x + a - 5, 123 + q * 5, 6, 8, [244, 239, 226]);
                            p.rect(x + a + 2, 123 + q * 5, 5, 8, [244, 239, 226]);
                        }
                });
            } },
    };
    /** Stand these along from `a` to `b`, as many as there's room for, with the slack between them. */
    const put = (a, b, order) => {
        const fits = [];
        let left = b - a;
        for (const t of order)
            if (things[t].w <= left) {
                fits.push(t);
                left -= things[t].w + 4;
            }
        const gap = Math.max(3, (left + 4) / (fits.length + 1));
        let x = a + gap;
        for (const t of fits) {
            things[t].draw(Math.round(x));
            x += things[t].w + gap;
        }
        return fits;
    };
    // Tall things go between the windows, and low ones under them.
    const walls = (from, to, windows, under, between, n0) => {
        // From the doorway outwards.
        let at = from;
        const out = to < from ? -1 : 1;
        let n = n0;
        windows.forEach((w, i) => {
            put(w - 8 + (out > 0 && !i ? 14 : 0), w + WINDOW_W + 8 + (out > 0 && !i ? 12 : 0), under[Math.min(i, under.length - 1)]);
            at = out > 0 ? w + WINDOW_W + 9 + (i ? 0 : 6) : w - 9;
            const end = windows[i + 1] !== undefined ? (out > 0 ? windows[i + 1] - 9 : windows[i + 1] + WINDOW_W + 9) : to;
            const [a, b] = out > 0 ? [at, end] : [end, at];
            if (b - a > 20) {
                const stood = put(a, b, between[Math.min(i, between.length - 1)]);
                // Pictures over whatever isn't tall.
                const high2 = stood.some((t) => t === 'lockers' || t === 'shelf');
                for (let x = a + (high2 ? 6 : 4); x + 30 <= b - 2; x += 40)
                    poster(x, high2 ? 22 : 34 + (n % 3) * 5, n++);
            }
        });
    };
    if (!plan.tight) {
        walls(plan.camp.x - 6, 3, plan.windows.filter((x) => x < mid), [['amp', 'guitar'], ['drums'], ['chairs', 'guitar']], [['lockers', 'cymbals'], ['chairs', 'amp', 'guitar']], 0);
        walls(plan.stars.x + plan.stars.w + 6, W - 3, plan.windows.filter((x) => x > mid), [['piano'], ['amp', 'guitar'], ['drums']], [['shelf', 'cymbals'], ['lockers', 'chairs']], 3);
    }
    // Under the board: the class's fish, with the drums and cymbals either side where there's room.
    const tank = [mid - 21, 126];
    low(() => {
        paint(p, box(tank[0] - 6, 151, 54, 21), ramp('#8a5a36'), { sh: 3, hi: 1 });
        for (const a of [2, 27])
            paint(p, box(tank[0] - 6 + a + 1, 155, 23, 14), ramp('#7a4e2e'), { sh: 1, hi: 1 });
        for (let y = tank[1]; y < 151; y++)
            for (let x = 0; x < 42; x++)
                p.set(tank[0] + x, y, tone(['#1f5f8a', '#2b7ba6', '#3f9cc0', '#7cc8dc'].map(hex), 0.75 - ((y - tank[1]) / 25) * 0.6 + (rough(x / 6, y / 5, 151) - 0.5) * 0.4, x, y));
        for (let x = 0; x < 42; x++)
            for (let y = 0; y < 2 + noise(x / 4, 1, 153) * 3; y++)
                p.set(tank[0] + x, 150 - y, tone(['#c9a45a', '#e0c07a', '#f0d89a'].map(hex), speck(x, y, 154), x, y));
    });
    {
        // (It has a light of its own.)
        ownLight(tank[0], tank[1] - up, 42, 25);
        lights.push({ x: mid, y: f.top + 140 - up, rx: 56, ry: 40, col: [90, 190, 230], a: time === 'day' ? 0.15 : 0.6 });
        zone('fish', 'poke', tank[0] - 4, tank[1] - 4 - up, 50, 28);
        lowLive((q, m) => {
            const s = m.since('fish');
            for (let i = 0; i < 3; i++)
                for (let j = 0; j < 14; j++)
                    q.set(tank[0] + 5 + i * 16 + Math.sin(m.clock * 1.2 + j * 0.4 + i) * (j / 14) * (2 + m.mids * 3), 148 - j, hex(['#2f7a4a', '#4f9a5a', '#7a3f6a'][i]));
            for (let i = 0; i < 5; i++) {
                const dash = s < 2 ? Math.sin(Math.min(1, s / 2) * Math.PI) * 3.2 : 0;
                const go = m.clock * (0.35 + i * 0.06) + m.ran.mids * 0.5 + i * 1.7 + dash;
                const [x, y, way] = [tank[0] + 21 + Math.sin(go) * 15, tank[1] + 5 + i * 3.6 + Math.sin(m.clock + i * 2) * 1.2, Math.cos(go) > 0 ? 1 : -1];
                const c = [hex('#ff9a3c'), vivid(col(i), 0.65), hex('#ffe08a')][i % 3];
                q.rect(x - 2, y - 1, 5, 3, c);
                q.rect(x - 2 - way * 2 + (way < 0 ? 3 : 0), y - 2, 2, 5, c);
                q.set(x + way * 2, y - 1, INK);
            }
            for (let i = 0; i < 4 + (s < 2 ? 8 : 0); i++) {
                const rise = mod(m.clock * 0.5 + i * 0.23, 1);
                q.set(tank[0] + 6 + speck(i, 1, 155) * 30, 148 - rise * 20, [230, 250, 255], 0.8 * (1 - rise * 0.5));
            }
            // The glass.
            for (let y = 0; y < 25; y++)
                q.set(tank[0] + 4 + (24 - y) * 0.3, tank[1] + y, [255, 255, 255], 0.25);
            for (const [x, y, w, h] of [[-1, -1, 44, 1], [-1, 25, 44, 1], [-1, 0, 1, 25], [42, 0, 1, 25]])
                q.rect(tank[0] + x, tank[1] + y, w, h, lit('#3a3448'));
        });
    }
    if (bw >= 200) {
        put(bx - 4, tank[0] - 8, ['drums', ...(bw > 300 ? ['guitar'] : [])]);
        put(tank[0] + 52, bx + bw + 4, ['cymbals', 'amp', ...(bw > 300 ? ['chairs'] : [])]);
    }
    else
        put(tank[0] + 50, bx + bw + 6, ['cymbals']);
    if (time === 'dawn' && !plan.tight) {
        // Somebody's been round with a mop.
        const [x, y] = [plan.camp.x - 26, FOOT + 12];
        shadow(p, x + 7, y + 2, 11, 0.3);
        paint(p, limb([[x + 8, y - 6], [x + 22, y - 62]], [1, 0.8]), ramp('#c99a5a'), { sh: 0 });
        paint(p, poly([[x, y - 14], [x + 15, y - 14], [x + 13, y + 1], [x + 2, y + 1]]), ramp('#e0b03a'), { sh: 3, hi: 1 });
        p.rect(x + 1, y - 14, 13, 2, hex('#a8d0e0'));
    }
    // --- on top of the board: the time, and the bell ------------------------------------------------------
    const face = [plan.clock, 12];
    high.push((q, m) => {
        paint(q, ell(face[0], face[1], 11), ramp(lit('#8a4f33')), { sh: 2, hi: 1 });
        flat(q, ell(face[0], face[1], 8.5), lit('#fbf6ea', 1.05));
        for (let i = 0; i < 12; i++)
            q.set(face[0] + Math.sin(i * 0.5236) * 7.5, face[1] - Math.cos(i * 0.5236) * 7.5, INK);
        const now = new Date();
        const s = m.since('clock');
        const spin = s < 1.5 ? (1 - (1 - s / 1.5) ** 2) * Math.PI * 4 : 0;
        const mm = ((now.getMinutes() + now.getSeconds() / 60) / 60) * Math.PI * 2 + spin;
        const hh = ((now.getHours() % 12) / 12 + now.getMinutes() / 720) * Math.PI * 2 + spin / 2;
        const ss = (now.getSeconds() / 60) * Math.PI * 2;
        q.line(face[0], face[1], face[0] + Math.sin(hh) * 4.5, face[1] - Math.cos(hh) * 4.5, INK);
        q.line(face[0], face[1], face[0] + Math.sin(mm) * 7, face[1] - Math.cos(mm) * 7, INK);
        q.line(face[0], face[1], face[0] + Math.sin(ss) * 7, face[1] - Math.cos(ss) * 7, hex('#d8344e'));
        // Its wings shake when it's asked the time.
        if (s < 1.5)
            for (let i = 0; i < 12; i++)
                q.set(face[0] + Math.sin(i * 0.5236) * (13 + s * 7), face[1] - Math.cos(i * 0.5236) * (13 + s * 7), [255, 236, 180], 1 - s / 1.5);
    });
    zone('clock', 'poke', face[0] - 12, 0, 24, 24);
    high.push((q, m) => {
        const s = m.since('bell');
        const a = s < 3 ? Math.sin(s * 11) * 0.75 * (1 - s / 3) : m.on ? swing(m.t, 2) * 0.12 * m.energy : 0;
        const [x, y] = [plan.bell, 3];
        const at = (u, v) => [x + Math.cos(a) * u - Math.sin(a) * v, y + Math.sin(a) * u + Math.cos(a) * v];
        const br = ramp(lit('#e0a63e', 1.15));
        q.rect(x - 7, 1, 15, 2, lit('#4a3a44'));
        paint(q, limb([at(0, 13), at(0, 17)], [1.6, 1.8]), ramp(lit('#8a6a2a')), { sh: 0 });
        paint(q, poly([at(-3, 1), at(3, 1), at(5, 9), at(9, 14), at(-9, 14), at(-5, 9)]), br, { sh: 2, hi: 1 });
        if (s < 1.6)
            for (const r of [14, 21])
                for (let i = -5; i <= 5; i++)
                    for (const side of [-1, 1])
                        q.set(x + side * Math.cos(i * 0.13) * (r + s * 8), y + 9 + Math.sin(i * 0.13) * (r + s * 8), [255, 240, 190], 1 - s / 1.6);
    });
    zone('bell', 'poke', plan.bell - 12, 0, 24, 24);
    // --- light it -------------------------------------------------------------------------------------------
    const lamps = [];
    const n = Math.max(2, Math.round(W / 150));
    for (let q = 0; q < n; q++) {
        const x = Math.round((W * (q + 0.5)) / n);
        lamps.push({ x, on: is(`lamp-${q}`, k.lamps > 0) });
        zone(`lamp-${q}`, 'flip', x - 14, -5, 28, 20);
    }
    for (const { x, on } of lamps)
        if (on)
            lights.push({ x, y: f.top + 150, rx: 170, ry: Math.max(190, B * 0.75), col: [255, 206, 140], a: Math.max(0.5, k.lamps) });
    // What was painted over the glass (a frame, a blind, a telescope's legs) is in the room's light.
    const still = new Px(p.w, p.h);
    still.data.set(p.data);
    relight(still, k.amb, lights);
    still.oy = f.top;
    for (let i = 0; i < isOut.length; i++) {
        if (!isOut[i])
            continue;
        if ([0, 1, 2].some((c) => was[i * 4 + c] !== p.data[i * 4 + c]))
            isOut[i] = 0;
        else
            for (let c = 0; c < 3; c++)
                still.data[i * 4 + c] = p.data[i * 4 + c];
    }
    const hidden = { secrets: [] };
    const marching = secret(hidden, ['metronome', 'clock', 'bell']);
    return { still, frame: f, time, lamps, windows: plan.windows, board: plan.board, touch, secrets: hidden.secrets, live, high, marching, figure: { ambient: k.fig, rim: { col: k.rim, a: k.rimA, side: k.side } } };
}
/** One frame of the classroom: everyone dances together to `m`, and the board shows `song`. */
export function drawClassroom(r, title, song, students, seats, m, 
/** Whoever's pointed at; or a doorway, by its id. */
hovered = null, 
/** Where the cursor is (canvas px): they glance at it. */
cursor = null) {
    const k = LOOK[r.time];
    const f = r.frame;
    const p = new Px(f.w, f.h);
    p.data.set(r.still.data);
    p.oy = f.top;
    const tick = Math.floor(m.clock * 8);
    const { x: bx, w: bw } = r.board;
    for (const d of r.live)
        d(p, m, hovered);
    // The room's name as big as fits; what's playing under it, sliding past when it's long.
    const big = textWidth(title) * 3 <= bw - 12 ? 3 : 2;
    const named = Math.min(bw - 10, textWidth(chalkText(title)) * big);
    // (Where to start, for anybody who wonders what else the board can do.)
    if ((bw - named) / 2 > 70)
        p.text(bx + 4, 28, 'TICK, TOCK, RING', mix(CHALK, [44, 79, 67], 0.45));
    else if (!m.on)
        p.text(bx + Math.round(bw / 2) - 32, 97, 'TICK, TOCK, RING', mix(CHALK, [44, 79, 67], 0.45));
    chalkMarquee(p, bx + 5, 31, bw - 10, title, CHALK, 0.95, tick, big);
    if (song) {
        chalkMarquee(p, bx + 5, 51, bw - 10, song.title, [255, 226, 140], 0.92, tick, 2);
        chalkMarquee(p, bx + 5, 65, bw - 10, song.artist, CHALK, 0.88, tick, textWidth(chalkText(song.artist)) * 2 <= bw - 10 ? 2 : 1);
    }
    // The metronome.
    const mx = bx + bw - 16;
    const sw = m.on ? swing(m.t) * 0.5 : m.since('metronome') < 6 ? Math.cos(Math.PI * m.since('metronome') * 2) * 0.5 : 0;
    p.line(mx, 100, mx + Math.sin(sw) * 22, 100 - Math.cos(sw) * 22, INK);
    p.rect(mx + Math.sin(sw) * 14 - 1, 100 - Math.cos(sw) * 14 - 1, 3, 3, hex('#e3ab3a'));
    // Bulbs across the top, on a wire from lamp to lamp.
    const bulbs = [];
    for (let q = 0; q + 1 < r.lamps.length; q++)
        bulbs.push(...wire(p, [r.lamps[q].x, 4], [r.lamps[q + 1].x, 4], 9, 13));
    const cols = [hex('#ffd884'), vivid(hex('#e2577c'), 0.7), hex('#8fe0d0'), vivid(hex('#8a6ae0'), 0.7)];
    const after = r.marching(m);
    const lit = k.lamps > 0 || after < 9;
    bulbs.forEach(([x, y], q) => {
        const on = m.on ? (mod(q + Math.floor(m.t), 2) ? 0.3 + 0.7 * m.mids : 0.35 + 0.65 * m.pulse) : lit ? 0.8 : 0.2;
        p.rect(x - 1, y, 3, 4, mix(mix(hex('#a89a94'), k.amb, 0.3), cols[q % 4], on));
        p.set(x, y - 1, INK);
        if (lit || on > 0.5)
            glowAt(p, x, y + 2, 9, 9, cols[q % 4], (lit ? 0.45 : 0.22) * on);
    });
    for (const d of r.high)
        d(p, m);
    // Pendant lamps swing a little, wider as the song builds.
    const dim = after < 9 ? Math.min(1, after * 1.6, (9 - after) * 1.2) : 0;
    r.lamps.forEach(({ x, on }, q) => {
        const s = Math.round((m.on ? swing(m.t + q, 2) : Math.sin(m.clock + q)) * (0.6 + 1.6 * m.energy) + (m.since(`lamp-${q}`) < 2 ? 4 * Math.sin(m.since(`lamp-${q}`) * 7) * (1 - m.since(`lamp-${q}`) / 2) : 0));
        p.line(x, -f.top, x + s, 2, INK);
        paint(p, poly([[x - 12 + s, 10], [x - 5 + s, 2], [x + 5 + s, 2], [x + 12 + s, 10]]), ramp(mix(hex('#3f7a78'), k.amb, 0.15)), { sh: 3, hi: 1 });
        p.rect(x - 8 + s, 10, 17, 2, on && dim < 0.5 ? [255, 244, 204] : hex('#cfc6b8'));
        if (on && dim < 1) {
            const a = Math.max(0.35, k.lamps) * (1 - dim);
            glowAt(p, x + s, 13, 46, 34, [255, 210, 140], 0.5 * a + 0.2 * m.pulse * m.energy * (1 - dim));
            beam(p, [[x - 9 + s, 12], [x + 9 + s, 12], [x + 62 + s * 3, 190], [x - 62 + s * 3, 190]], [255, 214, 150], 0.12 * a + 0.05 * m.energy * (1 - dim), 0.9);
        }
    });
    if (r.time !== 'night')
        for (const x of r.windows) {
            // (The bar down the middle of the window is in its way.)
            for (const [a, b] of [[0, 33], [38, 70]])
                beam(p, [[x + a, 40], [x + b, 40], [x + 70 + b * 1.43, f.h - f.top], [x + 70 + a * 1.43, f.h - f.top]], k.sun, r.time === 'day' ? 0.13 : r.time === 'dawn' ? 0.08 : 0.2, 0.6);
            motes(p, x + 10, 60, 130, 180, 14 + Math.round(m.highs * 16), m.clock + x, k.sun, 0.7, 2);
        }
    if (after < 9)
        parade(p, r, m, after, dim);
    // Seats are in canvas coordinates; whoever's further back is drawn first.
    p.oy = 0;
    const byId = new Map(students.map((s) => [s.id, s]));
    const order = [...seats].sort((a, b) => a.feet - b.feet);
    for (const seat of order) {
        const s = byId.get(seat.id);
        if (!s)
            continue;
        shadow(p, seat.cx, seat.feet, 18 * seat.k, 0.3);
        const dx = cursor ? cursor.x - seat.cx : 0;
        const look = !cursor || Math.abs(dx) < 24 * seat.k ? 0 : dx < 0 ? -1 : 1;
        let fig = figureFrame(s.character, s.palette, feelOf(m.t, m.on ? m.energy : null, m.clock, seedOf(s.character), look, m.pace), r.figure);
        if (seat.k > 1)
            fig = fig.scaled(seat.k);
        const x = seat.cx - FIG_X * seat.k;
        const y = seat.feet - FIG_Y * seat.k;
        if (seat.id === hovered) {
            glowAt(p, seat.cx, seat.cy, 44 * seat.k, 52 * seat.k, [255, 236, 160], 0.55);
            p.blit(outlineOf(fig), x, y);
        }
        p.blit(fig, x, y);
    }
    return p;
}
/** What's hidden: the lamps go down, and a band of chalk comes off the board, both ways, and marches round the walls. */
function parade(p, r, m, s, dim) {
    const f = r.frame;
    const d = p.data;
    const k = 1 - 0.55 * dim;
    for (let i = 0; i < d.length; i += 4) {
        d[i] *= k;
        d[i + 1] *= k;
        d[i + 2] *= 1 - 0.38 * dim;
    }
    const mid = r.board.x + r.board.w / 2;
    const beat = m.on ? m.t : s * 2;
    const step = mod(Math.floor(beat + 0.5), 2);
    for (const way of [-1, 1])
        for (let i = 0; i < 14; i++) {
            const go = (s - 0.1) * 46 - i * 25;
            if (go < 0)
                continue;
            const x = Math.round(mid + way * go);
            if (x < -16 || x > f.w + 16)
                continue;
            const a = dim * Math.min(1, go / 14);
            const y = 78 - Math.round(leap(beat + i) * 2);
            const who = MARCHERS[i % MARCHERS.length][(step + i) % 2];
            const c = [CHALK, hex('#ffd166'), hex('#8fd6c8'), hex('#f28aa0'), CHALK][i % 5];
            glowAt(p, x, y + 11, 15, 15, c, 0.32 * a);
            const px = new Px(20, 24);
            dots(px, 0, 0, who, { '#': c }, way < 0);
            for (let v = 0; v < 11; v++)
                for (let u = 0; u < 10; u++)
                    if (px.data[(v * 20 + u) * 4 + 3])
                        p.rect(x - 10 + u * 2, y + v * 2, 2, 2, c, a * (speck(u * 3 + i, v + Math.floor(beat * 2), 161) > 0.16 ? 0.95 : 0.5));
            // Dust, off their heels.
            for (let q = 0; q < 5; q++)
                p.set(x - way * (8 + speck(q, i, 163) * 14), y + 21 - speck(q, i, 164) * 6 * mod(beat, 1), c, a * 0.6);
        }
}
