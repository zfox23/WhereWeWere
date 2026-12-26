/**
 * Band Class art — skis and snowboards to stand about in a room, each with a
 * design of its own in four colours of its own. A design says which of the
 * colours goes where, by how far across it is (-1 to 1) and how far down (0, its
 * tip, to 1), so it's as good at any size.
 */
import { hex, mix, toHex } from '../pixel';
import { noise, speck } from './canvas';
const { abs, floor, hypot, max, min, sin, sqrt, PI } = Math;
export const BOARDS = [{ id: 'skis', label: 'Skis' }, { id: 'snowboard', label: 'Snowboard' }];
export const isBoard = (id) => id === 'skis' || id === 'snowboard';
const mod = (a, n) => ((a % n) + n) % n;
export const SKINS = [
    { id: 'split', label: 'Two-tone', at: (u, v) => (abs(v - 0.52 - u * 0.09) < 0.025 ? 2 : v < 0.52 + u * 0.09 ? 0 : 1) },
    { id: 'stripes', label: 'Stripes', at: (u, v) => { const s = mod(v * 7 + u * 0.55, 1); return s < 0.34 ? 1 : s < 0.5 ? 2 : 0; } },
    { id: 'chevrons', label: 'Chevrons', at: (u, v) => { const s = v * 6 - abs(u) * 0.6; return v < 0.16 || v > 0.86 ? 0 : mod(s, 1) < 0.5 ? (mod(floor(s), 2) ? 1 : 2) : 0; } },
    { id: 'sunset', label: 'Sunset', at: (u, v) => (hypot(u * 0.17, v - 0.34) < 0.115 ? (v > 0.36 && mod(v * 34, 1) < 0.4 ? 0 : 2) : v > 0.5 ? (mod((v - 0.5) * 9, 1) < 0.62 - (v - 0.5) * 0.6 ? 1 : 0) : 0) },
    { id: 'peaks', label: 'Mountains', at: (u, v, one) => { const top = 0.44 + 0.17 * abs(mod(u * 0.8 + 0.35 + one * 0.5, 1) - 0.5) * 2; return v < top ? (hypot((u - 0.35) * 0.17, v - 0.24) < 0.045 ? 2 : 0) : v < top + 0.075 + 0.03 * sin(u * 9) ? 2 : 1; } },
    { id: 'bolt', label: 'Lightning', at: (u, v) => { const at = (mod(v * 2.6, 1) - 0.5) * 1.5 * (floor(v * 2.6) % 2 ? 1 : -1); return abs(u - at) < 0.3 ? 2 : abs(u - at) < 0.62 ? 1 : 0; } },
    { id: 'flames', label: 'Flames', at: (u, v, one) => { const top = 0.56 - 0.2 * abs(sin(u * 3.4 + one * 1.3 + 0.6)) - 0.05 * sin(u * 8); return v > top + 0.17 ? 2 : v > top ? 1 : 0; } },
    { id: 'checks', label: 'Checkerboard', at: (u, v) => (v < 0.13 || v > 0.87 ? 2 : (floor((u + 1) * 1.5) + floor(v * 17)) % 2 ? 1 : 0) },
    { id: 'waves', label: 'Waves', at: (u, v) => { const s = mod(v * 4.4 + 0.2 * sin(u * 3 + v * 5), 1); return s < 0.38 ? 1 : s < 0.52 ? 2 : 0; } },
    { id: 'camo', label: 'Camouflage', at: (u, v, one) => { const n = noise(u * 1.5 + 5 + one * 3, v * 8, 211); return n > 0.6 ? 1 : n < 0.35 ? 2 : 0; } },
    { id: 'dots', label: 'Confetti', at: (u, v, one) => { const [i, j] = [floor((u + 1) * 2), floor(v * 22)]; const s = speck(i + one * 7, j, 212); return s > 0.78 ? 1 : s < 0.2 ? 2 : 0; } },
];
export const PARTS = ['Base', 'Second', 'Accent', 'Edge'];
/** For one that hasn't been given any. */
export const PLAIN = { skin: 'stripes', colours: ['#f2efe6', '#2f6fc4', '#f0a63c', '#26263a'] };
export const isColours = (v) => Array.isArray(v) && v.length === 4 && v.every((q) => typeof q === 'string' && /^#[0-9a-f]{6}$/i.test(q));
export const isSkin = (v) => SKINS.some((s) => s.id === v);
const pick = (of, rand) => of[min(of.length - 1, floor(rand() * of.length))];
/** Another design than this one. */
export const anotherSkin = (not, rand = Math.random) => pick(SKINS.filter((s) => s.id !== not), rand).id;
function hsl(h, s, l) {
    const at = (n) => {
        const k = mod(n + h / 30, 12);
        return 255 * (l - s * min(l, 1 - l) * max(-1, min(k - 3, 9 - k, 1)));
    };
    return [at(0), at(8), at(4)];
}
/** Four colours that go together, and can be told apart: a pale, deep or bright ground, two others well away from it, and an edge. */
export function anotherPalette(rand = Math.random) {
    const h = rand() * 360;
    const apart = pick([30, 120, 150, 180, 210], rand) + rand() * 20 - 10;
    const kind = rand();
    const base = kind < 0.35 ? hsl(h, 0.35, 0.92) : kind < 0.65 ? hsl(h, 0.55, 0.17) : hsl(h, 0.72, 0.5);
    const second = kind < 0.35 ? hsl(h, 0.72, 0.42) : kind < 0.65 ? hsl(h + apart, 0.8, 0.56) : hsl(h + apart, 0.6, 0.2);
    const accent = kind < 0.35 ? hsl(h + apart, 0.85, 0.55) : kind < 0.65 ? hsl(h + apart * 2 + 20, 0.6, 0.88) : hsl(h + apart * 0.5, 0.75, 0.88);
    const edge = kind >= 0.35 && kind < 0.65 && rand() < 0.6 ? hsl(h + apart, 0.3, 0.86) : hsl(h, 0.35, 0.13);
    return [base, second, accent, edge].map((c) => toHex(c));
}
/** How much room one takes up, where people are full size: across, and up. */
export const BOARD_SIZE = { skis: [21, 78], snowboard: [20, 72] };
/** How wide it is, `v` of the way down, of its most (0..1). */
const outline = {
    snowboard: (v) => (0.9 + 0.1 * (2 * v - 1) ** 2) * sqrt(max(0, 1 - max(0, 1 - min(v, 1 - v) / 0.13) ** 2)),
    skis: (v) => (v < 0.13 ? sqrt(max(0, v / 0.13)) : 0.86 + 0.14 * (2 * v - 1) ** 2),
};
/** Stand it at (x, y), `z` times full size, leaning a little to the right. `deep`: how much of it is down in the snow. */
export function standBoard(p, kind, x, y, z, { skin, colours }, deep = 0) {
    const design = (SKINS.find((s) => s.id === skin) ?? SKINS[1]).at;
    const [base, second, accent, edge] = colours.map((c) => hex(c));
    const cols = [base, second, accent];
    const tall = BOARD_SIZE[kind][1] * z;
    const half = (kind === 'skis' ? 4.4 : 9.4) * z;
    const dark = [34, 32, 46];
    const each = kind === 'skis' ? [-1, 1] : [0];
    for (const [one, e] of each.entries()) {
        const long = tall * (e < 0 ? 0.985 : 1);
        for (let j = 0; j < long * (1 - deep); j++) {
            const v = (j + 0.5) / long;
            const w = max(kind === 'skis' ? 0.5 : 0.8, half * outline[kind](v));
            // (The pair lean on each other at the top, as they do.)
            const mid = x + (1 - v) * 5 * z + e * (half + 0.6 * z) * (0.82 + 0.3 * v);
            const [from, to] = [Math.round(mid - w), Math.max(Math.round(mid - w) + 1, Math.round(mid + w))];
            for (let i = from; i < to; i++) {
                const u = (i + 0.5 - mid) / w;
                const rim = i === from || i === to - 1 || j < 1;
                let c = rim && to - from > 3 ? edge : cols[design(max(-1, min(1, u)), v, one)];
                // Lit from the left.
                c = mix(c, u < 0 ? [255, 255, 255] : [20, 16, 40], u < 0 ? 0.1 * -u : 0.24 * u);
                const strap = kind === 'snowboard' ? min(abs(v - 0.33), abs(v - 0.66)) < 0.034 && abs(u) < 0.86 : abs(v - 0.56) < 0.055;
                p.set(i, y - long * (1 - deep) + j, strap ? (abs(u) < 0.3 ? [96, 98, 120] : dark) : c);
            }
        }
    }
    // (Heaped a little, where it goes in.)
    if (deep) {
        const wide = kind === 'skis' ? half * 2.8 : half * 1.5;
        for (let i = -Math.round(wide); i <= wide; i++) {
            const up = Math.round(4 * z * sin(((i / wide + 1) / 2) * PI));
            if (up > 0)
                p.rect(x + i, y - up + 1, 1, up, i < wide * 0.3 ? [252, 254, 255] : [206, 220, 242]);
        }
    }
}
