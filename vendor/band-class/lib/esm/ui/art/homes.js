/** Band Class art — rooms to stay in: the bedroom studio, the café, the library, the recording studio and the diner. */
import { hex, mix, rng } from '../pixel';
import { speck, stroke, vivid } from './canvas';
import { swing } from './dance';
import { bar, heard } from './lights';
import { distance, INK, blob, boards, box, ell, extra, flat, floor3d, glowAt, leaning, limb, mod, motes, moved, paint, plant, poly, ramp, screen, shadow, sunbeam } from './stage';
import { hang } from './prints';
import { BOOKS, HOURS, bigText, cat, curtains, hills, indoorLight, isDark, lamp, shelves, sky, snooze, steam, table, tree, window_ } from './scenery';
const INDOOR = { dawn: [184, 162, 186], day: [242, 232, 220], dusk: [150, 114, 134], night: [84, 76, 122] };
/** The highs as light: small glints at these places, each coming and going in its own time, as bright as the highs are strong. None at all when there are none. */
export function glints(p, m, at, col = [255, 246, 222], k = 1) {
    if (m.highs < 0.04)
        return;
    const most = Math.min(1, 1.5 * k * m.highs);
    at.forEach(([x, y], i) => {
        const v = most * Math.max(0, Math.sin(m.clock * 1.4 + i * 2.4)) ** 2;
        if (v < 0.12)
            return;
        p.set(x, y, mix(col, [255, 255, 255], 0.6), v);
        for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]])
            p.set(x + a, y + b, col, 0.55 * v);
        if (v > 0.35)
            glowAt(p, x, y, 6, 6, col, 0.55 * v);
    });
}
/** What's in a glass or a cup, `w` wide with its top at (x, y): the bass sets it trembling. */
export function drink(p, m, x, y, w, col) {
    p.rect(x, y, w, 1, col);
    const by = Math.min(1, 1.6 * m.bass);
    if (by < 0.12)
        return;
    const at = ((w - 1) / 2) * (1 + Math.sin(m.clock * 9 + x) * by);
    p.set(x + at, y, mix(col, [255, 255, 255], 0.75), by);
    p.set(x + w - 1 - at, y, mix(col, [255, 255, 255], 0.75), 0.7 * by);
}
/** A lamp on a long cord, that the bass sets swinging (`lamp` hangs one that keeps still). `sway`: how far, at most; `turn`: beats apart from the next one. */
export function pendant(c, id, x, y, shade, o) {
    const on = c.is(id, o.on);
    c.touch.push({ id, kind: 'flip', x: x - 13, y: y - 7, w: 27, h: 18 });
    if (on)
        c.lights.push({ x, y: y + 18, rx: o.rx, ry: o.ry, col: [255, 198, 116], a: o.a });
    const body = on ? ramp(mix(shade, [255, 238, 184], 0.45)) : ramp(shade.map((v, i) => (v * Math.min(255, c.figure.ambient[i])) / 255));
    c.live.push((p, m) => {
        const by = m.on ? swing(m.t + (o.turn ?? 0), 2) * (o.sway ?? 7) * Math.min(1, 1.2 * m.bass) : 0;
        const at = x + Math.round(by + Math.sin(m.clock * 0.7 + x) * 0.6);
        const lean = Math.round(by * 0.3);
        p.line(x, c.T, at, y - 5, INK);
        paint(p, poly([[at - 11 + lean, y + 5], [at - 4, y - 5], [at + 4, y - 5], [at + 11 + lean, y + 5]]), body, { sh: 3, hi: 1 });
        if (!on)
            return;
        p.rect(at - 8 + lean, y + 4, 17, 2, [255, 246, 208]);
        glowAt(p, at + lean, y + 6, 34, 30, [255, 198, 120], 0.34 + 0.2 * m.mids + 0.08 * m.pulse);
    });
}
/** What's in front of something drawn live, put back over it: this much of the finished foreground (`dx`: how far along it was `moved`). */
function back(p, c, x, y, w, h, dx) {
    const { fg } = c;
    for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
            const [u, v] = [x + i + dx + fg.ox, y + j + fg.oy];
            if (u < 0 || v < 0 || u >= fg.w || v >= fg.h)
                continue;
            const k = (v * fg.w + u) * 4;
            p.set(x + i, y + j, [fg.data[k], fg.data[k + 1], fg.data[k + 2]]);
        }
}
/** Sun (or moon) through a window onto the floor, crossing it as the day goes: `lean`, how far to either side. */
function shaft(c, x, y, w, lean, a = 0.26, curtain) {
    const h = HOURS[c.time];
    const leanAt = leaning(c, lean);
    c.lights.push({ x: x + w / 2 + leanAt * 0.5, y: 190, rx: 170, ry: 130, col: h.sun, a: c.time === 'night' ? 0.25 : 0.55 });
    const light = sunbeam(c, () => {
        const to = leaning(c, lean) * 1.03;
        return { x, y, w, foot: [x + to - lean * 0.22, x + w + to + lean * 0.22], end: 294, fade: 0.55 };
    }, h.sun, { curtain });
    c.live.push((p, m) => {
        light(p, a);
        if (c.time !== 'night') {
            // Dust, and more of it lit the more the highs there are.
            motes(p, x, y + 30, w + Math.abs(lean), 190, 16, m.clock, h.sun, 0.5 + 0.4 * m.highs, 4);
            if (m.highs > 0.05)
                motes(p, x - 14, y + 20, w + Math.abs(lean) + 28, 196, 46, m.clock * 0.8 + 40, mix(h.sun, [255, 255, 255], 0.4), Math.min(1, 1.3 * m.highs), 5);
        }
    });
}
/** Close to us at the picture's edge (`side` 1: the left one, -1: the right): broad leaves, from a pot we can't see. */
function leaves(c, side, col, seed) {
    const r = rng(seed * 31);
    const e = side > 0 ? c.edge.l : c.edge.r;
    for (let k = 0; k < 9; k++) {
        const a = (0.12 + 0.88 * (((k * 5) % 9) / 9)) * (Math.PI / 2);
        const len = 46 + r() * 40;
        const [x, y] = [e + side * Math.cos(a) * len * 0.95, c.B + 6 - Math.sin(a) * len];
        paint(c.close, limb([[e - side * 4, c.B + 6], [(e + x) / 2 - side * 3, (c.B + y) / 2 - 8], [x, y]], [1.6, 6.5, 0.8]), ramp(k % 3 ? col : mix(col, [230, 230, 150], 0.25)), { sh: 3, hi: 1 });
    }
}
export function bedroom(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    indoorLight(c, INDOOR);
    c.floor = [[144, 286], [354, 290], [-150, 292], [600, 292]];
    c.wall = [[208, 34], [262, 26], [300, 78], [592, 58]];
    c.beyond = 150;
    moved(c, -64, () => {
        // Out of the window: the street's roofs, a tree, someone going by.
        // (`moved` leaves the sun's way across alone: that's where it really is.)
        sky(c, -124, 30, 424, 104, { sun: time === 'day' ? [118, 52] : [112, 78], r: 8, clouds: 6, arc: { x0: -48, x1: 96 } });
        hills(bg, -124, 300, 112, 136, 8, mix(hex('#5f8f5a'), hex(HOURS[time].far), 0.5), 3, 1);
        distance(c, 0.05);
        c.rate = 0.3;
        for (const [x, w, col] of [[-122, 28, '#b07a8a'], [-88, 34, '#7f8fb0'], [-48, 24, '#c9a06a'], [198, 28, '#8a9a7a'], [230, 34, '#b5655a'], [270, 28, '#7f8fb0'], [-20, 24, '#8a9a7a'], [32, 30, '#b5655a'], [70, 26, '#7f8fb0'], [104, 34, '#c9a06a'], [164, 30, '#b07a8a']]) {
            const k = mix(hex(col), hex(HOURS[time].far), time === 'day' ? 0.15 : 0.55);
            paint(bg, box(x, 106, w, 30), ramp(k), { sh: 3 });
            paint(bg, poly([[x - 3, 107], [x + w / 2, 92], [x + w + 3, 107]]), ramp(mix(k, [70, 50, 70], 0.4)), { sh: 3 });
            for (const u of [5, w - 11])
                bg.rect(x + u, 113, 6, 7, isDark(time) ? hex('#ffd27a') : hex('#cfe3ee'));
        }
        for (const [x, s] of [[-60, 40], [17, 34], [146, 46], [264, 36]])
            tree(bg, x, 138, s, mix(hex('#4f9a55'), hex(HOURS[time].far), time === 'day' ? 0 : 0.5));
        c.liveBg.push((p, m) => {
            const x = -130 + mod(m.clock * 9 + 100, 440);
            if (time !== 'night') {
                p.rect(x, 122, 3, 6, pal.accent);
                p.rect(x, 119, 3, 3, hex('#e9c2a2'));
                for (const s of [-3, 4])
                    p.circle(x + s, 131, 2, INK);
            }
        });
    });
    // The wall: a band of paint, a picture rail, stickers, a pennant and photos.
    const wall = mix(pal.secondary, hex('#d7cfe4'), 0.72);
    const wr = ramp(wall);
    fg.rect(L, T, R - L, 216 - T, wall);
    for (let x = Math.floor(L / 12) * 12; x < R; x += 12)
        fg.rect(x, T, 6, 140 - T, mix(wall, wr[3], 0.4));
    fg.rect(L, 140, R - L, 76, mix(wall, wr[1], 0.55));
    paint(fg, box(L - 2, 138, R - L + 4, 4), wr, { sh: 1, hi: 1 });
    paint(fg, box(L - 2, 208, R - L + 4, 9), ramp('#f0e8e2'), { sh: 2, hi: 1 });
    moved(c, -64, () => {
        window_(c, 28, 30, 120, 104, hex('#f4ece4'));
        curtains(c, 'curtains', 28, 30, 120, 104, pal.primary);
        shaft(c, 34, 40, 108, 90, 0.22, 'curtains');
    });
    // LED strip along the ceiling, stepping through colours.
    const leds = [vivid(pal.accent), vivid(pal.primary), vivid(pal.secondary)];
    c.touch.push({ id: 'leds', kind: 'flip', x: L, y: 0, w: R - L, h: 14 });
    c.live.push((p, m) => {
        if (!c.is('leds'))
            return;
        const col = leds[mod(Math.floor(m.t / 2), 3)];
        p.rect(L, 5, R - L, 2, mix(col, [255, 255, 255], 0.3 + 0.4 * m.pulse));
        // It washes down the wall as an equalizer, from the lows over the bed to the highs over the desk.
        const n = 12;
        const bars = Array.from({ length: n + 1 }, (_, k) => 0.2 + 0.62 * bar(m, Math.min(k, n - 1), n));
        for (let x = c.from; x < c.to; x++) {
            const u = Math.max(0, Math.min(n - 0.001, ((x + 110) / 700) * n));
            const k = Math.floor(u);
            const f = (u - k) ** 2 * (3 - 2 * (u - k));
            const v = (bars[k] * (1 - f) + bars[k + 1] * f) * (time === 'day' ? 0.55 : 1);
            for (let y = 7; y < 38; y++)
                if ((1 - (y - 7) / 31) * v > mod(x * 7 + y * 13, 17) / 17)
                    screen(p, x, y, col, 0.35);
        }
    });
    // Places they've been, pinned up.
    ['fuji', 'bridge', 'gate', 'stars', 'kirkjufell', 'balloon', 'cove', 'lanterns', 'titmouse'].forEach((id, k) => {
        const [x, y] = [174 + (k % 3) * 20, 82 + Math.floor(k / 3) * 18];
        hang(fg, x, y, id, null, 2);
        fg.rect(x + 7, y - 2, 2, 2, [pal.accent, pal.primary, hex('#f0c653')][k % 3]);
    });
    moved(c, 64, () => {
        // A guitar on a hook.
        paint(fg, box(296, 60, 5, 34), ramp('#7a4a34'), { sh: 1 });
        paint(fg, box(294, 52, 9, 9), ramp('#5d3a2c'), { sh: 1 });
        paint(fg, blob([[298, 92], [306, 91], [305, 99], [310, 108], [305, 118], [292, 118], [287, 108], [292, 99], [290, 91]]), ramp(pal.accent), { sh: 3, hi: 1 });
        fg.rect(295, 104, 7, 1, INK);
        fg.line(298, 62, 298, 112, [240, 236, 246]);
        c.live.push((p, m) => {
            // Its strings hum along with the middle of the song.
            if (m.mids > 0.1)
                for (let y = 64; y < 111; y++)
                    p.set(298 + Math.round(1.5 * m.mids * Math.sin(m.clock * 24) * Math.sin(((y - 62) / 50) * Math.PI)), y, [255, 252, 240], 0.8);
            glowAt(p, 298, 105, 20, 20, pal.accent, 0.3 * m.mids);
        });
        // Desk: a computer making something, monitors, a lamp, mugs.
        table(fg, 316, 216, 152, 52, hex('#b98552'));
        paint(fg, box(424, 178, 40, 38), ramp('#a87546'), { sh: 3 });
        for (const y of [186, 200])
            fg.rect(438, y, 12, 2, INK);
        paint(fg, box(352, 116, 62, 42), ramp('#3a3448'), { sh: 1, hi: 1 });
        paint(fg, poly([[378, 158], [388, 158], [392, 165], [374, 165]]), ramp('#4a4460'), { sh: 1 });
        c.touch.push({ id: 'computer', kind: 'poke', x: 352, y: 116, w: 62, h: 42 });
        c.live.push((p, m) => {
            p.rect(355, 119, 56, 36, hex('#151a30'));
            // The project: tracks of clips, a playhead, a spectrum.
            for (let r = 0; r < 4; r++)
                for (let k = 0; k < 6; k++)
                    if ((k * 5 + r * 3) % 4)
                        p.rect(357 + k * 9, 121 + r * 5, 8, 4, [leds[r % 3], hex('#6ff2d4')][k & 1], 0.85);
            p.rect(357 + mod(m.t * 6, 52), 120, 1, 21, [255, 255, 255]);
            for (let k = 0; k < 18; k++) {
                const v = k < 6 ? m.bass : k < 12 ? m.mids : m.highs;
                const h = 1 + Math.round(10 * v * (0.6 + 0.4 * Math.sin(k * 2.1 + m.t * 3)));
                p.rect(357 + k * 3, 154 - h, 2, h, mix(leds[0], hex('#6ff2d4'), k / 18));
            }
            glowAt(p, 383, 138, 70, 46, hex('#7fb4ff'), 0.18 + 0.2 * m.mids + (m.since('computer') < 1 ? 0.4 * (1 - m.since('computer')) : 0));
        });
        for (const x of [332, 420]) {
            paint(fg, box(x, 132, 17, 32), ramp('#4a4258'), { sh: 2, hi: 1 });
            paint(fg, ell(x + 8, 139, 3), ramp('#2a2438'), { sh: 0 });
            c.live.push((p, m) => {
                paint(p, ell(x + 8, 152, 6), ramp('#2f2840'), { sh: 1, hi: 0 });
                flat(p, ell(x + 8, 152, 2 + Math.round(2.6 * m.bass * (0.6 + 0.4 * m.pulse))), mix(pal.accent, [60, 50, 80], 0.4 - 0.3 * m.bass));
                glowAt(p, x + 8, 152, 18, 18, pal.accent, 0.4 * m.bass);
            });
        }
        lamp(c, 'desk-lamp', 456, 164, 'table', pal.accent, { rx: 90, ry: 70 });
        paint(fg, box(360, 160, 44, 4), ramp('#e8e2ee'), { sh: 1, hi: 0 });
        paint(fg, box(342, 157, 7, 8), ramp(pal.secondary), { sh: 1 });
        c.live.push((p, m) => drink(p, m, 343, 158, 5, [96, 58, 40]));
        // Desk chair, pushed back.
        paint(fg, blob([[366, 186], [368, 168], [396, 168], [398, 186]]), ramp(pal.primary), { sh: 3, hi: 1 });
        paint(fg, blob([[362, 206], [364, 196], [400, 196], [402, 206]]), ramp(pal.primary), { sh: 2, hi: 1 });
        fg.rect(381, 206, 3, 14, INK);
        for (const s of [-1, 0, 1])
            fg.line(382, 220, 382 + s * 13, 226, INK);
        // Shelf over the desk; a guitar hung beside it.
        paint(fg, box(330, 86, 132, 5), ramp('#b98552'), { sh: 1, hi: 1 });
        const r = rng(c.seed + 2);
        for (let x = 334; x < 424;) {
            const w = 3 + Math.floor(r() * 4);
            const h = 14 + Math.floor(r() * 9);
            paint(fg, box(x, 86 - h, w, h), ramp(BOOKS[Math.floor(r() * 7)]), { sh: 1, hi: 0 });
            x += w;
        }
        plant(fg, 446, 86, 20, pal.accent, hex('#5fa35a'), 7);
    });
    boards(c, 216, 146, hex('#b98a5c'), 14);
    moved(c, -64, () => {
        // Bed: under the window, an unmade duvet in their colours, a cat when there's one.
        const wood = hex('#a87546');
        paint(fg, box(-8, 176, 12, 78), ramp(wood), { sh: 3, hi: 1 });
        paint(fg, box(0, 226, 146, 24), ramp(wood), { sh: 4, hi: 1 });
        paint(fg, blob([[2, 230], [2, 208], [20, 204], [140, 206], [148, 214], [146, 234]]), ramp('#f0e9ef'), { sh: 3 });
        const du = blob([[44, 238], [38, 206], [62, 199], [120, 202], [152, 208], [154, 240], [130, 244], [98, 238], [70, 246]]);
        const dr = ramp(pal.primary);
        paint(fg, du, dr, { sh: 5, hi: 2 });
        for (let y = du.y; y < du.y + du.h; y++)
            for (let x = du.x; x < du.x + du.w; x++)
                if (du.has(x, y) && du.has(x + 2, y + 2) && du.has(x - 1, y - 1) && mod(x + Math.floor(y / 9) * 7, 14) < 3 && y % 9 < 3)
                    fg.set(x, y, pal.secondary);
        for (const q of [60, 96, 126])
            stroke(fg, [[q, 204], [q - 6, 222], [q + 3, 238]], dr[1], du);
        paint(fg, blob([[6, 212], [8, 196], [34, 194], [38, 206], [34, 214]]), ramp('#fbf6f4'), { sh: 3, hi: 1 });
        paint(fg, box(0, 236, 146, 14), ramp(wood), { sh: 4, hi: 1 });
        for (const x of [6, 138])
            fg.rect(x, 250, 6, 7, mix(wood, INK, 0.3));
        paint(fg, du.and((_, y) => y >= 214), dr, { sh: 5, hi: 0 });
        shadow(fg, 73, 256, 74, 0.2);
    });
    // A round rug, a jumper on the floor, headphones, a pedal and its lead.
    const rug = ell(240, 279, 92, 15);
    paint(fg, rug, ramp(mix(pal.accent, hex('#e8dfe8'), 0.45)), { sh: 3, hi: 1 });
    for (let a = 0; a < 200; a++)
        fg.set(240 + Math.cos(a * 0.0314) * 76, 279 + Math.sin(a * 0.0314) * 11.5, a % 8 < 5 ? pal.primary : hex('#f6efe8'));
    paint(fg, blob([[164, 248], [172, 241], [186, 243], [196, 240], [200, 249], [188, 254], [172, 254]]), ramp(mix(pal.secondary, [120, 100, 130], 0.3)), { sh: 2, hi: 1 });
    moved(c, -64, () => {
        // A lava lamp on the bedside crate.
        paint(fg, box(154, 190, 24, 28), ramp('#c69a64'), { sh: 3, hi: 1 });
        paint(fg, poly([[162, 190], [172, 190], [170, 184], [164, 184]]), ramp('#c9ced8'), { sh: 1 });
        paint(fg, poly([[164, 162], [170, 162], [169, 157], [165, 157]]), ramp('#c9ced8'), { sh: 1 });
        c.touch.push({ id: 'lava', kind: 'flip', x: 158, y: 156, w: 18, h: 34 });
        c.live.push((p, m) => {
            const on = c.is('lava');
            flat(p, poly([[164, 184], [170, 184], [172, 176], [170, 162], [164, 162], [162, 176]]), on ? mix(pal.primary, [255, 120, 160], 0.5) : hex('#6a5a78'));
            if (!on)
                return;
            for (let k = 0; k < 4; k++)
                p.rect(165 + (k % 2) * 3, 165 + mod(k * 7 - m.clock * 3 - m.ran.bass * 3, 18), 2 + (k % 2), 3, [255, 226, 140]);
            glowAt(p, 167, 173, 26, 30, [255, 130, 170], 0.32 + 0.4 * m.bass);
        });
    });
    // --- further left: polaroids on a string, over a chest of drawers with a fish tank on it ---
    for (let k = 0; k < 6; k++) {
        const x = -214 + k * 17;
        fg.line(x, 74 + (k % 2), x + 17, 74 + ((k + 1) % 2), hex('#8a7a8a'));
        paint(fg, box(x + 3, 76, 11, 13), ramp('#fbf6f0'), { sh: 0, hi: 0 });
        fg.rect(x + 5, 78, 7, 7, mix([pal.primary, pal.secondary, pal.accent][k % 3], hex('#8fb4d2'), 0.35));
    }
    const oak = ramp('#a87546');
    shadow(fg, -162, 225, 50, 0.2);
    paint(fg, box(-208, 172, 92, 52), oak, { sh: 4, hi: 1 });
    for (const y of [177, 192, 207]) {
        paint(fg, box(-203, y, 82, 13), ramp('#b98552'), { sh: 2, hi: 1 });
        for (const x of [-187, -143])
            paint(fg, ell(x, y + 6, 2), oak, { sh: 0, hi: 0 });
    }
    paint(fg, box(-211, 167, 98, 6), ramp('#b98552'), { sh: 1, hi: 1 });
    // (A sock that didn't make it in.)
    paint(fg, poly([[-172, 190], [-164, 190], [-164, 200], [-158, 204], [-160, 208], [-171, 205]]), ramp(pal.accent), { sh: 1, hi: 1 });
    fg.rect(-171, 193, 7, 2, hex('#fbf6f0'));
    paint(fg, box(-194, 128, 64, 40), ramp('#4c4458'), { sh: 1, hi: 1 });
    c.touch.push({ id: 'fish', kind: 'poke', x: -194, y: 128, w: 64, h: 40 });
    c.live.push((p, m) => {
        // Fed, they come up for it.
        const fed = m.since('fish');
        const up = fed < 5 ? Math.min(1, fed / 0.8, (5 - fed) / 0.8) : 0;
        p.rect(-191, 133, 58, 32, hex('#1d5a80'));
        p.rect(-191, 133, 58, 12, hex('#2a7aa0'));
        p.rect(-191, 133, 58, 2, hex('#a8e4ec'));
        for (let x = -191; x < -133; x++)
            p.rect(x, 161 - (mod(x * 7, 5) < 2 ? 1 : 0), 1, 5, mod(x * 5, 7) < 3 ? hex('#e6cfa0') : hex('#c8a878'));
        for (const [x, tall] of [[-186, 17], [-182, 11], [-140, 20], [-144, 13]])
            for (let j = 0; j < tall; j++)
                p.rect(x + Math.sin(j * 0.35 + m.clock * 1.3 + x) * (j / tall) * 2.6, 161 - j, 2, 1, hex(j % 3 ? '#3f9a5a' : '#6fc070'));
        paint(p, blob([[-170, 162], [-168, 153], [-162, 150], [-156, 154], [-155, 162]]), ramp('#8a7f94'), { sh: 2, hi: 1 });
        p.rect(-164, 157, 4, 5, hex('#1a2438'));
        for (let k = 0; k < 5; k++) {
            const a = m.clock * (0.34 + k * 0.06) + m.ran.energy * 0.3 + k * 1.9;
            const x = Math.round(-162 + Math.sin(a) * (15 + k * 2));
            const d = Math.cos(a) > 0 ? 1 : -1;
            const deep = 141 + k * 4;
            const y = Math.round(deep + (138 + (k % 2) * 2 - deep) * up + Math.sin(m.clock * 1.7 + k) * 1.2);
            const col = [pal.accent, hex('#ff9a3c'), hex('#ffe08a'), pal.primary, hex('#ff9a3c')][k];
            p.rect(x - 2, y - 1, 5, 3, col);
            p.rect(x - d * 4, y - 2, 2, 5, mix(col, [255, 255, 255], 0.3));
            p.set(x + d * 2, y - 1, INK);
        }
        for (let k = 0; k < 6; k++)
            p.rect(-150 + Math.sin(m.clock * 2 + k) * 1.5, 160 - mod(m.clock * 9 + k * 4.4, 25), 1, 1, [226, 250, 255]);
        if (fed < 3)
            for (let k = 0; k < 7; k++)
                p.rect(-176 + k * 4, 134 + Math.min(12, fed * (3 + (k % 3))), 1, 1, hex('#e8703c'));
        for (let j = 0; j < 26; j++)
            p.rect(-186 + j * 0.3, 135 + j, 3, 1, [255, 255, 255], 0.14);
        glowAt(p, -162, 148, 54, 36, [120, 220, 255], (isDark(time) ? 0.24 : 0.1) + 0.24 * m.mids);
        glints(p, m, [[-184, 137], [-171, 135], [-155, 138], [-141, 136], [-163, 146], [-148, 150]], [200, 244, 255]);
    });
    // --- further right: a synth on its stand, and the door, with a hoop over it ---
    for (const s of [-1, 1])
        paint(fg, limb([[592 - s * 30, 190], [592 + s * 30, 234]], [1.8, 1.8]), ramp('#4c4458'), { sh: 0 });
    shadow(fg, 592, 235, 36, 0.18);
    paint(fg, box(544, 172, 96, 21), ramp('#3a3448'), { sh: 2, hi: 1 });
    for (const x of [544, 635])
        paint(fg, box(x, 171, 5, 23), ramp('#a87546'), { sh: 1, hi: 1 });
    c.live.push((p, m) => {
        for (let k = 0; k < 7; k++)
            p.circle(553 + k * 6, 176, 1, k % 3 ? [196, 190, 214] : pal.accent);
        p.rect(598, 174, 33, 5, hex('#14243a'));
        for (let k = 0; k < 11; k++)
            p.rect(599 + k * 3, 178 - Math.round(3 * Math.abs(Math.sin(k * 0.9 + m.t * 3)) * (0.3 + m.mids)), 2, 1, hex('#6ff2d4'));
        // Whoever plays it has gone, but the sequence runs on.
        const step = Math.floor(m.t * 2);
        for (let k = 0; k < 21; k++) {
            const down = m.on && [mod(step * 5, 8), 8 + mod(step * 3, 7), 14 + mod(Math.floor(step / 4) * 2, 7)].includes(k);
            p.rect(551 + k * 4, 182, 3, down ? 9 : 8, down ? mix(pal.accent, [255, 255, 255], 0.25) : [240, 236, 246]);
            if ([0, 1, 3, 4, 5].includes(k % 7))
                p.rect(553 + k * 4, 182, 2, 5, INK);
            if (down)
                glowAt(p, 552 + k * 4, 185, 9, 9, pal.accent, 0.35);
        }
    });
    const door = ramp('#f0e8e2');
    paint(fg, box(650, 84, 58, 134), ramp('#e2d8d4'), { sh: 1, hi: 1 });
    paint(fg, box(655, 89, 48, 129), door, { sh: 2, hi: 1 });
    for (const [y, h] of [[132, 32], [170, 38]])
        for (const x of [661, 682])
            paint(fg, box(x, y, 15, h), door, { sh: 0, hi: 1 });
    paint(fg, ell(697, 168, 2), ramp('#d9a94e'), { sh: 1 });
    paint(fg, box(663, 92, 32, 22), ramp('#fbf6f4'), { sh: 1, hi: 0 });
    for (const [x, y, w, h] of [[673, 99, 12, 1], [673, 108, 12, 1], [673, 99, 1, 10], [684, 99, 1, 10]])
        fg.rect(x, y, w, h, hex('#e2574c'));
    c.touch.push({ id: 'hoop', kind: 'poke', x: 626, y: 90, w: 80, h: 160 });
    c.live.push((p, m) => {
        // Up, over, through the net, and back to where it was.
        const s = m.since('hoop');
        const at = (from, lasts) => (s - from) / lasts;
        let [x, y] = [634, 243];
        if (s < 0.8)
            [x, y] = [634 + 45 * at(0, 0.8), 243 - 129 * at(0, 0.8) - 34 * Math.sin(Math.PI * at(0, 0.8))];
        else if (s < 1.2)
            [x, y] = [679, 114 + 129 * at(0.8, 0.4) ** 2];
        else if (s < 2.6)
            [x, y] = [679 - 45 * at(1.2, 1.4), 243 - 40 * (1 - at(1.2, 1.4)) * Math.abs(Math.sin(at(1.2, 1.4) * Math.PI * 2.5))];
        const sway = s > 0.8 && s < 1.6 ? Math.sin(s * 26) * 2 * (1.6 - s) : 0;
        const net = () => {
            for (let k = 0; k < 5; k++)
                p.line(671 + k * 4, 116, 674 + k * 2.6 + sway, 126 + (sway ? 1 : 0), [250, 248, 252]);
            p.rect(670, 114, 19, 2, hex('#e2574c'));
        };
        if (s < 0.8 || s > 1.2)
            net();
        shadow(p, Math.round(x), 249, 6, 0.24);
        const b = ell(Math.round(x), Math.round(y), 5);
        paint(p, b, ramp(hex('#e8843c').map((v, i) => (v * c.figure.ambient[i]) / 255)), { sh: 2, hi: 1 });
        p.line(x - 4, y, x + 4, y, hex('#7a3a20'));
        p.line(x, y - 4, x, y + 4, hex('#7a3a20'));
        if (s >= 0.8 && s <= 1.2)
            net();
    });
    // Close to us: a beanbag, and a plant.
    // (Only where there's room to look around: in a small picture they'd be in the way.)
    if (!c.reach)
        return;
    const e = c.edge.l;
    const bag = ramp(pal.secondary);
    paint(c.close, blob([[e - 30, B + 8], [e - 20, B - 30], [e + 14, B - 44], [e + 44, B - 36], [e + 66, B - 12], [e + 74, B + 8]]), bag, { sh: 7, hi: 2 });
    for (const [x, y] of [[e + 26, B - 26], [e + 44, B - 18], [e + 8, B - 22]])
        stroke(c.close, [[x, y], [x + 4, y + 8], [x + 2, y + 16]], bag[0]);
    leaves(c, -1, hex('#4f9a5a'), 3);
}
export function cafe(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    indoorLight(c, { ...INDOOR, day: [248, 236, 218], night: [104, 80, 92] });
    c.floor = [[142, 288], [350, 288], [-64, 294], [582, 290]];
    c.wall = [[146, 40], [322, 36], [656, 44]];
    c.beyond = 150;
    c.rate = 0.35;
    moved(c, -96, () => {
        // The street outside, with people going by.
        // (`moved` leaves the sun's way across alone.)
        sky(c, -138, 40, 472, 60, { sun: [142, 62], r: 7, clouds: 5, arc: { x0: -92, x1: 96 } });
        const far = hex(HOURS[time].far);
        const dim = (v) => mix(v.map((q, i) => (q * Math.min(255, HOURS[time].amb[i] + 24)) / 255), far, 0.08);
        const shop = isDark(time) || time === 'dawn';
        // The shop, between a taller building and a lower one with the sky over it.
        for (let y = 40; y < 141; y++)
            for (let x = -138; x < 334; x++) {
                if (x >= 158 && y < 62)
                    continue;
                const [row, j] = [Math.floor(y / 4), y % 4];
                const red = x > 48 && x < 158;
                const seam = j === 0 || mod(x + (row % 2) * 4, 8) === 0;
                bg.set(x, y, dim(mix(hex(red ? '#c42a2e' : x < 49 ? '#4a4450' : '#b0503e'), INK, (seam ? 0.3 : 0) + speck(Math.floor((x + (row % 2) * 4) / 8), row, 5) * 0.2)));
            }
        paint(bg, box(157, 59, 178, 5), ramp(dim(hex('#d8b89a'))), { sh: 2, hi: 1 });
        for (const x of [-118, -94, -70, -48, -26, 8, 28, 170, 194, 216, 240, 264, 284, 308])
            for (const y of x < 100 ? [50, 78] : [72]) {
                paint(bg, box(x, y, 13, 19), ramp(dim(hex('#d8c8b4'))), { sh: 1, hi: 0 });
                bg.rect(x + 2, y + 2, 9, 15, isDark(time) && (x + y) % 3 ? hex('#ffd27a') : dim(hex('#8fb0c4')));
                bg.rect(x + 2, y + 9, 9, 1, dim(hex('#d8c8b4')));
            }
        for (const [x, col] of [[-96, '#8a5a7a'], [-28, '#4f7a5a'], [168, '#3f6f9a'], [236, '#a8743a']]) {
            bg.rect(x, 108, 58, 32, dim(hex('#2c2a38')));
            bg.rect(x + 3, 111, 36, 26, isDark(time) ? hex('#e8a850') : dim(hex('#86a4b0')));
            bg.rect(x + 43, 111, 12, 29, dim(hex(col)));
            for (let i = 0; i < 60; i++)
                bg.rect(x - 1 + i, 101, 1, 9 + (i % 6 < 3 ? 1 : 0), dim(i % 12 < 6 ? hex(col) : hex('#efe6d4')));
        }
        paint(bg, box(54, 44, 98, 21), ramp(dim(hex('#f4eee0'))), { sh: 1, hi: 1 });
        bigText(bg, 60, 47, 'PORTO RICO', dim(hex('#5a2c2c')), 2);
        for (let i = 0; i < 74; i++)
            if (i % 9 < 7)
                bg.rect(66 + i, 60, 1, 1, dim(hex('#a84438')));
        for (let j = 0; j < 17; j++)
            for (let i = -j * 0.35; i < 98 + j * 0.35; i++)
                bg.set(54 + i, 68 + j, dim(mix(hex('#b8262c'), INK, (mod(i, 14) < 1 ? 0.24 : 0) + (j > 13 ? 0.18 : 0) - (j < 2 ? 0.1 : 0))));
        bigText(bg, 71, 74, 'COFFEE TEA', dim(hex('#fff2dc')), 1);
        // Lamps, sacks and shelves of it through the glass.
        bg.rect(56, 87, 62, 42, dim(hex('#6a2024')));
        for (let y = 89; y < 127; y++)
            for (let x = 58; x < 116; x++)
                bg.set(x, y, mix(hex('#ffc85a'), hex('#8a4a20'), (y - 89) / 60 + (y % 7 < 1 ? 0.4 : 0) + speck(Math.floor(x / 3), Math.floor(y / 7), 4) * 0.34));
        for (const x of [70, 90, 104]) {
            glowAt(bg, x, 95, 12, 10, [255, 240, 180], shop ? 0.8 : 0.5);
            bg.rect(x - 2, 93, 5, 3, [255, 252, 230]);
        }
        for (let k = 0; k < 6; k++)
            paint(bg, ell(63 + k * 10, 124, 5, 6), ramp(hex(k % 2 ? '#c8a06a' : '#a88050')), { sh: 1, hi: 1, line: false });
        bg.rect(121, 87, 27, 54, dim(hex('#8a1c22')));
        bg.rect(124, 90, 21, 34, mix(hex('#ffc050'), hex('#8a5a30'), 0.3));
        bg.rect(134, 90, 1, 50, dim(hex('#6a1418')));
        bg.rect(58, 133, 52, 2, dim(hex('#d83034')));
        for (const x of [60, 106])
            bg.rect(x, 135, 2, 6, dim(hex('#a02024')));
        bg.rect(-138, 140, 472, 20, mix(hex('#8d8796'), far, 0.25));
        c.liveBg.push((p, m) => {
            // The shop's lamps warm up with the middle of the song.
            for (const x of [70, 90, 104])
                glowAt(p, x, 97, 24, 26, [255, 226, 150], 0.55 * (m.on ? m.mids : 0.15));
            glowAt(p, 134, 106, 16, 24, [255, 214, 130], 0.4 * (m.on ? m.mids : 0.15));
        });
        c.liveBg.push((p, m) => {
            for (let k = 0; k < 4; k++) {
                const d = k % 2 ? 1 : -1;
                const x = -156 + mod(d * m.clock * (7 + k * 2) + k * 126 + 70, 508);
                extra(p, x, 160, { top: ['#c8483f', '#4f86b8', '#e0b04a', '#5f9a6a'][k], skin: ['#eec1a0', '#8d5636', '#d9a07a', '#5e3a26'][k], hairStyle: ['short', 'long', 'cap', 'bun'][k], shade: { ambient: HOURS[time].fig, rim: HOURS[time].rim, a: 0.3, side: 1 } }, m.clock * 1.6 + k, 0.7);
            }
        });
    });
    // Plaster over brick; a long shelf of cups; the menu.
    fg.rect(L, T, R - L, 216 - T, hex('#f0dfc6'));
    const br = ramp('#b8654a');
    for (let y = 112, row = 0; y < 208; y += 7, row++)
        for (let x = Math.floor(L / 16) * 16 - (row % 2) * 8; x < R; x += 16) {
            fg.rect(x, y, 16, 7, mix(br[1], br[0], 0.3));
            paint(fg, box(x, y, 15, 6), (row * 3 + x / 8) % 5 < 1 ? ramp(mix(br[2], br[3], 0.5)) : br, { sh: 1, hi: 1, line: false });
        }
    paint(fg, box(L - 2, 106, R - L + 4, 6), ramp('#8a5a3c'), { sh: 1, hi: 1 });
    moved(c, -96, () => {
        window_(c, 20, 40, 156, 116, hex('#4a3f4a'), { bars: [2, 0] });
        shaft(c, 24, 44, 150, 80, 0.2);
    });
    paint(fg, box(206, 26, 82, 58), ramp('#7a4d34'), { sh: 2, hi: 1 });
    fg.rect(210, 30, 74, 50, hex('#26342f'));
    bigText(fg, 217, 33, 'MENU', hex('#f4efe0'), 2);
    for (let k = 0; k < 5; k++) {
        fg.rect(215, 49 + k * 6, 26 + ((k * 7) % 14), 2, [216, 220, 204]);
        fg.rect(270, 49 + k * 6, 8, 2, pal.accent);
    }
    const lit = (v) => v.map((q, i) => (q * Math.min(255, c.figure.ambient[i])) / 255);
    moved(c, 46, () => {
        // The counter: a machine, a grinder, cakes under glass, a till.
        for (const y of [66, 92]) {
            paint(fg, box(318, y, 150, 4), ramp('#8a5a3c'), { sh: 1, hi: 1 });
            for (let k = 0; k < 14; k++) {
                const col = [hex('#f4efe6'), pal.primary, hex('#c98a4a'), pal.secondary][(k * 5 + y) % 4];
                if (k % 4 === 3)
                    paint(fg, box(322 + k * 10, y - 15, 7, 15), ramp(col), { sh: 1, hi: 1 });
                else {
                    paint(fg, box(322 + k * 10, y - 7, 7, 7), ramp(col), { sh: 1, hi: 0 });
                    fg.set(329 + k * 10, y - 5, col);
                }
            }
        }
        const pr = ramp(mix(pal.primary, hex('#5a4048'), 0.35));
        c.live.push((p, m) => {
            // Behind it, someone making coffee, and another at the till when it's busy.
            const sh = { ambient: c.figure.ambient, rim: c.figure.rim.col, a: 0.4, side: -1 };
            extra(p, 380, 178, { top: '#3a3448', skin: '#d9a07a', hair: '#c8662c', hairStyle: 'bun', arms: 'glass', shade: sh }, m.t, 0.45 * m.energy, m.pace);
            if (time !== 'dawn')
                extra(p, 446, 180, { top: '#3a3448', skin: '#8d5636', hair: '#2b2333', hairStyle: 'short', arms: 'fold', shade: sh }, m.t + 0.5, 0.35 * m.energy, m.pace);
        });
        // The cups on the shelves over it rattle with the bass, turn about.
        c.live.push((p, m) => {
            if (m.on)
                for (const y of [66, 92])
                    for (let k = 0; k < 14; k++) {
                        if (k % 4 === 3 || mod(k + (y > 70 ? 1 : 0) + m.near, 3))
                            continue;
                        const up = Math.round(3 * m.dip * m.bass);
                        if (!up)
                            continue;
                        const col = lit([hex('#f4efe6'), pal.primary, hex('#c98a4a'), pal.secondary][(k * 5 + y) % 4]);
                        p.rect(322 + k * 10, y - 2, 7, 2, lit(hex('#b89a80')));
                        paint(p, box(322 + k * 10, y - 7 - up, 7, 7), ramp(col), { sh: 1, hi: 0 });
                        p.set(329 + k * 10, y - 5 - up, col);
                    }
        });
        const counter = ramp(lit(pr[2]));
        const shine = [66, 92].flatMap((y) => Array.from({ length: 14 }, (_, k) => [324 + k * 10, y - (k % 4 === 3 ? 13 : 6)]));
        shine.push([322, 154], [370, 156], [394, 144], [434, 146], [348, 153]);
        c.live.push((p, m) => {
            paint(p, box(306, 178, 206, 48), counter, { sh: 5, hi: 1 });
            for (let x = 314; x < 500; x += 24)
                paint(p, box(x, 188, 18, 32), counter, { sh: 2, hi: 1 });
            paint(p, box(300, 172, 218, 7), ramp(lit(hex('#c99a64'))), { sh: 2, hi: 2 });
            // The machine, hissing on the beat.
            const st = ramp(lit(hex('#c9ced8')));
            paint(p, box(392, 146, 40, 26), st, { sh: 4, hi: 2 });
            paint(p, box(388, 142, 48, 6), st, { sh: 1, hi: 1 });
            p.rect(396, 152, 32, 5, lit(pal.accent));
            p.rect(397, 153, 30 * (m.on ? 0.15 + 0.85 * heard(m, 0.5) : 0.3), 3, mix(pal.accent, [255, 250, 230], 0.55));
            for (const x of [402, 420])
                p.rect(x, 162, 4, 5, INK);
            for (const x of [401, 419]) {
                p.rect(x, 168, 6, 4, [250, 246, 240]);
                drink(p, m, x + 1, 168, 4, [110, 66, 44]);
            }
            steam(p, 432, 146, m, 0.35 + 0.4 * m.pulse);
            if (m.since('machine') < 3)
                steam(p, 398, 142, m, 0.8);
            // Cakes.
            paint(p, box(318, 152, 56, 20), ramp(lit(hex('#dfeaf0'))), { sh: 0, hi: 1 });
            [['#8a4f3a', '#f4d9c0'], ['#e9a0b8', '#fff0f4'], ['#f0c65a', '#fff3c9'], ['#6a4030', '#d8344e']].forEach(([a, b], k) => {
                paint(p, box(322 + k * 13, 162, 11, 8), ramp(lit(hex(a))), { sh: 1, hi: 0 });
                p.rect(323 + k * 13, 160, 9, 3, lit(hex(b)));
            });
            p.rect(320, 153, 52, 1, [255, 255, 255], 0.6);
            // Cups, bottles and the glass over the cakes chime with the highs.
            glints(p, m, shine);
        });
        c.touch.push({ id: 'machine', kind: 'poke', x: 388, y: 140, w: 50, h: 34 });
        for (const [k, x] of [332, 384, 436].entries())
            pendant(c, `pendant-${k}`, x, 44, pal.accent, { on: time !== 'day', rx: 86, ry: 110, a: 0.8, turn: k });
    });
    floor3d(c, fg, 216, 130, (u, v) => ((Math.floor(u / 20) + Math.floor(v / 8)) % 2 ? hex('#e9dfd0') : hex('#5a5264')));
    fg.rect(L, 214, R - L, 3, INK, 0.4);
    moved(c, -96, () => {
        // Tables by the window, with someone reading and someone typing.
        c.live.push((p, m) => {
            const sh = { ambient: c.figure.ambient, rim: c.figure.rim.col, a: 0.35, side: -1 };
            extra(p, 34, 238, { top: '#5f8f7a', skin: '#eec1a0', hair: '#4a2f22', hairStyle: 'long', arms: 'glass', shade: sh }, m.t, 0.3 * m.energy, m.pace);
            if (time !== 'dawn')
                extra(p, 118, 236, { top: '#d9a13f', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'short', arms: 'glass', shade: sh }, m.t + 1, 0.3 * m.energy, m.pace);
            const w = ramp(lit(hex('#a9713f')));
            for (const [x, k] of [[46, 0], [130, 1]]) {
                if (k && time === 'dawn')
                    continue;
                p.rect(x - 1, 226, 3, 26, lit(hex('#4a4048')));
                paint(p, blob([[x - 26, 224], [x - 20, 221], [x + 20, 221], [x + 26, 224], [x + 20, 228], [x - 20, 228]]), w, { sh: 1, hi: 1 });
                p.rect(x - 8, 252, 17, 2, lit(hex('#4a4048')));
                if (k) {
                    paint(p, poly([[x - 12, 221], [x + 2, 221], [x + 5, 211], [x - 9, 211]]), ramp(lit(hex('#b8bcc8'))), { sh: 1, hi: 0 });
                    p.set(x - 2, 216, [255, 255, 255]);
                }
                else {
                    paint(p, poly([[x - 12, 220], [x - 1, 222], [x + 10, 220], [x + 10, 215], [x - 1, 217], [x - 12, 215]]), ramp(lit(hex('#f4efe2'))), { sh: 0, hi: 0 });
                }
                p.rect(x + 13, 215, 6, 6, [250, 246, 240]);
                drink(p, m, x + 14, 215, 4, [110, 66, 44]);
                steam(p, x + 15, 213, m, 0.3);
            }
        });
    });
    plant(fg, 104, 224, 44, hex('#c9a06a'), hex('#4f8f5a'), 6);
    // --- further left: a corner to read in: a bookcase, an armchair with the cat in it, a lamp ---
    shelves(fg, -230, 104, 58, 4, 28, hex('#8a5a3c'), [...BOOKS, pal.primary, pal.accent], c.seed + 9);
    plant(fg, -214, 104, 20, pal.accent, hex('#5fa35a'), 3);
    hang(fg, -197, 90, 'gate', hex('#8a5a3c'), 2);
    hang(fg, -156, 60, 'titmouse', hex('#6a4430'));
    hang(fg, -156, 94, 'castle', hex('#c89a4a'));
    const ch = ramp(mix(pal.secondary, hex('#7a4a3a'), 0.35));
    shadow(fg, -140, 240, 34, 0.24);
    paint(fg, blob([[-166, 232], [-168, 190], [-158, 176], [-122, 176], [-112, 190], [-114, 232]]), ch, { sh: 5, hi: 2 });
    for (const x of [-154, -140, -126])
        for (const y of [186, 198])
            fg.rect(x, y, 2, 2, ch[0]);
    paint(fg, blob([[-164, 236], [-163, 216], [-117, 216], [-116, 236]]), ch, { sh: 3, hi: 2 });
    for (const x of [-174, -120])
        paint(fg, blob([[x, 240], [x, 208], [x + 5, 202], [x + 11, 202], [x + 15, 208], [x + 15, 240]]), ch, { sh: 3, hi: 2 });
    for (const x of [-170, -114])
        fg.rect(x, 240, 5, 4, INK);
    cat(c, 'cafe-cat', -140, 218, hex('#6a5a6a'), 1);
    lamp(c, 'nook-lamp', -98, 238, 'floor', mix(pal.accent, [250, 226, 180], 0.5), { on: true, rx: 90, ry: 90, a: 0.8 });
    // --- further right: a piano that plays by itself, off a paper roll ---
    const pw = ramp('#7a4430');
    shadow(fg, 656, 228, 50, 0.24);
    paint(fg, box(612, 148, 90, 78), pw, { sh: 4, hi: 1 });
    paint(fg, box(608, 143, 98, 6), pw, { sh: 1, hi: 2 });
    paint(fg, box(636, 153, 42, 24), ramp('#5a3024'), { sh: 1, hi: 0 });
    for (const x of [617, 683]) {
        paint(fg, box(x, 154, 14, 22), pw, { sh: 0, hi: 1 });
        fg.rect(x + 5, 160, 4, 9, hex('#d9a94e'));
    }
    paint(fg, box(618, 200, 78, 20), pw, { sh: 0, hi: 1 });
    for (const x of [608, 698])
        paint(fg, box(x, 190, 8, 38), pw, { sh: 2, hi: 1 });
    for (const x of [650, 660])
        fg.rect(x, 222, 5, 3, hex('#d9a94e'));
    paint(fg, box(604, 180, 106, 11), pw, { sh: 2, hi: 1 });
    // On top: a jug of flowers, and a jar for tips.
    paint(fg, blob([[624, 143], [621, 135], [625, 128], [633, 128], [636, 135], [634, 143]]), ramp('#8fb4d2'), { sh: 2, hi: 1 });
    for (let k = 0; k < 6; k++) {
        const a = -Math.PI * (0.16 + 0.68 * (k / 5));
        const [x, y] = [629 + Math.cos(a) * 13, 126 + Math.sin(a) * 13];
        fg.line(629, 129, x, y, hex('#4a8a4a'));
        paint(fg, ell(Math.round(x), Math.round(y), 3), ramp([pal.accent, hex('#fff1a8'), hex('#f2a7c3')][k % 3]), { sh: 1, hi: 1 });
    }
    paint(fg, box(682, 131, 11, 12), ramp('#c8dce4'), { sh: 1, hi: 1 });
    fg.rect(684, 137, 7, 5, hex('#d9a94e'));
    c.touch.push({ id: 'pianola', kind: 'flip', x: 604, y: 143, w: 106, h: 84 });
    c.live.push((p, m) => {
        const on = c.is('pianola');
        // The roll goes round, and the holes in it press the keys.
        p.rect(639, 156, 36, 18, lit(hex('#f4e8cc')));
        const step = Math.floor(m.roll * 2);
        const note = (n) => [mod(n * 5, 9), 9 + mod(n * 7, 8), n % 4 ? -1 : 17 + mod(n >> 2, 6)];
        for (let k = 0; k < 6; k++)
            for (const n of note(step + k))
                if (n >= 0)
                    p.rect(641 + n * 1.4, 172 - k * 3 - (on ? Math.floor(mod(m.roll * 2, 1) * 3) : 0) + 2, 2, 2, lit(hex('#6a4a3a')));
        for (const y of [155, 174])
            p.rect(638, y, 38, 2, lit(hex('#c89a4a')));
        const down = on ? note(step) : [];
        p.rect(610, 183, 94, 6, lit([244, 240, 232]));
        for (let k = 0; k < 24; k++) {
            p.rect(613 + k * 4, 183, 1, 6, lit(hex('#8a8088')));
            if (down.includes(k))
                p.rect(610 + k * 4, 184, 3, 5, mix(lit(pal.accent), [255, 255, 255], 0.4 * m.mids));
            if ([0, 1, 3, 4, 5].includes(k % 7))
                p.rect(612 + k * 4, 183, 3, 3, INK);
        }
        if (on)
            glowAt(p, 656, 186, 56, 16, [255, 214, 140], 0.4 * m.mids);
        glints(p, m, [[684, 134], [688, 139], [627, 130], [622, 163], [688, 163], [652, 223]]);
        if (on)
            for (const [k, n] of down.entries())
                if (n >= 0) {
                    const a = mod(m.roll * 2, 1);
                    p.rect(618 + n * 3.6 + k, 136 - a * 12, 3, 2, pal.accent, (1 - a) * 0.8);
                    p.rect(620 + n * 3.6 + k, 129 - a * 12, 1, 8, pal.accent, (1 - a) * 0.8);
                }
    });
    const st = ramp('#a9713f');
    shadow(fg, 656, 247, 17, 0.24);
    for (const x of [644, 666])
        paint(fg, limb([[x, 230], [x + (x < 656 ? -3 : 3), 247]], [1.6, 1.4]), st, { sh: 0 });
    paint(fg, blob([[638, 231], [641, 225], [671, 225], [674, 231]]), ramp(pal.primary), { sh: 2, hi: 1 });
    // Close to us: the back of a bentwood chair, and a plant.
    // (Only where there's room to look around: in a small picture they'd be in the way.)
    if (!c.reach)
        return;
    const cx = c.edge.l + 44;
    const bent = ramp('#8a5230');
    paint(c.close, limb([[cx - 28, B + 6], [cx - 30, B - 34], [cx - 14, B - 62], [cx + 10, B - 62], [cx + 26, B - 34], [cx + 24, B + 6]], [3, 3, 3, 3, 3, 3]), bent, { sh: 1, hi: 1 });
    paint(c.close, limb([[cx - 15, B + 6], [cx - 17, B - 26], [cx - 2, B - 46], [cx + 13, B - 26], [cx + 11, B + 6]], [2, 2, 2, 2, 2]), bent, { sh: 1, hi: 1 });
    leaves(c, -1, hex('#4f8f5a'), 5);
}
export function library(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    indoorLight(c, { dawn: [168, 138, 142], day: [214, 188, 160], dusk: [134, 92, 92], night: [78, 60, 84] });
    c.floor = [[144, 280], [352, 288], [-116, 292], [594, 290]];
    c.wall = [[140, 132], [340, 132], [240, 146]];
    c.beyond = 150;
    // Two tall arched windows, one at the end of the stacks and one over a seat to read in: the same garden outside both.
    const [ax, bx] = [196, -206];
    sky(c, -364, 18, 808, 132, { sun: time === 'day' ? [258, 44] : [240, 92], r: 9, clouds: 6, arc: { x0: 187, x1: 293, hz: 136, top: 90 } });
    const leaf = (col) => mix(hex(col), hex(HOURS[time].far), time === 'day' ? 0 : 0.55);
    hills(bg, -364, 444, 120, 156, 6, mix(hex('#5f8f5a'), hex(HOURS[time].far), 0.62), 8, 1);
    distance(c, 0.05);
    c.rate = 0.3;
    for (const [x, y, s, col, sd] of [[214, 140, 60, '#5f9a55', 1], [306, 146, 74, '#6fa05a', 4], [152, 142, 48, '#5a8f5f', 6], [-232, 152, 70, '#5a8f5f', 3], [-128, 152, 88, '#6fa05a', 5], [-86, 150, 56, '#5f9a55', 2], [-322, 148, 62, '#6fa05a', 7], [-18, 146, 66, '#5a8f5f', 8], [64, 150, 58, '#5f9a55', 9], [400, 148, 68, '#5a8f5f', 10]])
        tree(bg, x, y, s, leaf(col), hex('#7a4f38'), sd);
    hills(bg, -364, 444, 130, 156, 6, mix(hex('#5f8f5a'), hex(HOURS[time].far), 0.5), 5, 1);
    // A path, and somebody going along it.
    for (let x = -364; x < 444; x++)
        bg.rect(x, 141 + Math.sin(x * 0.03) * 1.4, 1, 3, mix(hex('#d8c4a0'), hex(HOURS[time].far), isDark(time) ? 0.6 : 0.2));
    c.liveBg.push((p, m) => {
        const x = -364 + mod(m.clock * 7 + 190, 808);
        const y = 143 + Math.round(Math.sin(x * 0.03) * 1.4);
        p.rect(x, y - 7, 3, 5, pal.accent);
        p.rect(x, y - 10, 3, 3, hex('#e9c2a2'));
        p.rect(x + (mod(Math.floor(m.clock * 4), 2) ? 0 : 2), y - 2, 1, 3, INK);
        p.rect(x + 1, y - 2, 1, 2, INK);
    });
    const wood = hex('#7a4a34');
    const w = ramp(wood);
    const panel = ramp('#8f5a3e');
    fg.rect(L, T, R - L, 216 - T, w[1]);
    const cols = [...BOOKS, pal.primary, pal.secondary, pal.accent];
    let k = 0;
    // Stacks up to the ceiling, with a gallery half way.
    const bay = (x) => {
        shelves(fg, x, Math.min(8, 8), 84, 4, 26, wood, cols, c.seed + k++ * 7);
        shelves(fg, x, 128, 84, 3, 27, wood, cols, c.seed + k++ * 7 + 3);
        paint(fg, box(x - 4, T, 6, 216 - T), w, { sh: 2, hi: 1 });
    };
    for (const x of [14, -72, 382, 468])
        bay(x);
    for (let x = -330; x > L - 86; x -= 86)
        bay(x);
    for (let x = 726; x < R; x += 86)
        bay(x);
    // Panelling between them, to rest the eye.
    const panels = (x, n, wide) => {
        paint(fg, box(x, T, n * wide, 216 - T), panel, { sh: 2, hi: 1 });
        for (let i = 0; i < n; i++)
            for (const [y, h] of [[12, 74], [134, 40], [180, 28]])
                paint(fg, box(x + i * wide + 5, y, wide - 10, h), panel, { sh: 1, hi: 1 });
    };
    panels(100, 2, 44);
    panels(292, 2, 44);
    panels(554, 4, 42);
    // (Each in a panel of its own, and the lamps in the ones by the window.)
    hang(fg, 107, 32, 'cove', hex('#c9a04a'));
    hang(fg, 343, 32, 'castle', hex('#c9a04a'));
    // The windows' arches.
    const arched = (x, y, h, dx) => {
        paint(fg, box(x - 10 - dx, T, 108 + dx * 2, 216 - T), panel, { sh: 3, hi: 1 });
        fg.rect(x, y, 88, h, w[0]);
        window_(c, x, y, 88, h, hex('#5a3a30'), { bars: [3, 3] });
        for (let j = 0; j < 30; j++)
            for (const s of [0, 1]) {
                const cut = 44 - Math.sqrt(Math.max(0, 44 * 44 - (44 - j) ** 2));
                for (let i = 0; i < Math.min(44, cut); i++)
                    fg.set(x + (s ? 87 - i : i), y + j, w[2]);
            }
    };
    arched(bx, 24, 126, 34);
    shaft(c, bx + 6, 46, 76, 60, 0.2);
    arched(ax, 18, 118, 0);
    shaft(c, ax + 6, 40, 76, 60, 0.24);
    // The gallery and its rail; a ladder that rolls along it.
    for (const [a, b] of [[L - 2, -248], [-76, 196], [284, R + 2]]) {
        paint(fg, box(a, 116, b - a, 10), ramp('#9a6240'), { sh: 2, hi: 2 });
        for (let x = Math.ceil(a / 9) * 9; x < b - 4; x += 9)
            fg.rect(x, 98, 2, 18, hex('#c9a04a'));
        paint(fg, box(a, 95, b - a, 3), ramp('#c9a04a'), { sh: 1, hi: 1 });
    }
    moved(c, -46, () => {
        c.touch.push({ id: 'ladder', kind: 'flip', x: 70, y: 116, w: 60, h: 100 });
        c.live.push((p, m) => {
            const s = Math.min(1, m.since('ladder') / 0.8);
            const k1 = c.is('ladder') ? 1 - s : s;
            const x = 80 + 56 * (Number.isFinite(k1) ? k1 : c.is('ladder') ? 0 : 1);
            const r = ramp(hex('#c08a54').map((v, i) => (v * c.figure.ambient[i]) / 255));
            for (const u of [0, 16])
                paint(p, limb([[x + u, 120], [x + u - 10, 216]], [1.4, 1.4]), r, { sh: 1 });
            for (let y = 130; y < 214; y += 11)
                p.rect(x - (y - 120) * 0.104 + 1, y, 16, 2, r[1]);
        });
    });
    boards(c, 216, 140, hex('#7f4e33'), 15);
    for (let y = 224; y < c.B; y++) {
        const s = (y - 140) / 160;
        const a = Math.round(240 - 100 * s);
        const b = Math.round(240 + 100 * s);
        fg.rect(a, y, b - a, 1, mix(pal.primary, hex('#5a2f38'), 0.45));
        for (const x of [a + 3, b - 5])
            fg.rect(x, y, 2, 1, hex('#e3b85a'));
    }
    // A bust.
    moved(c, -106, () => {
        paint(fg, box(26, 204, 20, 24), ramp('#c9c0b8'), { sh: 3 });
        paint(fg, blob([[27, 204], [30, 192], [42, 192], [45, 204]]), ramp('#e8e2da'), { sh: 3 });
        paint(fg, ell(36, 184, 7, 8), ramp('#e8e2da'), { sh: 3, hi: 1 });
    });
    // A globe, by the ladder.
    moved(c, -438, () => {
        c.touch.push({ id: 'globe', kind: 'poke', x: 428, y: 186, w: 36, h: 52 });
        paint(fg, limb([[446, 236], [446, 220]], [2, 2]), w, { sh: 1 });
        for (const s of [-1, 1])
            paint(fg, limb([[446, 226], [446 + s * 12, 238]], [1.6, 1.4]), w, { sh: 1 });
        c.live.push((p, m) => {
            const f = c.figure.ambient;
            const sea = ramp(hex('#4f86b0').map((v, i) => (v * f[i]) / 255));
            const g = ell(446, 206, 14);
            paint(p, g, sea, { sh: 4, hi: 2 });
            // (Twice round, so it ends where it would have been.)
            const sp = m.clock * 5 + (m.since('globe') < 3 ? 80 * (1 - (1 - m.since('globe') / 3) ** 2) : 0);
            for (let q = 0; q < 6; q++) {
                const lx = 446 - 20 + mod(q * 17 + sp, 40);
                for (let j = -5; j < 6; j++)
                    for (let i = -4; i < 5; i++)
                        if (i * i + j * j < 14 + q && g.has(Math.round(lx + i) - 2, 200 + ((q * 7) % 14) + j) && g.has(Math.round(lx + i) + 2, 200 + ((q * 7) % 14) + j))
                            p.set(lx + i, 200 + ((q * 7) % 14) + j, hex('#a9b86a').map((v, z) => (v * f[z]) / 255));
            }
            p.line(446, 190, 446, 222, hex('#c9a04a'));
        });
    });
    // A long table with green lamps and readers.
    moved(c, 52, () => {
        c.live.push((p, m) => {
            const sh = { ambient: c.figure.ambient, rim: [255, 214, 140], a: 0.4, side: 1 };
            extra(p, 372, 236, { top: '#5a6fa0', skin: '#b97a52', hair: '#2b2333', hairStyle: 'short', arms: 'glass', shade: sh }, m.t, 0.25 * m.energy, m.pace);
            if (time !== 'night')
                extra(p, 432, 238, { top: '#a05a6a', skin: '#f0c8a8', hair: '#e0bd6a', hairStyle: 'bun', arms: 'fold', shade: sh }, m.t + 0.5, 0.25 * m.energy, m.pace);
            else {
                // Asleep on their book at this hour.
                snooze(p, 398, 206, m.clock);
            }
        });
        const f = c.figure.ambient;
        const tw = ramp(hex('#8a5438').map((v, i) => (v * f[i]) / 255));
        c.live.push((p, m) => {
            paint(p, box(322, 226, 112, 8), tw, { sh: 2, hi: 2 });
            for (const x of [326, 424])
                paint(p, box(x, 234, 6, 22), tw, { sh: 2 });
            paint(p, box(334, 234, 88, 5), tw, { sh: 1 });
            for (const [x, id] of [[344, 'reading-1'], [410, 'reading-2']]) {
                const on = c.is(id, true);
                p.rect(x - 4, 224, 9, 2, hex('#c9a04a'));
                p.rect(x, 214, 1, 10, hex('#c9a04a'));
                paint(p, blob([[x - 10, 215], [x - 8, 208], [x + 8, 208], [x + 10, 215]]), ramp(on ? '#3fa06a' : '#2f6a4c'), { sh: 1, hi: 1 });
                if (on) {
                    p.rect(x - 8, 215, 17, 1, [255, 246, 200]);
                    glowAt(p, x, 220, 40, 24, [255, 226, 140], (isDark(time) ? 0.4 : 0.26) + 0.36 * m.mids);
                }
            }
            for (const [x, q] of [[372, pal.primary], [386, pal.accent]]) {
                p.rect(x - 8, 222, 16, 3, q);
                p.rect(x - 7, 219, 14, 3, [244, 238, 224]);
            }
        });
        c.touch.push({ id: 'reading-1', kind: 'flip', x: 333, y: 206, w: 22, h: 20 }, { id: 'reading-2', kind: 'flip', x: 399, y: 206, w: 22, h: 20 });
        for (const [x, id] of [[344, 'reading-1'], [410, 'reading-2']])
            if (c.is(id))
                c.lights.push({ x, y: 226, rx: 90, ry: 60, col: [255, 220, 140], a: isDark(time) ? 0.9 : 0.4 });
    });
    // --- further left: the window seat, with somebody deep in a book ---
    const tint = (v) => v.map((q, i) => (q * Math.min(255, c.figure.ambient[i])) / 255);
    paint(fg, box(-238, 184, 152, 34), panel, { sh: 3, hi: 1 });
    for (const x of [-232, -184, -136])
        paint(fg, box(x, 192, 44, 21), panel, { sh: 1, hi: 1 });
    const cush = ramp(mix(pal.primary, hex('#5a2f38'), 0.35));
    paint(fg, box(-240, 176, 156, 10), cush, { sh: 3, hi: 2 });
    for (const [x, col] of [[-232, pal.accent], [-104, pal.secondary]])
        paint(fg, blob([[x - 2, 178], [x - 1, 160], [x + 15, 159], [x + 16, 178]]), ramp(col), { sh: 3, hi: 1 });
    for (let q = 0; q < 4; q++) {
        paint(fg, box(-128 + (q % 2) * 2, 171 - q * 5, 18, 5), ramp(cols[q + 1]), { sh: 1, hi: 1 });
        fg.rect(-113 + (q % 2) * 2, 172 - q * 5, 2, 3, [240, 234, 220]);
    }
    c.live.push((p, m) => {
        // The bass shakes a little dust down from the top shelves.
        if (m.on && m.bass > 0.12)
            for (let q = 0; q < 26; q++) {
                const a = mod(m.clock * (0.1 + (q % 4) * 0.02) + q * 0.29, 1);
                const x = [14, 98, 382, 466, -72][q % 5] + speck(q, 1, 193) * 60 - 20;
                p.rect(x + Math.sin(a * 9 + q) * 3, 30 + a * 178, q % 3 ? 1 : 2, 1, [255, 232, 190], Math.min(1, 1.2 * m.bass) * 0.75 * (1 - a) * Math.min(1, a * 8));
            }
        extra(p, -178, 192, { top: '#e0b04a', bottom: '#4a5a7a', skin: '#8d5636', hair: '#3a2630', hairStyle: 'bun', arms: 'glass', shade: { ambient: c.figure.ambient, rim: c.figure.rim.col, a: 0.45, side: 1 } }, m.t, 0.2 * m.energy, m.pace);
        const b = 173 + (m.dip > 0.4 ? 1 : 0);
        paint(p, poly([[-188, b], [-177, b + 2], [-166, b], [-166, b + 9], [-177, b + 11], [-188, b + 9]]), ramp(tint(hex('#a8483f'))), { sh: 1, hi: 1 });
        // Now and then, a page turns.
        const a = mod(m.clock, 6);
        if (a < 0.5)
            p.line(-177, b + 3, -177 + Math.cos(a * 2 * Math.PI) * 9, b - Math.sin(a * 2 * Math.PI) * 6, [250, 246, 236]);
    });
    // --- further right: a tall clock, and the card catalogue ---
    const clk = ramp('#6a3a28');
    shadow(fg, 578, 224, 18, 0.24);
    paint(fg, box(564, 214, 29, 10), clk, { sh: 2, hi: 1 });
    paint(fg, box(567, 156, 23, 60), clk, { sh: 2, hi: 1 });
    paint(fg, box(563, 130, 31, 28), clk, { sh: 2, hi: 1 });
    paint(fg, blob([[562, 131], [564, 126], [578, 119], [592, 126], [595, 131]]), clk, { sh: 1, hi: 1 });
    flat(fg, ell(578, 144, 10), hex('#c9a04a'));
    flat(fg, ell(578, 144, 9), [246, 238, 218]);
    for (let q = 0; q < 12; q++)
        fg.set(578 + Math.round(Math.cos((q * Math.PI) / 6) * 7), 144 + Math.round(Math.sin((q * Math.PI) / 6) * 7), INK);
    c.touch.push({ id: 'clock', kind: 'poke', x: 562, y: 120, w: 34, h: 104 });
    c.live.push((p, m) => {
        // The pendulum keeps the song's time; touched, the hands run on and it strikes.
        const s = m.since('clock');
        const run = s < 2 ? s * 2.5 * (1 - s / 2) * Math.PI : 0;
        const h = { dawn: 6.5, day: 13.2, dusk: 19.4, night: 23.1 }[time];
        for (const [a, len] of [[(h / 6) * Math.PI + run, 4], [h * 2 * Math.PI + run * 12, 7]])
            p.line(578, 144, 578 + Math.sin(a) * len, 144 - Math.cos(a) * len, INK);
        p.rect(571, 161, 15, 48, tint(hex('#2c1a1c')));
        const x = 578 + swing(m.t) * 4;
        p.line(578, 161, x, 197, tint(hex('#c9a04a')));
        paint(p, ell(Math.round(x), 198, 4), ramp(tint(hex('#e3b85a'))), { sh: 1, hi: 1 });
        if (s < 2)
            glowAt(p, 578, 144, 34, 34, [255, 226, 140], 0.6 * Math.abs(Math.sin(s * Math.PI * 1.5)) * (1 - s / 2));
    });
    const oak = ramp('#a9713f');
    shadow(fg, 656, 224, 48, 0.24);
    paint(fg, box(612, 150, 90, 74), oak, { sh: 3, hi: 1 });
    paint(fg, box(608, 146, 98, 6), oak, { sh: 1, hi: 2 });
    for (let row = 0; row < 5; row++)
        for (let col = 0; col < 5; col++) {
            const [x, y] = [616 + col * 17, 155 + row * 13];
            paint(fg, box(x, y, 15, 11), oak, { sh: 1, hi: 1 });
            fg.rect(x + 4, y + 2, 7, 4, [240, 232, 208]);
            fg.rect(x + 6, y + 7, 3, 2, hex('#e3b85a'));
        }
    // On it: a lamp, and some that need putting back.
    for (let q = 0; q < 5; q++)
        paint(fg, box(618 + ((q * 3) % 4), 141 - q * 5, 20, 5), ramp(cols[(q * 3 + 1) % cols.length]), { sh: 1, hi: 1 });
    lamp(c, 'catalogue-lamp', 684, 146, 'table', hex('#3fa06a'), { rx: 80, ry: 70 });
    c.touch.push({ id: 'cards', kind: 'poke', x: 612, y: 152, w: 90, h: 72 });
    c.live.push((p, m) => {
        // A drawer slides out, and its cards go up in the air.
        const s = m.since('cards');
        if (s > 3.4)
            return;
        const out = Math.round(7 * Math.min(1, s / 0.25, (3.4 - s) / 0.4));
        paint(p, box(650 - (out >> 2), 181, 15 + (out >> 1), 11 + out), ramp(tint(hex('#b98049'))), { sh: 2, hi: 1 });
        p.rect(652, 181, 12, Math.min(out, 5), tint(hex('#3a2420')));
        p.rect(654, 184 + out, 7, 4, tint([240, 232, 208]));
        for (let q = 0; q < 12; q++) {
            const a = (s - q * 0.05) / 1.9;
            if (a < 0 || a > 1)
                continue;
            const [x, y] = [657 + (q - 5.5) * 13 * a + Math.sin(a * 9 + q) * 5, 183 - 150 * (a - a * a) * (0.6 + 0.08 * (q % 5)) + 34 * a * a];
            p.rect(x, y, mod(q + Math.floor(s * 8), 3) ? 6 : 3, 4, [250, 244, 226]);
            p.rect(x + 1, y + 1, 2, 1, [200, 90, 80]);
        }
    });
    for (const [k, x] of [166, 314].entries())
        pendant(c, `sconce-${k}`, x, 66, hex('#c9a04a'), { on: time !== 'day', rx: 110, ry: 120, a: 0.8, sway: 4, turn: k * 2 });
    // What's gilt catches the light with the highs: a spine here and there, the brass of the rail.
    const gilt = [14, -72, 382, 468].flatMap((x, n) => [28, 54, 80, 150, 177].map((y, r) => [x + 9 + Math.floor(speck(n, r, 191) * 66), y + Math.floor(speck(r, n, 192) * 5)]));
    for (let x = -70; x < 600; x += 45)
        if (x < 190 || x > 290)
            gilt.push([x, 96]);
    c.live.push((p, m) => glints(p, m, gilt, [255, 224, 150], 0.8));
    // Close to us: books piled at one edge, a chair's back at the other.
    // (Only where there's room to look around: in a small picture they'd be in the way.)
    if (!c.reach)
        return;
    for (let q = 0; q < 6; q++)
        paint(c.close, box(c.edge.l - 8 + ((q * 5) % 9), B - 11 - q * 11, 58 - ((q * 7) % 13), 11), ramp(cols[(q * 2 + 1) % cols.length]), { sh: 3, hi: 2 });
    const back = c.edge.r - 40;
    paint(c.close, blob([[back - 30, B + 6], [back - 28, B - 44], [back - 16, B - 58], [back + 16, B - 58], [back + 28, B - 44], [back + 30, B + 6]]), ramp('#7a3a34'), { sh: 6, hi: 2 });
    for (let q = 0; q < 6; q++)
        c.close.rect(back - 22 + q * 8, B - 50, 2, 2, hex('#e3b85a'));
    // Books nudge themselves out on the beat, a few along each shelf, as far as their part of the song is strong.
    c.live.push((p, m) => {
        if (!m.on)
            return;
        for (const [n, x0] of [14, -72, 382, 468].entries()) {
            if (x0 > c.to || x0 + 84 < c.from)
                continue;
            for (let r = 0; r < 7; r++)
                for (let q = 0; q < 2; q++) {
                    // (Not the shelves behind the desk.)
                    if (mod(r + q + n + m.near, 2) || (n > 1 && r > 4))
                        continue;
                    const foot = r < 4 ? 8 + 26 + r * 26 : 128 + 27 + (r - 4) * 27;
                    const x = x0 + 8 + Math.floor(speck(n * 9 + r, q, 181) * 64);
                    const out = Math.round(m.dip * (1 + 3 * bar(m, r, 7)));
                    if (out < 1)
                        continue;
                    const col = ramp(cols[Math.floor(speck(r, n + q * 5, 182) * cols.length)].map((v, d) => (v * Math.min(255, c.figure.ambient[d]) * 0.72) / 255));
                    const tall = 14 + Math.floor(speck(q, r + n, 183) * 5);
                    p.rect(x + 4, foot - tall + out, 1, tall, INK, 0.4);
                    p.rect(x, foot - tall + out, 4, tall, col[2]);
                    p.rect(x, foot - tall + out, 1, tall, col[4]);
                    p.rect(x, foot - tall + out - 1, 4, 1, mix(col[4], [240, 230, 208], 0.5));
                    p.rect(x + 1, foot - tall + out + 3, 2, 1, col[4]);
                }
        }
    });
}
export function studio(c) {
    const { fg, L, R, T, B, pal, time } = c;
    // No daylight here: the hour shows in who's still about, and which lights are on.
    const amb = { dawn: [132, 112, 124], day: [206, 194, 190], dusk: [140, 114, 134], night: [92, 78, 116] };
    indoorLight(c, amb, { side: 1, rim: { night: vivid(pal.accent), dusk: vivid(pal.accent), dawn: [255, 190, 150] } });
    c.dark = true;
    c.floor = [[138, 286], [350, 292], [-100, 292], [548, 290]];
    c.wall = [[146, 70], [312, 70], [240, 92], [636, 40]];
    const foam = ramp(mix(pal.primary, hex('#4a4a60'), 0.72));
    for (let y = Math.floor(T / 24) * 24; y < 214; y += 24)
        for (let x = Math.floor(L / 24) * 24; x < R; x += 24) {
            const across = mod(x / 24 + y / 24, 2) === 0;
            for (let q = 0; q < 24; q += 6) {
                const [a, b, w, h] = across ? [x, y + q, 24, 6] : [x + q, y, 6, 24];
                fg.rect(a, b, w, h, foam[2]);
                if (across) {
                    fg.rect(a, b, w, 1, foam[3]);
                    fg.rect(a, b + 4, w, 2, foam[1]);
                }
                else {
                    fg.rect(a, b, 1, h, foam[3]);
                    fg.rect(a + 4, b, 2, h, foam[1]);
                }
            }
            fg.rect(x, y, 24, 1, foam[0], 0.5);
            fg.rect(x, y, 1, 24, foam[0], 0.5);
        }
    // Timber slats at the ends of the room, where the bands play.
    const slat = ramp('#7a5238');
    for (const [a, b] of [[L, -108], [554, R]]) {
        if (b <= a)
            continue;
        fg.rect(a, T, b - a, 214 - T, mix(slat[0], INK, 0.4));
        for (let x = Math.ceil(a / 7) * 7; x < b; x += 7) {
            fg.rect(x, T, 5, 214 - T, mix(slat[2], slat[1], speck(x, 3, 7)));
            fg.rect(x, T, 1, 214 - T, slat[3]);
        }
    }
    for (const x of [-112, 340, 548])
        paint(fg, box(x, T, 10, 214 - T), ramp('#9a6a44'), { sh: 3, hi: 1 });
    moved(c, -86, () => {
        // The booth: glass, a mic, and a singer when there's a take on.
        paint(fg, box(24, 46, 160, 106), ramp('#8a5c3c'), { sh: 3, hi: 2 });
        c.touch.push({ id: 'booth', kind: 'flip', x: 30, y: 52, w: 148, h: 94 });
        const lit = c.is('booth');
        c.live.push((p, m) => {
            const back = lit ? mix(pal.secondary, hex('#5a4a5c'), 0.55) : hex('#221c30');
            p.rect(31, 53, 146, 92, back);
            const bw = ramp(back);
            for (let x = 31; x < 177; x += 12)
                p.rect(x, 53, 6, 70, bw[lit ? 3 : 1], 0.35);
            p.rect(31, 123, 146, 22, bw[1]);
            if (lit)
                glowAt(p, 104, 66, 86, 60, [255, 206, 140], 0.4 + 0.4 * m.mids);
            // The mic, its pop shield, and headphones on a hook.
            p.line(122, 145, 122, 86, INK);
            p.line(122, 86, 108, 80, INK);
            paint(p, limb([[106, 74], [106, 84]], [4, 4]), ramp('#c9ced8'), { sh: 2, hi: 1 });
            const pop = ell(94, 80, 7);
            for (let j = pop.y; j < pop.y + pop.h; j++)
                for (let i = pop.x; i < pop.x + pop.w; i++)
                    if (pop.has(i, j) && (i + j) % 2)
                        p.set(i, j, INK, 0.7);
            if (lit && time !== 'dawn')
                extra(p, 78, 146, { top: '#d9566b', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: m.energy > 0.6 ? 'one' : 'glass', shade: { ambient: [235, 214, 204], rim: [255, 214, 150], a: 0.5, side: 1 } }, m.t, 0.2 + 0.7 * m.energy, m.pace);
            for (const [x, w] of [[44, 12], [62, 4], [150, 16]])
                for (let y = 53; y < 145; y++)
                    p.rect(x + (y - 53) * 0.35, y, w, 1, [255, 255, 255], 0.07);
        });
    });
    // ON AIR.
    paint(fg, box(202, 58, 76, 22), ramp('#2c2438'), { sh: 1, hi: 1 });
    c.touch.push({ id: 'on-air', kind: 'flip', x: 202, y: 58, w: 76, h: 22 });
    c.live.push((p, m) => {
        const on = c.is('on-air', m.on || time !== 'dawn');
        const a = on ? 0.6 + 0.2 * m.pulse + 0.2 * m.mids : 0;
        p.rect(205, 61, 70, 16, mix(hex('#3a1420'), hex('#e8303a'), a));
        bigText(p, 217, 64, 'ON AIR', mix(hex('#6a3a40'), [255, 240, 230], a), 2);
        if (on)
            glowAt(p, 240, 69, 74, 40, [255, 60, 60], 0.3 * a);
    });
    // Gold records, one to either side.
    for (const [x, col] of [[146, '#e3ab3a'], [312, '#c9ced8']]) {
        paint(fg, box(x - 14, 142, 30, 34), ramp('#3a3040'), { sh: 1, hi: 1 });
        paint(fg, ell(x + 1, 156, 11), ramp(col), { sh: 3, hi: 2 });
        flat(fg, ell(x + 1, 156, 3), pal.primary);
        fg.rect(x - 5, 170, 12, 2, hex('#e9d9a8'));
        c.live.push((p, m) => glints(p, m, [[x - 5, 150], [x + 7, 153], [x + 3, 164], [x - 3, 160], [x + 8, 161], [x + 1, 147]], hex(col)));
    }
    moved(c, 68, () => {
        // A wall of cables, racks of gear with meters.
        hang(fg, 338, 60, 'jelly', hex('#2c2834'));
        hang(fg, 376, 60, 'stars', hex('#2c2834'));
        for (let k = 0; k < 7; k++)
            stroke(fg, [[290 + (k % 2), 106], [286 + k * 2, 134], [292, 160 + k * 3]], hex(['#d8344e', '#3f86d8', '#f0c653', '#3fae7a'][k % 4]));
        paint(fg, box(424, 90, 44, 126), ramp('#3a3448'), { sh: 3, hi: 1 });
        c.live.push((p, m) => {
            for (let u = 0; u < 8; u++) {
                const y = 94 + u * 15;
                p.rect(428, y, 36, 12, mix(hex('#4a4460'), c.ambient, 0.18));
                if (u % 3 === 0)
                    for (let q = 0; q < 14; q++)
                        p.rect(430 + q * 2, y + 4, 1, 4, q / 14 < [m.bass, m.mids, m.highs][(u / 3) % 3] ? (q > 10 ? [255, 90, 70] : [110, 255, 150]) : [44, 40, 58]);
                else if (u % 3 === 1)
                    for (let q = 0; q < 6; q++)
                        p.circle(432 + q * 5, y + 6, 1, [200, 196, 214]);
                else {
                    p.rect(430, y + 3, 16, 6, [20, 34, 44]);
                    p.rect(431 + mod(m.t * 5, 13), y + 4, 2, 4, [110, 240, 220]);
                    p.rect(452, y + 5, 2, 2, m.pulse > 0.3 ? [255, 90, 80] : [90, 40, 44]);
                    p.rect(457, y + 5, 2, 2, [120, 255, 150]);
                }
            }
        });
        // Monitors on stands, and the desk: faders, meters, two screens.
        for (const x of [322, 398]) {
            paint(fg, box(x - 11, 100, 24, 44), ramp('#443c58'), { sh: 3, hi: 1 });
            fg.rect(x, 144, 3, 40, INK);
            c.live.push((p, m) => {
                paint(p, ell(x + 1, 111, 5), ramp('#2a2438'), { sh: 1, hi: 0 });
                paint(p, ell(x + 1, 130, 9), ramp('#2a2438'), { sh: 2, hi: 1 });
                flat(p, ell(x + 1, 130, 3 + Math.round(4 * m.bass * (0.6 + 0.4 * m.pulse))), mix(hex('#e8c25a'), [90, 70, 60], 0.35 - 0.3 * m.bass));
                // The big cone is the bass's, the small one the highs'.
                glowAt(p, x + 1, 130, 30, 28, [255, 214, 120], 0.5 * m.bass);
                flat(p, ell(x + 1, 111, 1 + Math.round(1.6 * m.highs)), mix(hex('#8a86a0'), [236, 244, 255], m.highs));
                glowAt(p, x + 1, 111, 12, 11, [190, 220, 255], 0.45 * m.highs);
            });
        }
    });
    const f = c.figure.ambient;
    const tint = (v) => v.map((q, i) => (q * f[i]) / 255);
    boards(c, 214, 140, hex('#8f6248'), 15);
    moved(c, 68, () => {
        c.live.push((p, m) => {
            // The engineer, nodding along.
            extra(p, 316, 214, { top: '#5a7f6a', skin: time === 'dawn' ? '#d9a07a' : '#eec1a0', hair: '#7a4b2c', hairStyle: 'cap', arms: 'glass', shade: { ambient: f, rim: [130, 200, 255], a: 0.5, side: 1 } }, m.t, 0.25 + 0.5 * m.energy, m.pace);
            const d = ramp(tint(hex('#4a4260')));
            const w = ramp(tint(hex('#a9713f')));
            for (const [x, k] of [[332, 0], [372, 1]]) {
                paint(p, box(x, 172, 36, 22), ramp(tint(hex('#3a3448'))), { sh: 1, hi: 1 });
                p.rect(x + 2, 174, 32, 18, hex('#141c30'));
                if (k)
                    for (let q = 0; q < 32; q++) {
                        const h = Math.abs(Math.sin(q * 0.7 + Math.floor(m.t * 4)) * Math.sin(q * 0.23 + 1)) * 7 * (0.25 + m.energy);
                        p.rect(x + 2 + q, 183 - h, 1, h * 2 + 1, pal.accent);
                    }
                else
                    for (let r = 0; r < 4; r++)
                        for (let q = 0; q < 5; q++)
                            if ((q * 3 + r) % 4)
                                p.rect(x + 3 + q * 6, 175 + r * 4, 5, 3, [pal.primary, pal.secondary, hex('#6ff2d4')][r % 3]);
                glowAt(p, x + 18, 183, 34, 24, [130, 190, 255], 0.25);
            }
            paint(p, poly([[310, 200], [420, 200], [434, 228], [298, 228]]), d, { sh: 2, hi: 2 });
            paint(p, box(294, 226, 144, 9), w, { sh: 2, hi: 1 });
            for (const x of [300, 424])
                paint(p, box(x, 235, 8, 26), w, { sh: 2 });
            for (let ch = 0; ch < 15; ch++) {
                const x = 314 + ch * 7;
                const v = [m.bass, m.mids, m.highs][ch % 3] * (0.55 + 0.45 * Math.sin(ch * 2.3 + m.t * 2));
                for (let q = 0; q < 6; q++)
                    p.rect(x, 208 - q * 1, 3, 1, q / 6 < v ? (q > 4 ? [255, 90, 70] : q > 3 ? [255, 214, 90] : [110, 255, 150]) : [50, 46, 66]);
                p.rect(x + 1, 211, 1, 14, INK);
                p.rect(x - 1, 214 + ((ch * 5) % 8), 5, 3, [232, 228, 240]);
            }
        });
    });
    moved(c, -86, () => {
        // A sofa for listening back, a rug, a guitar on a stand, takeaway boxes late on.
        const so = ramp(mix(pal.accent, hex('#6a4a4a'), 0.4));
        paint(fg, blob([[8, 232], [10, 198], [22, 190], [146, 190], [156, 198], [158, 232]]), so, { sh: 5, hi: 2 });
        for (const x of [16, 82])
            paint(fg, blob([[x, 238], [x, 222], [x + 64, 222], [x + 64, 238]]), so, { sh: 3, hi: 2 });
        for (const x of [2, 150])
            paint(fg, blob([[x, 250], [x, 214], [x + 14, 214], [x + 14, 250]]), so, { sh: 3, hi: 2 });
        paint(fg, box(6, 238, 152, 12), so, { sh: 3 });
        paint(fg, blob([[30, 220], [32, 202], [50, 204], [48, 222]]), ramp(pal.secondary), { sh: 2, hi: 1 });
        if (time === 'night' || time === 'dawn')
            c.live.push((p, m) => {
                if (time === 'dawn') {
                    const s = Math.sin(m.clock * 1.4);
                    paint(p, blob([[70, 222], [74, 212 - s * 0.5], [110, 210 - s * 0.5], [136, 216], [138, 224]]), ramp(tint(hex('#6f8fb0'))), { sh: 3, hi: 1 });
                    paint(p, ell(62, 214, 9, 8), ramp(tint(hex('#d9a07a'))), { sh: 2 });
                    paint(p, blob([[52, 214], [54, 205], [64, 203], [72, 208], [60, 210]]), ramp(tint(hex('#4a2f22'))), { sh: 1 });
                    p.rect(58, 215, 3, 1, INK);
                    p.rect(64, 215, 3, 1, INK);
                    snooze(p, 74, 200, m.clock);
                }
                else
                    extra(p, 104, 234, { top: '#e0b04a', skin: '#5e3a26', hair: '#8a5ad6', hairStyle: 'long', arms: 'glass', shade: { ambient: f, rim: vivid(pal.accent), a: 0.5, side: 1 } }, m.t, 0.4 * m.energy, m.pace);
            });
    });
    const rug = ell(240, 279, 104, 15);
    paint(fg, rug, ramp(mix(pal.primary, hex('#7a3a4a'), 0.4)), { sh: 3, hi: 1 });
    for (let a = 0; a < 240; a++)
        for (const q of [0.88, 0.62])
            fg.set(240 + Math.cos(a * 0.0262) * 104 * q, 279 + Math.sin(a * 0.0262) * 15 * q, a % 12 < 7 ? hex('#e9c98a') : pal.secondary);
    for (let k = 0; k < 3; k++)
        stroke(fg, [[300 + k * 3, 262], [270 - k * 8, 296], [180 + k * 14, 272 + k * 5]], INK);
    if (time !== 'day')
        moved(c, -44, () => {
            paint(fg, box(96, 262, 18, 8), ramp('#f4efe6'), { sh: 1 });
            paint(fg, poly([[118, 270], [116, 258], [130, 258], [128, 270]]), ramp('#d8344e'), { sh: 1 });
        });
    lamp(c, 'studio-lamp', 98, 236, 'floor', mix(pal.secondary, [250, 226, 180], 0.4), { on: true, a: 0.9 });
    // --- further left: the old tape machine, and guitars on the wall ---
    for (const [x, col, body] of [[-142, pal.accent, 0], [-122, hex('#e8dcc4'), 1]]) {
        paint(fg, box(x - 2, 66, 5, 40), ramp('#d0a068'), { sh: 1 });
        paint(fg, box(x - 4, 57, 9, 10), ramp('#b07a48'), { sh: 1 });
        paint(fg, body ? blob([[x - 3, 102], [x + 4, 102], [x + 6, 110], [x + 5, 117], [x + 9, 126], [x + 6, 136], [x - 5, 136], [x - 8, 126], [x - 4, 117], [x - 5, 110]]) : blob([[x - 7, 100], [x - 3, 105], [x + 4, 105], [x + 7, 98], [x + 7, 114], [x + 10, 124], [x + 6, 133], [x - 5, 133], [x - 9, 124], [x - 6, 114]]), ramp(col), { sh: 3, hi: 1 });
        fg.rect(x - 3, 118, 7, 1, INK);
        fg.line(x, 60, x, 124, [240, 236, 246]);
    }
    const tm = ramp('#c9c4bc');
    shadow(fg, -194, 232, 34, 0.28);
    for (const x of [-222, -170]) {
        paint(fg, box(x, 214, 5, 14), ramp('#4c4458'), { sh: 1 });
        paint(fg, ell(x + 2, 230, 3), ramp('#2c2834'), { sh: 1 });
    }
    paint(fg, box(-226, 158, 66, 58), ramp('#8a5c3c'), { sh: 4, hi: 1 });
    paint(fg, box(-222, 162, 58, 32), tm, { sh: 2, hi: 1 });
    paint(fg, box(-226, 98, 66, 60), tm, { sh: 3, hi: 2 });
    c.touch.push({ id: 'tape', kind: 'flip', x: -226, y: 98, w: 66, h: 118 });
    c.live.push((p, m) => {
        // Two reels, going round with the song; stopped, they stay as they are.
        const on = c.is('tape');
        const a = on ? -m.roll * 1.4 : 0.4;
        const steel = ramp(tint(hex('#b8bcc8')));
        for (const [x, full] of [[-209, 9], [-177, 12]]) {
            paint(p, ell(x, 119, 14), steel, { sh: 1, hi: 1 });
            flat(p, ell(x, 119, full), tint(hex('#4a2c24')));
            for (let k = 0; k < 3; k++) {
                const g = a * (full < 10 ? 1.3 : 1) + (k * Math.PI * 2) / 3;
                flat(p, ell(Math.round(x + Math.cos(g) * 8), Math.round(119 + Math.sin(g) * 8), 3), tint(hex('#6a6474')));
            }
            p.circle(x, 119, 2, tint([246, 240, 232]));
        }
        p.line(-217, 130, -200, 145, tint(hex('#4a2c24')));
        p.line(-200, 145, -186, 145, tint(hex('#4a2c24')));
        p.line(-186, 145, -168, 131, tint(hex('#4a2c24')));
        paint(p, box(-203, 141, 20, 9), ramp(tint(hex('#4c4458'))), { sh: 1, hi: 1 });
        // Its meters and buttons.
        for (const [q, v] of [m.bass, m.mids].entries()) {
            const x = -218 + q * 27;
            p.rect(x, 166, 23, 14, on ? [255, 228, 160] : tint(hex('#8a7c64')));
            const g = -2.5 + (on ? 1.9 * Math.min(1, v * (0.55 + 0.45 * m.pulse)) : 0);
            p.line(x + 11, 179, x + 11 + Math.cos(g) * 11, 180 + Math.sin(g) * 12, INK);
            p.rect(x + 16, 168, 5, 1, [226, 70, 60]);
        }
        for (let k = 0; k < 5; k++)
            p.rect(-216 + k * 10, 185, 7, 4, k === 4 ? (on ? [255, 80, 70] : tint(hex('#7a3038'))) : tint(hex('#5a5468')));
        if (on)
            glowAt(p, -194, 173, 44, 22, [255, 220, 140], 0.3);
    });
    // --- further right: the drums, set up and playing along ---
    const mat = ell(640, 243, 74, 12);
    paint(fg, mat, ramp(mix(pal.secondary, hex('#4a3a5a'), 0.5)), { sh: 2, hi: 1 });
    for (let a = 0; a < 150; a++)
        fg.set(640 + Math.cos(a * 0.042) * 66, 243 + Math.sin(a * 0.042) * 9.4, a % 6 < 3 ? hex('#e9c98a') : pal.primary);
    const chrome = ramp('#aab0c0');
    for (const [x, y, foot] of [[592, 150, 238], [688, 146, 238], [576, 186, 242]]) {
        paint(fg, limb([[x, y], [x, foot - 10]], [1, 1]), chrome, { sh: 0, hi: 0 });
        for (const s of [-1, 1])
            paint(fg, limb([[x, foot - 14], [x + s * 9, foot]], [1, 1]), chrome, { sh: 0, hi: 0 });
    }
    const shell = ramp(tint(pal.primary));
    const skin = ramp(tint(hex('#f4eee4')));
    const drum = (p, x, y, w, h, dip) => {
        paint(p, box(x - w, y + dip, w * 2 + 1, h), shell, { sh: 3, hi: 2 });
        paint(p, ell(x, y + dip, w, Math.max(2, Math.round(w * 0.26))), skin, { sh: 1, hi: 0 });
        for (let k = -w + 3; k < w; k += 6)
            p.rect(x + k, y + dip + 4, 1, h - 5, tint(hex('#d8dce8')));
    };
    c.touch.push({ id: 'drums', kind: 'poke', x: 564, y: 138, w: 148, h: 104 });
    c.live.push((p, m) => {
        // Touched, a fill goes round them and ends on a crash.
        const s = m.since('drums');
        const beat = mod(Math.floor(m.t), 4);
        const hit = (k) => (s < 1.1 ? Math.max(0, 1 - Math.abs(s - k * 0.2) / 0.12) : m.on ? m.pulse * (beat === k ? 1 : 0) : 0);
        const kick = m.on ? 0.5 * m.bass + 0.5 * m.pulse * (0.4 + 0.6 * m.bass) : 0;
        for (const [x, w, k] of [[618, 15, 1], [656, 17, 2]]) {
            p.rect(x + (x < 640 ? 8 : -8), 186, 2, 10, tint(hex('#aab0c0')));
            drum(p, x, 170, w, 19, Math.round(hit(k) * 2));
        }
        paint(p, ell(638, 217, 24), shell, { sh: 3, hi: 2 });
        paint(p, ell(638, 217, 20), skin, { sh: 2, hi: 0 });
        for (let a = 0; a < 40; a++)
            p.set(638 + Math.cos(a * 0.157) * (12 + kick * 5), 217 + Math.sin(a * 0.157) * (12 + kick * 5), tint(pal.accent));
        bigText(p, 631, 214, 'BC', tint(INK), 2);
        for (const x of [616, 660])
            p.line(x, 230, x + (x < 638 ? -5 : 5), 241, tint(hex('#aab0c0')));
        drum(p, 686, 198, 17, 28, Math.round(hit(3) * 2));
        for (const x of [672, 700])
            p.rect(x, 224, 2, 17, tint(hex('#aab0c0')));
        drum(p, 592, 200, 14, 11, Math.round(hit(0) * 2));
        for (const u of [-9, 9])
            p.line(592, 211, 592 + u, 240, tint(hex('#aab0c0')));
        // Cymbals rock when they're struck.
        const gold = ramp(tint(hex('#e3b84a')));
        const crash = s < 3 && s > 0.8 ? 1 - (s - 0.8) / 2.2 : hit(0);
        for (const [x, y, w, a] of [[592, 150, 19, crash], [688, 146, 22, s > 0.8 && s < 3 ? crash : hit(2)], [576, 184, 12, m.on ? 0.4 * m.highs : 0]]) {
            const tip = Math.sin(m.clock * 21 + x) * 5 * a;
            paint(p, poly([[x - w, y + tip], [x - 3, y - 3], [x + 3, y - 3], [x + w, y - tip], [x + 3, y + 2], [x - 3, y + 2]]), gold, { sh: 1, hi: 1 });
            p.rect(x - 1, y - 5, 2, 3, tint(INK));
            if (a > 0.5)
                glowAt(p, x, y, 30, 14, [255, 230, 150], 0.4 * a);
        }
        p.line(564, 190, 588, 190, tint(hex('#e3b84a')));
    });
    // Close to us: a mic on its boom, and the corner of an amp.
    // (Only where there's room to look around: in a small picture they'd be in the way.)
    if (!c.reach)
        return;
    const ml = c.edge.l;
    const dk = ramp('#5a5468');
    paint(c.close, limb([[ml - 4, B - 118], [ml + 46, B - 74]], [2, 2]), dk, { sh: 1, hi: 1 });
    paint(c.close, limb([[ml + 47, B - 73], [ml + 58, B - 60]], [6, 8]), ramp('#b8bcc8'), { sh: 4, hi: 2 });
    for (let k = 0; k < 5; k++)
        c.close.line(ml + 49 + k * 3, B - 62 + k, ml + 58 + k * 2, B - 69 + k * 2, dk[0]);
    paint(c.close, limb([[ml + 14, B - 102], [ml + 12, B + 6]], [2.4, 2.4]), dk, { sh: 1, hi: 1 });
    paint(c.close, box(c.edge.r - 62, B - 52, 80, 62), ramp('#4a4258'), { sh: 4, hi: 2 });
    for (let y = B - 36; y < B; y += 3)
        for (let x = c.edge.r - 56; x < c.edge.r; x += 3)
            c.close.rect(x, y, 2, 2, ramp('#3a3448')[1]);
    for (let k = 0; k < 5; k++)
        c.close.rect(c.edge.r - 54 + k * 11, B - 46, 5, 5, hex('#d8c890'));
}
export function diner(c) {
    const { bg, fg, L, R, T, B, pal, time } = c;
    indoorLight(c, { dawn: [196, 174, 190], day: [248, 240, 230], dusk: [170, 126, 146], night: [128, 104, 136] }, { rim: { night: [255, 90, 160], dusk: [255, 130, 130] }, side: 1 });
    c.floor = [[140, 284], [350, 286], [-108, 294], [600, 292]];
    c.wall = [[124, 50], [372, 40], [248, 90], [566, 40]];
    c.beyond = 150;
    moved(c, -112, () => {
        // The highway outside, past both windows. (`moved` leaves the sun's way across alone.)
        sky(c, -264, 46, 610, 60, { sun: [150, 72], r: 8, clouds: 5, arc: { x0: -118, x1: 94, hz: 106, top: 46 } });
        const far = hex(HOURS[time].far);
        hills(bg, -264, 346, 104, 124, 8, mix(hex('#a9805a'), far, 0.55), 2, 1);
        distance(c, 0.05);
        c.rate = 0.35;
        bg.rect(-264, 122, 610, 30, mix(hex('#5a5564'), far, 0.25));
        for (let x = -268; x < 346; x += 18)
            bg.rect(x, 137, 10, 2, hex('#f0d35c'));
        bg.rect(132, 74, 2, 50, INK);
        // Telegraph poles, going off along it, and a water tower.
        const dusty = (col) => mix(hex(col), far, isDark(time) ? 0.6 : 0.3);
        for (const x of [-318, -260, -202, -144, -86, -28, 30, 88, 146, 204, 262, 320]) {
            bg.rect(x, 78, 2, 44, dusty('#5a4438'));
            bg.rect(x - 6, 82, 14, 2, dusty('#5a4438'));
            for (let i = 0; i < 58; i++)
                bg.set(x + i, 82 + 5 * 4 * (i / 58) * (1 - i / 58), dusty('#5a4438'));
        }
        for (const x of [-68, -58, -49])
            bg.line(x, 96, x + (x < -60 ? -3 : x > -50 ? 3 : 0), 122, dusty('#6a5a5c'));
        paint(bg, box(-70, 80, 23, 18), ramp(dusty('#c8b8a8')), { sh: 5, hi: 1 });
        paint(bg, poly([[-72, 80], [-58, 72], [-45, 80]]), ramp(dusty('#a8584a')), { sh: 3, hi: 1 });
        c.liveBg.push((p, m) => {
            // The sign by the road, and cars.
            const on = time === 'day' ? 0.3 : 0.6 + 0.4 * m.pulse;
            paint(p, box(118, 60, 32, 18), ramp(mix(hex('#5a3a4a'), hex('#e8436a'), on)), { sh: 1 });
            bigText(p, 123, 66, 'GAS', [255, 244, 220], 2, on);
            for (let k = 0; k < 3; k++) {
                const d = k % 2 ? 1 : -1;
                const x = Math.round(-250 + mod(d * m.clock * (34 + k * 9) + k * 190 + 200, 580));
                const y = d > 0 ? 146 : 132;
                const col = ramp([hex('#d8282c'), hex('#e8e2ee'), hex('#4f86b8')][k]);
                if (isDark(time))
                    for (let i = 0; i < 90; i++)
                        for (const e of [0, 2])
                            screen(p, x - d * (14 + i), y - 4 - e, d > 0 ? [255, 60, 50] : [255, 70, 60], 0.75 * (1 - i / 90));
                paint(p, blob([[x - 14, y], [x - 14, y - 5], [x - 7, y - 6], [x - 4, y - 11], [x + 6, y - 11], [x + 9, y - 6], [x + 14, y - 5], [x + 14, y]]), col, { sh: 2, hi: 1 });
                p.rect(x - 3, y - 10, 8, 4, hex('#bfe0ee'));
                for (const u of [-8, 8])
                    p.circle(x + u, y, 2, INK);
                if (isDark(time))
                    glowAt(p, x + d * 17, y - 3, 18, 8, [255, 240, 190], 0.7);
            }
        });
    });
    // Tile, chrome, neon.
    const wall = mix(pal.secondary, hex('#f4ead8'), 0.7);
    fg.rect(L, T, R - L, 128 - T, wall);
    fg.rect(L, 128, R - L, 90, hex('#e8f0ea'));
    for (let y = 134; y < 216; y += 10)
        fg.rect(L, y, R - L, 1, hex('#bfd4cc'));
    for (let x = Math.floor(L / 10) * 10; x < R; x += 10)
        fg.rect(x, 128, 1, 88, hex('#bfd4cc'));
    for (const [y, col] of [[122, hex('#c9ced8')], [127, pal.accent], [131, hex('#c9ced8')]])
        paint(fg, box(L - 2, y, R - L + 4, 4), ramp(col), { sh: 1, hi: 1 });
    moved(c, -112, () => {
        window_(c, 10, 46, 176, 106, hex('#c9ced8'), { bars: [2, 0] });
        window_(c, -112, 46, 98, 106, hex('#c9ced8'));
    });
    moved(c, -88, () => {
        // DINER in neon tubes, with an arrow that chases.
        c.touch.push({ id: 'neon', kind: 'flip', x: 236, y: 30, w: 220, h: 50 });
        if (c.is('neon'))
            c.lights.push({ x: 344, y: 70, rx: 170, ry: 110, col: [255, 90, 150], a: isDark(time) ? 0.8 : 0.2 });
        c.live.push((p, m) => {
            const on = c.is('neon');
            const a = !on ? 0.1 : m.on ? 0.62 + 0.12 * m.pulse + 0.26 * m.mids : mod(m.clock, 6) < 0.12 ? 0.3 : 0.95;
            // Five letters, five parts of the song: the D has the bass, the R the highs.
            'DINER'.split('').forEach((ch, k) => {
                const v = !on ? 0.1 : m.on ? 0.5 + 0.5 * bar(m, k, 5) : a;
                const col = k % 2 ? hex('#5fe9ff') : hex('#ff5fa2');
                bigText(p, 250 + k * 34, 38, ch, v > 0.75 ? mix(col, [255, 255, 255], (v - 0.75) * 1.6) : mix(hex('#8a5a70'), col, v / 0.75), 7);
                if (on && m.on)
                    glowAt(p, 260 + k * 34, 55, 25, 30, col, 0.45 * Math.max(0, v - 0.55) * 2);
            });
            for (let k = 0; k < 26; k++) {
                const lit = on && mod(k - Math.floor(m.t * 2), 4) < 2;
                p.rect(248 + k * 7, 77, 4, 3, lit ? [255, 232, 140] : [170, 130, 110]);
            }
            if (on)
                glowAt(p, 332, 56, 130, 44, [255, 110, 170], 0.34 * a);
        });
    });
    moved(c, 88, () => {
        // The counter with a pass behind it, stools, a cook and a waitress.
        paint(fg, box(236, 98, 128, 42), ramp('#c9ced8'), { sh: 2, hi: 1 });
        c.live.push((p, m) => {
            const f = c.figure.ambient;
            p.rect(241, 103, 118, 32, mix(hex('#6a5a5c'), hex('#ffd9a0'), 0.35));
            for (let k = 0; k < 6; k++)
                p.rect(246 + k * 19, 104, 12, 3, [255, 240, 200]);
            extra(p, 268, 150, { top: '#f4f0ea', skin: '#d9a07a', hair: '#f4f0ea', hairStyle: 'cap', arms: m.energy > 0.5 ? 'one' : 'glass', shade: { ambient: f, rim: [255, 220, 160], a: 0.4, side: 1 } }, m.t, 0.4 * m.energy, m.pace);
            // Orders on the rail, a bell.
            // (He's a step lower than the hatch: the wall goes over the rest of him.)
            back(p, c, 246, 137, 46, 17, 88);
            for (let k = 0; k < 7; k++)
                p.rect(296 + k * 8 + Math.round(Math.sin(m.clock * 9 + k * 2) * 1.6 * m.highs), 108 + (m.on && mod(m.near + k, 2) ? 1 : 0), 6, 9, [250, 246, 232]);
            p.rect(241, 134, 118, 3, [236, 240, 246]);
            paint(p, blob([[344, 134], [345, 129], [351, 129], [352, 134]]), ramp('#e3ab3a'), { sh: 1 });
            if (m.since('bell') < 0.6)
                glowAt(p, 348, 130, 20, 16, [255, 240, 160], 0.8);
        });
        c.touch.push({ id: 'bell', kind: 'poke', x: 338, y: 122, w: 20, h: 16 });
    });
    // Checked floor.
    floor3d(c, fg, 216, 132, (u, v) => ((Math.floor(u / 17) + Math.floor(v / 6.5)) % 2 ? hex('#d8404a') : hex('#f6f0ea')));
    fg.rect(L, 212, R - L, 4, hex('#7f8a90'));
    const chrome = [[224, 175], [254, 168], [288, 163], [308, 166], [315, 166], [340, 175], [376, 176], [246, 201], [282, 201], [318, 201], [354, 201], [240, 99], [361, 101], [348, 130], [246, 212], [282, 218], [318, 212], [354, 219]];
    moved(c, 88, () => {
        c.live.push((p, m) => {
            const f = c.figure.ambient;
            const t = (v) => v.map((q, i) => (q * f[i]) / 255);
            const sh = { ambient: f, rim: [255, 120, 170], a: 0.45, side: 1 };
            extra(p, 330, 192, { top: '#7fc4c0', skin: '#8d5636', hair: '#2b2333', hairStyle: 'bun', arms: 'glass', shade: sh }, m.t, 0.35 * m.energy, m.pace);
            const red = ramp(t(pal.primary));
            paint(p, box(226, 180, 150, 38), red, { sh: 4, hi: 1 });
            for (let x = 230; x < 372; x += 9)
                p.rect(x, 184, 5, 30, red[3], 0.35);
            paint(p, box(222, 174, 158, 7), ramp(t(hex('#d6dae4'))), { sh: 2, hi: 2 });
            // Pie, a milkshake, ketchup.
            paint(p, blob([[244, 174], [246, 167], [262, 167], [264, 174]]), ramp(t(hex('#d99a4e'))), { sh: 1, hi: 1 });
            p.rect(248, 165, 12, 2, [250, 240, 230]);
            paint(p, poly([[286, 160], [295, 160], [293, 174], [288, 174]]), ramp(t(hex('#f2a7c3'))), { sh: 1, hi: 1 });
            p.line(291, 160, 295 + Math.round(1.4 * m.bass * swing(m.t)), 152, hex('#d8344e'));
            drink(p, m, 287, 160, 8, t(hex('#fff0f4')));
            // Chrome, glass and the sauce bottles glint with the highs.
            glints(p, m, chrome);
            paint(p, box(306, 164, 5, 10), ramp(t(hex('#d8344e'))), { sh: 1 });
            paint(p, box(313, 164, 5, 10), ramp(t(hex('#f0c653'))), { sh: 1 });
            for (const x of [246, 282, 318, 354]) {
                p.rect(x - 1, 206, 3, 22, t(hex('#b9bfd0')));
                p.rect(x - 7, 227, 15, 2, t(hex('#8a90a4')));
                paint(p, blob([[x - 10, 206], [x - 9, 200], [x + 9, 200], [x + 10, 206]]), red, { sh: 1, hi: 1 });
            }
        });
    });
    moved(c, -112, () => {
        // Booths under the window, with people late at night or at lunch.
        c.live.push((p, m) => {
            const f = c.figure.ambient;
            const t = (v) => v.map((q, i) => (q * f[i]) / 255);
            const sh = { ambient: f, rim: HOURS[time].rim, a: 0.4, side: -1 };
            const seat = ramp(t(pal.primary));
            for (const x of [-132, -2, 128]) {
                paint(p, blob([[x, 236], [x, 172], [x + 6, 166], [x + 34, 166], [x + 40, 172], [x + 40, 236]]), seat, { sh: 4, hi: 2 });
                for (const u of [13, 26])
                    p.rect(x + u, 170, 1, 60, seat[1]);
                paint(p, box(x, 166, 41, 5), ramp(t(hex('#d6dae4'))), { sh: 1, hi: 1 });
            }
            extra(p, 34, 236, { top: '#5f8f7a', skin: '#eec1a0', hair: '#c8662c', hairStyle: 'long', arms: 'glass', shade: sh }, m.t, 0.4 * m.energy, m.pace);
            if (time !== 'dawn')
                extra(p, 124, 236, { top: '#d9a13f', skin: '#5e3a26', hair: '#2b2333', hairStyle: 'cap', arms: m.energy > 0.6 ? 'one' : 'glass', shade: sh }, m.t + 1, 0.4 * m.energy, m.pace);
            // (On their own at the far one, behind the paper.)
            extra(p, -96, 236, { top: '#6a7fae', skin: '#d9a07a', hair: '#8a8494', hairStyle: 'short', arms: 'glass', shade: sh }, m.t, 0.2 * m.energy, m.pace);
            for (const x of [46, -84]) {
                paint(p, box(x, 206, 68, 6), ramp(t(hex('#e8ecf2'))), { sh: 2, hi: 1 });
                p.rect(x + 32, 212, 5, 34, t(hex('#b9bfd0')));
                p.rect(x + 22, 245, 25, 3, t(hex('#8a90a4')));
            }
            const up = mod(m.clock, 9) < 0.4 ? 2 : 0;
            paint(p, poly([[-94, 209 - up], [-78, 211 - up], [-62, 208 - up], [-61, 224 - up], [-78, 227 - up], [-93, 225 - up]].map(([a, b]) => [a, b - 10])), ramp(t(hex('#efeadd'))), { sh: 1, hi: 0 });
            for (let k = 0; k < 4; k++)
                for (const a of [-91, -75])
                    p.rect(a, 203 + k * 3 - up, k ? 12 : 9, 1, t(hex('#8a8490')));
            p.rect(-48, 197, 7, 9, [250, 246, 240]);
            drink(p, m, -47, 197, 5, [96, 58, 40]);
            steam(p, -45, 195, m, 0.35);
            for (const [x, col] of [[-33, '#d8344e'], [-27, '#f0c653']])
                paint(p, box(x, 197, 4, 9), ramp(t(hex(col))), { sh: 1 });
            paint(p, blob([[54, 206], [55, 200], [68, 200], [69, 206]]), ramp(t(hex('#c98a4a'))), { sh: 1 });
            p.rect(55, 203, 14, 1, t(hex('#6fae5a')));
            p.rect(92, 197, 7, 9, [250, 246, 240]);
            drink(p, m, 93, 197, 5, [96, 58, 40]);
            steam(p, 95, 195, m, 0.35);
        });
    });
    moved(c, 124, () => {
        // The jukebox: bubbles up its tubes, a colour for every beat.
        c.touch.push({ id: 'jukebox', kind: 'poke', x: 396, y: 126, w: 62, h: 116 });
        c.lights.push({ x: 427, y: 190, rx: 110, ry: 90, col: [255, 150, 90], a: isDark(time) ? 0.9 : 0.25 });
        const body = blob([[398, 240], [398, 160], [406, 138], [427, 128], [448, 138], [456, 160], [456, 240]]);
        paint(fg, body, ramp('#b8343f'), { sh: 5, hi: 2 });
        c.live.push((p, m) => {
            const beat = Math.floor(m.t) + (m.since('jukebox') < 3 ? Math.floor(m.clock * 8) : 0);
            const cols = [[255, 226, 120], [255, 120, 180], [110, 240, 230], [170, 140, 255]];
            const arch = blob([[404, 236], [404, 162], [411, 144], [427, 135], [443, 144], [450, 162], [450, 236]]);
            for (let j = arch.y; j < arch.y + arch.h; j++)
                for (let i = arch.x; i < arch.x + arch.w; i++)
                    if (arch.has(i, j) && !(arch.has(i - 5, j) && arch.has(i + 5, j) && arch.has(i, j - 5)))
                        p.set(i, j, mix(cols[mod(beat + Math.floor(j / 14), 4)], [255, 255, 255], 0.25 * m.pulse));
            for (let k = 0; k < 12; k++)
                for (const x of [406, 447])
                    p.rect(x, 236 - mod(k * 9 + m.clock * 14 + m.ran.mids * 14, 78), 2, 2, [255, 255, 255], 0.8);
            p.rect(411, 158, 33, 22, hex('#33202c'));
            paint(p, ell(427, 170, 11, 5), ramp('#2a2434'), { sh: 0, hi: 1 });
            p.rect(425, 170, 5, 1, pal.accent);
            p.set(427 + Math.cos(m.t * 1.6) * 8, 170 + Math.sin(m.t * 1.6) * 3, [240, 236, 250]);
            p.rect(411, 184, 33, 14, [246, 234, 200]);
            for (let r = 0; r < 3; r++)
                for (let q = 0; q < 2; q++)
                    p.rect(413 + q * 16, 186 + r * 4, 13, 2, [170, 90, 90]);
            // Behind its grille, a big old speaker for the bass: the bars bow out in the middle, and the floor's lit by it.
            for (let y = 204, k = 0; y < 232; y += 4, k++) {
                const bow = 1.4 * m.bass * Math.sin(((k + 0.5) / 7) * Math.PI);
                p.rect(412, y - bow * 0.4, 31, 2, mix(hex('#e3ab3a'), [255, 246, 200], 0.6 * m.bass));
            }
            glowAt(p, 427, 218, 38, 30, [255, 190, 90], 0.6 * m.bass);
            glowAt(p, 427, 244, 74, 14, [255, 170, 100], 0.5 * m.bass);
            glowAt(p, 427, 186, 60, 66, cols[mod(beat, 4)], (isDark(time) ? 0.32 : 0.12) + 0.14 * m.pulse);
        });
    });
    if (time === 'night')
        cat(c, 'diner-cat', 498, 250, hex('#d98a4a'), -1);
    // --- further right: a pinball machine, and gumballs ---
    const cab = ramp(mix(pal.accent, hex('#3a2a5a'), 0.45));
    const steel = ramp('#c9ced8');
    shadow(fg, 662, 240, 36, 0.26);
    for (const x of [632, 688])
        paint(fg, limb([[x, 212], [x + (x < 660 ? -2 : 2), 239]], [2, 1.6]), steel, { sh: 1, hi: 1 });
    paint(fg, box(634, 98, 56, 50), cab, { sh: 3, hi: 2 });
    paint(fg, poly([[638, 148], [686, 148], [694, 198], [630, 198]]), steel, { sh: 2, hi: 2 });
    paint(fg, box(628, 196, 68, 22), cab, { sh: 4, hi: 2 });
    for (const x of [640, 683])
        paint(fg, ell(x, 207, 3), ramp('#e8303a'), { sh: 1, hi: 1 });
    paint(fg, box(653, 202, 18, 11), steel, { sh: 1, hi: 1 });
    fg.rect(659, 205, 6, 2, INK);
    c.touch.push({ id: 'pinball', kind: 'poke', x: 626, y: 98, w: 72, h: 140 });
    c.live.push((p, m) => {
        // The ball goes from bumper to bumper on the beat; touched, everything lights at once.
        const s = m.since('pinball');
        const wild = s < 3;
        const neon = [[255, 95, 162], [95, 233, 255], [255, 226, 120]];
        p.rect(638, 102, 48, 42, hex('#1c1838'));
        for (let k = 0; k < 5; k++)
            p.line(662, 132, 662 + Math.cos(-0.5 - k * 0.55) * 26, 132 + Math.sin(-0.5 - k * 0.55) * 24, mix(neon[k % 3], hex('#1c1838'), 0.35));
        paint(p, ell(662, 126, 7), ramp('#ffd45a'), { sh: 2, hi: 1 });
        p.rect(642, 136, 40, 7, INK);
        p.text(644, 137, String(100000 + mod(Math.floor(m.roll) * 750 + (wild ? Math.floor(s * 30) * 1000 : 0), 900000)), [255, 150, 90]);
        p.text(654, 104, 'STAR', [255, 250, 230]);
        const table = poly([[641, 151], [683, 151], [690, 195], [634, 195]]);
        flat(p, table, hex('#2a4a7a'));
        for (let j = 0; j < 44; j += 1)
            for (let i = -28; i < 29; i++)
                if (table.has(662 + i, 151 + j) && mod(i + j, 14) < 2)
                    p.set(662 + i, 151 + j, hex('#3f6aa0'));
        const spots = [[652, 162], [671, 160], [662, 172], [648, 179], [677, 178]];
        const n = Math.floor(m.roll * (wild ? 4 : 1));
        const go = (k) => spots[mod(k * 3 + (k >> 2), 5)];
        for (const [k, [x, y]] of spots.entries()) {
            const hot = wild ? mod(Math.floor(m.clock * 10) + k, 2) === 0 : go(n) === spots[k];
            paint(p, ell(x, y, k < 3 ? 4 : 3), ramp(mix(neon[k % 3], hot ? [255, 255, 255] : INK, hot ? 0.4 : 0.35)), { sh: 1, hi: 1 });
            if (hot)
                glowAt(p, x, y, 13, 11, neon[k % 3], 0.6);
        }
        const u = mod(m.roll * (wild ? 4 : 1), 1);
        const [[ax, ay], [bx, by]] = [go(n), go(n + 1)];
        p.circle(ax + (bx - ax) * u, ay + (by - ay) * u + 14 * Math.sin(Math.PI * u), 1, [246, 248, 255]);
        const flip = m.pulse > 0.4 || wild ? -2 : 2;
        for (const d of [-1, 1])
            paint(p, limb([[662 + d * 14, 187], [662 + d * 4, 189 + flip]], [2, 1.2]), ramp('#e8303a'), { sh: 0, hi: 1 });
        glowAt(p, 662, 140, 50, 50, neon[mod(Math.floor(m.t), 3)], (isDark(time) ? 0.26 : 0.08) + 0.26 * m.mids + (wild ? 0.2 : 0));
    });
    // Gumballs: touch it, and one comes out.
    shadow(fg, 606, 236, 11, 0.24);
    paint(fg, box(604, 196, 5, 38), steel, { sh: 1, hi: 1 });
    paint(fg, blob([[596, 236], [599, 231], [613, 231], [616, 236]]), ramp('#b8343f'), { sh: 1, hi: 1 });
    paint(fg, poly([[598, 184], [614, 184], [617, 199], [595, 199]]), ramp('#d8404a'), { sh: 2, hi: 1 });
    fg.rect(603, 189, 7, 6, hex('#3a2430'));
    paint(fg, ell(606, 172, 13), ramp('#d4e8ee'), { sh: 3, hi: 2 });
    const gum = ell(606, 173, 11);
    for (let y = 0; y < 5; y++)
        for (let x = 0; x < 6; x++) {
            const [a, b] = [597 + x * 4 - (y % 2) * 2, 167 + y * 4];
            if (gum.has(a - 1, b - 1) && gum.has(a + 2, b + 2))
                paint(fg, box(a, b, 3, 3), ramp([hex('#e8436a'), hex('#5fb8e8'), hex('#f0c653'), hex('#6fc070'), hex('#f4f0ea')][(x * 2 + y * 3) % 5]), { sh: 1, hi: 0, line: false });
        }
    paint(fg, box(599, 156, 15, 5), ramp('#d8404a'), { sh: 1, hi: 1 });
    c.touch.push({ id: 'gumballs', kind: 'poke', x: 592, y: 154, w: 28, h: 82 });
    c.live.push((p, m) => {
        glints(p, m, [[600, 166], [610, 170], [604, 177], [613, 164], [601, 172], [606, 158]]);
        const s = m.since('gumballs');
        if (s > 3)
            return;
        const y = s < 0.5 ? 193 + 40 * (s / 0.5) ** 2 : 233 - 12 * Math.abs(Math.sin((s - 0.5) * 5)) * Math.max(0, 1 - (s - 0.5) / 1.6);
        paint(p, ell(Math.round(606 - Math.max(0, s - 0.1) * 13), Math.round(y + 6 * Math.min(1, s)), 2), ramp('#e8436a'), { sh: 1, hi: 1 });
    });
    // Close to us: the back of a booth, and a stool.
    // (Only where there's room to look around: in a small picture they'd be in the way.)
    if (!c.reach)
        return;
    const el = c.edge.l;
    const er = c.edge.r - 34;
    paint(c.close, blob([[el - 30, B + 8], [el - 30, B - 58], [el + 34, B - 58], [el + 46, B - 48], [el + 48, B + 8]]), ramp(pal.primary), { sh: 6, hi: 2 });
    for (const x of [12, 28])
        c.close.rect(el + x, B - 50, 1, 60, ramp(pal.primary)[0]);
    paint(c.close, box(el - 30, B - 62, 70, 6), steel, { sh: 2, hi: 2 });
    paint(c.close, box(er - 4, B - 26, 9, 34), steel, { sh: 2, hi: 2 });
    paint(c.close, blob([[er - 28, B - 26], [er - 28, B - 38], [er - 18, B - 43], [er + 18, B - 43], [er + 28, B - 38], [er + 28, B - 26]]), ramp(pal.primary), { sh: 4, hi: 2 });
    paint(c.close, box(er - 28, B - 30, 57, 5), steel, { sh: 2, hi: 1 });
}
