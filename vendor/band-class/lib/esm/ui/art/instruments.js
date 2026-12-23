/**
 * Band Class art — the instruments, in few, bold shapes like the students.
 * Each says where the hands go in this pose, so playing is a simple two-way
 * move on the beat. Every one comes in three designs (`look.model`) and any
 * finish.
 */
import { hex, mix } from '../pixel';
import { blob, box, dots, ell, flat, limb, paint, poly, ramp } from './canvas';
const { sin, cos, round } = Math;
const INK = [36, 26, 44];
const IVORY = [246, 240, 226];
const GOLD = ramp('#e3ab3a');
const SILVER = ramp('#b9c0d0');
const WOOD = ramp('#b9743c');
const DARK = ramp('#6a4030');
const BLACK = ramp('#393446');
const placed = (o, ang) => (u, v) => [o[0] + u * cos(ang) - v * sin(ang), o[1] + u * sin(ang) + v * cos(ang)];
const star = ['..a..', 'aaaaa', '.aaa.', '.a.a.'];
const STRINGS = {
    'acoustic-guitar': { w: 1.1, neck: 27, wood: true },
    'electric-guitar': { w: 0.95, neck: 28 },
    bass: { w: 0.95, neck: 34 },
    ukulele: { w: 0.7, neck: 18, wood: true },
    banjo: { w: 0.85, neck: 28, round: true },
};
export function drawInstrument(id, q, d) {
    const { at, hip, sh, head, b } = q;
    const col = d.finish;
    const model = d.look.model;
    const custom = model === 'custom';
    const modern = model === 'modern';
    // A colour of its own is for the thing itself; its metal and wood stay what they are, unless it's all metal or wood.
    const own = !!d.look.colours.instrument && ['saxophone', 'trumpet', 'trombone', 'singing-bowl', 'harp', 'violin', 'cello', 'acoustic-guitar', 'ukulele', 'player-piano', 'rainstick', 'keyboard'].includes(id);
    const metal = own ? col : d.look.finish === 'album' || d.look.finish === 'natural' ? (modern ? SILVER : GOLD) : col;
    const wood = own ? col : d.look.finish === 'album' || d.look.finish === 'natural' ? (modern ? DARK : WOOD) : col;
    const sticker = (p, x, y) => custom && dots(p, round(x) - 2, round(y) - 2, star, { a: d.trim[4] });
    const alt = q.stroke; // to and fro, a beat each way
    /** How far a hand (-1 the viewer's left, 1 right) is raised: down on its own beat, up for the other's. */
    const raised = (s) => 1 - (s < 0 ? q.hit : q.off);
    const mouth = [head[0] + 1, head[1] + 10];
    if (STRINGS[id]) {
        const g = STRINGS[id];
        const o = at(-2, 0.78);
        const T = placed(o, -0.42);
        const pts = (l) => l.map(([u, v]) => T(u * g.w, v * g.w));
        const body = g.wood ? wood : col;
        return {
            front(p) {
                const s = g.round ? ell(round(o[0]), round(o[1]), 8) : custom && !g.wood ? poly(pts([[-17, -12], [-11, -12], [7, -3], [7, 3], [-11, 12], [-17, 11], [-7, 0]])) : g.wood ? blob(pts([[-13, 0], [-10, -8], [-3, -8], [1, -5], [6, -7], [9, 0], [6, 7], [1, 5], [-3, 8], [-10, 8]])) : blob(pts([[-12, 1], [-10, -7], [-4, -6], [2, -8], [9, -8], [6, -2], [7, 6], [2, 6], [-4, 7], [-10, 8]]));
                p.line(...at(b.sh - 3, 0), ...T(-9, -3), d.accent[1]);
                paint(p, limb([T(5 * g.w, 0), T(g.neck, 0)], [1.5, 1.3]), modern ? BLACK : DARK, { sh: 1, hi: 0 });
                paint(p, s, body, { sh: 2, hi: 1 });
                if (g.round) {
                    flat(p, ell(round(o[0]), round(o[1]), 5.5), IVORY);
                    p.rect(o[0] - 2, o[1] + 1, 5, 1, INK);
                }
                else if (g.wood)
                    flat(p, ell(...T(0, 0).map(round), 2.2), INK);
                else {
                    p.line(...T(-6, -2), ...T(-6, 2), INK);
                    p.line(...T(0, -2), ...T(0, 2), INK);
                }
                paint(p, limb([T(g.neck, 0), T(g.neck + 5, -0.5)], [2, 2]), g.wood ? DARK : body, { sh: 0, hi: 0 });
                p.line(...T(-7 * g.w, 0), ...T(g.neck, 0), SILVER[4], 0.6);
                sticker(p, ...T(-9 * g.w, 4));
            },
            hands: [T(-2, alt * 3), T(g.neck * 0.68, 1.5)],
        };
    }
    /** Something flat on legs in front of them: keys, decks, bars. */
    const table = (w, y, draw, hx, back) => ({
        back,
        front(p) {
            for (const s of [-1, 1])
                paint(p, limb([[s * (w - 6), y + 4], [s * (w - 9), 0]], [1.2, 1.2]), BLACK, { sh: 0, hi: 0 });
            draw(p, y);
        },
        hands: [[-hx - 0.5 - alt * 1.5, y - 2 * raised(-1)], [hx + 0.5 - alt * 1.5, y - 2 * raised(1)]],
    });
    const level = sh[1] + (hip[1] - sh[1]) * 0.75;
    const keys = (p, x, y, w) => {
        p.rect(x, y, w, 4, IVORY);
        for (let i = 2; i < w - 1; i += 3)
            if (((i - 2) / 3) % 7 !== 2 && ((i - 2) / 3) % 7 !== 6)
                p.rect(x + i, y, 1, 2, INK);
    };
    switch (id) {
        case 'keyboard':
            return table(26, level, (p, y) => {
                paint(p, box(-26, round(y) - 1, 53, 8), modern ? BLACK : wood, { sh: 1, hi: 1 });
                keys(p, -24, round(y) + 1, 49);
                sticker(p, 20, y + 1);
            }, 11);
        case 'synth':
            return table(25, level, (p, y) => {
                const yy = round(y);
                paint(p, box(-25, yy - 7, 51, 14), modern ? BLACK : col, { sh: 2, hi: 1 });
                for (let k = 0; k < 6; k++)
                    p.rect(-21 + k * 4, yy - 5, 2, 2, k % 3 === (alt > 0 ? 0 : 1) ? d.accent[4] : INK);
                p.rect(6, yy - 6, 15, 5, [20, 30, 44]);
                for (let k = 0; k < 6; k++)
                    p.rect(8 + k * 2, yy - 2 - ((k * 5 + (alt > 0 ? 1 : 3)) % 4), 1, 2, hex('#6ff2d4'));
                keys(p, -23, yy + 1, 47);
                sticker(p, 1, yy - 4);
            }, 11);
        case 'turntables':
            return table(27, level, (p, y) => {
                const yy = round(y);
                paint(p, box(-27, yy - 3, 55, 12), modern ? SILVER : BLACK, { sh: 2, hi: 1 });
                for (const s of [-1, 1]) {
                    paint(p, ell(s * 16, yy, 8, 3), ramp('#2a2434'), { sh: 0, hi: 1 });
                    p.rect(s * 16 - 1, yy, 3, 1, col[3]);
                    p.set(s * 16 + (alt > 0 ? 5 : -5), yy, SILVER[4]);
                }
                for (let k = 0; k < 3; k++)
                    p.rect(-3 + k * 3, yy - 1 + ((k + (alt > 0 ? 1 : 0)) % 3), 1, 3, col[3]);
                p.rect(-25, yy + 5, 51, 2, col[2]);
                sticker(p, 0, yy + 5);
            }, 15);
        case 'xylophone':
            return {
                ...table(24, level + 1, (p, y) => {
                    for (let k = 0; k < 9; k++)
                        paint(p, box(-23 + k * 5, round(y) - 3 + (k >> 2), 5, 9 - (k >> 1)), ramp(modern ? mix(SILVER[2], col[2], k / 12) : ['#e2574c', '#ee8a3a', '#f2c53d', '#6fbf5a', '#41a7c4', '#5a6fd0', '#9a5fc9', '#e2577c', '#f2f2f2'][k]), { sh: 1, hi: 0 });
                }, 10),
                over: (p) => mallets(p, raised, level, 10),
                hands: [[-12, level - 7 - 3 * raised(-1)], [12, level - 7 - 3 * raised(1)]],
            };
        case 'keytar': {
            const T = placed(at(-1, 0.72), -0.28);
            return {
                front(p) {
                    p.line(...at(b.sh - 3, 0), ...T(-12, -3), d.accent[1]);
                    paint(p, poly([T(-17, -4), T(14, -4), T(14, 4), T(-17, 5)]), col, { sh: 2, hi: 1 });
                    paint(p, limb([T(14, -1), T(27, -2)], [2, 1.6]), modern ? BLACK : col, { sh: 1, hi: 0 });
                    for (let u = -14; u < 12; u += 1)
                        for (let v = 0; v < 3; v++)
                            p.set(...T(u, v), u % 3 === 0 ? INK : IVORY);
                    sticker(p, ...T(-12, -3));
                },
                hands: [T(-4 + alt * 4, 1), T(20, 0)],
            };
        }
        case 'drums': {
            const y = level - 1;
            const tom = (p, x, yy, r, h) => {
                paint(p, box(x - r, round(yy), r * 2 + 1, h), col, { sh: 2, hi: 1 });
                paint(p, ell(x, round(yy), r, 2), ramp(IVORY), { sh: 0, hi: 0 });
            };
            const cym = (p, x, yy, tilt) => {
                p.line(x, yy, x, 0, SILVER[1]);
                paint(p, poly([[x - 9, yy - tilt], [x, yy - 2], [x + 9, yy + tilt], [x, yy + 2]]), modern ? SILVER : GOLD, { sh: 0, hi: 1 });
            };
            return {
                back(p) {
                    cym(p, -27, sh[1] - 4, q.hit * 2);
                    cym(p, 28, sh[1] - 7, -q.off * 2);
                },
                front(p) {
                    tom(p, -21, y - 1, 7, 9);
                    tom(p, 22, y + 1, 8, 13);
                    tom(p, -7, y - 4, 6, 7);
                    tom(p, 8, y - 4, 6, 7);
                    paint(p, ell(0, -11, 11), col, { sh: 2, hi: 1 });
                    flat(p, ell(0, -11, 8), IVORY);
                    if (q.hit > 0.9 || q.off > 0.9)
                        flat(p, ell(0, -11, 6), [255, 255, 255]);
                    dots(p, -2, -13, star, { a: custom ? d.trim[2] : d.accent[2] });
                },
                over: (p) => mallets(p, raised, y - 4, 15, true),
                hands: [[-16, y - 9 - 4 * raised(-1)], [16, y - 9 - 4 * raised(1)]],
            };
        }
        case 'snare':
            return {
                front(p) {
                    p.line(...at(-b.sh + 2, 0), -10, level, d.trim[2]);
                    paint(p, box(-10, round(level), 21, 10), col, { sh: 2, hi: 1 });
                    for (let k = -8; k <= 8; k += 4)
                        p.line(k, level + 1, k + 2, level + 8, IVORY);
                    paint(p, ell(0, round(level), 10, 2.4), ramp(IVORY), { sh: 0, hi: 0 });
                    p.rect(-10, round(level) + 9, 21, 1, metal[3]);
                },
                over: (p) => mallets(p, raised, level, 8, true),
                hands: [[-10, level - 5 - 4 * raised(-1)], [10, level - 5 - 4 * raised(1)]],
            };
        case 'microphone': {
            const up = q.size > 1;
            const m = [head[0] + 6, head[1] + 13];
            return {
                front: () => { },
                over(p) {
                    paint(p, limb([[m[0], m[1]], [m[0] + 3, m[1] + 6]], [1.6, 1.4]), modern ? SILVER : BLACK, { sh: 0, hi: 0 });
                    paint(p, ell(round(m[0] - 1), round(m[1] - 2), 3), custom ? col : SILVER, { sh: 1, hi: 1 });
                },
                hands: [up ? [sh[0] - b.sh - 8, sh[1] - 7.5 - alt * 1.5] : [sh[0] - b.sh - 5, hip[1] - 5 - alt], [m[0] + 3, m[1] + 5]],
            };
        }
        case 'saxophone': {
            const h = hip[1];
            const body = [mouth, [mouth[0] + 5, mouth[1]], [mouth[0] + 6, h - 2], [mouth[0] + 11, h + 3], [mouth[0] + 15, h - 2], [mouth[0] + 16, h - 8]];
            return {
                front(p) {
                    paint(p, limb(body, [1, 1.4, 2.4, 3, 3.4, 4.6]), metal, { sh: 2, hi: 1 });
                    flat(p, ell(round(body[5][0]), round(body[5][1]) - 3, 4, 1), metal[0]);
                    for (let k = 0; k < 3; k++)
                        p.rect(mouth[0] + 5, mouth[1] + 4 + k * 3, 2, 2, k === (alt > 0 ? 0 : 1) ? IVORY : metal[4]);
                    sticker(p, body[4][0], body[4][1]);
                },
                hands: [[mouth[0] + 4, h - 3], [mouth[0] + 7, mouth[1] + 6]],
            };
        }
        case 'trumpet':
        case 'trombone': {
            const long = id === 'trombone';
            const slide = long ? round(4 + alt * 3) : 0;
            const [mx, my] = mouth;
            const L = long ? 24 : 18;
            return {
                front(p) {
                    paint(p, limb([[mx, my], [mx + L, my - 2]], [1.2, 1.4]), metal, { sh: 1, hi: 0 });
                    if (long) {
                        p.rect(mx + 6, my + 4, 14 + slide, 1, metal[1]);
                        p.rect(mx + 6, my + 5, 14 + slide, 1, metal[3]);
                        p.rect(mx + 19 + slide, my, 2, 6, metal[2]);
                    }
                    else {
                        paint(p, blob([[mx + 5, my + 1], [mx + 13, my], [mx + 13, my + 6], [mx + 5, my + 6]]), metal, { sh: 1, hi: 0 });
                        for (let k = 0; k < 3; k++)
                            p.rect(mx + 6 + k * 3, my - 4 + (k === (alt > 0 ? 0 : 1) ? 1 : 0), 2, 4, IVORY);
                    }
                    paint(p, poly([[mx + L - 3, my - 4], [mx + L + 5, my - 9], [mx + L + 5, my + 4], [mx + L - 3, my]]), metal, { sh: 1, hi: 1 });
                    sticker(p, mx + L + 2, my - 2);
                },
                hands: long ? [[mx + 6, my + 3], [mx + 18 + slide, my + 5]] : [[mx + 5, my + 5], [mx + 11, my + 4]],
            };
        }
        case 'floor-tom':
            return {
                front(p) {
                    p.line(...at(-b.sh + 2, 0), -12, level, d.trim[2]);
                    paint(p, box(-14, round(level) - 1, 29, 16), col, { sh: 3, hi: 2 });
                    for (let k = -10; k <= 10; k += 5)
                        p.rect(k, level + 3, 1, 8, GOLD[2]);
                    paint(p, ell(0, round(level) - 1, 14, 3), ramp(IVORY), { sh: 0, hi: 0 });
                    for (const y of [2, 13])
                        p.rect(-14, round(level) + y, 29, 1, metal[3]);
                    sticker(p, 0, level + 8);
                },
                over: (p) => mallets(p, raised, level - 2, 11),
                hands: [[-13, level - 7 - 4 * raised(-1)], [13, level - 7 - 4 * raised(1)]],
            };
        case 'player-piano':
            return table(25, level, (p, y) => {
                const yy = round(y);
                // The roll that plays by itself, its holes creeping by.
                paint(p, box(-10, yy - 13, 21, 13), wood, { sh: 1, hi: 1 });
                p.rect(-7, yy - 11, 15, 10, IVORY);
                for (let k = 0; k < 9; k++)
                    p.rect(-6 + ((k * 5) % 13), yy - 10 + ((k * 3 + (alt > 0 ? 1 : 0)) % 9), 2, 1, INK);
                paint(p, box(-26, yy - 1, 53, 10), wood, { sh: 2, hi: 1 });
                keys(p, -24, yy + 1, 49);
                p.rect(-24, yy + 6, 49, 1, metal[3]);
            }, 14);
        case 'singing-bowl': {
            const o = at(-1, 0.68).map(round);
            return {
                front(p) {
                    paint(p, blob([[o[0] - 11, o[1] - 3], [o[0] + 11, o[1] - 3], [o[0] + 8, o[1] + 5], [o[0] + 3, o[1] + 7], [o[0] - 3, o[1] + 7], [o[0] - 8, o[1] + 5]]), metal, { sh: 2, hi: 1 });
                    flat(p, ell(o[0], o[1] - 3, 10, 2), metal[1]);
                    p.rect(o[0] - 7, o[1], 4, 1, metal[4]);
                },
                over(p) {
                    p.line(o[0] + 13 + alt, o[1] - 9, o[0] + 9 + alt, o[1] - 3, WOOD[2]);
                    p.line(o[0] + 14 + alt, o[1] - 9, o[0] + 10 + alt, o[1] - 3, WOOD[1]);
                    // It hums.
                    if (q.hit > 0.4 || q.off > 0.4)
                        for (const s of [-1, 1])
                            for (const r of [14, 18])
                                p.line(o[0] + s * r, o[1] - 9, o[0] + s * (r + 1), o[1] - 5, hex('#bff3ff'), 0.8);
                },
                hands: [[o[0] - 9, o[1] + 4], [o[0] + 13 + alt, o[1] - 8]],
            };
        }
        case 'music-box': {
            const o = at(0, 0.62).map(round);
            return {
                front(p) {
                    paint(p, box(o[0] - 11, o[1] - 6, 23, 14), col, { sh: 2, hi: 1 });
                    p.rect(o[0] - 10, o[1] - 1, 21, 2, metal[3]);
                    p.rect(o[0] - 1, o[1] - 2, 3, 4, metal[4]);
                    sticker(p, o[0] - 6, o[1] + 5);
                    p.line(o[0] + 12, o[1] + 1, o[0] + 16, o[1] + 1, metal[2]);
                    p.line(o[0] + 16, o[1] + 1, o[0] + 16, o[1] + 1 - alt * 5, metal[3]);
                    for (const k of [0, 1])
                        if (q.size)
                            p.rect(o[0] - 6 + k * 9, o[1] - 13 - (alt > 0 ? k * 2 : 2 - k * 2), 2, 2, metal[4]);
                },
                hands: [[o[0] - 12, o[1] + 4], [o[0] + 17, o[1] + 1 - alt * 5]],
            };
        }
        case 'rainstick': {
            const T = placed(at(2, 0.62), -0.85 + alt * 0.12);
            return {
                front(p) {
                    paint(p, limb([T(-26, 0), T(28, 0)], [2.8, 2.8]), d.look.finish === 'album' ? ramp('#a8743a') : wood, { sh: 2, hi: 1 });
                    for (const u of [-20, -4, 12, 24])
                        p.line(...T(u, -2), ...T(u, 2), u % 8 ? d.trim[3] : hex('#d8c08a'));
                    for (let k = 0; k < 5; k++)
                        p.set(...T(-22 + ((k * 11 + (alt > 0 ? 4 : 0)) % 46), 5 + (k % 3)), hex('#bff3ff'));
                },
                hands: [T(-10, 1), T(9, 1)],
            };
        }
        case 'rattle': {
            const h = [sh[0] + b.sh + 7, sh[1] - 2.5 - alt * 1.5];
            return {
                front: () => { },
                over(p) {
                    p.line(h[0], h[1], h[0] + 3, h[1] - 6, IVORY);
                    paint(p, ell(round(h[0] + 4), round(h[1] - 9), 4), col, { sh: 1, hi: 1 });
                    p.rect(h[0] + 3, h[1] - 10, 2, 2, d.accent[4]);
                },
                hands: [[sh[0] - b.sh - 5, hip[1] - 2], h],
            };
        }
        case 'wooden-flute':
        case 'flute':
            return {
                front(p) {
                    paint(p, limb([[mouth[0] - 5, mouth[1] - 1], [mouth[0] + 25, mouth[1] - 1 + alt]], id === 'flute' ? [1.4, 1.4] : [2, 2]), id !== 'flute' ? (d.look.finish === 'album' && !d.look.colours.instrument ? WOOD : col) : d.look.finish === 'album' || d.look.finish === 'natural' ? (modern ? BLACK : SILVER) : col, { sh: 1, hi: 0 });
                    for (let k = 0; k < 4; k++)
                        p.set(mouth[0] + 9 + k * 4, mouth[1] - 2, INK);
                },
                hands: [[mouth[0] + 9, mouth[1] + 2], [mouth[0] + 19, mouth[1] + 1 + alt]],
            };
        case 'clarinet': {
            const end = [mouth[0] + 4 + alt, hip[1] - 1];
            return {
                front(p) {
                    paint(p, limb([mouth, end], [1.3, 1.8]), d.look.finish === 'album' ? BLACK : col, { sh: 1, hi: 0 });
                    paint(p, poly([[end[0] - 2, end[1] - 2], [end[0] + 2, end[1] - 2], [end[0] + 5, end[1] + 3], [end[0] - 5, end[1] + 3]]), modern ? SILVER : BLACK, { sh: 1, hi: 0 });
                    for (let k = 1; k < 5; k++)
                        p.rect(mouth[0] + k * 0.8, mouth[1] + k * 3.4, 2, 1, SILVER[4]);
                },
                hands: [[mouth[0] + 1, mouth[1] + 11], [mouth[0] + 3, mouth[1] + 5]],
            };
        }
        case 'violin': {
            const o = [head[0] + 14, head[1] + 16];
            const T = placed(o, -0.18);
            const bow = alt * 5;
            const hand = [o[0] - 12 + bow, o[1] + 9 - bow * 0.6];
            return {
                front(p) {
                    paint(p, blob([T(-9, 0), T(-7, -4.5), T(-2, -4), T(2, -4), T(7, -3), T(7, 3), T(2, 4), T(-2, 4), T(-7, 4.5)]), wood, { sh: 1, hi: 1 });
                    paint(p, limb([T(7, 0), T(20, 0)], [1.3, 1.2]), DARK, { sh: 0, hi: 0 });
                    p.line(...T(-5, 0), ...T(19, 0), IVORY, 0.7);
                },
                over(p) {
                    p.line(hand[0], hand[1], hand[0] + 21, hand[1] - 19, DARK[1]);
                    p.line(hand[0] + 1, hand[1], hand[0] + 22, hand[1] - 19, IVORY);
                },
                hands: [hand, T(16, 1.5)],
            };
        }
        case 'cello': {
            const cx = b.hi + 7;
            const top = [head[0] + 21, head[1] - 2];
            const hand = [cx - 15 + alt * 4, -13];
            return {
                front(p) {
                    p.line(cx, -6, cx, 0, SILVER[1]);
                    paint(p, limb([[cx, -20], top], [1.6, 1.4]), DARK, { sh: 1, hi: 0 });
                    paint(p, blob([[cx, -29], [cx + 6, -27], [cx + 6, -21], [cx + 5, -17], [cx + 9, -10], [cx + 6, -4], [cx - 6, -4], [cx - 9, -10], [cx - 5, -17], [cx - 6, -21], [cx - 6, -27]]), wood, { sh: 3, hi: 1 });
                    for (const s of [-1, 1])
                        p.line(cx + s * 4, -17, cx + s * 4, -12, INK);
                    p.line(cx, -6, top[0], top[1] + 2, IVORY, 0.6);
                    paint(p, ell(round(top[0]), round(top[1]), 2.4), DARK, { sh: 0, hi: 0 });
                    sticker(p, cx + 4, -7);
                },
                over(p) {
                    p.line(hand[0], hand[1], hand[0] + 27, hand[1] - 3, DARK[1]);
                    p.line(hand[0], hand[1] + 1, hand[0] + 27, hand[1] - 2, IVORY);
                },
                hands: [hand, [cx + (top[0] - cx) * 0.62, -20 + (top[1] + 20) * 0.62]],
            };
        }
        case 'harp': {
            const x = b.sh + 3;
            return {
                front(p) {
                    for (let k = 0; k < 6; k++)
                        p.line(x + 3 + k * 3, sh[1] - 12 + k * 2.4, x + 3 + k * 3, -4, k === (alt > 0 ? 2 : 3) ? [255, 255, 255] : IVORY, 0.85);
                    paint(p, limb([[x + 20, sh[1] + 2], [x + 20, -2]], [1.8, 2]), metal, { sh: 1, hi: 1 });
                    paint(p, limb([[x, -3], [x + 1, sh[1] - 10], [x + 8, sh[1] - 13], [x + 13, sh[1] - 4], [x + 20, sh[1] + 1]], [2.4, 2.2, 2.4, 2, 2]), metal, { sh: 1, hi: 1 });
                    paint(p, box(x - 2, -4, 25, 5), metal, { sh: 1, hi: 0 });
                    sticker(p, x + 4, sh[1] - 11);
                },
                hands: [[x + 4, hip[1] - 4 + alt], [x + 8, sh[1] + 5 - alt]],
            };
        }
        case 'accordion': {
            const w = round(1.5 + alt * 1.5);
            const y = round(at(0, 0.3)[1]);
            return {
                front(p) {
                    paint(p, box(-8 - w, y, 17 + w * 2, 14), BLACK, { sh: 1, hi: 0 });
                    for (let x = -7 - w; x < 9 + w; x += 3)
                        p.rect(x, y + 1, 1, 12, col[3]);
                    paint(p, box(-14 - w, y - 1, 7, 16), col, { sh: 1, hi: 1 });
                    paint(p, box(8 + w, y - 1, 7, 16), col, { sh: 1, hi: 1 });
                    for (let k = 0; k < 5; k++)
                        p.rect(10 + w, y + 1 + k * 3, 4, 2, IVORY);
                    for (let k = 0; k < 4; k++)
                        p.set(-11 - w, y + 2 + k * 3, custom ? d.trim[4] : IVORY);
                },
                hands: [[-15 - w, y + 7], [15 + w, y + 7]],
            };
        }
        case 'tambourine': {
            const c0 = [sh[0] + b.sh + 9, sh[1] - 7 - 3 * raised(1)];
            return {
                front: () => { },
                over(p) {
                    const r = ell(round(c0[0]), round(c0[1]), 6);
                    paint(p, r, wood, { sh: 1, hi: 0 });
                    flat(p, ell(round(c0[0]), round(c0[1]), 4), IVORY);
                    for (const [i, j] of [[-6, 0], [6, 0], [0, -6], [0, 6]])
                        p.rect(c0[0] + i - 1, c0[1] + j - 1, 2, 2, metal[4]);
                    sticker(p, c0[0], c0[1]);
                },
                hands: [[sh[0] - b.sh - 5, hip[1] - 3], [c0[0] - 3, c0[1] + 6]],
            };
        }
        case 'triangle': {
            const t = [sh[0] + b.sh + 6, sh[1] + 3];
            return {
                front(p) {
                    const c1 = custom ? col[3] : metal === GOLD && !modern ? SILVER[3] : metal[3];
                    for (const o of [0, 1]) {
                        p.line(t[0], t[1] + o, t[0] - 7, t[1] + 12 + o, c1);
                        p.line(t[0], t[1] + o, t[0] + 7, t[1] + 12 + o, c1);
                        p.line(t[0] - 7, t[1] + 12 + o, t[0] + 6, t[1] + 12 + o, c1);
                    }
                },
                over: (p) => p.line(t[0] - 16 + alt * 2, t[1] + 12, t[0] - 7 + alt * 2, t[1] + 7, SILVER[4]),
                hands: [[t[0] - 17 + alt * 2, t[1] + 12], [t[0], t[1] - 2]],
            };
        }
        case 'baton':
            return {
                front: () => { },
                over(p) {
                    const h = [sh[0] + b.sh + 6, sh[1] - 3 - alt * 4];
                    p.line(...h, h[0] + 7, h[1] - 12, custom ? col[3] : IVORY);
                    p.rect(h[0] - 1, h[1] - 1, 3, 3, DARK[2]);
                },
                hands: [[sh[0] - b.sh - 6, sh[1] + 4 + alt * 3], [sh[0] + b.sh + 6, sh[1] - 3 - alt * 4]],
            };
        case 'chimes': {
            const x = b.sh + 4;
            return {
                front(p) {
                    p.line(x + 18, sh[1] - 8, x + 18, 0, BLACK[1]);
                    paint(p, box(x - 2, round(sh[1]) - 11, 23, 4), wood, { sh: 1, hi: 1 });
                    for (let k = 0; k < 7; k++)
                        p.rect(x + k * 3 + ((k + (alt > 0 ? 0 : 1)) % 2), sh[1] - 7, 1, 22 - k * 2, k % 2 ? metal[4] : SILVER[3]);
                },
                hands: [[sh[0] - b.sh - 5, hip[1] - 4], [x + 3 + alt * 3, sh[1] + 5]],
            };
        }
        default:
            return { front: () => { }, hands: [[sh[0] - b.sh - 4, hip[1] - 1], [sh[0] + b.sh + 4, hip[1] - 1]] };
    }
}
/** Two sticks (or mallets), one down on each beat. */
function mallets(p, raised, y, x, sticks = false) {
    for (const s of [-1, 1]) {
        const up = raised(s);
        const h = [s * (x + 1), y - 5 - 4 * up];
        const tip = [s * (x - 8), y - 1 - 9 * up];
        p.line(h[0], h[1] + 1, tip[0], tip[1] + 1, INK);
        p.line(...h, ...tip, ramp('#e9c48d')[3]);
        if (!sticks)
            flat(p, ell(round(tip[0]), round(tip[1]), 1.6), hex('#e2577c'));
        else
            p.rect(tip[0] - 1, tip[1], 2, 2, IVORY);
    }
}
