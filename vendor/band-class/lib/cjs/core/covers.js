"use strict";
/**
 * Covers for albums that haven't one (yet): twelve designs, each in any of
 * twelve sets of colours. An album always gets the same one, on every page
 * and in every browser: its name says which design, which colours, and the
 * small things that vary within a design.
 *
 * Small SVGs, made as they're asked for. This file stands alone, so that an
 * app can use it without the rest (`band-class/covers`).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.COVER_DESIGNS = exports.COVER_COLOURS = void 0;
exports.coverOf = coverOf;
exports.drawCover = drawCover;
exports.defaultCover = defaultCover;
exports.COVER_COLOURS = [
    ['#f2c46d', '#e8733c', '#c8353d', '#3a2240', '#fff3d6'],
    ['#1f3a5f', '#142640', '#f2a65a', '#f6d8ae', '#e8f1f2'],
    ['#e9e2d0', '#c9d6c3', '#2f6a57', '#d8572a', '#22302b'],
    ['#2b1b3d', '#44275a', '#ff6f91', '#ffc75f', '#f9f0ff'],
    ['#8fd3c8', '#3f8f8a', '#f7efe0', '#ef5b5b', '#173b3f'],
    ['#f7b7c3', '#e58aa8', '#5b2a86', '#ffe9a8', '#2d1245'],
    ['#101820', '#22313f', '#46c2cb', '#f2e94e', '#f4f4f4'],
    ['#d9c5a0', '#b08d57', '#6b2d1a', '#1f4e5f', '#2a1a12'],
    ['#5f7fb8', '#36528c', '#f4e4c1', '#e2725b', '#18233f'],
    ['#b9d66a', '#6f9a3a', '#23402b', '#fbf5df', '#13271a'],
    ['#c9b6e4', '#8f74bd', '#fdf6e3', '#f08a5d', '#33214f'],
    ['#d1495b', '#8f2d56', '#edae49', '#f7ede2', '#30122d'],
];
const n = (v) => String(Math.round(v * 10) / 10);
const rect = (x, y, w, h, fill, more = '') => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"${more}/>`;
const circle = (x, y, r, fill, more = '') => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"${more}/>`;
const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
const lined = (colour, w) => ` stroke="${colour}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round"`;
const each = (count, f) => Array.from({ length: count }, (_, i) => f(i)).join('');
/** Along the bottom of the cover, up to a line through these heights. */
const land = (tops, fill) => path(`M0 100L${tops.map((y, i) => `${n((i * 100) / (tops.length - 1))} ${n(y)}`).join('L')}L100 100Z`, fill);
exports.COVER_DESIGNS = {
    /** A sun going down into the sea. */
    sunset: ([a, b, one, two, line], r) => {
        const x = 32 + r() * 36;
        return rect(0, 0, 100, 60, a) + circle(x, 58, 27, one) + each(3, (i) => rect(0, 40 + i * 7, 100, 1.4 + i, a)) + rect(0, 60, 100, 40, b)
            + each(6, (i) => rect(x - 22 + i * 3 + r() * 4, 65 + i * 6, 44 - i * 6, 2, i % 2 ? two : line, ' rx="1"'));
    },
    /** Rings, spreading from somewhere off the middle. */
    rings: ([a, b, one, two, line], r) => {
        const [x, y] = [25 + r() * 50, 25 + r() * 50];
        return rect(0, 0, 100, 100, a) + each(8, (i) => circle(x, y, 92 - i * 11.4, [b, a, one, a, two, b, line, one][i]));
    },
    /** Ranges behind ranges, with a moon. */
    ranges: ([a, b, one, two, line], r) => {
        const tops = (y, by) => Array.from({ length: 7 }, (_, i) => y + (i % 2 ? -by : by * 0.5) * (0.4 + r()));
        return rect(0, 0, 100, 100, a) + circle(20 + r() * 60, 26, 11, line) + land(tops(56, 17), b) + land(tops(70, 14), one) + land(tops(86, 11), two);
    },
    /** Waves, one over another. */
    waves: ([a, b, one, two, line], r) => {
        const from = r() * 40;
        return rect(0, 0, 100, 100, a) + each(6, (i) => {
            const y = 22 + i * 14;
            const x = -40 - ((from + i * 13) % 40);
            return path(`M${n(x)} ${y}q10 -13 20 0${'t20 0'.repeat(9)}V110H${n(x)}Z`, [b, one, two, line, one, b][i]);
        });
    },
    /** Tiles, each a quarter of a circle. */
    tiles: ([a, b, one, two, line], r) => rect(0, 0, 100, 100, a) + each(16, (i) => {
        const [x, y] = [(i % 4) * 25, Math.floor(i / 4) * 25];
        const [ground, ink] = [[a, b, line][Math.floor(r() * 3)], [one, two][Math.floor(r() * 2)]];
        const q = [[0, 0, 'h25a25 25 0 0 1 -25 25z'], [25, 0, 'v25a25 25 0 0 1 -25 -25z'], [25, 25, 'h-25a25 25 0 0 1 25 -25z'], [0, 25, 'v-25a25 25 0 0 1 25 25z']][Math.floor(r() * 4)];
        return rect(x, y, 25.3, 25.3, ground) + path(`M${x + q[0]} ${y + q[1]}${q[2]}`, ink);
    }),
    /** How loud it is, from low to high. */
    meter: ([a, b, one, two, line], r) => rect(0, 0, 100, 100, b) + rect(8, 8, 84, 84, a) + each(9, (i) => {
        const h = 14 + r() * 56;
        return rect(14.5 + i * 8.1, 84 - h, 5.6, h, i % 3 === 1 ? two : one) + rect(14.5 + i * 8.1, 80 - h, 5.6, 2, line);
    }),
    /** Rays from a corner. */
    rays: ([a, b, one, two, line], r) => {
        const x = r() < 0.5 ? 0 : 100;
        return rect(0, 0, 100, 100, a) + each(9, (i) => {
            const at = (k) => {
                const t = (k * Math.PI) / 36;
                return `${n(x + (x ? -1 : 1) * Math.cos(t) * 160)} ${n(100 - Math.sin(t) * 160)}`;
            };
            return path(`M${x} 100L${at(i * 2)}L${at(i * 2 + 1)}Z`, i % 3 === 2 ? two : one);
        }) + circle(x, 100, 36, b) + circle(x, 100, 25, line) + circle(x, 100, 13, one);
    },
    /** A planet, and what goes round it. */
    orbits: ([a, b, one, two, line], r) => {
        const tilt = -35 + r() * 70;
        return rect(0, 0, 100, 100, b) + each(16, () => circle(r() * 100, r() * 100, 0.5 + r() * 0.8, line)) + `<g transform="rotate(${n(tilt)} 50 50)">`
            + each(3, (i) => `<ellipse cx="50" cy="50" rx="${30 + i * 9}" ry="${9 + i * 5}" fill="none"${lined(i === 1 ? two : a, 1.6)}/>`)
            + circle(50, 50, 18, one) + path('M32 50a18 18 0 0 0 36 0z', two, ' opacity="0.55"') + path('M20 50a30 9 0 0 0 60 0', 'none', lined(a, 1.6)) + circle(89 - r() * 4, 47, 3.4, line) + '</g>';
    },
    /** One big flower. */
    flower: ([a, b, one, two, line], r) => {
        const petals = 7 + Math.floor(r() * 4);
        const turn = r() * 40;
        return rect(0, 0, 100, 100, a) + path('M50 50C54 70 48 84 52 104', 'none', lined(b, 4)) + each(petals, (i) => `<ellipse cx="50" cy="25" rx="9" ry="19" fill="${i % 2 ? one : two}" transform="rotate(${n(turn + (i * 360) / petals)} 50 48)"/>`)
            + circle(50, 48, 11, line) + circle(50, 48, 6, b);
    },
    /** A cassette, at an angle. */
    cassette: ([a, b, one, two, line], r) => rect(0, 0, 100, 100, a) + each(7, (i) => rect(-10 + i * 18, 0, 7, 100, b)) + `<g transform="rotate(${n(-16 + r() * 32)} 50 50)">` + rect(15, 27, 70, 46, one, ' rx="4"') + rect(21, 32, 58, 25, line, ' rx="2"') + rect(21, 36, 58, 4, two)
        + rect(33, 43, 34, 11, one, ' rx="5.5"') + circle(39, 48.5, 4, line) + circle(61, 48.5, 4, line) + path('M31 73l4 -10h30l4 10z', two) + '</g>',
    /** An archway through an archway, to somewhere bright. */
    arches: ([a, b, one, two, line], r) => {
        const x = 42 + r() * 16;
        const arch = (w, top, fill) => path(`M${n(x - w)} 100V${n(top + w)}a${w} ${w} 0 0 1 ${w * 2} 0V100Z`, fill);
        return rect(0, 0, 100, 100, a) + arch(42, 6, b) + arch(33, 18, one) + arch(24, 30, two) + arch(15, 42, line) + circle(x, 62, 7, one) + rect(0, 92, 100, 8, b);
    },
    /** Stripes on the slant, and a circle that turns them over. */
    slant: ([a, b, one, two, line], r) => {
        const [x, y, s] = [34 + r() * 32, 34 + r() * 32, r() < 0.5 ? 45 : -45];
        const stripes = (p, q) => `<g transform="rotate(${s} 50 50)">` + rect(-30, -30, 160, 160, p) + each(10, (i) => rect(-30 + i * 16, -30, 8, 160, q)) + '</g>';
        return stripes(a, one) + `<clipPath id="c"><circle cx="${n(x)}" cy="${n(y)}" r="27"/></clipPath><g clip-path="url(#c)">${stripes(two, b)}</g>` + `<circle cx="${n(x)}" cy="${n(y)}" r="27" fill="none"${lined(line, 2.5)}/>`;
    },
};
const DESIGNS = Object.keys(exports.COVER_DESIGNS);
/** FNV-1a, with its bits stirred. */
function hash(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++)
        h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
}
/** The same name, however it's typed. */
const plain = (s) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
/** Which cover is an album's. (By its name alone: that's all every page knows of it.) */
function coverOf(album) {
    const seed = hash(plain(album));
    return { design: DESIGNS[seed % DESIGNS.length], colours: Math.floor(seed / DESIGNS.length) % exports.COVER_COLOURS.length, seed };
}
/** A cover, as an SVG: any design in any colours. */
function drawCover({ design, colours, seed }) {
    let s = seed;
    const r = () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="300" height="300">${exports.COVER_DESIGNS[design](exports.COVER_COLOURS[colours], r)}</svg>`;
}
const made = new Map();
/** The address of an album's default cover, for an <img>. A song without an album goes by its own name. */
function defaultCover(album, song = '') {
    const name = album?.trim() ? album : song;
    let url = made.get(name);
    if (!url) {
        if (made.size > 500)
            made.clear();
        made.set(name, (url = `data:image/svg+xml,${encodeURIComponent(drawCover(coverOf(name)))}`));
    }
    return url;
}
