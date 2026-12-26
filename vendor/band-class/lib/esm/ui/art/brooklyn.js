/**
 * Band Class art — Lower Manhattan from a roof in Downtown Brooklyn, near
 * Tillary Street, looking northwest: after the user's own photograph, taken at
 * sunset, and four more from the same place at other hours.
 *
 * It's about the skyline (manhattan.ts), with One World Trade Center in the
 * middle of it, which nothing ever crosses. The Brooklyn Bridge comes over the
 * river toward us at the right. The sun does go down at the left here, and the
 * moon sets there as the sun comes up behind us, onto all that glass. The roof
 * we're on is made up; what's tall on it stands outside the photograph.
 */
import { drift, hex, mix, sprite } from '../pixel';
import { sizeIn } from '../../core/catalog';
import { bayer, noise, patch, rough, speck, tone, vivid } from './canvas';
import { skyPainted } from './heavens';
import { along, dye, leafy, tinter, tones } from './land';
import { bar as level, starlight } from './lights';
import { BEACONS, BRICK, BROWN, City, GREY, LANTERNS, LIT, ONE, SAND, STONE, TEAL, WHITE, gleam, jersey, towers, waterfront } from './manhattan';
import { daylight, isDark, sky } from './scenery';
import { INK, blob, box, distance, ell, extra, floor3d, glowAt, limb, mod, paint, poly, ramp, secret, shadow, wire, within } from './stage';
const { sin, cos, max, min, abs, round, floor, hypot, sqrt, PI } = Math;
const clamp01 = (v) => max(0, min(1, v));
const smooth = (v) => clamp01(v) ** 2 * (3 - 2 * clamp01(v));
/** The sunset as it was: across at these x, and down from y -21 every 5.87. */
const ACROSS = [2, 72, 144, 259, 360, 475];
const SUNSET = `d6e6f8 b8dcf6 84cbf4 62bff2 3fb4ef 089fe6|dce8f9 c4e0f7 98d2f5 78c6f3 4cb7ee 029ee6|e8ebf8 d5e5f7 a5d1f5 9acdf2 53b6ed 029de4|ededf8 d9e3f5 cbdef5 aacef2 61b4ea 099ce2
efecf3 e4e6f5 cddaf3 aac9ef 53a7e5 1697de|f9eef2 ede9f2 daddf1 95b3e6 75ace3 0a8bd8|faeded f3e7ee d0c8e5 abb6e3 80a6df 1f85d4|fde4e2 f3dae1 dfcae0 bbb9e1 7795d8 4083d0
feddd4 fad8d7 e8c6d8 c1b1d9 8c96d4 3774c8|ffd4c7 fbcac9 f0c1d0 ccafd5 8987cb 607ac8|fecbb9 fdc5c1 f4bbc5 d7b2d2 a692cb 6876c4|fec9b5 fcb6b2 f6b5c0 daabcd 9b80c3 666ebf
ffc7af febbb2 f7acbc d399c9 a07ac0 696abc|febfa6 fca2a5 fab1b8 dd9dc6 9d71bb 746ab8|feb3a1 fdaca8 f79eb5 d38ec4 956ab8 6261b7|fd9299 f57ca4 d87bb9 b87ec3 8563b7 3b57b3
eb68a2 de6ead d179bb c484c4 8361b7 4f5bb4|da68aa e276b1 cf7fc0 a77bc4 6c5eb7 565eb6|d16baf d473b6 df90c1 c689c7 7260b8 4c5db7|d475b5 d07dbc c07cc0 9581c8 555fb9 4b60b7
9e71bc 9c79c2 a27ec4 9285cb 5660b8 8568b9|8c78c3 987fc6 a684c8 c390ca b06cb7 8b6ab9|9478c4 a186c8 b088c8 b884c6 8a69b9 906eb9|a87cc4 b88bc8 b486c6 b07cc4 916cbc 9b70b9
b07ec4 b886c6 b684c6 c084c6 bd75bb b376ba|a07cc4 a884c6 ac84c8 b480c6 a573bd 8c71b2|7884c4 8086c6 8488c8 8084c8 6f80c5 6480bc`.split(/[|\n]/).map((r) => r.split(' ').map(hex));
/** Skies of the other hours, from the top of the picture down to the hills. */
const SKIES = {
    dawn: [[-22, '#2c3a78'], [20, '#46508f'], [58, '#6a66a2'], [86, '#a080ac'], [102, '#c696ae'], [116, '#a88cb0'], [128, '#7f86b2'], [140, '#7a82ae']],
    day: [[-22, '#0a86de'], [30, '#1f9ce8'], [70, '#5cb8ee'], [104, '#a4d4f0'], [140, '#d2e6f2']],
    night: [[-22, '#070b26'], [20, '#0e1434'], [60, '#191e48'], [96, '#2c2a5a'], [120, '#46385f'], [140, '#5c4660']],
};
/** Where the bridge's roadway is, coming down toward us: its left and right edges at each height. */
const LEFT = along([[176, 373], [181, 379], [187, 386], [198, 389], [208, 395], [220, 401], [230, 413], [238, 424], [246, 435], [258, 450]]);
const RIGHT = along([[176, 385], [181, 394], [187, 402], [198, 410.5], [208, 415], [220, 423], [230, 432], [238, 441], [246, 454], [258, 471]]);
/** `s` of the way from Manhattan to where it goes behind our wall; `u` across it. */
const onRoad = (s, u) => {
    const y = 177 + 80 * clamp01(s) ** 1.55;
    return [LEFT(y) + (RIGHT(y) - LEFT(y)) * u, y];
};
const LANES = [0.07, 0.21, 0.35, 0.65, 0.79, 0.92];
const FAR_PIER = { x0: 369, x1: 388, top: 157, deck: 177, foot: 199, arches: [[373, 378], [381, 386]], arch: 163 };
const NEAR_PIER = { x0: 380, x1: 406, top: 164, deck: 188, foot: 215, arches: [[385, 392], [396, 402]], arch: 170 };
/** There's a way through at this pixel. */
const through = (q, x, y) => y < q.deck && q.arches.some(([a, b]) => {
    const e = abs((x + 0.5 - (a + b) / 2) / ((b - a) / 2));
    return e < 1 && y > q.arch + e ** 1.7 * (b - a) * 0.9;
});
const stoneAt = (q, x, y) => x >= q.x0 && x < q.x1 && y >= q.top && y < q.deck && !through(q, x, y);
/** The cables that come down to our side from the near tower, as heights at each x. */
const CABLES = [
    { x0: 381, x1: 396, y0: 166, y1: 212 }, { x0: 393, x1: 404, y0: 166, y1: 213 }, { x0: 395, x1: 409, y0: 166, y1: 213 }, { x0: 404, x1: 418, y0: 166, y1: 214 },
];
const hangs = (k, x) => {
    const u = (x - k.x0) / (k.x1 - k.x0);
    return k.y0 + (k.y1 - k.y0) * (1 - (1 - u) ** 1.7);
};
/** The two slab towers of flats that play the whole song. */
const SLABS = [
    { x0: 117, x1: 161, top: 149, base: 230, turn: 124, n: 12, rows: 21 },
    { x0: 290, x1: 343, top: 166, base: 228, turn: 304, n: 13, rows: 16 },
];
export function brooklyn(c) {
    const { bg, L, R, T, time } = c;
    const hours = {
        dawn: { amb: [206, 186, 210], fig: [240, 226, 238], rim: [255, 206, 170], side: 1 },
        day: { amb: [255, 254, 250], sun: [255, 250, 230], side: -1 },
        dusk: { amb: [150, 132, 190], fig: [224, 204, 232], rim: [255, 150, 150], rimA: 0.6, side: -1 },
        night: { amb: [78, 82, 138], fig: [192, 192, 228], rim: [255, 200, 130], side: 1 },
    };
    const h = daylight(c, hours[time]);
    const night = time === 'night';
    const dark = isDark(time);
    const lit = LIT[time];
    c.outdoors = true;
    c.size = sizeIn('brooklyn');
    c.floor = [[176, 289], [306, 289], [150, 293], [334, 294]];
    c.wall = [];
    c.gear = [272, 282];
    const found = secret(c, ['camera', 'necklace', 'mast']);
    /** How far into it we are, 0..1 and back. */
    const eclipse = (m) => {
        const s = found(m);
        return s < 11 ? smooth(s / 1.8) * smooth((11 - s) / 1.8) : 0;
    };
    // --- the sky ---
    // (Its arc: the sun's off to the left all day, and comes into the picture only to set.)
    sky(c, L, T, R - L, 150 - T, { r: 12, hour: h, stars: 0, arc: { x0: -1180, x1: 66, hz: 134, top: 190 } });
    c.heaven.moonless = true;
    if (time === 'dusk')
        c.heaven.own = { glow: [255, 132, 108], face: [255, 232, 190] };
    paintSky(c);
    c.touch.push({ id: 'sky', kind: 'sky', x: 0, y: 0, w: 30, h: 30 }, { id: 'evening', kind: 'sky', x: 330, y: 20, w: 110, h: 60, far: true });
    if (night)
        within(c, (p, m) => starlight(p, m, { x0: L, x1: R, top: T, below: () => 92, n: 74, seed: 61, from: c.from, to: c.to }));
    if (time !== 'day')
        within(c, (p, m) => moon(p, c, m, eclipse(m), night || time === 'dawn'));
    else
        within(c, (p, m) => rainbow(p, eclipse(m)));
    distance(c, 0.02);
    // --- New Jersey, and the glow of the city on the air over it ---
    jersey(c);
    const over = { tops: null };
    within(c, (p, m) => {
        const v = dark ? (m.on ? 0.1 + 0.95 * m.bass : 0.26) : time === 'dawn' ? 0.1 + 0.5 * m.bass : 0.7 * m.bass;
        if (v < 0.03 || !over.tops)
            return;
        const col = { dawn: [255, 196, 176], day: [255, 255, 255], dusk: [255, 120, 190], night: [255, 150, 96] }[time];
        const top = time === 'day' ? 96 : 72;
        for (let y = top; y < 150; y++) {
            const a = min(0.62, v * 0.62 * ((y - top) / (136 - top)) ** 1.5) * (y > 136 ? (150 - y) / 14 : 1);
            if (a < 0.02)
                continue;
            // (Not where there are towers in front of it.)
            for (let x = c.from; x < c.to; x++)
                if (y < over.tops[x - L + 2] + 2 || y < over.tops[max(0, x - L - 2)] + 2)
                    p.set(x, y, col, a);
        }
    });
    distance(c, 0.03);
    // --- the towers ---
    const back = towers(c);
    over.tops = back.tops;
    within(c, playWindows(c, back.wins, 0.34, 1));
    within(c, (p, m) => {
        if (dark)
            return;
        // By day the sun goes over all that glass, with the middle of the song.
        const v = m.on ? 0.1 + 0.62 * m.mids : 0.24;
        gleam(p, back, back.sheets, (c.now.lean * 0.5 + 0.5) * 2 + m.clock * 0.012, v, time === 'dawn' ? [255, 226, 160] : [255, 255, 250], c.from, c.to);
    });
    within(c, (p, m) => {
        const v = eclipse(m);
        if (time === 'day' || v < 0.02)
            return;
        // Under that moon the glass is all on fire.
        for (const s of back.sheets)
            for (let y = s.top; y < s.base; y++) {
                const col = mix([255, 190, 150], [255, 142, 20], clamp01((y - s.top) / 70));
                for (let x = s.x0 + 1; x < s.x1 - 1; x++)
                    if (back.seen(s.of, x, y))
                        p.set(x, y, col, (s.gold ? 0.78 : 0.34) * v);
            }
    });
    mast(c, dark);
    c.touch.push({ id: 'mast', kind: 'poke', x: 214, y: 12, w: 26, h: 84, far: true });
    if (time === 'day')
        within(c, cloudShade(c, back.tops, 178, 0.026, 5));
    distance(c, 0.05);
    // --- along the river ---
    const front = waterfront(c);
    river(c, h);
    within(c, playWindows(c, front.wins, 0.3, 2));
    highway(c, dark);
    ferries(c, dark);
    distance(c, 0.07);
    // --- Brooklyn: the bridge, flats, warehouses, the park ---
    const near = heights(c, h, dark);
    if (!night)
        flock(c);
    within(c, steamUp(c));
    within(c, playWindows(c, near.wins, 0.36, 3));
    distance(c, 0.1);
    // --- the courthouses ---
    courts(c, dark);
    distance(c, 0.16);
    // --- the brick blocks right in front of us ---
    blocks(c, dark);
    if (time === 'dawn')
        within(c, mist(c));
    c.rate = 0.24;
    terrace(c, h, dark);
}
// --- the sky ----------------------------------------------------------------------------
function paintSky(c) {
    const { bg, L, R, T, time } = c;
    const to = 150;
    const stops = time === 'dusk' ? null : SKIES[time].map(([y, v]) => [y, hex(v)]);
    for (let y = T; y < to; y++)
        for (let x = L; x < R; x++) {
            let col;
            if (time === 'dusk') {
                // Cloud drawn out into silk, a little downhill to the left.
                const slant = y + (x - 240) * 0.012;
                const silk = rough(x / 210, slant / 1.9, 3, 3) - 0.5;
                const wide = rough(x / 330, slant / 8, 4, 2) - 0.5;
                const at = max(0, min(SUNSET.length - 1.001, (slant + 21 + silk * 5 + wide * 9) / 5.87));
                const j = floor(at);
                let i = 0;
                while (i < ACROSS.length - 2 && x > ACROSS[i + 1])
                    i++;
                const u = clamp01((x - ACROSS[i]) / (ACROSS[i + 1] - ACROSS[i]));
                const row = (k) => mix(SUNSET[k][i], SUNSET[k][i + 1], u);
                col = mix(row(j), row(j + 1), at - j);
                col = silk > 0 ? mix(col, [255, 214, 226], silk * 0.42) : mix(col, [70, 64, 160], -silk * 0.42);
            }
            else {
                let k = 1;
                while (k < stops.length - 1 && y > stops[k][0])
                    k++;
                const [a, b] = [stops[k - 1], stops[k]];
                col = mix(a[1], b[1], clamp01((y - a[0]) / (b[0] - a[0])));
                if (time === 'dawn') {
                    const wisp = rough(x / 120 + y / 60, y / 7, 5, 4) - 0.56;
                    if (wisp > 0)
                        col = mix(col, [226, 150, 172], min(0.5, wisp * 3.2) * clamp01((y + 30) / 90));
                }
            }
            // In steps, one worked into the next.
            const d = (bayer(x, y) - 0.5) * 7;
            bg.set(x, y, [round((col[0] + d) / 7) * 7, round((col[1] + d) / 7) * 7, round((col[2] + d) / 7) * 7]);
        }
    if (time === 'night')
        for (let k = 0; k < 170; k++) {
            const [x, v] = [L + speck(k, 1, 7) * (R - L), speck(k, 2, 7) ** 1.4];
            bg.set(x, T + v * (92 - T), [222, 226, 255], 0.75 * (1 - v * 0.8));
        }
    skyPainted(c.heaven, bg, L, T, R - L, to - T, true);
    if (time === 'day') {
        // Fair-weather cloud: big ones overhead, small ones by the hundred at the far end of the sky.
        const big = [[-150, 44, 120, 34], [28, 24, 78, 42], [182, 30, 106, 24], [240, -4, 170, 26], [410, 24, 44, 14], [430, 52, 104, 30], [505, 36, 60, 26], [620, 30, 130, 38], [760, 60, 110, 30], [900, 34, 120, 36]];
        for (const [k, [x, y, w, t]] of big.entries())
            cumulus(c, x, y, w, t, k);
        for (let k = 0; k < 74; k++) {
            const v = speck(k, 1, 9);
            const y = 66 + 62 * v;
            cumulus(c, L + speck(k, 2, 9) * (R - L), y, (74 - 44 * v) * (0.6 + 0.8 * speck(k, 3, 9)), (21 - 15 * v) * (0.6 + 0.7 * speck(k, 4, 9)), 20 + k, 0.1 + 0.5 * v);
        }
    }
    else if (time === 'night') {
        // What cloud there is has the city's light on it from below.
        for (let y = 20; y < 118; y++)
            for (let x = L; x < R; x++) {
                const n = rough(x / 74 + y / 90, y / 8, 8, 4) - 0.55;
                if (n > 0)
                    bg.set(x, y, mix([44, 40, 84], [122, 84, 104], clamp01((y - 20) / 96)), min(0.55, n * 5));
            }
    }
    skyPainted(c.heaven, bg, L, T, R - L, to - T, false);
}
/** A heap of cloud, flat underneath, `w` across and `t` tall, on (x, y). */
function cumulus(c, x, y, w, t, seed, far = 0) {
    const cols = ['#8fa6cc', '#b2c4e0', '#d2def0', '#eaf1f9', '#ffffff'].map((v) => mix(hex(v), hex('#bfdcf0'), far));
    const n = max(5, round(w / 7));
    const puffs = Array.from({ length: n * 2 }, (_, k) => {
        const u = (k % n + 0.5 + (speck(k, 1, seed + 40) - 0.5)) / n;
        const up = (1 - (2 * u - 1) ** 2) ** 0.7 * (0.55 + 0.45 * noise(u * 4.5, 1, seed + 41));
        const r = max(1.6, t * 0.4 * up * (0.7 + 0.5 * speck(k, 2, seed + 40)));
        return { x: x + (u - 0.5) * w, y: y - (k < n ? r * 0.5 : max(r * 0.5, t * up - r)), r };
    });
    for (let j = floor(y - t * 1.2); j <= y + 1; j++)
        for (let i = floor(x - w * 0.6); i <= x + w * 0.6; i++) {
            let [z, lum] = [0, 0];
            const wob = (rough(i / 4.5, j / 3.6, seed + 42, 3) - 0.5) * 3.4;
            for (const q of puffs) {
                const [a, b] = [(i - q.x + wob) / q.r, (j - q.y + wob * 0.6) / q.r];
                const d = a * a + b * b;
                if (d >= 1)
                    continue;
                const v = sqrt(1 - d) * q.r + q.r * 0.3;
                if (v > z)
                    [z, lum] = [v, 0.62 - b * 0.42 - a * 0.2];
            }
            if (z <= 0)
                continue;
            const under = clamp01((y - j) / max(3, t * 0.5));
            c.bg.set(i, j, tone(cols, lum * 0.62 + under * 0.42 + (rough(i / 3, j / 3, seed + 43, 2) - 0.5) * 0.28, i, j), j >= y ? 0.5 : z < 1.4 ? 0.6 : 1);
        }
}
/** The face of the moon: seas on it, and the edge that's still in the sun. */
const SEAS = 40;
const face = Array.from({ length: SEAS * SEAS }, (_, i) => {
    const [a, b] = [((i % SEAS) / SEAS) * 2 - 1, (floor(i / SEAS) / SEAS) * 2 - 1];
    const sea = smooth((rough(a * 2.1 + 9, b * 2.1 + 4, 77, 4) - 0.44) * 5);
    const sun = smooth((a * 0.86 + b * 0.5 - 0.14) / 0.8);
    return mix(mix(mix([208, 92, 58], [240, 160, 104], clamp01(0.5 + a * 0.5 - b * 0.2)), [150, 62, 50], sea * 0.62), [255, 240, 214], sun * (1 - sea * 0.4));
});
/** In the earth's shadow: going down as day comes, or up when it's asked for. */
function moon(p, c, m, v, usual) {
    const since = c.now.kind === 'moon' ? ((1 - c.now.lean) / 2) * 1.2 : 1.2 + ((1 - c.now.lean) / 2) * 2.8;
    // (From the middle of the night, when it's still above the picture, till it's behind the towers.)
    const there = usual && since > 0.7 && since < 2.7;
    const [x0, y0] = there ? [104 + 75 * (since - 1.6), 62 + 100 * (since - 1.6)] : [113, 170];
    if (!there && v <= 0)
        return;
    const [x, y, r] = [x0 + (113 - x0) * v, y0 + (43 - y0) * v, 14 + 4.5 * v];
    glowAt(p, x, y, r * (3 + 2.4 * v), r * (2.8 + 1.8 * v), [226, 112, 70], 0.32 + 0.4 * v + 0.12 * (m.on ? m.bass : 0));
    for (let j = floor(y - r - 1); j <= y + r + 1; j++)
        for (let i = floor(x - r - 1); i <= x + r + 1; i++) {
            const [a, b] = [(i - x) / r, (j - y) / r];
            const edge = (1 - hypot(a, b)) * r + 0.5;
            if (edge > 0)
                p.set(i, j, face[min(SEAS - 1, max(0, floor((b + 1) * SEAS / 2))) * SEAS + min(SEAS - 1, max(0, floor((a + 1) * SEAS / 2)))], min(1, edge));
        }
}
function rainbow(p, v) {
    if (v < 0.02)
        return;
    const [x, y] = [412, 196];
    for (const [r0, wide, a] of [[118, 11, 0.46], [142, 9, 0.17]])
        for (let j = floor(y - r0 - 1); j < 160; j++)
            for (const e of [-1, 1]) {
                const reach = sqrt(max(0, r0 ** 2 - (y - j) ** 2));
                const inner = sqrt(max(0, (r0 - wide) ** 2 - (y - j) ** 2));
                for (let i = floor(inner); i <= reach; i++) {
                    const u = clamp01((r0 - hypot(i, y - j)) / wide);
                    const hue = r0 < 130 ? u : 1 - u;
                    p.set(x + e * i, j, [255 * clamp01(1.5 - abs(hue - 0.05) * 3) + 120 * clamp01(1 - abs(hue - 1) * 4), 255 * clamp01(1.4 - abs(hue - 0.42) * 3.4), 255 * clamp01(1.4 - abs(hue - 0.82) * 3.2)], a * v * sin(PI * clamp01(u * 0.9 + 0.05)));
                }
            }
}
// --- the city --------------------------------------------------------------------------------
/** Some of the windows are brighter with the middle of the song, or come on as there's more of it; and they go out one by one as it gets late. */
function playWindows(c, wins, share, seed) {
    const night = c.time === 'night';
    const kept = wins.map((w, k) => ({ ...w, own: speck(k, seed, 201), late: speck(k, seed, 202) })).filter((w) => w.own < share || (night && w.late < 0.62));
    return (p, m) => {
        const late = night && c.now.kind === 'moon' ? clamp01((0.12 - c.now.lean) / 1.1) * 0.62 : 0;
        const up = m.on ? m.mids : 0.25;
        for (const w of kept) {
            if (w.x < c.from || w.x > c.to)
                continue;
            if (w.late < late) {
                p.rect(w.x, w.y, w.w, w.h, w.off, min(1, (late - w.late) * 14));
                continue;
            }
            if (w.own >= share)
                continue;
            const u = w.own / share;
            // A third only come on for a loud part; the rest have the voices in them.
            const v = u < 0.3 ? 0.95 * clamp01((m.energy - u * 2) * 3) : (0.1 + 0.9 * up) * (0.72 + 0.28 * sin(m.clock * 0.5 + u * 60));
            p.rect(w.x, w.y, w.w, w.h, [255, 246, 214], v * 0.85);
        }
    };
}
/** Clouds have shadows, and they go over the city. */
function cloudShade(c, tops, to, speed, seed) {
    return (p, m) => {
        const at = patch((x, y) => noise(x / 74 - m.clock * speed, y / 60 + 3, seed), c.from, c.to, 8, 8);
        for (let y = 70; y < to; y++) {
            const row = at(y);
            for (let i = 0; i < row.length; i++) {
                const x = c.from + i;
                const a = smooth((row[i] - 0.5) * 3.4) * 0.34;
                if (a > 0.02 && y >= tops[x - c.L])
                    p.set(x, y, [36, 52, 92], a);
            }
        }
    };
}
/** One World Trade's mast, and the red lights and lanterns on the rest. */
function mast(c, dark) {
    within(c, (p, m) => {
        const s = m.since('mast');
        const show = s < 6 ? smooth(s / 0.4) * smooth((6 - s) / 1.2) : 0;
        const v = max(dark ? 0.8 : 0, show);
        if (v > 0)
            for (let y = ONE.tip; y < ONE.roof - 3; y++) {
                const u = (y - ONE.tip) / 32;
                // Violet of an evening; touched, all the colours run up it.
                const hue = mod(u * 1.2 + s * 0.55, 1) * 2 * PI;
                const col = show ? mix([196, 96, 255], [150 + 105 * sin(hue), 150 + 105 * sin(hue + 2.1), 150 + 105 * sin(hue + 4.2)], show) : [196, 96, 255];
                const w = y > 36 ? 3 : y > 25 ? 2 : 1;
                p.rect(227 - (y > 36 ? 1 : 0), y, w, 1, col, v * (y % 5 === 0 ? 0.45 : 0.9));
                if (show && y % 3 === 0)
                    glowAt(p, 227.5, y, 11, 9, col, 0.55 * show);
            }
        if (show > 0) {
            // ... and round the top floors.
            for (let y = ONE.roof; y < ONE.roof + 40; y++) {
                const hue = mod((y - ONE.roof) / 38 - s * 0.55, 1) * 2 * PI;
                p.rect(ONE.x0 + 1, y, ONE.x1 - ONE.x0 - 2, 1, [150 + 105 * sin(hue), 150 + 105 * sin(hue + 2.1), 150 + 105 * sin(hue + 4.2)], 0.5 * show * (1 - (y - ONE.roof) / 40));
            }
        }
    });
    within(c, (p, m) => {
        // Aeroplanes are warned off with the highs, and on the beat.
        for (const [k, [x, y]] of BEACONS.entries()) {
            if (x < c.from - 8 || x > c.to + 8)
                continue;
            const slow = 0.5 + 0.5 * sin(m.clock * 1.3 + k * 1.9);
            const v = clamp01((m.on ? 0.16 + 0.8 * m.highs + (k % 2 === mod(floor(m.t), 2) ? 0.6 * m.pulse : 0) : 0.15 + 0.6 * slow) * (dark ? 1 : 0.7));
            p.set(x, y, [255, 84, 70], 0.35 + 0.65 * v);
            glowAt(p, x, y, dark ? 10 : 4, dark ? 9 : 4, [255, 60, 60], v * (dark ? 0.8 : 0.3));
        }
        if (dark)
            for (const [k, [x, y]] of LANTERNS.entries()) {
                p.rect(x, y, 1, 2, [255, 255, 240]);
                glowAt(p, x + 0.5, y + 1, 12, 11, k ? [255, 244, 220] : [230, 255, 236], 0.62 + 0.3 * (m.on ? m.highs : 0));
            }
    });
}
/** The East River, wherever there's any to be seen between buildings. */
const REACHES = [[92, 120], [158, 236], [340, 446]];
function river(c, h) {
    const { bg, L, R, time } = c;
    const [far, near] = { dawn: ['#c0a2b4', '#7478a4'], day: ['#7fa8b4', '#2f6c78'], dusk: ['#a488c8', '#3a4a92'], night: ['#3c3c6c', '#121a42'] }[time].map(hex);
    for (let y = 192; y < 236; y++) {
        const v = clamp01((y - 192) / 26);
        for (let x = L; x < R; x++) {
            const n = rough(x / (4 + v * 9), y / (0.8 + v), 211, 3) - 0.5;
            let col = mix(far, near, clamp01(0.15 + v * 0.9 + n * 0.5));
            // The lights of the far shore, drawn down into it.
            if (time !== 'day') {
                const k = noise(x / 2.2, 1, 212);
                const down = clamp01(1 - (y - 192) / (6 + 20 * noise(x / 3, 2, 213)));
                if (k > 0.55)
                    col = mix(col, k > 0.72 ? [255, 206, 140] : [196, 206, 250], down * (time === 'dawn' ? 0.22 : 0.5) * (n > -0.08 ? 1 : 0.4));
            }
            bg.set(x, y, col);
        }
    }
    const foam = { dawn: [255, 226, 220], day: [214, 240, 240], dusk: [255, 190, 226], night: [150, 160, 232] }[time];
    within(c, (p, m) => {
        // It swells with the bass.
        const big = m.on ? 0.25 + 1.2 * m.bass : 0.5;
        for (const [a, b] of REACHES) {
            const [x0, x1] = [max(a, c.from), min(b, c.to)];
            if (x1 <= x0)
                continue;
            const wave = patch((x, y) => noise(x / (6 + (y - 192) * 0.5) - m.clock * 0.42, y / 2.1 + m.clock * 0.16, 214), x0, x1, 3, 1);
            for (let y = 193; y < 220; y++) {
                const row = wave(y);
                for (let i = 0; i < row.length; i++) {
                    const v = (row[i] - 0.5) * 0.95 * big;
                    if (v > 0.03)
                        p.set(x0 + i, y, foam, min(0.6, v));
                    else if (v < -0.03)
                        p.set(x0 + i, y, [10, 20, 60], min(0.5, -v));
                }
            }
        }
    });
    within(c, (p, m) => {
        // And glitters with what's highest.
        for (let k = 0; k < 190; k++) {
            const [a, b] = REACHES[k % 5 < 3 ? 2 : k % 5 - 3];
            const x = a + speck(k, 1, 215) * (b - a);
            if (x < c.from || x > c.to)
                continue;
            const y = 194 + speck(k, 2, 215) * 24;
            const v = (m.on ? 0.06 + 1.05 * m.highs : 0.36) * max(0, sin(m.clock * (0.8 + 0.7 * speck(k, 3, 215)) + k * 2.3)) ** 2;
            if (v > 0.04)
                p.rect(x, y, 1 + (k % 3), 1, h.sun && !isDark(time) ? [255, 252, 236] : k % 3 ? [255, 214, 160] : [226, 220, 255], min(1, v));
        }
    });
}
/** Cars on the highway by the river, and in the streets at the end of the bridge. */
function highway(c, dark) {
    within(c, (p, m) => {
        const long = exposed(m);
        for (let k = 0; k < 46; k++) {
            const right = k % 2 === 0;
            const x = c.L + mod(speck(k, 1, 221) * (c.R - c.L) + (right ? 1 : -1) * m.clock * (5 + 2 * speck(k, 2, 221)), c.R - c.L);
            if (x < c.from - 30 || x > c.to + 30)
                continue;
            const col = dark || long > 0.1 ? (right ? [255, 78, 64] : [255, 240, 206]) : [214, 218, 232];
            const tail = (dark ? 4 : 0) + 34 * long;
            for (let j = 0; j < 3; j++)
                drift(p, x - (right ? tail : 0) * ((j + 1) / 3), right ? 187 : 186.4, col, (dark ? 0.55 : 0.4 + long * 0.3) * (1 - j / 3.4), 1.5 + tail / 3, 0.8);
        }
        if (dark)
            for (const [x, y, r, col] of [[362, 178, 12, [255, 214, 160]], [357, 182, 9, [255, 110, 80]], [368, 175, 8, [255, 240, 210]], [178, 184, 12, [255, 140, 210]], [220, 187, 24, [150, 200, 255]]])
                glowAt(p, x, y, r, r * 0.7, col, 0.6);
    });
}
/** The camera's shutter is open: how much of what moves is a streak. */
const exposed = (m) => {
    const s = m.since('camera');
    return s < 6 ? smooth((s - 0.25) / 0.9) * smooth((6 - s) / 1.1) : 0;
};
/** Two ferries, there and back: from behind the flats, under the bridge, to behind the next ones along. */
function ferries(c, dark) {
    const t = (v) => dye([v], c.figure.ambient, LIT[c.time].haze, 0.08)[0];
    const TRIP = 42;
    c.touch.push({ id: 'ferry', kind: 'poke', x: 344, y: 194, w: 92, h: 20, far: true });
    within(c, (p, m) => {
        for (const e of [1, -1]) {
            const u = mod(m.clock / TRIP + (e > 0 ? 0 : 0.28), 1);
            const x = e > 0 ? 324 + 136 * u : 460 - 136 * u;
            const y = e > 0 ? 209 : 201;
            const k = e > 0 ? 1 : 0;
            const s = m.since('ferry');
            const wake = s < 5 ? 1 - s / 5 : 0;
            for (let j = 1; j < 26 + 14 * wake; j++)
                for (const q of [-1, 1])
                    drift(p, x - e * (7 + j), y + q * j * 0.07 + 0.4, [240, 246, 255], (0.3 + 0.5 * wake) * (1 - j / 40), 1.4, 0.7);
            if (dark)
                glowAt(p, x, y - 2, 13, 8, [255, 220, 160], 0.55);
            sprite(p, x, y, [10, 10, 3], (q, x, y) => {
                const [hull, white, blue] = [t([30, 60, 120]), t([244, 246, 250]), dark ? [255, 226, 150] : t([70, 120, 170])];
                q.rect(x - 7, y - 2, 14, 2, white);
                q.rect(x - 6, y, 12, 1, hull);
                q.set(x + e * 7, y - 2, white);
                q.rect(x - 5, y - 4 - k, 9, 2 + k, white);
                for (let i = -4; i < 4; i += 2)
                    q.set(x + i, y - 3, blue);
                q.rect(x + e * 2 - 1, y - 6 - k, 3, 2, white);
                q.set(x + e * 3, y - 6 - k, blue);
                q.set(x - e * 5, y - 5 - k, t([240, 120, 60]));
            });
            // Its horn.
            if (s < 2.6) {
                for (let q = 0; q < 3; q++) {
                    const r = 4 + (s - q * 0.3) * 15;
                    if (r > 4)
                        for (let g = 0; g < 48; g++)
                            p.set(x + cos((g / 24) * PI) * r, y - 6 + sin((g / 24) * PI) * r * 0.6, [255, 250, 226], 0.8 * max(0, 1 - s / 2.6));
                }
                for (let g = 0; g < 5; g++)
                    glowAt(p, x - e * (2 + s * 2) + g - 2, y - 9 - s * 5 - g, 5, 4, [250, 250, 255], 0.8 * (1 - s / 2.6));
            }
        }
    });
}
// --- on this side of the river --------------------------------------------------------------
function heights(c, h, dark) {
    const { bg, L, R, time } = c;
    const far = { dawn: 0.08, day: 0.05, dusk: 0.05, night: 0.03 }[time];
    const city = new City(c, bg, far);
    const B = 232;
    // Roofs of the old streets, as far as one can see either way.
    const shore = (x) => (x < 92 ? 196 : x < 120 ? 200 : x < 162 ? 199 : x < 232 ? 203 : x < 345 ? 206 : x < 446 ? 217 : 212);
    const ground = city.dyed(tones('#26282e', '#3a3a40', '#54504e'));
    for (let x = L; x < R; x++)
        for (let y = shore(x) + 6; y < 262; y++)
            bg.set(x, y, tone(ground, 0.4 + (rough(x / 6, y / 4, 231) - 0.5), x, y));
    const R2 = [BRICK, BROWN, STONE, BRICK, GREY, WHITE];
    for (let row = 0; row < 4; row++)
        for (let k = 0, x = L - row * 3; x < R; k++) {
            const w = 6 + 9 * speck(k, row, 232);
            const top = shore(x + w / 2) + row * 6 + 4 * speck(k, row, 233);
            // (Leave the way clear for the bridge.)
            if (!(x + w > 372 && x < 452 && top < 232)) {
                city.face({ x0: x, x1: x + w, top, base: top + 9, wall: R2[floor(speck(k, row, 234) * 6)], v: 0.55, px: 3, wx: 1, py: 4, wy: 2, lit: 0.5, how: 'home', cap: 3, seed: 2400 + row * 300 + k });
                if (speck(k, row, 235) > 0.6)
                    city.box(x + 2, top - 2, 3, 2, GREY);
            }
            x += w;
        }
    city
        // Brooklyn Heights, down the left.
        .face({ x0: -160, x1: -118, top: 178, base: B, wall: STONE, v: 0.6, lit: 0.4, how: 'home', seed: 241 })
        .face({ x0: -28, x1: -7, top: 142, base: B, wall: SAND, v: 0.72, px: 3, wx: 1, py: 4, wy: 2, lit: 0.4, how: 'home', seed: 242 })
        .face({ x0: -7, x1: 24, top: 156, base: B, wall: STONE, v: 0.6, px: 3, wx: 1, py: 4, wy: 2, lit: 0.46, how: 'home', seed: 243, cap: 4 })
        .face({ x0: 23, x1: 34, top: 153, base: B, wall: STONE, v: 0.46, px: 4, wx: 3, py: 3, wy: 2, lit: 0.34, how: 'home', seed: 244, cap: 2 })
        .face({ x0: 33, x1: 50, top: 153, base: B, wall: GREY, v: 0.66, lit: 0, px: 99, wx: 0, seed: 245 })
        .face({ x0: 49, x1: 52, top: 153, base: B, wall: BROWN, v: 0.3, px: 9, wx: 0, lit: 0, seed: 246 }).box(31, 148, 11, 5, BROWN)
        .face({ x0: -43, x1: 14, top: 200, base: 250, wall: STONE, v: 0.76, px: 3, wx: 1, py: 5, wy: 3, lit: 0.42, how: 'home', seed: 247, cap: 4 });
    // A water tank with a green hat, as they have them here.
    city.box(3, 188, 11, 12, BROWN, 0.4).peak(2, 15, 184, 189, TEAL, 1);
    city
        // The Watchtower's old warehouses, white, with rows of arches.
        .face({ x0: 231, x1: 263, top: 190, base: 212, wall: WHITE, v: 0.7, px: 3, wx: 2, py: 5, wy: 3, lit: 0.44, seed: 248, cap: 4 })
        .face({ x0: 262, x1: 283, top: 189, base: 214, wall: WHITE, v: 0.76, px: 3, wx: 2, py: 5, wy: 3, lit: 0.4, seed: 249, cap: 4 })
        .face({ x0: 278, x1: 291, top: 195, base: 216, wall: WHITE, v: 0.6, px: 3, wx: 2, py: 4, wy: 2, lit: 0.3, seed: 250, cap: 3 })
        // A stepped one, brick and stone.
        .face({ x0: 164, x1: 194, top: 206, base: B, wall: SAND, v: 0.46, px: 3, wx: 1, py: 4, wy: 2, lit: 0.46, how: 'home', seed: 251 })
        .face({ x0: 168, x1: 189, top: 200, base: 207, wall: SAND, v: 0.52, px: 3, wx: 1, py: 4, wy: 2, lit: 0.4, how: 'home', seed: 252 }).box(173, 194, 9, 6, SAND).peak(174, 181, 191, 195, BRICK, 2);
    // Two slabs of flats.
    for (const [k, s] of SLABS.entries()) {
        const plant = k ? [310, 156, 15, 10] : [130, 138, 18, 11];
        city.box(plant[0], plant[1], plant[2], plant[3], k ? BROWN : STONE, k ? 0.62 : 0.68);
        city.face({ x0: s.x0, x1: s.turn, top: s.top, base: s.base, wall: SAND, v: k ? 0.74 : 0.84, px: 3, wx: 1, py: 3, wy: 2, lit: 0.1, how: 'home', seed: 261 + k, cap: 3 });
        city.face({ x0: s.turn, x1: s.x1, top: s.top, base: s.base, wall: SAND, v: 0.42, px: 3, wx: 2, py: 3, wy: 2, lit: 0.5, how: 'home', seed: 263 + k, cap: 3 });
        // Its ribs, floor to roof, and a parapet.
        const rib = city.dyed(SAND);
        for (let x = s.turn; x < s.x1; x += 9)
            for (let y = s.top; y < s.base; y++)
                bg.set(x, y, rib[3], 0.85);
        for (let x = s.x0; x < s.x1; x++)
            bg.set(x, s.top, rib[x < s.turn ? 4 : 3]);
    }
    bridge(c, city, dark);
    // Past the bridge: glass, a black sail, and the rust-red one.
    city
        .face({ x0: 439, x1: 463, top: 187, base: 240, wall: TEAL, v: 0.86, glass: true, lit: 0.5, cool: 0.5, how: 'home', seed: 271, px: 3, wx: 2, cap: 1 })
        .face({ x0: 426, x1: 441, top: 208, base: 236, wall: TEAL, v: 0.7, px: 3, wx: 2, py: 3, wy: 2, lit: 0.4, how: 'home', seed: 272, cap: 1 });
    const curve = along([[136, 482], [142, 478], [150, 474], [160, 470], [172, 466], [186, 463], [206, 461], [240, 462]]);
    const hull = city.dyed(time === 'dawn' ? tones('#2a2630', '#4a3c40', '#7c5c48', '#c08a4c', '#f4c468') : tones('#17181f', '#282a34', '#3c3f4c', '#565a68', '#7c808c'));
    city.id++;
    for (let y = 136; y < 242; y++)
        for (let x = round(curve(y)); x < 492; x++) {
            const i = x - round(curve(y));
            const rib = y % 4 === 0;
            const win = !rib && i % 3 !== 0;
            city.put(x, y, tone(hull, (rib ? 0.86 : 0.42) - i * 0.008 + (rough(x / 5, y / 7, 273) - 0.5) * 0.3, x, y));
            if (win && i > 1 && y % 4 === 1 && speck(floor(i / 3), floor(y / 4), 274) < 0.34 * LIT[time].on && i % 3 === 1)
                city.wins.push({ x, y, w: 2, h: 2, col: [240, 190, 120], off: hull[0], q: speck(x, y, 275), of: city.id });
        }
    city.face({ x0: 447, x1: 482, top: 224, base: 244, wall: BROWN, v: 0.4, px: 2, wx: 1, py: 30, wy: 29, lit: 0, seed: 276, cap: 3 });
    const rust = tones('#3c1e1c', '#64302a', '#8c4434', '#b05c44', '#cc7a5c');
    city
        .face({ x0: 486, x1: 556, top: 160, base: 262, wall: rust, v: 0.56, px: 4, wx: 2, py: 5, wy: 4, lit: 0.36, how: 'home', seed: 277, cap: 2 })
        .face({ x0: 491, x1: 552, top: 129, base: 162, wall: rust, v: 0.66, px: 4, wx: 2, py: 5, wy: 4, lit: 0.36, how: 'home', seed: 278, cap: 2 });
    for (let k = 0, x = 556; x < R; k++) {
        const w = 18 + 26 * speck(k, 1, 279);
        city.face({ x0: x, x1: x + w, top: 206 - 44 * speck(k, 2, 279), base: 262, wall: [BRICK, SAND, GREY, TEAL][k % 4], v: 0.55, px: 4, wx: 2, py: 5, wy: 3, lit: 0.42, how: 'home', seed: 280 + k });
        x += w;
    }
    city.light();
    // The plane trees of Cadman Plaza, and what they do with the bass.
    const LEAF = city.dyed({ dawn: tones('#1c3428', '#2c5038', '#47704a', '#739258', '#b0b070'), day: tones('#1f4a1c', '#34701f', '#569428', '#82b636', '#b4d654'), dusk: tones('#182c30', '#244438', '#38603f', '#567a48', '#7c9654'), night: tones('#16302c', '#204834', '#32603a', '#4c7a44', '#6e9450') }[time], far);
    const canopy = [];
    for (let k = 0; k < 150; k++) {
        const x = k < 112 ? 100 + speck(k, 1, 291) * 252 : -72 + speck(k, 1, 291) * 88;
        canopy.push({ x, y: 231 + 16 * speck(k, 2, 291), s: 13 + 7 * speck(k, 3, 291) });
    }
    canopy.sort((a, b) => a.y - b.y);
    for (const [k, q] of canopy.entries())
        leafy(bg, round(q.x), round(q.y), q.s, LEAF, h.side, 292 + k, { full: 1, tall: 0.6 });
    // (No window's lit that has a tree, or the bridge, in front of it.)
    const plain = (w, x, y) => {
        const is = bg.get(x + bg.ox, y + bg.oy);
        return !!is && is.every((v, i) => abs(v - w.col[i]) < 2);
    };
    city.wins = city.wins.filter((w) => plain(w, w.x, w.y) && plain(w, w.x + w.w - 1, w.y + w.h - 1));
    within(c, (p, m) => {
        // Wind in the leaves.
        const v = m.on ? 0.1 + 1.15 * m.bass : 0.42;
        const [x0, x1] = [max(c.from, -70), min(c.to, 352)];
        const at = patch((x, y) => noise(x / 7 + m.clock * 0.55 + m.ran.bass * 0.5, y / 5 - m.clock * 0.12, 293), x0, x1, 3, 2);
        for (let y = 222; y < 246; y++) {
            const row = at(y);
            const e = smooth((y - 220) / 7);
            for (let i = 0; i < row.length; i++) {
                const x = x0 + i;
                if (x > 17 && x < 100)
                    continue;
                const a = (row[i] - 0.52) * 1.7 * v * e;
                if (a > 0.03)
                    p.set(x, y, LEAF[4], min(0.72, a));
                else if (a < -0.03)
                    p.set(x, y, LEAF[0], min(0.6, -a));
            }
        }
        // Lamps along the paths under them.
        if (dark)
            for (const x of [172, 214, 236, 330, 348])
                glowAt(p, x, 240, 11, 8, [255, 210, 130], 0.62);
    });
    // The song, all of it, in the windows of the two slabs.
    within(c, (p, m) => {
        for (const [k, s] of SLABS.entries())
            for (let i = 0; i < s.n; i++) {
                const v = level(m, k ? s.n - 1 - i : i, s.n);
                const up = v * s.rows;
                const x = s.turn + i * 3;
                if (x < c.from - 3 || x > c.to || x + 2 >= s.x1)
                    continue;
                for (let r = 0; r < up; r++) {
                    const u = r / s.rows;
                    // (From just over the trees, up.)
                    const y = s.top + 3 + (s.rows - 1 - r) * 3;
                    const col = dark ? (u < 0.55 ? mix([255, 184, 88], [255, 216, 140], u / 0.55) : mix([255, 216, 140], [255, 140, 196], (u - 0.55) / 0.45)) : time === 'dawn' ? [255, 206, 140] : [255, 250, 226];
                    p.rect(x, y, 2, 2, col, min(1, up - r) * (m.on ? (dark ? 0.86 : 0.6) : 0.3));
                }
            }
    });
    return city;
}
/** The bridge, its road to us, and everybody on it. */
function bridge(c, city, dark) {
    const { bg, time } = c;
    const granite = city.dyed(tones('#453c3a', '#665a54', '#887a70', '#a99b8c', '#c9bcaa'));
    const pier = (q, far) => {
        const cols = granite.map((v) => mix(v, LIT[time].haze, far));
        for (let y = q.top; y < q.foot; y++)
            for (let x = q.x0 - (y < q.top + 2 ? 1 : 0); x < q.x1 + (y < q.top + 2 ? 1 : 0); x++) {
                if (through(q, x, y))
                    continue;
                const u = (x - q.x0) / (q.x1 - q.x0);
                const rim = through(q, x + 1, y) || through(q, x, y + 1);
                const v = 0.56 + (u < 0.24 ? 0.12 : 0) + (x === q.x1 - 1 ? -0.3 : 0) + (rim ? 0.3 : through(q, x - 1, y) ? -0.34 : 0) + (y < q.top + 2 ? 0.2 : y === q.top + 2 ? -0.24 : 0) + (speck(floor((x + (y % 4 > 1 ? 1 : 0)) / 3), floor(y / 2), 301) - 0.5) * 0.2;
                bg.set(x, y, tone(cols, v, x, y));
                // Lamps shine up it from below.
                if (dark && y > q.deck)
                    bg.set(x, y, [255, 206, 104], (far ? 0.16 : 0.5) * (1 - u * 0.7) * clamp01((y - q.deck + 4) / 16));
            }
    };
    pier(FAR_PIER, 0.3);
    const [asphalt, line, planks] = [city.dyed(tones('#4c4c54', '#64646c', '#7e7e84')), city.dyed([hex('#c8b49c')])[0], city.dyed(tones('#8c6c50', '#b08c68'))];
    const road = (from, to) => {
        for (let y = from; y < to; y++) {
            const [a, b] = [LEFT(y), RIGHT(y)];
            for (let x = round(a) - 1; x <= b; x++) {
                if (y < 190 && stoneAt(FAR_PIER, x, y))
                    continue;
                const u = (x - a) / (b - a);
                const walk = u > 0.44 && u < 0.56;
                let col = walk ? planks[(x + y) % 2] : tone(asphalt, 0.5 + (rough(x / 3, y / 5, 302) - 0.5) * (dark ? 0.2 : 0.7), x, y);
                if (u < 0.02 || u > 0.97 || abs(u - 0.44) < 0.03 || abs(u - 0.56) < 0.03)
                    col = line;
                bg.set(x, y, col);
                // It glows with what's on it: white coming, red going.
                if (dark && !walk)
                    bg.set(x, y, u < 0.5 ? [255, 216, 150] : [255, 84, 58], 0.42 + 0.26 * speck(floor(u * 14), 1, 303));
            }
            // What holds it up, on this side of the water.
            if (y > 200)
                for (let k = 1; k < 5; k++)
                    bg.set(round(a) - 1 - k, y + 2, granite[y % 6 < 2 ? 0 : 1]);
        }
    };
    // (In at one side of the near tower, and out at ours, in front of its foot.)
    road(177, NEAR_PIER.deck);
    pier(NEAR_PIER, 0);
    road(NEAR_PIER.deck, 262);
    // Cables, and the web of wires that hangs from them.
    const steel = city.dyed(tones('#7a6250', '#a88c74', '#d0b698'));
    for (const [k, q] of CABLES.entries())
        for (let x = q.x0; x <= q.x1; x += 0.25) {
            const y = hangs(q, x);
            if (k === 1)
                continue;
            bg.set(x, y, steel[k === 3 ? 0 : 1], y < 188 ? 0.7 : 1);
            if (x % 3 === 0 && y > 186) {
                let j = y;
                while (j < 215 && !(x >= LEFT(j) && x <= RIGHT(j) && j > 189))
                    j++;
                for (let i = y + 1; i < j; i++)
                    bg.set(x, i, steel[1], 0.3);
            }
        }
    for (const [x0, y0, x1, y1] of [[371, 158, 383, 184], [386, 158, 396, 184]])
        for (let i = 0; i <= 26; i++) {
            const u = i / 26;
            const [x, y] = [x0 + (x1 - x0) * u, y0 + (y1 - y0) * (1 - (1 - u) ** 1.8)];
            if (!stoneAt(NEAR_PIER, round(x), round(y)))
                bg.set(x, y, steel[1], 0.8);
        }
    const strung = c.is('necklace', dark);
    c.touch.push({ id: 'necklace', kind: 'flip', x: 376, y: 158, w: 46, h: 34, far: true });
    // Those on it, by the clock: never the music.
    const day = city.dyed(tones('#e8e8ec', '#2c3040', '#c8443c', '#f0c040', '#5c80a8', '#a8acb4'));
    within(c, (p, m) => {
        const long = exposed(m);
        for (let k = 0; k < 84; k++) {
            const lane = k % 6;
            const toward = lane < 3;
            // (Each lane at a speed of its own, so nobody runs into anybody.)
            const s = mod((toward ? 1 : -1) * m.clock * (dark ? 0.021 : 0.012) * (1 + lane * 0.07) + (floor(k / 6) + 0.55 * speck(k, 1, 304)) / 14, 1);
            const [x, y] = onRoad(s, LANES[lane]);
            if (x < c.from - 6 || x > c.to + 6 || stoneAt(NEAR_PIER, round(x), round(y)) || stoneAt(FAR_PIER, round(x), round(y)))
                continue;
            const near = (y - 176) / 80;
            const a = smooth(s * 14);
            if (dark) {
                const col = toward ? [255, 246, 220] : [255, 70, 54];
                for (let j = 0; j < 4; j++) {
                    const [tx, ty] = onRoad(s + (toward ? -1 : 1) * j * (0.006 + 0.01 * near), LANES[lane]);
                    drift(p, tx, ty, col, a * (0.95 - j * 0.24), 1 + near * 1.3, 0.9 + near * 0.8);
                }
            }
            else {
                const col = day[floor(speck(k, 2, 304) * 6)];
                const [w, hh] = [near > 0.5 ? 3 : near > 0.12 ? 2 : 1, near > 0.42 ? 2 : 1];
                sprite(p, x, y, [4, 4, 4], (q, x, y) => {
                    q.rect(x - (w >> 1), y - hh + 1, w, hh, col, a);
                    if (hh > 1)
                        q.rect(x - (w >> 1), y - 1, w, 1, mix(col, [24, 30, 44], 0.45), a);
                });
                // Sun on windscreens, for the highs.
                const v = (m.on ? 1.1 * m.highs : 0.25) * max(0, sin(m.clock * 1.4 + k * 2.4)) ** 3;
                if (v > 0.08)
                    glowAt(p, x, y - 1, 4 + near * 3, 4 + near * 2, [255, 255, 240], min(1, v) * a);
            }
        }
        // The shutter's open: every one of them is a line the whole length of the road.
        if (long > 0.02)
            for (let y = 178; y < 260; y += 0.5)
                for (const [n, u] of [0.05, 0.12, 0.2, 0.27, 0.35, 0.41, 0.6, 0.67, 0.74, 0.81, 0.88, 0.95].entries()) {
                    const x = LEFT(y) + (RIGHT(y) - LEFT(y)) * u;
                    if (stoneAt(NEAR_PIER, round(x), round(y)) || stoneAt(FAR_PIER, round(x), round(y)))
                        continue;
                    drift(p, x, y, n < 6 ? (n % 2 ? [255, 214, 140] : [255, 252, 236]) : n % 2 ? [255, 130, 80] : [255, 46, 50], long * (0.5 + 0.3 * noise(n * 3.7, y / 9 - m.clock * 0.7, 305)), 1.1, 0.6);
                }
    });
    within(c, (p, m) => {
        // The lights along the cables.
        const s = m.since('necklace');
        if (!strung)
            return;
        const on = s < 1.4 ? s / 1.4 : 1;
        for (const [k, q] of CABLES.entries()) {
            if (k === 1)
                continue;
            const n = 11;
            for (let i = 0; i <= n; i++) {
                if (i / n > on)
                    continue;
                // (Even along the cable, however steep it is.)
                const want = q.y0 + (q.y1 - q.y0) * (i / n);
                const x = q.x0 + (q.x1 - q.x0) * (1 - (1 - i / n) ** (1 / 1.7));
                const v = m.on ? 0.3 + 0.8 * m.mids * (0.75 + 0.25 * sin(i * 0.9 - m.roll * 1.5)) : 0.62;
                p.rect(x, want, 1, 1, [255, 255, 240], dark ? 0.95 : 0.8);
                glowAt(p, x + 0.5, want + 0.5, 5, 5, [255, 248, 214], v * 0.62);
            }
        }
    });
}
/** Two courthouses: the tall one with a lit crown, and the low one behind the flagpole. */
function courts(c, dark) {
    const { bg, time } = c;
    const city = new City(c, bg, 0.02);
    const LIME = tones('#7a6c5c', '#a08f7a', '#c4b298', '#e0d0b4', '#f4e8d0');
    const on = c.is('courthouse', dark);
    c.touch.push({ id: 'courthouse', kind: 'flip', x: 22, y: 170, w: 78, h: 64, far: true });
    // Its low neighbour first: roof, plant, the wall with lamps along the top.
    const roof = city.dyed(tones('#8c8c94', '#acacb2', '#cacacc', '#e4e4e2'));
    for (let y = 234; y < 262; y++)
        for (let x = 104; x < 210; x++) {
            const u = (y - 234) / 9;
            if (u < 1 ? x < 122 - 16 * u || x > 164 + 44 * u : false)
                continue;
            bg.set(x, y, u < 1 ? tone(roof, 0.55 + (rough(x / 11, y / 2, 311) - 0.5) * 0.6, x, y) : tone(city.dyed(LIME), 0.62 + (x % 3 === 0 && y > 250 ? -0.4 : 0), x, y));
        }
    city.box(138, 230, 18, 6, WHITE, 0.5).box(163, 232, 6, 4, GREY);
    city.mast(149, 212, 231, WHITE);
    if (dark)
        for (const x of [168, 177, 186, 195, 204])
            for (let j = 0; j < 9; j++)
                for (let i = -j * 0.55; i <= j * 0.55; i++)
                    bg.set(x + i, 243 + j, [255, 236, 150], 0.9 * (1 - j / 11));
    // The tall one, in three steps; round at its left end, ribbed all over.
    const walls = city.dyed(LIME);
    const steps = [{ x0: 26, x1: 98, top: 173, base: 188 }, { x0: 22, x1: 102, top: 185, base: 226 }, { x0: 18, x1: 107, top: 221, base: 264 }];
    const CORNER = 74;
    city.id++;
    for (const [k, s] of steps.entries())
        for (let y = s.top; y < s.base; y++)
            for (let x = s.x0; x < s.x1; x++) {
                const round_ = clamp01((x - s.x0) / 26);
                const side = x >= CORNER;
                const j = y - s.top;
                // (The curve dips toward the middle of each step's edge.)
                if (j < (side ? 1 : 1.6 * (1 - sin(round_ * PI * 0.5))) && k)
                    continue;
                const rib = x % 3 === 0;
                const v = (side ? 0.44 : 0.52 + 0.24 * sin(round_ * PI * 0.7)) + (rib ? 0.2 : 0) + (j < 2 ? 0.2 : 0) + (rough(x / 5, y / 8, 312) - 0.5) * 0.16;
                let col = tone(walls, v, x, y);
                if (!rib && k && j > 4) {
                    // A floor of windows, and a band of stone.
                    const row = floor(j / 4);
                    if (j % 4 !== 0) {
                        const off = mix(col, city.dyed([hex('#26324c')])[0], 0.66);
                        const q = 0.4 * speck(1, row, 313 + k) + 0.7 * noise(x / 9, row * 3.1, 314 + k);
                        col = off;
                        if (q < 0.44 * city.lit.on && x % 3 === 1 && j % 4 === 1)
                            city.wins.push({ x, y, w: 2, h: 3, col: mix(off, [255, 214, 128], 0.6 + 0.3 * speck(x, row, 315)), off, q, of: city.id });
                    }
                }
                else if (k === 0 && j > 3 && x > 94)
                    col = walls[1];
                city.put(x, y, col);
            }
    city.light();
    for (const [x, y, w, hh] of [[44, 170, 12, 3], [62, 169, 20, 4], [86, 170, 8, 3]])
        city.box(x, y, w, hh, GREY);
    for (let x = 27; x < 74; x += 4)
        for (let y = 169; y < 174; y++)
            bg.set(x, y, walls[3]);
    if (on) {
        // Floodlit: the crown, and up from each ledge below it.
        for (let y = 174; y < 262; y++)
            for (let x = 18; x < 107; x++) {
                const side = x >= CORNER;
                const s = y < 187 ? steps[0] : y < 222 ? steps[1] : steps[2];
                if (x < s.x0 || x >= s.x1)
                    continue;
                const crown = y < 188 && !side ? 0.92 - abs(x - 50) * 0.006 : 0;
                const up = side ? 0 : y < 222 && y > 187 ? (0.26 + 0.7 * clamp01((y - 192) / 28) ** 1.4) * (1 - abs(x - 46) / 62) : 0;
                const ledge = y >= 222 && !side ? 0.34 * clamp01(1 - (y - 222) / 40) * (1 - abs(x - 36) / 50) : 0;
                const a = max(crown, up, ledge);
                if (a > 0.03)
                    bg.set(x, y, y < 188 ? [255, 244, 206] : [255, 232, 164], a * (x % 3 === 0 ? 1 : 0.62));
            }
    }
    within(c, playWindows(c, city.wins, 0.5, 4));
    within(c, (p, m) => {
        if (on) {
            const s = m.since('courthouse');
            const v = (m.on ? 0.1 + 0.85 * m.mids : 0.34) * (s < 1 ? s : 1);
            glowAt(p, 50, 180, 58, 30, [255, 226, 150], v);
            glowAt(p, 44, 216, 46, 26, [255, 214, 130], v * 0.8);
            for (let y = 175; y < 187; y++)
                p.rect(27, y, 47, 1, [255, 252, 228], v * 0.5);
        }
        if (dark)
            for (const x of [168, 177, 186, 195, 204])
                glowAt(p, x, 246, 9, 8, [255, 230, 140], 0.5);
        // The flag.
        const wind = m.clock * 3.2;
        for (let i = 0; i < 9; i++)
            for (let j = 0; j < 5; j++) {
                const y = 213 + j + 0.9 * sin(wind - i * 0.7) * (i / 9);
                const col = i < 4 && j < 3 ? [60, 74, 140] : j % 2 ? [240, 236, 236] : [206, 58, 66];
                drift(p, 150 + i, y, dye([col], c.figure.ambient)[0], 1);
            }
    });
}
/** Somebody over the way has seen us: which window. */
const FRIEND = [297, 234];
/** Blocks of flats in dark brick, tank rooms on their roofs. */
function blocks(c, dark) {
    const { bg, L, R, time } = c;
    const city = new City(c, bg, 0);
    const red = tones('#2c1a1c', '#452826', '#623830', '#7e4a3c', '#98604c');
    const flats = (x0, x1, top, seed, v = 0.5) => {
        city.id++;
        const walls = city.dyed(red);
        const roof = city.dyed(tones('#7c7470', '#9a918a', '#b8aea4'));
        // Its roof, a little of it, then the wall.
        for (let y = top - 3; y < top; y++)
            for (let x = x0 + (top - y); x < x1 + (top - y); x++)
                city.put(x, y, tone(roof, 0.5 + (rough(x / 6, y, seed) - 0.5) * 0.6, x, y));
        for (let y = top; y < 266; y++)
            for (let x = x0; x < x1; x++) {
                const [i, j] = [x - x0, y - top];
                let col = tone(walls, v + (j === 0 ? 0.4 : 0) + (j % 2 ? 0.05 : -0.05) + (speck(floor((x + (j % 4 > 1 ? 1 : 0)) / 2), floor(j / 2), seed) - 0.5) * 0.24, x, y);
                const [ci, cj, wi, wj] = [floor((i - 3) / 6), floor((j - 4) / 6), mod(i - 3, 6), mod(j - 4, 6)];
                if (i > 2 && i < x1 - x0 - 2 && j > 3 && wi < 3 && wj < 3) {
                    const off = city.dyed([time === 'day' || time === 'dawn' ? hex('#59687e') : hex('#39435e')])[0];
                    col = wj === 0 ? mix(off, [0, 0, 0], 0.35) : wi === 1 ? off : mix(off, [255, 255, 255], 0.1);
                    const q = speck(ci, cj, seed + 1);
                    if (wi === 0 && wj === 0 && q < 0.5 * city.lit.on)
                        city.wins.push({ x, y, w: 3, h: 3, col: mix([255, 196, 104], [255, 232, 176], speck(ci, cj, seed + 2)), off, q, of: city.id });
                }
                else if (i > 2 && j > 3 && wi < 3 && wj === 3)
                    col = walls[4];
                else if (wi === 3 && wj === 2 && speck(ci, cj, seed + 3) > 0.6)
                    col = city.dyed([hex('#c4c4c8')])[0];
                city.put(x, y, col);
            }
    };
    const tank = (x, y, w, hh) => {
        city.id++;
        const walls = city.dyed(red);
        for (let j = 0; j < hh; j++)
            for (let i = 0; i < w; i++)
                city.put(x + i, y + j, tone(walls, (i < w * 0.3 ? 0.7 : 0.42) + (j < 1 ? 0.3 : 0) + (speck(floor(i / 2), j, 321) - 0.5) * 0.24, x + i, y + j));
        for (const [i, j] of [[0.2, 0.4], [0.62, 0.4]])
            city.wins.push({ x: round(x + w * i), y: round(y + hh * j), w: 2, h: 2, col: dark ? [255, 214, 130] : city.dyed([hex('#4a5468')])[0], off: walls[0], q: 0.9, of: city.id });
    };
    for (const [from, to] of [[L, -40], [476, R]])
        for (let k = 0, x = from; x < to; k++) {
            const w = min(to - x, 44 + 40 * speck(k, 1, from + 330));
            flats(x, x + w - 5, 240 - round(12 * speck(k, 2, from + 330)), 331 + k + from);
            x += w;
        }
    flats(343, 424, 220, 341, 0.42);
    tank(371, 206, 15, 17);
    tank(391, 211, 13, 8);
    flats(332, 411, 240, 342, 0.52);
    tank(357, 231, 14, 8);
    flats(256, 312, 225, 343, 0.44);
    tank(269, 217, 15, 7);
    flats(206, 287, 240, 344, 0.52);
    tank(240, 213, 16, 27);
    flats(81, 165, 244, 345, 0.5);
    tank(116, 233, 16, 11);
    city.light();
    within(c, playWindows(c, city.wins, 0.4, 5));
    c.touch.push({ id: 'window', kind: 'poke', x: FRIEND[0] - 9, y: FRIEND[1] - 7, w: 20, h: 16, far: true });
    within(c, (p, m) => {
        const s = m.since('window');
        const [x, y] = FRIEND;
        // A plant on the sill, and somebody going to and fro behind it; asked, they flash a lamp: three short, one long.
        const lamp = s < 4.6 ? (s > 0.4 && s < 0.8) || (s > 1.2 && s < 1.6) || (s > 2 && s < 2.4) || s > 3 ? smooth((4.6 - s) / 0.7) : 0.12 : 0;
        p.rect(x - 3, y - 2, 7, 6, INK);
        p.rect(x - 2, y - 1, 5, 4, dark ? [255, 204, 116] : dye([[120, 140, 168]], c.figure.ambient)[0]);
        const at = s < 4.6 ? 0 : 1.4 * sin(m.clock * 0.35);
        p.rect(x + at - 0.5, y - 0.4, 2, 3.4, [58, 34, 52]);
        p.rect(x - 3, y + 4, 7, 1, [214, 204, 196], 0.8);
        p.rect(x + 2, y + 1, 1, 3, [70, 140, 70]);
        if (lamp > 0) {
            p.rect(x - 1, y, 3, 2, [255, 255, 255], lamp);
            glowAt(p, x + 0.5, y + 1, 26, 20, [255, 250, 200], lamp);
            glowAt(p, x + 0.5, y + 1, 9, 8, [255, 255, 255], lamp);
        }
    });
}
/** First thing, there's mist on the river and between the houses. */
function mist(c) {
    return (p, m) => {
        const v = m.on ? 0.3 + 0.9 * m.mids : 0.6;
        const at = patch((x, y) => noise(x / 58 + m.clock * 0.045, y / 8, 351) * 0.6 + noise(x / 23 - m.clock * 0.035, y / 5, 352) * 0.4, c.from, c.to, 6, 3);
        for (let y = 186; y < 238; y++) {
            const row = at(y);
            const e = sin(((y - 186) / 52) * PI);
            for (let i = 0; i < row.length; i++) {
                const a = (row[i] - 0.4) * 1.9 * e * v;
                if (a > 0.03)
                    p.set(c.from + i, y, [244, 214, 220], min(0.62, a));
            }
        }
    };
}
// --- our roof ----------------------------------------------------------------------------------
const WALL = 251;
const FLOOR = 259;
const TRIPOD = [318, 276];
const GRILL = [398, 275];
const COOP = [-30, 272];
const TANK = [-84, 266];
function terrace(c, h, dark) {
    const { fg, L, R, pal, time } = c;
    const t = tinter(c);
    const shade = { ambient: h.fig, rim: h.rim, a: h.rimA, side: h.side };
    const bulbs = c.is('string', dark);
    // Pavers, laid square to the wall, with what the weather's done to them.
    const PAVE = tones('#6e6460', '#8a7e76', '#a4978c', '#bcae9f', '#d0c3b2');
    floor3d(c, fg, FLOOR, 136, (u, v, x, y) => {
        const [a, b] = [u / 15, v / 2.5];
        const [ci, cj] = [floor(a), floor(b)];
        const gap = 0.0092 * (1500 / ((y - 136) * 15));
        if (mod(a, 1) < gap * 7.5 || mod(b, 1) < 0.11)
            return mix(PAVE[0], PAVE[1], 0.45);
        const worn = rough(u / 13, v / 2.2, 361, 3) - 0.5;
        return tone(PAVE, 0.56 + (speck(ci, cj, 362) - 0.5) * 0.3 + worn * 0.55 + (mod(b, 1) > 0.86 ? 0.12 : 0) + (speck(x, y, 363) - 0.5) * 0.14, x, y);
    });
    // The wall round it: brick, and a stone coping.
    for (let x = L; x < R; x++) {
        for (let y = WALL + 2; y < FLOOR + 1; y++)
            fg.set(x, y, tone(BRICK, 0.5 + (y % 3 === 0 ? -0.3 : 0) + ((x + (floor(y / 3) % 2) * 3) % 6 === 0 ? -0.25 : 0) + (speck(floor((x + (floor(y / 3) % 2) * 3) / 6), floor(y / 3), 364) - 0.5) * 0.5, x, y));
        fg.set(x, WALL, STONE[x % 34 === 0 ? 1 : 4]);
        fg.set(x, WALL + 1, STONE[x % 34 === 0 ? 1 : 3]);
        fg.set(x, WALL + 2, STONE[0]);
        fg.set(x, FLOOR + 1, PAVE[0], 0.7);
    }
    // A light rail on top of it, to look through.
    for (let x = floor(L / 40) * 40 + 12; x < R; x += 40)
        fg.rect(x, 241, 1, 10, hex('#3a3c4a'));
    for (let x = L; x < R; x++) {
        fg.set(x, 241, hex('#54586a'));
        fg.set(x, 246, hex('#3a3c4a'), 0.55);
    }
    waterTower(c, t);
    coop(c, t);
    planters(c);
    chairs(c);
    prints(c);
    camera(c, t);
    stairs(c, dark);
    // Bulbs: from the stairs to a pole, on past them to another, and along the rail.
    for (const x of [446, 590]) {
        fg.rect(x, 214, 2, 47, hex('#4a4650'));
        fg.rect(x - 2, 260, 6, 3, hex('#6e6a72'));
    }
    const strung = [...wire(fg, [514, 203], [447, 215], 9, 7), ...wire(fg, [447, 215], [410, 242], 4, 8), ...wire(fg, [572, 203], [591, 215], 3, 7)];
    for (let x = 330; x < 410; x += 9)
        strung.push([x, 242]);
    for (let x = -8; x < 122; x += 9)
        strung.push([x, 242]);
    c.touch.push({ id: 'string', kind: 'flip', x: 448, y: 206, w: 62, h: 22 });
    if (bulbs)
        c.lights.push({ x: 474, y: 262, rx: 120, ry: 48, col: [255, 190, 110], a: dark ? 1 : 0.2 }, { x: 56, y: 266, rx: 110, ry: 40, col: [255, 190, 110], a: dark ? 0.75 : 0.2 }, { x: 366, y: 266, rx: 90, ry: 36, col: [255, 190, 110], a: dark ? 0.7 : 0.2 });
    if (dark)
        c.lights.push({ x: 240, y: 290, rx: 190, ry: 46, col: [196, 160, 190], a: 0.5 });
    c.live.push((p, m) => {
        if (!bulbs)
            return;
        const s = m.since('string');
        for (const [k, [x, y]] of strung.entries()) {
            if (x < c.from - 8 || x > c.to + 8)
                continue;
            const v = (m.on ? 0.36 + 0.66 * m.mids * (0.75 + 0.25 * sin(k * 1.3 - m.roll)) : 0.72) * (s < 1.2 ? clamp01(s * 3 - k * 0.03) : 1);
            p.rect(x, y, 2, 2, mix([190, 120, 60], [255, 246, 204], v));
            glowAt(p, x + 1, y + 1, 9, 9, [255, 200, 110], (dark ? 0.85 : 0.4) * v);
        }
    });
    // What there is on the floor of all that light, on the beat.
    if (dark)
        c.live.push((p, m) => {
            const v = (m.on ? 0.12 + 0.3 * m.energy + 0.5 * m.dip : 0.2) * (bulbs ? 1 : 0.4);
            for (const [x, rx] of [[60, 74], [366, 60], [480, 84]])
                if (x + rx > c.from && x - rx < c.to)
                    glowAt(p, x, 272, rx, 17, [255, 186, 104], v);
        });
    neighbours(c, t, shade, dark);
    if (time === 'day')
        c.live.push((p, m) => {
            // Rain, with the sun out.
            const s = m.since('mast');
            if (s > 12)
                return;
            const v = c.secrets.length ? shower(m) : 0;
            if (v > 0.02)
                for (let k = 0; k < 230; k++) {
                    const x = c.from + mod(speck(k, 1, 371) * (c.to - c.from) - m.clock * 26, c.to - c.from);
                    const y = -20 + mod(speck(k, 2, 371) * 300 + m.clock * (210 + 60 * speck(k, 3, 371)), 300);
                    p.line(x, y, x - 1, y + 6, [236, 246, 255], 0.5 * v);
                }
        });
    close(c, pal.accent);
}
/** (As `found`, where there's only the music to go by.) */
function shower(m) {
    const [a, b, s] = [m.since('camera'), m.since('necklace'), m.since('mast')];
    return a >= b && b >= s && a - s <= 12 && s < 11 ? smooth(s / 1.8) * smooth((11 - s) / 1.8) : 0;
}
/** Cedar staves and iron hoops on four steel legs. */
function waterTower(c, t) {
    const { fg } = c;
    const [x, y] = TANK;
    const iron = tones('#2a2a34', '#454652', '#676874');
    const wood = tones('#4a3228', '#6c4a38', '#8c644a', '#ac8260', '#c8a07a');
    shadow(fg, x, y, 24, 0.24);
    for (const e of [-17, 15]) {
        fg.rect(x + e, 206, 3, y - 206, iron[1]);
        fg.rect(x + e, 206, 1, y - 206, iron[2]);
        fg.rect(x + e - 2, y - 2, 7, 3, iron[0]);
    }
    for (const e of [-9, 8])
        fg.rect(x + e, 206, 2, y - 212, iron[0]);
    for (let i = 0; i <= 30; i++)
        for (const [a, b] of [[208, 232], [232, 256]]) {
            fg.set(x - 15 + i, a + ((b - a) * i) / 30, iron[1]);
            fg.set(x + 15 - i, a + ((b - a) * i) / 30, iron[0]);
        }
    for (const j of [204, 231])
        fg.rect(x - 20, j, 41, 3, iron[2]);
    // Pipe, down the middle.
    fg.rect(x - 2, 206, 4, y - 208, iron[2]);
    fg.rect(x + 1, 206, 1, y - 208, iron[0]);
    for (let j = 164; j < 204; j++)
        for (let i = -19; i <= 19; i++) {
            const e = i / 19.5;
            const stave = floor((Math.asin(e) / PI + 0.5) * 18);
            fg.set(x + i, j, (j - 164) % 9 === 6 ? iron[e < 0 ? 2 : 1] : tone(wood, 0.62 - e * 0.36 + (speck(stave, 1, 381) - 0.5) * 0.34 + (rough(i, j / 9, 382, 2) - 0.5) * 0.3 - (j > 198 ? 0.1 : 0), x + i, j));
        }
    for (let j = 0; j < 15; j++)
        for (let i = -22 * ((j + 1) / 15); i <= 22 * ((j + 1) / 15); i++)
            fg.set(x + i, 150 + j, tone(tones('#33353f', '#4c505c', '#6a6f7c', '#8c919c'), 0.56 - (i / 24) * 0.4 + (j > 12 ? -0.2 : 0), round(x + i), j));
    fg.rect(x, 147, 1, 3, iron[2]);
    // Its ladder.
    for (const e of [9, 13])
        fg.rect(x + e, 166, 1, y - 168, iron[0]);
    for (let j = 168; j < y - 2; j += 4)
        fg.rect(x + 9, j, 5, 1, iron[2]);
    c.touch.push({ id: 'watertower', kind: 'poke', x: x - 20, y: 150, w: 41, h: 56 });
    // It drips; under it, where it's dry on the one side, the cat.
    const fur = ramp(t(hex('#e08a44')));
    const CAT = [x + 32, y + 9];
    c.live.push((p, m) => {
        if (x + 60 < c.from || x - 40 > c.to)
            return;
        const s = m.since('watertower');
        const n = s < 5 ? 9 : 1;
        for (let k = 0; k < n; k++) {
            const a = mod(m.clock * (s < 5 ? 0.9 : 0.4) + k * 0.31, 1);
            const [dx, dy] = [x - 12 + ((k * 7) % 22), 207 + a * a * (y - 209)];
            if (s < 5 || k === 0)
                drift(p, dx, dy, [190, 224, 250], 0.9 * min(1, a * 8), 1.4, 3);
            if (a > 0.92)
                for (const e of [-1, 1])
                    drift(p, dx + e * (a - 0.9) * 40, y - 2, [220, 240, 255], 0.7, 1.4, 1);
        }
        if (s < 1.4)
            for (let q = 0; q < 2; q++) {
                // A knock on it rings.
                const r = 22 + (s - q * 0.25) * 16;
                if (s > q * 0.25)
                    for (let g = 0; g < 60; g++)
                        p.set(x + cos((g / 30) * PI) * r, 183 + sin((g / 30) * PI) * r, [255, 236, 190], 0.7 * (1 - s / 1.4));
            }
        const awake = s < 5;
        const jump = s < 0.5 ? sin((s / 0.5) * PI) * 7 : 0;
        const [cx, cy] = [CAT[0], CAT[1]];
        for (let i = -7; i <= 7; i++)
            p.set(cx + i, cy + 1, [14, 8, 28], 0.3);
        sprite(p, cx, cy - jump, [12, 16, 4], (q, x, y) => {
            if (awake) {
                const tail = floor(m.clock * 4) % 2;
                q.rect(x + 5, y - 8 - tail, 2, 7, fur[1]);
                q.rect(x - 4, y - 7, 9, 6, fur[2]);
                q.rect(x - 4, y - 7, 9, 1, fur[3]);
                for (const e of [-4, -1, 3])
                    q.rect(x + e, y - 2, 2, 3, fur[1]);
                q.rect(x - 8, y - 12, 7, 6, fur[2]);
                for (const e of [-8, -3])
                    q.rect(x + e, y - 14, 2, 3, fur[1]);
                for (const e of [-7, -4])
                    q.rect(x + e, y - 10, 1, 2, [255, 240, 140]);
            }
            else {
                const up = round(0.5 + 0.5 * sin(m.clock * 1.4));
                q.rect(x - 5, y - 4 - up, 11, 5 + up, fur[2]);
                q.rect(x - 4, y - 5 - up, 9, 1, fur[3]);
                q.rect(x - 8, y - 4, 6, 5, fur[2]);
                for (const e of [-8, -4])
                    q.rect(x + e, y - 6, 2, 2, fur[1]);
                q.rect(x - 7, y - 2, 3, 1, INK);
                q.rect(x + 1, y, 6, 1, fur[1]);
                q.rect(x, y - 3, 1, 3, fur[1]);
            }
        });
        if (awake && s < 2)
            p.text(cx - 2, cy - 24 - jump, '!', [255, 236, 170], 1 - s / 2);
    });
}
/** Somebody's pigeons: a shed with a wire front, and they come home to it. */
function coop(c, t) {
    const { fg } = c;
    const [x, y] = COOP;
    const wood = tones('#3c5a5c', '#54787a', '#6f9896', '#92b8b2');
    shadow(fg, x, y, 24, 0.24);
    for (const e of [-20, -1, 17])
        fg.rect(x + e, y - 8, 3, 9, hex('#54443a'));
    for (let j = 0; j < 23; j++)
        for (let i = -21; i <= 21; i++)
            fg.set(x + i, y - 30 + j, tone(wood, 0.6 + (mod(i, 4) === 0 ? -0.35 : 0) + (rough(i / 2, j / 8, 391, 2) - 0.5) * 0.5, x + i, y + j));
    for (let i = -24; i <= 24; i++)
        for (let j = 0; j < 4; j++)
            fg.set(x + i, y - 34 + j + (i > 0 ? 0 : 0), tone(tones('#5a5c66', '#7c7f88', '#a0a3aa'), 0.6 + (i % 3 === 0 ? 0.25 : 0) - j * 0.12, x + i, j));
    // Pigeonholes, and wire over the rest.
    for (let k = 0; k < 4; k++) {
        fg.rect(x - 18 + k * 6, y - 27, 4, 5, hex('#1e222c'));
        fg.rect(x - 19 + k * 6, y - 22, 6, 1, hex('#caa27a'));
    }
    fg.rect(x + 7, y - 28, 12, 18, hex('#232834'));
    for (let j = 0; j < 18; j++)
        for (let i = 0; i < 12; i++)
            if ((i + j) % 4 === 0 || mod(i - j, 4) === 0)
                fg.set(x + 7 + i, y - 28 + j, hex('#8c94a0'), 0.6);
    for (let i = -18; i < 5; i++)
        if (speck(i, 1, 392) > 0.4)
            fg.set(x + i, y - 9, hex('#d8c080'));
    c.touch.push({ id: 'coop', kind: 'poke', x: x - 24, y: y - 40, w: 49, h: 36 });
    const GREYS = [hex('#8890a8'), hex('#a8aebf'), hex('#e6e6ee'), hex('#6a7088')];
    const bird = (p, x, y, k, flap, big, e) => sprite(p, x, y, [6, 6, 6], (q, x, y) => {
        const col = t(GREYS[k % 4]);
        q.rect(x - 1, y, big ? 4 : 3, 1, col);
        if (big)
            q.rect(x, y + 1, 2, 1, mix(col, INK, 0.3));
        q.set(x + (e > 0 ? (big ? 3 : 2) : -2), y, mix(col, INK, 0.45));
        const up = [-2, -1, 1, 0][flap];
        q.rect(x, y + (up < 0 ? up : 0), 2, abs(up) + 1, mix(col, [255, 255, 255], 0.3));
        if (big && up < 0)
            q.set(x - 1, y + up, col);
    });
    c.live.push((p, m) => {
        const s = m.since('coop');
        // Those at home, along the roof; startled, once round and back again.
        for (let k = 0; k < 13; k++) {
            const seat = x - 21 + k * 3.5;
            const gone = 5.4 + speck(k, 1, 393) * 1.6;
            const late = speck(k, 2, 393) * 0.35;
            const u = clamp01((s - late) / gone);
            if (s === Infinity || u >= 1 || s < late) {
                if (k % 13 > 8)
                    continue;
                const nod = floor(m.clock * 1.6 + k * 1.7) % 5 === 0 ? 1 : 0;
                const col = t(GREYS[k % 4]);
                p.rect(seat - 1, y - 37, 3, 2, col);
                p.rect(seat - 2, y - 36, 1, 1, mix(col, INK, 0.3));
                p.rect(seat + 2, y - 38 + nod, 1, 2, mix(col, INK, 0.45));
                p.set(seat, y - 35, t([226, 120, 110]));
                continue;
            }
            const a = u * 2 * PI;
            const wide = 62 + 26 * speck(k, 3, 393);
            const bx = seat + sin(a) * wide * 0.7 + (1 - cos(a)) * wide * 0.45;
            const by = y - 37 - sin(u * PI) * (26 + 18 * speck(k, 4, 393)) + sin(a * 2) * 5;
            bird(p, bx, by, k, floor(m.clock * 11 + k) % 4, 1, cos(a) > 0 ? 1 : -1);
        }
    });
}
/** Boilers, on roofs: there's more steam the more there is of the song. It goes the way the flag does. */
const FLUES = [[-18, 141], [8, 155], [139, 137], [173, 191], [272, 188], [316, 155], [330, 165], [508, 128], [532, 128]];
function steamUp(c) {
    const col = mix([255, 255, 255], LIT[c.time].haze, { dawn: 0.1, day: 0, dusk: 0.42, night: 0.62 }[c.time]);
    return (p, m) => {
        const v = m.on ? 0.24 + 0.76 * m.energy : 0.45;
        for (const [n, [x, y]] of FLUES.entries()) {
            if (x < c.from - 30 || x > c.to + 6)
                continue;
            for (let k = 0; k < 9; k++) {
                const a = mod(m.clock * 0.075 + k / 9 + n * 0.13, 1);
                // (Leaning over with the wind as it rises, and thinning out to nothing.)
                const [sx, sy, r] = [x + a ** 1.5 * 24 + 1.5 * sin(a * 7 + n), y - 1 - a * 19, 1 + a * 5];
                const e = v * min(1, a * 7) * (1 - a) ** 1.2 * 0.72;
                for (let j = floor(sy - r); j <= sy + r + 1; j++)
                    for (let i = floor(sx - r); i <= sx + r + 1; i++)
                        p.set(i, j, col, e * clamp01((r - hypot(i - sx, j - sy)) / 2 + 0.35));
            }
        }
    };
}
/** The rest of the pigeons are out, wheeling over the old town; never as far along as the tower. */
function flock(c) {
    const dim = dye([hex('#59607a'), hex('#e4e6f0')], c.figure.ambient, LIT[c.time].haze, 0.2);
    within(c, (p, m) => {
        for (let k = 0; k < 23; k++) {
            const a = m.clock * 0.21 + k * 0.055 + 0.08 * sin(m.clock * 0.5 + k * 1.7);
            const out = 1 + 0.16 * sin(k * 2.4);
            const x = 88 + cos(a) * 78 * out;
            const y = 78 + sin(a) * 15 * out + sin(a * 2 + 1) * 6 + (k % 5) * 1.7 + 1.4 * sin(m.clock * 0.8 + k * 2);
            if (x < c.from - 6 || x > c.to + 6)
                continue;
            // (Turning, they show their pale sides all together.)
            const col = mix(dim[0], dim[1], smooth(cos(a + 0.6) * 1.6 - 0.5));
            // (A few beats, then a glide.)
            const beat = m.clock * 4.5 + k * 1.3;
            const flap = mod(beat, 12) < 7 ? [-1, 0, 1, 0][floor(beat) % 4] : 0;
            sprite(p, x, y, [4, 4, 4], (q, x, y) => {
                q.rect(x - 1, y, 3, 1, col);
                for (const e of [-2, 2])
                    q.set(x + e, y + flap, col);
            });
        }
    });
}
/** Tomatoes, basil and sunflowers, in boxes against the wall. */
function planters(c) {
    const { fg, pal } = c;
    const LEAF = tones('#1f4426', '#2f6230', '#4a863a', '#72a84a');
    const wood = tones('#5a3e2e', '#7c5840', '#9e7656', '#bc9470');
    for (const [x, w, kind] of [[2, 32, 0], [38, 30, 1], [126, 28, 2]]) {
        const y = 270;
        shadow(fg, x + w / 2, y, w / 2 + 2, 0.2);
        for (let k = 0; k < w * 1.5; k++) {
            const px = x + 1 + speck(k, 1, 401 + x) * (w - 3);
            const tall = (kind === 1 ? 7 : 11) * (0.5 + 0.6 * speck(k, 2, 401 + x));
            const lean = (speck(k, 3, 401 + x) - 0.5) * 5;
            for (let j = 0; j < tall; j++) {
                fg.set(px + (lean * j) / tall, y - 8 - j, LEAF[1]);
                if (j > 1 && speck(k, j, 402) > 0.35)
                    for (const e of [-1, 1])
                        fg.set(px + (lean * j) / tall + e, y - 8 - j, LEAF[floor(speck(k, j, 403) * 4)]);
            }
            if (k % 5 === 0) {
                const [fx, fy] = [px + lean, y - 8 - tall];
                if (kind === 0)
                    fg.rect(fx - 1, fy + 3, 2, 2, hex('#e0402c'));
                else if (kind === 1)
                    fg.rect(fx - 1, fy, 2, 2, k % 2 ? vivid(pal.primary) : vivid(pal.accent));
                else {
                    paint(fg, ell(round(fx), round(fy), 3), ramp(hex('#f4b82c')), { sh: 1, hi: 1, line: false });
                    fg.rect(round(fx) - 1, round(fy) - 1, 2, 2, hex('#5a3420'));
                }
            }
        }
        for (let j = 0; j < 9; j++)
            for (let i = 0; i < w; i++)
                fg.set(x + i, y - 8 + j, tone(wood, 0.62 + (j % 4 === 0 ? -0.36 : 0) + (i === 0 || i === w - 1 ? -0.2 : 0) + (rough(i / 8, j, 404, 2) - 0.5) * 0.4, x + i, j));
    }
}
/** Two folding chairs turned to the view, and a crate between them. */
function chairs(c) {
    const { fg, pal } = c;
    for (const [x, col] of [[84, pal.primary], [112, pal.accent]]) {
        const y = 280;
        const cloth = ramp(vivid(col, 0.5));
        shadow(fg, x, y, 10, 0.24);
        for (const e of [-7, 6]) {
            fg.line(x + e, y - 17, x + e * 1.15, y, hex('#b8905e'));
            fg.line(x + e + 1, y - 17, x + e * 1.15 + 1, y, hex('#7c5a3a'));
        }
        paint(fg, poly([[x - 6, y - 18], [x + 6, y - 18], [x + 6, y - 6], [x - 6, y - 6]]), cloth, { sh: 2, hi: 1 });
        for (let i = -4; i <= 4; i += 4)
            fg.rect(x + i, y - 17, 1, 11, cloth[4]);
        fg.rect(x - 8, y - 5, 17, 2, hex('#9a7248'));
    }
    shadow(fg, 98, 281, 6, 0.2);
    paint(fg, box(93, 273, 11, 8), ramp(hex('#a07a50')), { sh: 1, hi: 1 });
    fg.rect(94, 276, 9, 1, hex('#5c4028'));
    fg.rect(95, 270, 3, 3, hex('#f0ece4'));
    fg.rect(100, 268, 2, 5, hex('#5a9a70'));
}
/** Four prints pegged out along the rail: a camera, a bridge, a tower, and something the colour of a new penny. */
const PRINTS = [334, 346, 358, 370];
function prints(c) {
    const { fg } = c;
    for (const [k, x] of PRINTS.entries()) {
        fg.rect(x - 4, 244, 10, 11, hex('#f6f2ea'));
        fg.rect(x - 4, 254, 10, 1, hex('#c8c0b4'));
        fg.rect(x - 3, 245, 8, 7, hex(['#c8b8a8', '#e08ab0', '#8a78c8', '#1e2248'][k]));
        fg.rect(x, 242, 1, 3, hex('#d8a050'));
    }
    const [a, b, d, e] = PRINTS;
    fg.rect(a - 2, 247, 6, 4, INK);
    fg.rect(a - 1, 246, 2, 1, INK);
    fg.rect(a, 248, 2, 2, hex('#b8d8f0'));
    for (const i of [-1, 2])
        fg.rect(b + i, 246, 1, 6, hex('#4a3448'));
    for (let i = -3; i < 5; i++) {
        fg.set(b + i, 250, hex('#4a3448'));
        fg.set(b + i, 247 + round(abs(((i + 4) % 3) - 1) * 0.8), hex('#4a3448'));
    }
    fg.rect(d, 247, 2, 5, hex('#dfe8fa'));
    fg.rect(d, 245, 1, 2, hex('#dfe8fa'));
    paint(fg, ell(e + 1, 248, 2), ramp(hex('#e07a48')), { sh: 1, hi: 1, line: false });
    c.live.push((p, m) => {
        // Once the shutter's gone, they're lit one after another.
        const s = m.since('camera');
        if (s < 9)
            for (const [k, x] of PRINTS.entries()) {
                const v = smooth((s - 0.4 - k * 0.8) / 0.4) * smooth((9 - s) / 1.5);
                if (v > 0)
                    glowAt(p, x + 1, 249, 10, 10, k === 3 ? [255, 130, 70] : [255, 244, 210], (k === 3 ? 1 : 0.7) * v * (0.75 + 0.25 * sin(m.clock * 4 + k)));
            }
    });
}
/** On three legs, looking where you'd look. */
function camera(c, t) {
    const { fg } = c;
    const [x, y] = TRIPOD;
    shadow(fg, x, y, 9, 0.24);
    for (const e of [-8, 7, 1]) {
        fg.line(x, y - 20, x + e, y + (e === 1 ? -3 : 1), hex('#2c2c38'));
        fg.line(x + 1, y - 20, x + e + 1, y + (e === 1 ? -3 : 1), hex('#5c5e70'));
    }
    fg.rect(x - 1, y - 23, 3, 4, hex('#3c3e4c'));
    // Its back is to us: a screen, with the picture on it.
    paint(fg, box(x - 6, y - 32, 14, 9), ramp(hex('#34343f')), { sh: 2, hi: 1 });
    fg.rect(x - 2, y - 34, 6, 2, hex('#2a2a34'));
    fg.rect(x + 5, y - 33, 2, 1, hex('#c0403c'));
    c.touch.push({ id: 'camera', kind: 'poke', x: x - 9, y: y - 36, w: 20, h: 38 });
    c.live.push((p, m) => {
        const s = m.since('camera');
        const v = exposed(m);
        const lit = LIT[c.time];
        p.rect(x - 4, y - 30, 8, 5, mix(t(lit.glass[0]), [255, 170, 150], 0.35));
        p.rect(x, y - 30, 1, 5, [30, 34, 62]);
        for (const [i, j] of [[-4, 2], [-3, 1], [-2, 2], [-1, 1], [1, 1], [2, 2], [3, 2]])
            p.rect(x + i, y - 30 + 5 - j, 1, j, [30, 34, 62]);
        if (v > 0)
            p.rect(x - 4, y - 26, 8, 1, [255, 90, 60], v);
        // A red lamp while it's open, and the click.
        if (s < 6) {
            p.rect(x + 5, y - 28, 1, 1, [255, 60, 50]);
            glowAt(p, x + 5.5, y - 27.5, 9, 9, [255, 50, 40], 0.7 * v);
        }
        if (s < 0.5)
            glowAt(p, x + 1, y - 28, 26, 22, [255, 255, 255], 0.8 * (1 - s / 0.5));
    });
}
/** The way up: a brick house round the top of the stairs, its door open. */
function stairs(c, dark) {
    const { fg, pal, time } = c;
    const [x0, x1, top, y] = [512, 574, 197, 266];
    shadow(fg, 543, y, 34, 0.24);
    for (let j = top; j < y; j++)
        for (let x = x0; x < x1; x++) {
            const off = (floor(j / 3) % 2) * 4;
            fg.set(x, j, tone(BRICK, 0.62 + (j % 3 === 0 ? -0.34 : 0) + ((x + off) % 8 === 0 ? -0.3 : 0) + (speck(floor((x + off) / 8), floor(j / 3), 411) - 0.5) * 0.44 - (x > x1 - 4 ? 0.2 : 0), x, j));
        }
    fg.rect(x0 - 3, top - 4, x1 - x0 + 6, 4, STONE[3]);
    fg.rect(x0 - 3, top - 4, x1 - x0 + 6, 1, STONE[4]);
    fg.rect(x0 - 3, top, x1 - x0 + 6, 1, BRICK[0]);
    // On top: a vent, and an aerial.
    fg.rect(520, 184, 7, 9, GREY[2]);
    paint(fg, ell(523, 183, 5, 3), ramp(GREY[3]), { sh: 1, hi: 1 });
    fg.rect(560, 172, 1, 21, GREY[0]);
    for (const j of [174, 178, 182])
        fg.rect(556 + (j - 174) / 2, j, 9 - (j - 174), 1, GREY[1]);
    // The door, standing open, stairs going down behind it.
    fg.rect(531, 230, 20, y - 230, hex('#2a2026'));
    fg.rect(533, 232, 16, y - 232, dark || time === 'dawn' ? hex('#ffcf80') : hex('#5c4a48'));
    for (let k = 0; k < 6; k++)
        fg.rect(533 + k * 2.6, 244 + k * 4, 16 - k * 2.6, 1, hex('#8c5a3c'));
    fg.line(533, 240, 549, 258, hex('#4a3434'));
    const door = ramp(vivid(pal.primary, 0.42));
    paint(fg, poly([[550, 231], [560, 234], [560, 270], [550, 266]]), door, { sh: 2, hi: 1 });
    fg.rect(557, 251, 1, 2, hex('#f0d080'));
    fg.rect(529, y - 1, 24, 2, STONE[2]);
    // A painted heart, by somebody who lives here; a hose; a stack of crates.
    for (const [j, r] of ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'].entries())
        for (let i = 0; i < 7; i++)
            if (r[i] === '#')
                fg.rect(516 + i * 1.4, 212 + j * 1.4, 2, 2, hex('#e8e0d8'), 0.85);
    for (let g = 0; g < 40; g++)
        fg.set(565 + cos((g / 20) * PI) * 5, 228 + sin((g / 20) * PI) * 6, hex('#4a8a4c'));
    for (const [i, j, col] of [[514, 256, '#c4603c'], [516, 247, '#4a7ab0']])
        paint(fg, box(i, j, 13, 9), ramp(hex(col)), { sh: 1, hi: 1 });
    if (dark)
        c.lights.push({ x: 541, y: 252, rx: 60, ry: 40, col: [255, 196, 110], a: 1 });
    c.live.push((p, m) => {
        if (540 < c.from - 40 || 540 > c.to + 40)
            return;
        fgLamp(p, 541, 225, dark, m);
    });
}
function fgLamp(p, x, y, on, m) {
    p.rect(x - 3, y - 2, 7, 2, [58, 60, 72]);
    p.rect(x - 2, y, 5, 2, on ? [255, 240, 190] : [170, 170, 170]);
    if (on)
        glowAt(p, x + 0.5, y + 2, 28, 22, [255, 206, 120], 0.7 + 0.04 * sin(m.clock * 2));
}
const TWO = [
    { x: 372, top: '#e8b03c', bottom: '#3a4470', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: 'glass' },
    { x: 422, top: '#3f8a7a', bottom: '#4a4248', skin: '#f0c8a8', hair: '#a3603a', hairStyle: 'cap', arms: 'one' },
];
/** The two from downstairs, and what's cooking. */
function neighbours(c, t, shade, dark) {
    const { fg, time } = c;
    const [x, y] = GRILL;
    const iron = ramp(hex('#363844'));
    shadow(fg, x, y, 12, 0.24);
    for (const e of [-6, 6])
        fg.line(x + e * 0.6, y - 10, x + e * 1.3, y, hex('#4a4c5a'));
    fg.line(x, y - 10, x, y - 2, hex('#4a4c5a'));
    paint(fg, blob([[x - 11, y - 16], [x + 11, y - 16], [x + 8, y - 10], [x, y - 8], [x - 8, y - 10]]), iron, { sh: 2, hi: 1 });
    fg.rect(x - 12, y - 17, 25, 1, hex('#8c90a0'));
    // A cooler, with their radio on it.
    shadow(fg, 442, 277, 10, 0.22);
    paint(fg, box(433, 266, 19, 11), ramp(hex('#c8443c')), { sh: 2, hi: 1 });
    fg.rect(432, 264, 21, 3, hex('#f0ece6'));
    paint(fg, box(434, 254, 17, 10), ramp(hex('#4c5468')), { sh: 1, hi: 1 });
    fg.line(449, 254, 456, 243, hex('#b8bccc'));
    c.touch.push({ id: 'grill', kind: 'poke', x: x - 13, y: y - 30, w: 26, h: 30 });
    c.live.push((p, m) => {
        const s = m.since('grill');
        const flare = s < 2.2 ? smooth(s / 0.15) * smooth((2.2 - s) / 1.6) : 0;
        const cooking = time !== 'dawn' || flare > 0;
        if (cooking) {
            for (let i = -9; i <= 9; i++)
                p.set(x + i, y - 17, mix([150, 40, 24], [255, 170, 70], 0.5 + 0.5 * noise(i / 2, m.clock * 1.3, 421)));
            for (const [i, col] of [[-7, [150, 78, 50]], [-1, [170, 92, 56]], [5, [196, 150, 70]]])
                p.rect(x + i, y - 19, 4, 2, t(col));
            // Smoke, off to the right.
            const v = 0.34 + (m.on ? 0.3 * m.mids : 0.1);
            for (let k = 0; k < 13; k++) {
                const a = mod(m.clock * 0.13 + k / 13, 1);
                const [sx, sy, r] = [x + a * a * 22 + 3 * sin(a * 6 + m.clock * 0.6), y - 19 - a * 34, 1.6 + a * 5];
                for (let j = floor(sy - r); j <= sy + r + 1; j++)
                    for (let i = floor(sx - r); i <= sx + r + 1; i++)
                        p.set(i, j, dark ? [170, 160, 190] : [236, 236, 242], v * (1 - a) * min(1, a * 6) * 0.5 * clamp01((r - hypot(i - sx, j - sy)) / 1.5 + 0.4));
            }
            glowAt(p, x, y - 18, 16, 10, [255, 120, 50], (dark ? 0.5 : 0.2) + 0.5 * flare);
        }
        if (flare > 0) {
            for (let i = -9; i <= 9; i++) {
                const top = flare * (24 - abs(i) * 1.7) * (0.6 + 0.6 * noise(i / 2.4, m.clock * 5, 422));
                for (let j = 0; j < top; j++)
                    p.set(x + i, y - 18 - j, mix([255, 238, 150], [240, 84, 34], clamp01(j / max(1, top))), min(1, (top - j) / 3) * 0.95);
            }
            glowAt(p, x, y - 26, 46, 34, [255, 150, 60], 0.75 * flare);
        }
        for (const [k, o] of TWO.entries()) {
            // One of them jumps back from it.
            const back = k ? 9 * flare : 0;
            const hop = k && s < 0.45 ? sin((s / 0.45) * PI) * 6 : 0;
            for (let i = -6; i <= 6; i++)
                p.set(o.x + back + i, 278, [14, 8, 28], 0.28);
            extra(p, o.x + back, 278 - hop, { ...o, arms: flare > 0.15 ? 'up' : o.arms, shade }, m.t + k, m.on ? 0.3 + 0.7 * m.energy : 0, m.pace, 0.55);
        }
        if (time === 'dawn')
            for (let k = 0; k < 5; k++) {
                // Only coffee, yet.
                const a = mod(m.clock * 0.3 + k / 5, 1);
                drift(p, 377 + sin(a * 5 + k) * 2, 262 - a * 12, [250, 244, 250], 0.7 * (1 - a) * min(1, a * 5), 2, 2);
            }
        // The radio.
        const thump = m.on ? m.bass * (0.6 + 0.4 * m.dip) : 0;
        for (const e of [438, 446]) {
            p.rect(e - 2, 257, 5, 5, t([28, 28, 38]));
            p.rect(e - 1 - thump, 258 - thump, 3 + thump * 2, 3 + thump * 2, t(mix([90, 92, 110], [210, 214, 232], thump)));
        }
        p.rect(441, 256, 3, 1, [255, 190, 90], m.on ? 0.5 + 0.5 * m.pulse : 0.4);
    });
}
/** Right in front of us: more of the garden, at either side. */
function close(c, accent) {
    const { close: p, edge, B } = c;
    const LEAF = tones('#16301e', '#22482a', '#346338', '#4e8048');
    for (const e of [-1, 1]) {
        const x0 = e < 0 ? edge.l : edge.r;
        for (let k = 0; k < 40; k++) {
            const u = speck(k, 1, 431 + e);
            const x = x0 - e * u * 96;
            const tall = (62 - 44 * u) * (0.65 + 0.5 * speck(k, 2, 431 + e));
            const lean = -e * (6 + 18 * speck(k, 3, 431 + e));
            const foot = min(B, 312);
            paint(p, limb([[x, B], [x, foot], [x + lean * 0.4, foot - tall * 0.6], [x + lean, foot - tall]], [2.4, 3, 3.6, 0.7]), [LEAF[0], LEAF[0], LEAF[k % 3], LEAF[1 + (k % 3)], LEAF[3]], { sh: 1, hi: 1, line: false });
            if (k % 7 === 0)
                paint(p, ell(round(x + lean), round(foot - tall), 4), ramp(k % 2 ? vivid(accent, 0.5) : hex('#e8903c')), { sh: 1, hi: 1, line: false });
        }
        for (let i = 0; i < 100; i++)
            for (let j = 0; j < 15 - i * 0.1; j++)
                p.set(x0 - e * i, min(B, 312) - j, LEAF[0]);
    }
}
