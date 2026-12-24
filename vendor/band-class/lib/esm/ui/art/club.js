/** Band Class art — the dance club: mopped and sunlit by day, a sound check at dusk, everything at night, the last two dancers at dawn. */
import { hex, mix, rng } from '../pixel';
import { beam, bayer, speck, vivid } from './canvas';
import { bigText } from './scenery';
import { dip, sway, swing } from './dance';
import { moved, INK, blob, box, ell, extra, flat, floor3d, glowAt, limb, mod, motes, paint, poly, ramp, screen, shadow, sunbeam } from './stage';
const LOOK = {
    dawn: { amb: [176, 138, 178], fig: [226, 200, 220], rim: [255, 170, 190], rimA: 0.6, side: 1, show: 0.25 },
    day: { amb: [330, 312, 318], fig: [246, 240, 240], rim: [255, 246, 220], rimA: 0.4, side: 1, show: 0 },
    dusk: { amb: [74, 66, 124], fig: [196, 186, 232], rim: [110, 170, 255], rimA: 0.7, side: -1, show: 0.55 },
    night: { amb: [44, 32, 78], fig: [190, 168, 214], rim: [255, 70, 190], rimA: 0.85, side: 1, show: 1 },
};
const CYAN = [60, 230, 255];
const PINK = [255, 56, 170];
const FLOOR_Y = 214;
const VANISH = 138;
export function club(c) {
    const { fg, L, R, T, B, time, pal } = c;
    const k = LOOK[time];
    c.ambient = k.amb;
    c.figure = { ambient: k.fig, rim: { col: k.rim, a: k.rimA, side: k.side } };
    c.dark = true;
    c.floor = [[158, 266], [368, 276], [34, 286], [470, 288]];
    c.wall = [[452, 64], [28, 64]];
    const a1 = vivid(pal.accent, 0.6);
    const a2 = vivid(pal.primary, 0.6);
    const neon = [a1, PINK, a2, CYAN];
    // The lighting desk: touch the truss to cut the show, or bring it on in the daytime.
    const running = c.is('show', k.show > 0);
    const level = running ? Math.max(k.show, 0.6) : 0;
    c.touch.push({ id: 'show', kind: 'flip', x: L, y: 14, w: R - L, h: 28 }, { id: 'ball', kind: 'poke', x: 224, y: 32, w: 32, h: 32 }, { id: 'screen', kind: 'poke', x: 128, y: 66, w: 224, h: 98 });
    const show = (m) => (time === 'dawn' && running ? k.show : level) * (m.on ? 0.35 + 0.65 * m.energy : 0.25);
    // --- walls: padded panels, brick above ---
    const wall = ramp('#4a3f66');
    fg.rect(L, T, R - L, FLOOR_Y - T, wall[2]);
    for (let y = Math.floor(T / 7) * 7, row = 0; y < 86; y += 7, row++)
        for (let x = Math.floor(L / 14) * 14 - (row % 2) * 7; x < R; x += 14) {
            fg.rect(x, y, 13, 6, mod(x * 3 + row * 11, 7) < 2 ? mix(wall[2], wall[1], 0.5) : wall[2]);
            fg.rect(x, y, 13, 1, wall[3]);
            fg.rect(x + 13, y, 1, 7, wall[1]);
            fg.rect(x, y + 6, 14, 1, wall[1]);
        }
    for (let x = Math.floor(L / 24) * 24; x < R; x += 24) {
        paint(fg, box(x, 88, 23, 60), ramp('#5a3f6e'), { sh: 5, hi: 2 });
        paint(fg, box(x, 149, 23, 60), ramp('#5a3f6e'), { sh: 5, hi: 2 });
        for (const y of [118, 179]) {
            fg.line(x + 1, y - 29, x + 11, y, ramp('#5a3f6e')[1]);
            fg.line(x + 21, y - 29, x + 11, y, ramp('#5a3f6e')[1]);
            fg.rect(x + 10, y - 1, 3, 3, hex('#c9a04a'));
        }
    }
    paint(fg, box(L - 2, 207, R - L + 4, 8), ramp('#2f2842'), { sh: 3, hi: 1 });
    // High windows: shut and dark at night, sun through them by day.
    const wins = [8, 432];
    for (let x = -76; x > L - 40; x -= 84)
        wins.push(x);
    for (let x = 516; x < R; x += 84)
        wins.push(x);
    for (const x of wins) {
        paint(fg, box(x - 3, 29, 46, 30), ramp('#2f2842'), { sh: 1, hi: 1 });
        c.emit.push((p) => {
            const sky = time === 'day' ? [hex('#8fd0f4'), hex('#eaf8fb')] : time === 'dawn' ? [hex('#c07ab0'), hex('#ffc9a0')] : time === 'dusk' ? [hex('#4a3a80'), hex('#d8688a')] : [hex('#120e2c'), hex('#2a2458')];
            for (let j = 0; j < 24; j++)
                for (let i = 0; i < 40; i++)
                    p.set(x + i, 32 + j, j / 24 > bayer(i, j) ? sky[1] : sky[0]);
            for (const q of [13, 26])
                p.rect(x + q, 32, 1, 24, hex('#2f2842'));
            p.rect(x, 43, 40, 1, hex('#2f2842'));
        });
    }
    // --- the big screen ---
    const SX = 128;
    const SY = 52;
    const COLS = 28;
    const ROWS = 14;
    paint(fg, box(SX - 6, SY - 6, COLS * 8 + 12, ROWS * 8 + 12), ramp('#2a2438'), { sh: 3, hi: 2 });
    fg.rect(SX, SY, COLS * 8, ROWS * 8, hex('#120d1e'));
    c.live.push((p, m) => {
        const s = show(m);
        const n = Math.floor(m.t);
        for (let i = 0; i < COLS; i++) {
            const u = Math.abs(i - COLS / 2 + 0.5) / (COLS / 2);
            const band = u < 0.33 ? m.bass : u < 0.67 ? m.mids : m.highs;
            const h = band * (0.6 + 0.4 * Math.sin(i * 1.7 + m.t * 2.4)) * ROWS;
            for (let j = 0; j < ROWS; j++) {
                const x = SX + i * 8;
                const y = SY + (ROWS - 1 - j) * 8;
                let col = [26, 20, 42];
                const burst = m.since('screen');
                if (time === 'day' && !running)
                    col = (i + j) % 2 ? [40, 34, 58] : [34, 28, 50];
                else if (time === 'dawn') {
                    const v = 0.5 + 0.5 * Math.sin(i * 0.3 + j * 0.4 + m.clock * 0.6);
                    col = mix(mix([255, 140, 160], [120, 90, 200], j / ROWS), [30, 22, 50], 0.35 + 0.3 * v);
                }
                else {
                    // Rings beating out from the middle, with the bars over them.
                    const d = Math.hypot(i - COLS / 2 + 0.5, (j - ROWS / 2 + 0.5) * 1.1);
                    const ring = Math.max(0, Math.cos((d - mod(m.t, 1) * 5) * 1.25)) ** 3;
                    col = mix(col, neon[mod(n, 4)], 0.42 * ring * s);
                    if (j < h)
                        col = j / ROWS < 0.5 ? mix([120, 60, 255], PINK, (j / ROWS) * 2) : mix(PINK, a1, j / ROWS * 2 - 1);
                    if (j < h && j > h - 1.2)
                        col = [255, 255, 255];
                    if (time === 'dusk')
                        col = mix(col, [40, 70, 160], 0.35);
                }
                if (burst < 1.2) {
                    // Touched: a ring runs out across it.
                    const d2 = Math.hypot(i - COLS / 2, (j - ROWS / 2) * 1.1);
                    if (Math.abs(d2 - burst * 18) < 1.6)
                        col = [255, 255, 255];
                }
                p.rect(x, y, 7, 7, col);
                if (time !== 'day')
                    p.rect(x, y, 7, 1, mix(col, [255, 255, 255], 0.22));
            }
        }
        if (time === 'day' && !running) {
            for (let y = 0; y < 30; y++)
                p.rect(SX + 72, SY + 40 + y, 80, 1, hex('#1a1428'));
            // (Lower down, where the A stands wide enough to read it.)
            p.text(SX + 95, SY + 88, 'NO SIGNAL', [150, 200, 220]);
            p.text(SX + 91, SY + 99, 'OPEN AT TEN', [120, 110, 160]);
            // Nobody's told it, but it's still listening: a line across it wavers with the middle of the song.
            if (m.on)
                for (const e of [-1, 1])
                    for (let i = 0; i < 68; i++)
                        p.rect(240 + e * (i + 42), SY + 40 + Math.round(9 * m.mids * Math.sin(i * 0.34 - m.clock * 7) * Math.sin((i / 68) * Math.PI)), 1, 2, [96, 150, 176], 0.8);
        }
        if (time !== 'day')
            glowAt(p, 240, 116, 190, 110, neon[mod(n + 1, 4)], 0.08 + 0.24 * s * (m.on ? 0.25 + m.mids : 0.4));
    });
    // The great neon A over the booth, tube within tube, thatched between.
    const straw = [hex('#5a4a34'), hex('#8a744c'), hex('#b89c68')];
    c.touch.push({ id: 'neon-a', kind: 'flip', x: 206, y: 34, w: 68, h: 30 });
    c.live.push((p, m) => {
        const on = c.is('neon-a', time !== 'day');
        const s = Math.max(0.4, show(m));
        const side = (k, y) => ((y - 40) / 170) * (74 - k * 15);
        for (let y = 44; y < 212; y++)
            for (const e of [-1, 1]) {
                const [a, b] = [side(1, y), side(0, y)];
                for (let x = a; x < b; x++)
                    if (speck(Math.round(x * 2), y, 5) > 0.2)
                        p.set(240 + e * x, y, mix(straw[Math.floor(speck(Math.round(x), y, 6) * 3)], on ? [70, 60, 220] : k.amb, 0.5));
            }
        // (The outer tube hums with the bass, the inner one with the middle.)
        for (const [k0, col] of [[0, [96, 110, 255]], [1, PINK]]) {
            const v = on ? 0.45 + 0.55 * (m.on ? (k0 ? m.mids : m.bass) : 0.6) : 0.12;
            for (const e of [-1, 1])
                for (let y = 40 + k0 * 12; y < 212; y++) {
                    const x = 240 + e * side(k0, y);
                    p.rect(x - 1, y, 2, 1, mix(hex('#4a4460'), mix(col, [255, 255, 255], 0.35), v));
                    if (on && y % 6 === 0)
                        glowAt(p, x, y, 10, 8, col, 0.36 * v * s);
                }
        }
        // Its crossbar has the word on it.
        p.rect(206, 118, 69, 15, hex('#17122a'));
        bigText(p, 217, 121, 'ENCORE', mix(hex('#5a4a6a'), PINK, on ? 0.6 + 0.4 * m.pulse : 0.15), 2);
        for (let x = 206; x < 275; x++)
            for (const y of [117, 133])
                p.set(x, y, mix(hex('#4a4460'), CYAN, on ? 0.8 : 0.1));
        if (on)
            glowAt(p, 240, 125, 50, 20, PINK, 0.4 * s);
    });
    // --- speaker stacks ---
    for (const x of [70, 390]) {
        for (const [y, h] of [[108, 40], [150, 62]]) {
            paint(fg, box(x - 14, y, 48, h), ramp('#37304a'), { sh: 4, hi: 2 });
            fg.rect(x - 11, y + 3, 42, h - 6, hex('#1f1a2c'));
            for (const [i, j] of [[-12, 2], [31, 2], [-12, h - 4], [31, h - 4]])
                fg.rect(x + i, y + j, 2, 2, hex('#8a84a0'));
        }
    }
    c.live.push((p, m) => {
        for (const x of [80, 400]) {
            const push = Math.round(3 * m.bass * (0.45 + 0.55 * m.pulse));
            const cone = (cy, r, d) => {
                paint(p, ell(x, cy, r), ramp(mix(hex('#5a5272'), k.amb, 0.3)), { sh: 3, hi: 1 });
                flat(p, ell(x, cy, r - 3 + d), hex('#282138'));
                paint(p, ell(x, cy, Math.max(2, Math.round((r - 5) * 0.55) + d)), ramp(mix(hex('#4a4262'), pal.accent, 0.25 + 0.4 * m.bass * k.show)), { sh: 2, hi: 1 });
            };
            cone(181, 21, push);
            cone(128, 13, Math.round(push * 0.6));
            for (const q of [-13, 13])
                flat(p, ell(x + q, 114, 2.4), hex('#6a6284'));
            if (k.show > 0.3)
                for (let q = 0; q < 8; q++)
                    p.rect(x - 14 + q * 4, 207, 2, 2, q / 8 < m.bass ? (q > 5 ? [255, 70, 70] : [90, 255, 140]) : [40, 34, 56]);
        }
    });
    // --- the bar, left; the door, right ---
    const barTop = 168;
    moved(c, -172, () => {
        paint(fg, box(-4, 86, 80, 84), ramp('#3a2f4e'), { sh: 3 });
        for (const y of [110, 134, 158]) {
            fg.rect(0, y, 72, 3, hex('#8a6a4a'));
            fg.rect(0, y + 3, 72, 1, INK);
        }
        const br = rng(31);
        const drinks = ['#3fae7a', '#d9a13f', '#c8483f', '#5a9ad0', '#e8d9c0', '#8a5ad6', '#e27a3a'];
        const bottles = [];
        for (const y of [110, 134, 158])
            for (let x = 2; x < 68; x += 6 + Math.floor(br() * 3))
                bottles.push([x, y, hex(drinks[Math.floor(br() * drinks.length)]), 11 + Math.floor(br() * 6)]);
        const shelfLit = time === 'night' || time === 'dusk';
        c.emit.push((p) => {
            for (const [x, y, col, h] of bottles) {
                const q = ramp(mix(col, k.amb, shelfLit ? 0.1 : 0.3));
                if (shelfLit)
                    p.rect(x - 1, y - 1, 7, 1, a1, 0.8);
                p.rect(x, y - h + 5, 5, h - 5, q[2]);
                p.rect(x + 1, y - h, 3, 5, q[1]);
                p.rect(x, y - h + 5, 1, h - 5, q[4]);
                p.rect(x + 4, y - h + 5, 1, h - 5, q[1]);
                p.rect(x + 1, y - 6, 3, 3, [240, 234, 220], 0.8);
            }
            if (shelfLit)
                for (const y of [110, 134, 158])
                    glowAt(p, 36, y, 50, 18, a1, 0.35);
        });
        // Someone behind the bar, always busy with something.
        c.live.push((p, m) => {
            const shade = { ambient: k.fig.map((v) => v * (time === 'night' ? 0.85 : 0.95)), rim: a1, a: 0.5, side: -1 };
            extra(p, 34, 197, { top: '#2f2a3a', skin: '#b97a52', hair: '#1f1a26', hairStyle: 'bun', arms: time === 'dawn' ? 'fold' : 'glass', shade }, m.t, 0.4 * m.energy, m.pace);
            if (time === 'night' && m.on) {
                // Shaking a drink on the beat.
                const y = 172 + Math.round(6 * m.dip);
                p.rect(43, y - 6, 5, 8, [214, 220, 236]);
                p.rect(44, y - 8, 3, 2, [160, 166, 190]);
            }
            const bt = ramp(mix(hex('#6b4a5c'), k.amb, 0.35));
            paint(p, box(-6, barTop + 14, 92, 6), ramp(mix(hex('#b98a5a'), k.amb, 0.3)), { sh: 2, hi: 1 });
            paint(p, box(-6, barTop + 20, 88, 44), bt, { sh: 4, hi: 1 });
            for (let x = 2; x < 80; x += 16)
                paint(p, box(x, barTop + 25, 12, 34), bt, { sh: 2, hi: 1 });
            if (shelfLit) {
                p.rect(-6, barTop + 62, 88, 2, a1);
                glowAt(p, 38, barTop + 63, 66, 20, a1, m.on ? 0.3 + 0.5 * m.mids : 0.45);
            }
            // Glasses on the bar.
            for (const [x, col] of [[8, a1], [18, PINK], [66, CYAN]])
                if (time !== 'day') {
                    p.rect(x, barTop + 8, 5, 6, mix(col, [255, 255, 255], 0.3), 0.85);
                    p.rect(x, barTop + 6, 5, 2, [230, 236, 250], 0.7);
                    p.line(x + 3, barTop + 3, x + 2, barTop + 9, [255, 255, 255]);
                }
            if (time === 'day')
                for (const x of [10, 52])
                    stool(p, x + 6, barTop + 14, k.amb, true);
            else
                for (const x of [22, 62])
                    stool(p, x, 252, k.amb, false);
        });
    });
    moved(c, 106, () => {
        c.touch.push({ id: 'exit', kind: 'poke', x: 404, y: 104, w: 50, h: 104 });
        c.live.push((p, m) => {
            const q = m.since('exit');
            if (q < 3)
                extra(p, 428, 211, { top: '#d8d2e6', arms: 'one', hairStyle: 'cap', skin: '#8d5636' }, m.clock * 3, 0.6);
        });
        paint(fg, box(404, 118, 50, 92), ramp('#2f2842'), { sh: 3 });
        paint(fg, box(409, 123, 40, 87), ramp(time === 'dawn' || time === 'day' ? '#8a5a70' : '#6a3a58'), { sh: 4, hi: 1 });
        fg.rect(412, 164, 34, 4, hex('#c9ced6'));
        c.emit.push((p) => {
            if (time === 'day' || time === 'dawn') {
                // The door's open to the street.
                const out = time === 'day' ? [255, 250, 222] : [255, 196, 170];
                for (let y = 123; y < 210; y++)
                    for (let x = 411; x < 440; x++)
                        p.set(x, y, mix(out, time === 'day' ? [170, 214, 236] : [214, 130, 170], bayer(x, y) < (210 - y) / 100 ? 0.45 : 0));
                paint(p, poly([[440, 123], [452, 128], [452, 218], [440, 210]]), ramp('#8a5a70'), { sh: 2 });
            }
            p.rect(410, 106, 38, 11, hex('#123a2c'));
            p.text(421, 109, 'EXIT', [120, 255, 180]);
            glowAt(p, 429, 111, 32, 18, [80, 255, 160], 0.5);
        });
        // Bills from past nights, a fire extinguisher, a smoke machine, cables taped down.
        for (const [x, y, a, b] of [[462, 96, pal.primary, pal.accent], [470, 132, pal.accent, pal.secondary], [460, 164, pal.secondary, pal.primary]]) {
            paint(fg, box(x - 4, y, 20, 28), ramp(a), { sh: 0, hi: 0 });
            paint(fg, poly([[x - 1, y + 18], [x + 6, y + 5], [x + 13, y + 18]]), ramp(b), { sh: 2, hi: 0 });
            fg.rect(x - 1, y + 21, 14, 1, [240, 234, 224]);
            fg.rect(x + 1, y + 24, 10, 1, [240, 234, 224], 0.7);
        }
        paint(fg, box(398, 188, 6, 15), ramp('#d8344e'), { sh: 1, hi: 1 });
        fg.rect(399, 185, 4, 3, INK);
    });
    paint(fg, box(140, 202, 24, 11), ramp('#5a5272'), { sh: 2, hi: 1 });
    fg.rect(160, 205, 5, 4, INK);
    c.live.push((p, m) => {
        if (level < 0.4)
            return;
        const a = m.on ? 0.15 + 0.35 * m.energy + 0.5 * m.bass : 0.2;
        for (let q = 0; q < 14; q++) {
            const age = mod(m.clock * 0.3 + q / 14, 1);
            const r = 3 + age * 13;
            const cx = Math.round(166 + age * 74);
            const cy = Math.round(206 - Math.sin(age * 2.4) * 15);
            for (let j = -r; j <= r; j += 1)
                for (let i = -r; i <= r; i += 1)
                    if (i * i + j * j < r * r && (1 - age) * a > bayer(Math.round(cx + i), Math.round(cy + j)))
                        screen(p, cx + i, cy + j, [190, 170, 235], 0.13);
        }
    });
    // --- the floor: tiles that light up ---
    const tile = 34;
    const ROW = 7;
    floor3d(c, fg, FLOOR_Y, VANISH, (u, v, x, y) => {
        const g = 100 / (y - VANISH);
        if (mod(u, tile) < g * 1.4 || mod(v, ROW) < 6000 / (y - VANISH) ** 2)
            return hex('#1c1630');
        return (Math.floor(u / tile) + Math.floor(v / ROW)) % 2 ? hex('#5a4f7a') : hex('#4b4168');
    });
    c.live.push((p, m) => {
        const s = show(m);
        if (s < 0.12 && time !== 'dawn')
            return;
        const n = Math.floor(m.t);
        // (It falls off toward us, below the room itself: on a tall screen there's a lot of floor there.)
        for (let y = FLOOR_Y; y < Math.min(B, p.h - p.oy, 470); y++) {
            const near = Math.min(1, (470 - y) / 130);
            const g = 100 / (y - VANISH);
            const v = 60 * g;
            const row = Math.floor(v / ROW);
            if (mod(v, ROW) < 6000 / (y - VANISH) ** 2)
                continue;
            const far = mod(v, ROW) > ROW - 0.5;
            // A tile at a time: along a row it's one colour, but for its lit edge.
            const wide = tile / g;
            for (let col = Math.max(-4, Math.floor((c.from - 240) / wide)); col < 4 && 240 + col * wide < c.to; col++) {
                const x0 = 240 + col * wide;
                const h = mod(col * 7 + row * 13 + n * 5, 8);
                const on = h < 2 ? 1 : h < 4 ? 0.45 : 0.1;
                // (The floor belongs to the bass.)
                const a = on * (m.on ? 0.16 + 0.55 * m.bass + 0.2 * m.pulse : 0.35) * (0.35 + 0.65 * s) * near;
                const hue = neon[mod(col + row + n, 4)];
                for (let x = Math.max(c.from, Math.ceil(x0 + 1.4)); x < Math.min(c.to, x0 + wide); x++) {
                    const lvl = Math.floor((a + (far || x < x0 + 3 ? 0.12 * s * near : 0)) * 5 + bayer(x, y) * 0.9 * near) / 5;
                    if (lvl > 0)
                        screen(p, x, y, hue, Math.min(0.9, lvl));
                }
            }
        }
    });
    // --- truss, mirror ball, moving lights ---
    const tr = ramp('#7d7896');
    fg.rect(L, 14, R - L, 2, tr[2]);
    fg.rect(L, 25, R - L, 2, tr[1]);
    for (let x = Math.floor(L / 11) * 11; x < R; x += 11) {
        fg.line(x, 16, x + 5, 24, tr[1]);
        fg.line(x + 5, 24, x + 11, 16, tr[2]);
    }
    const heads = [28, 98, 168, 312, 382, 452];
    c.live.push((p, m) => {
        const s = show(m);
        heads.forEach((x, q) => {
            // From the walls in: a wide wash for the bass, a beam for the middle, a pin for the highs.
            const rank = q < 3 ? q : 5 - q;
            const own = m.on ? [m.bass, m.mids, m.highs][rank] : 0.4;
            const aim = swing(m.t + q, rank ? 2 : 4) * (0.35 + 0.4 * m.energy) + (240 - x) / 420;
            const col = neon[mod(q + Math.floor(m.t / 4), 4)];
            if (s > 0.12) {
                const len = 250;
                const ex = x + Math.sin(aim) * len;
                const ey = 34 + Math.cos(aim) * len;
                const w = [34, 21, 8][rank] * (0.8 + 0.4 * own);
                beam(p, [[x - 2, 36], [x + 2, 36], [ex + w, ey], [ex - w, ey]], col, (0.07 + 0.42 * own) * (0.4 + 0.6 * s), 0.8);
            }
            const hd = ramp(mix(hex('#4a4460'), k.amb, 0.25));
            p.rect(x - 1, 26, 3, 5, INK);
            paint(p, blob([[x - 5, 30], [x + 5, 30], [x + 5 + aim * 5, 39], [x - 5 + aim * 5, 39]]), hd, { sh: 2, hi: 1 });
            if (s > 0.12) {
                flat(p, ell(Math.round(x + aim * 5), 39, 3, 2), mix(col, [255, 255, 255], 0.6));
                glowAt(p, x + aim * 5, 40, 16, 13, col, 0.3 + 0.6 * own);
            }
        });
        // The mirror ball turns; flecks cross the room.
        const by = 48;
        // (Its pattern repeats every 1.8 radians: a push ends where it would have been.)
        const push = m.since('ball') < 3 ? 5.4 * (1 - (1 - m.since('ball') / 3) ** 2) : 0;
        p.rect(240, 27, 1, by - 38, INK);
        for (let j = -13; j <= 13; j++)
            for (let i = -13; i <= 13; i++) {
                if (i * i + j * j > 176)
                    continue;
                const lat = Math.floor((j + 14) / 3);
                const lon = Math.floor((Math.asin(Math.max(-1, Math.min(1, i / Math.sqrt(Math.max(1, 177 - j * j))))) + m.clock * 0.5 + push) * 5);
                const h = mod(lat * 7 + lon * 11, 9);
                const light = 0.35 + 0.4 * ((-i - j + 14) / 28);
                let col = mix([40, 36, 66], [226, 230, 250], light + (h - 4) * 0.045);
                if (h === mod(Math.floor(m.clock * 6), 9))
                    col = [255, 255, 255];
                else if (h < 3 && s > 0.2)
                    col = mix(col, neon[h], 0.55);
                if (mod(j + 14, 3) === 0)
                    col = mix(col, INK, 0.35);
                p.set(240 + i, by + j, col);
            }
        // The flecks of light glitter with the highs.
        const f = Math.max(s, time === 'dawn' ? 0.45 : time === 'day' ? 0.4 : 0) * (m.on ? 0.3 + 1.1 * m.highs : 1);
        for (let q = 0; q < 70; q++) {
            const ang = q * 2.399 + m.clock * 0.35;
            const d = 60 + ((q * 53) % 210);
            const x = 240 + Math.cos(ang) * d * 1.25;
            const y = 120 + Math.sin(ang) * d * 0.62;
            if (y > 30 && y < B) {
                const w = y > FLOOR_Y ? 4 : 2;
                for (let i = 0; i < w; i++)
                    for (let j = 0; j < 2; j++)
                        screen(p, x + i, y + j, q % 3 ? [255, 255, 255] : neon[q % 4], Math.min(1, (q % 2 ? 0.3 : 0.55) * f));
            }
        }
        lasers(p, m, s);
        // Lasers on the loud parts.
        const z = level > 0.5 ? Math.max(0, m.energy - 0.45) * 1.8 : 0;
        if (z > 0.05)
            for (const [x, d] of [[72, 1], [408, -1]])
                for (let q = 0; q < 6; q++) {
                    const g = 0.12 + q * 0.13 + 0.14 * swing(m.t);
                    for (let t = 0; t < 330; t++)
                        screen(p, x + d * t, 104 - Math.sin(g) * t * 0.55 + t * 0.22, q % 2 ? [90, 255, 150] : CYAN, z * (0.55 - t / 760) * (0.6 + 0.4 * m.highs));
                }
    });
    /** Banks of lasers: a fan over the crowd, a grid from the floor, and a tunnel from the booth on the loudest parts. */
    function lasers(p, m, s) {
        if (s < 0.3 || !m.on)
            return;
        const ray = (x, y, ang, len, col, a) => {
            const dx = Math.cos(ang);
            const dy = Math.sin(ang);
            for (let t = 0; t < len; t++) {
                const px = x + dx * t;
                const py = y + dy * t;
                if (py < T || py > B || px < L || px > R)
                    break;
                screen(p, px, py, col, a * (1 - (0.7 * t) / len));
            }
        };
        const n = Math.floor(m.t);
        // (Each bank its own part of the song, over a little of its own light.)
        const [low, mid, high] = [m.bass, m.mids, m.highs].map((v) => 0.12 + 0.88 * v);
        // Two sprays of every colour, low either side, crossing overhead: the highs.
        const HUES = [[255, 60, 60], [255, 150, 40], [255, 236, 70], [90, 255, 110], [60, 230, 255], [90, 120, 255], [230, 80, 255]];
        for (const [x, d] of [[128, 1], [352, -1]]) {
            for (let q = 0; q < 15; q++) {
                const g = -Math.PI / 2 + ((q - 7) / 7) * (1.15 + 0.2 * swing(m.t, 4)) + d * 0.12 * swing(m.t, 2);
                ray(x, 178, g, 230, HUES[mod(q + (d > 0 ? n : -n), 7)], 0.72 * s * high * (mod(q + (n >> 1), 3) === 0 ? 1 : 0.6));
            }
            glowAt(p, x, 178, 15, 11, [255, 255, 255], 0.5 * s * high);
        }
        // From either end of the truss, fanning down and crossing over the floor: the middle.
        // (More of them as it builds: the fan closes up and the newest fades in.)
        const fan = 5 + 4 * m.energy;
        for (const [x, d] of [[-8, 1], [488, -1]])
            for (let q = 0; q < fan; q++) {
                const g = 0.32 + (q / fan) * 0.95 + 0.12 * swing(m.t, 2);
                ray(x, 32, d > 0 ? g : Math.PI - g, 320, neon[mod(n >> 2, 4)], 0.68 * s * mid * Math.min(1, fan - q));
            }
        // Up from the floor behind the dancers, swapping sides every four beats: the bass.
        const side = (n >> 2) & 1;
        for (let q = 0; q < 6; q++) {
            const x = side ? 366 + q * 5 : 114 - q * 5;
            ray(x, 210, -Math.PI / 2 + (side ? -1 : 1) * (0.12 + q * 0.13), 210, neon[mod((n >> 2) + 2, 4)], 0.75 * s * low * Math.sin(Math.min(1, Math.max(0.05, mod(m.t, 4) / 4)) * Math.PI) ** 0.5);
        }
        // A cone out of the middle of the screen.
        if (m.energy > 0.7)
            for (let q = 0; q < 16; q++) {
                const g = (q / 16) * Math.PI * 2 + m.t * 0.35;
                ray(240 + Math.cos(g) * 12, 108 + Math.sin(g) * 9, g, 260, q % 2 ? CYAN : a1, 0.6 * s * (0.3 + 0.7 * m.highs));
            }
    }
    // --- people ---
    const rimOf = (q) => ({ ambient: time === 'night' ? [96, 76, 138] : time === 'dusk' ? [126, 116, 176] : k.fig, rim: neon[q % 4], a: time === 'day' ? 0.15 : 0.75, side: q % 2 ? 1 : -1 });
    const tops = ['#e2657a', '#5a9ad0', '#f0c653', '#7a4fd0', '#3fae7a', '#e8e2f0', '#e27a3a', '#d8344e'];
    const skins = ['#f0c8a8', '#8d5636', '#d9a07a', '#5e3a26', '#b97a52'];
    const hairs = ['#2b2333', '#c8662c', '#e0bd6a', '#4a2f22', '#ec7fb2'];
    const dancer = (p, x, y, q, m) => {
        shadow(p, x, y, 10, 0.3);
        const arms = ['up', 'one', 'down', 'up', 'one'][q % 5];
        extra(p, x, y, { top: tops[q % 8], bottom: q % 3 ? '#3b3f5c' : '#6a5a8a', skin: skins[q % 5], hair: hairs[(q * 3) % 5], hairStyle: ['short', 'long', 'bun', 'cap'][q % 4], arms: m.energy > 0.35 ? arms : 'down', shade: rimOf(q) }, m.t + (q % 2), 0.3 + m.energy, m.pace);
    };
    if (time === 'night') {
        c.live.push((p, m) => {
            [[112, 224], [150, 220], [-8, 226], [336, 224], [428, 222], [486, 226], [84, 238], [394, 238], [-26, 240], [512, 238], [18, 234]].sort((a, b) => a[1] - b[1]).forEach(([x, y], q) => dancer(p, x, y, q, m));
        });
        // The front row, dark against the floor, hands going up as it gets loud.
        c.front.push((p, m) => {
            const n = Math.ceil((R - L) / 34);
            for (let q = 0; q < n; q++) {
                const x = Math.round(L + 14 + q * 34 + ((q * 13) % 9));
                if (Math.abs(x - 240) < 46)
                    continue;
                const bob = Math.round(dip(m.t) * 4 * m.energy);
                const y = B - 20 + bob + (q % 3) * 3;
                const dark = [22, 14, 40];
                const rim = neon[q % 4];
                const sil = blob([[x - 17, B + 6], [x - 14, y + 10], [x - 5, y + 6], [x + 5, y + 6], [x + 14, y + 10], [x + 17, B + 6]]).or(ell(x, y - 3, 8, 9));
                const hair = q % 3 === 0 ? sil.or(ell(x, y - 13, 5, 4)) : q % 3 === 1 ? sil.or(ell(x, y - 5, 12, 11)) : sil;
                const up = m.energy > 0.5 && q % 2 === 0;
                const s = up ? hair.or(limb([[x + 11, y + 10], [x + 15, y - 8], [x + 12 + swing(m.t) * 4, y - 26 + bob]], [3.4, 2.8, 2.6])) : hair;
                flat(p, s, dark);
                for (let j = s.y; j < s.y + s.h; j++)
                    for (let i = s.x; i < s.x + s.w; i++)
                        if (s.has(i, j) && !s.has(i, j - 1))
                            screen(p, i, j, rim, 0.75);
            }
        });
    }
    else if (time === 'dusk') {
        c.live.push((p, m) => {
            extra(p, 500, 230, { top: '#2f2a3a', arms: 'fold', hairStyle: 'cap', skin: '#d9a07a', shade: rimOf(1) }, m.t, 0.3, m.pace);
            extra(p, 392, 230, { top: '#5a9ad0', arms: 'glass', hairStyle: 'long', skin: '#8d5636', hair: '#2b2333', shade: rimOf(2) }, m.t + 1, 0.5 * m.energy, m.pace);
            extra(p, 418, 233, { top: '#f0c653', arms: 'down', hairStyle: 'short', skin: '#f0c8a8', hair: '#c8662c', shade: rimOf(3) }, m.t, 0.5 * m.energy, m.pace);
            // Cases still to be unpacked.
            for (const [x, y, w, h] of [[56, 226, 34, 20], [62, 212, 24, 14]]) {
                paint(p, box(x - 30, y + 8, w, h), ramp(mix(hex('#4a4460'), k.amb, 0.3)), { sh: 3, hi: 2 });
                for (const i of [1, w - 4])
                    for (const j of [1, h - 4])
                        p.rect(x - 30 + i, y + 8 + j, 3, 3, [190, 194, 214]);
                p.rect(x - 30 + w / 2 - 4, y + 8 + h / 2, 8, 2, [190, 194, 214]);
            }
        });
    }
    else if (time === 'dawn') {
        c.live.push((p, m) => {
            dancer(p, 420, 238, 1, { ...m, energy: Math.min(0.34, m.energy) });
            dancer(p, 440, 239, 7, { ...m, energy: Math.min(0.34, m.energy) });
            // Balloons that have lost their lift.
            for (const [x, y, col] of [[92, 238, a1], [106, 243, PINK], [512, 256, a2]]) {
                shadow(p, x, y + 8, 7, 0.25);
                const b = y - Math.round(2 * m.dip * m.bass);
                paint(p, ell(x, b, 7, 8), ramp(mix(col, k.amb, 0.2)), { sh: 3, hi: 2 });
                p.rect(x - 1, b + 9, 2, 1, ramp(col)[1]);
            }
        });
        const cf = rng(8);
        c.emit.push((p) => {
            for (let q = 0; q < 260; q++) {
                const y = FLOOR_Y + 3 + cf() ** 0.7 * (B - FLOOR_Y - 4);
                p.rect(L + cf() * (R - L), y, y > 250 ? 3 : 2, y > 250 ? 2 : 1, mix(neon[q % 4], [255, 246, 230], 0.35), 0.9);
            }
            for (const x of [118, 512, -70]) {
                paint(p, blob([[x - 4, 262], [x - 3, 252], [x + 4, 252], [x + 5, 262]]), ramp('#d8344e'), { sh: 1 });
                p.rect(x - 4, 251, 9, 1, [250, 246, 240]);
            }
        });
    }
    else {
        c.live.push((p, m) => {
            extra(p, 410, 246, { top: '#3fae7a', bottom: '#4a5a7a', arms: 'mop', skin: '#d9a07a', hair: '#e0bd6a', hairStyle: 'bun', shade: rimOf(0) }, m.t, 0.5 * m.energy, m.pace);
            const s = swing(m.t) * 5;
            for (let q = 0; q < 30; q++)
                screen(p, 416 + q + s, 248 + (q % 3), [255, 255, 255], 0.3);
            // The bucket and a wet floor sign.
            paint(p, poly([[458, 236], [476, 236], [473, 254], [461, 254]]), ramp('#f0c653'), { sh: 3, hi: 2 });
            p.rect(457, 235, 20, 2, hex('#b8862a'));
            paint(p, poly([[86, 258], [96, 232], [106, 258]]), ramp('#f7d23c'), { sh: 3, hi: 1 });
            p.rect(95, 242, 2, 7, INK);
            p.rect(95, 251, 2, 2, INK);
            // A cable, coiled; a ladder against the wall.
            for (let g = 0; g < 80; g++)
                p.set(-40 + Math.cos(g * 0.3) * (9 + (g % 3)), 258 + Math.sin(g * 0.3) * 3, INK);
        });
        const ld = ramp('#c9a45a');
        for (const x of [484, 498])
            paint(fg, limb([[x, 212], [x - 6, 66]], [1.4, 1.4]), ld, { sh: 1 });
        for (let y = 80; y < 208; y += 12)
            fg.rect(485 - (212 - y) * 0.041, y, 14, 2, ld[1]);
    }
    coats(c, k.amb);
    tall(c, neon);
    podium(c, neon, show, k.show);
    booth(c, neon);
    // Close to: heads of a banquette and a glass on its ledge; on the other side, the velvet rope.
    const { close } = c;
    const [l, r] = [c.edge.l, c.edge.r];
    const seat = ramp('#a8385a');
    for (let q = 0; q < 3; q++)
        paint(close, blob([[l - 8 + q * 28, B + 4], [l - 8 + q * 28, B - 40 + q * 6], [l + 6 + q * 28, B - 50 + q * 6], [l + 20 + q * 28, B - 38 + q * 6], [l + 20 + q * 28, B + 4]]), seat, { sh: 5, hi: 3 });
    for (let q = 0; q < 3; q++)
        close.rect(l + 5 + q * 28, B - 24 + q * 4, 3, 3, hex('#e3ab3a'));
    for (const x of [r - 84, r - 6]) {
        paint(close, box(x - 2, B - 58, 6, 62), ramp('#e3ab3a'), { sh: 2, hi: 1 });
        paint(close, ell(x + 1, B - 62, 6), ramp('#e3ab3a'), { sh: 2, hi: 2 });
    }
    for (let i = 0; i < 74; i++) {
        const y = Math.round(B - 50 + 26 * 4 * (i / 74) * (1 - i / 74));
        for (let j = 0; j < 8; j++)
            close.set(r - 81 + i, y + j, seat[j < 1 || j > 6 ? 0 : j < 3 ? 3 : (i + j) % 7 === 0 ? 1 : 2]);
    }
    // --- light ---
    if (time === 'day' || time === 'dawn') {
        const sun = time === 'day' ? [255, 248, 214] : [255, 176, 170];
        c.lights.push({ x: 536, y: 170, rx: 170, ry: 110, col: sun, a: 0.7 }, { x: 420, y: 190, rx: 160, ry: 110, col: sun, a: 0.4 });
        const high = wins.filter((w) => w > 200 && w < 720).map((x) => sunbeam(c, () => ({ x, w: 40, y: 34, foot: [x - 160, x - 90], end: 292, fade: 0.55, panes: [[0, 13], [14, 26], [27, 40]] }), sun));
        c.live.push((p, m) => {
            for (const light of high)
                light(p, time === 'day' ? 0.28 : 0.3);
            beam(p, [[517, 124], [546, 124], [518, 296], [436, 296]], sun, 0.22, 0.4);
            motes(p, 260, 60, 330, 220, 44, m.clock, sun, m.on ? 0.3 + 0.7 * m.mids : 0.7, 2);
        });
    }
    if (time === 'night' || time === 'dusk') {
        c.lights.push({ x: -136, y: 140, rx: 110, ry: 100, col: a1, a: 0.9 });
        c.lights.push({ x: 240, y: 120, rx: 230, ry: 160, col: time === 'night' ? PINK : [90, 130, 255], a: 0.7 });
        c.lights.push({ x: 560, y: 80, rx: 140, ry: 150, col: CYAN, a: 0.5 });
        // Haze over the floor.
        c.front.push((p, m) => {
            for (let y = 236; y < Math.min(B, 292); y++)
                for (let x = c.from; x < c.to; x++) {
                    const h = 0.5 + 0.3 * Math.sin(x * 0.02 + m.clock * 0.35) + 0.2 * Math.sin(x * 0.051 - m.clock * 0.6 + y * 0.1);
                    const a = h * (1 - Math.abs(y - 266) / 32) * 0.55;
                    if (a > bayer(x, y))
                        screen(p, x, y, time === 'night' ? [190, 90, 220] : [90, 120, 220], 0.16);
                }
        });
    }
}
function stool(p, x, y, amb, upside) {
    const s = ramp(mix(hex('#c8483f'), amb, 0.3));
    const leg = ramp(mix(hex('#9a96ae'), amb, 0.3));
    if (upside) {
        paint(p, box(x - 9, y - 5, 19, 5), s, { sh: 1 });
        for (const d of [-7, 6])
            paint(p, limb([[x + d, y - 5], [x + d * 1.2, y - 28]], [1, 1]), leg, { sh: 0, line: false });
        p.rect(x - 8, y - 18, 17, 1, leg[1]);
        return;
    }
    for (const d of [-7, 6])
        paint(p, limb([[x + d * 0.8, y - 30], [x + d * 1.3, y]], [1, 1]), leg, { sh: 0, line: false });
    p.rect(x - 8, y - 12, 17, 1, leg[1]);
    paint(p, box(x - 9, y - 34, 19, 5), s, { sh: 1, hi: 1 });
}
/** Coat check, far left: a hatch in the wall, everyone's coats on a rail that shuffles along. */
function coats(c, amb) {
    const { fg } = c;
    const x = -262;
    const late = c.time === 'night' || c.time === 'dusk';
    c.touch.push({ id: 'coats', kind: 'poke', x, y: 86, w: 62, h: 122 });
    paint(fg, box(x - 3, 98, 68, 86), ramp('#2f2842'), { sh: 3, hi: 1 });
    fg.rect(x + 2, 103, 58, 74, hex('#2a2038'));
    paint(fg, box(x - 7, 176, 76, 6), ramp('#b98a5a'), { sh: 2, hi: 1 });
    paint(fg, box(x + 4, 84, 54, 13), ramp('#2a2438'), { sh: 1, hi: 1 });
    if (late)
        c.lights.push({ x: x + 31, y: 150, rx: 74, ry: 62, col: [255, 206, 140], a: 1 });
    const cols = ['#8a5a3c', '#3f5a8a', '#c8a05a', '#5a4a5a', '#a83a4a', '#4a7a5a', '#d8cbb0'];
    c.live.push((p, m) => {
        const s = m.since('coats');
        bigText(p, x + 11, 86, 'COATS', late ? mix([255, 190, 110], [255, 255, 255], 0.5 * m.pulse) : mix([200, 160, 130], amb, 0.2), 2);
        if (late)
            glowAt(p, x + 31, 91, 44, 16, [255, 190, 110], 0.4);
        p.rect(x + 2, 110, 58, 1, [170, 166, 190]);
        // (The rail runs a whole number of coats along, so it ends where it would have been.)
        const go = s < 3 ? 84 * (1 - (1 - s / 3) ** 2) : 0;
        const few = c.time === 'day' || c.time === 'dawn' ? 3 : 7;
        for (let q = 0; q < few; q++) {
            const at = mod(q * 12 + go, 84) - 10;
            const u = Math.round(x + at);
            const w = ramp(mix(hex(cols[q]), amb, late ? 0.15 : 0.1));
            for (let j = 0; j < 46; j++) {
                const h = j < 6 ? 2 + j * 0.6 : 5.5 + j * 0.03;
                for (let i = -Math.round(h); i <= h; i++)
                    if (u + i > x + 1 && u + i < x + 60)
                        p.set(u + i, 113 + j, i === -Math.round(h) || i >= h - 0.6 || j === 45 ? w[0] : i > 2 ? w[1] : i < -2 ? w[3] : w[2]);
            }
            if (u > x + 2 && u < x + 58) {
                p.rect(u, 110, 1, 3, [200, 196, 214]);
                p.rect(u - 1, 128, 3, 4, [240, 230, 200]);
            }
        }
        // A bell, a saucer of tickets.
        paint(p, blob([[x + 8, 176], [x + 9, 171], [x + 13, 169], [x + 17, 171], [x + 18, 176]]), ramp(mix(hex('#e3ab3a'), amb, 0.2)), { sh: 1, hi: 1 });
        p.rect(x + 12, 166 + (s < 0.2 ? 1 : 0), 3, 2, [255, 236, 170]);
        p.rect(x + 42, 174, 12, 2, [214, 210, 226]);
        p.rect(x + 45, 172, 6, 2, [240, 140, 150]);
    });
}
/** A tall table between the bar and the floor, with two drinks on it. */
function tall(c, neon) {
    const { fg } = c;
    const x = -58;
    shadow(fg, x, 264, 13, 0.3);
    paint(fg, limb([[x, 262], [x, 228]], [1.8, 1.8]), ramp('#8a84a0'), { sh: 1, hi: 1 });
    paint(fg, ell(x, 263, 11, 3), ramp('#5a5272'), { sh: 1, hi: 1 });
    paint(fg, ell(x, 226, 18, 5), ramp('#5a4a6a'), { sh: 2, hi: 1 });
    if (c.time !== 'day')
        c.lights.push({ x, y: 230, rx: 50, ry: 44, col: [255, 180, 110], a: 1.1 });
    c.live.push((p, m) => {
        // A candle in a glass; the drinks jump with the bass.
        if (c.time === 'day')
            return;
        const j = Math.round(2 * m.pulse * m.bass);
        p.rect(x - 2, 219, 5, 6, [255, 190, 110]);
        p.rect(x - 1, 217 + (Math.floor(m.clock * 7) % 2), 2, 3, [255, 246, 200]);
        glowAt(p, x, 220, 30, 22, [255, 180, 100], 0.55);
        for (const [u, col] of [[-11, neon[0]], [9, neon[1]]]) {
            p.rect(x + u, 217 - j, 5, 7, mix(col, [255, 255, 255], 0.25), 0.9);
            p.rect(x + u, 215 - j, 5, 2, [230, 236, 250], 0.7);
        }
    });
}
/** A podium right of the floor, somebody up on it in a column of light. */
function podium(c, neon, show, usual) {
    const { fg, pal } = c;
    const x = 612;
    c.touch.push({ id: 'podium', kind: 'poke', x: x - 24, y: 150, w: 48, h: 100 });
    shadow(fg, x, 252, 30, 0.34);
    paint(fg, box(x - 24, 222, 49, 28), ramp('#3b3448'), { sh: 4, hi: 1 });
    paint(fg, ell(x, 222, 26, 6), ramp(mix(pal.accent, hex('#5a5272'), 0.6)), { sh: 1, hi: 2 });
    c.live.push((p, m) => {
        const s = m.since('podium');
        const go = s < 4 ? 1 - s / 4 : 0;
        const a = Math.min(1, Math.max(show(m), go));
        const col = neon[mod(Math.floor(m.t), 4)];
        // Lights chasing round its side.
        for (let q = 0; q < 9; q++)
            for (const y of [231, 240])
                p.rect(x - 21 + q * 5, y, 3, 3, a > 0.12 && mod(q - Math.floor(m.t * 2) + (y > 235 ? 1 : 0), 3) === 0 ? mix(col, [255, 255, 255], 0.3) : [58, 50, 78]);
        if (a > 0.12) {
            beam(p, [[x - 5, 28], [x + 5, 28], [x + 26, 224], [x - 26, 224]], col, (0.22 + 0.2 * m.pulse) * a, 0.5);
            glowAt(p, x, 222, 46, 16, col, 0.6 * a);
        }
        if (usual > 0.5 || go)
            extra(p, x + Math.round(sway(m.t, m.pace) * 3 * m.energy), 217 + Math.round(3 * m.dip), { top: '#f4f0ea', bottom: '#d8344e', skin: '#8d5636', hair: '#ec7fb2', hairStyle: 'bun', arms: m.energy > 0.3 || go ? 'up' : 'one', shade: { ambient: [176, 156, 206], rim: col, a: 0.85, side: 1 } }, m.t, 0.4 + 0.6 * Math.max(m.energy, go), m.pace);
    });
}
/** A corner booth, far right: buttoned velvet, a low lamp, someone sitting this one out. */
function booth(c, neon) {
    const { fg } = c;
    const x = 690;
    const late = c.time === 'night' || c.time === 'dusk';
    const seat = ramp('#a8385a');
    shadow(fg, x, 252, 46, 0.3);
    paint(fg, blob([[x - 44, 236], [x - 44, 194], [x - 34, 184], [x + 34, 184], [x + 44, 194], [x + 44, 236]], 4), seat, { sh: 4, hi: 2 });
    for (let q = 0; q < 5; q++) {
        fg.line(x - 28 + q * 14, 190, x - 28 + q * 14, 222, seat[1]);
        for (const y of [198, 212])
            fg.rect(x - 35 + q * 14 + 6, y, 2, 2, hex('#e3ab3a'));
    }
    paint(fg, box(x - 48, 224, 97, 14), seat, { sh: 3, hi: 2 });
    paint(fg, box(x - 46, 238, 93, 12), ramp('#5a2a44'), { sh: 2, hi: 0 });
    c.touch.push({ id: 'booth', kind: 'poke', x: x - 46, y: 174, w: 92, h: 78 });
    if (late)
        c.lights.push({ x, y: 200, rx: 84, ry: 56, col: [255, 176, 110], a: 0.9 });
    const amb = c.figure.ambient;
    c.live.push((p, m) => {
        const t = (v) => v.map((q, i) => (q * Math.min(255, amb[i])) / 255);
        const s = m.since('booth');
        if (c.time !== 'day') {
            // Seen to the waist, head going to the song; they look up and wave if you touch.
            const l = { top: '#3fae7a', bottom: '#4a4e70', skin: '#d9a07a', hair: '#2b2333', hairStyle: 'long', arms: s < 3 ? 'one' : 'glass', shade: { ambient: amb, rim: neon[0], a: 0.6, side: -1 } };
            extra(p, x - 16, 238 + Math.round(m.dip), l, s < 3 ? m.clock * 3 : m.t, 0.3 * m.energy);
        }
        // The table's cloth comes down to the floor.
        const cloth = ramp(t(hex('#5a4a86')));
        paint(p, blob([[x - 36, 232], [x + 34, 232], [x + 38, 254], [x + 26, 251], [x + 14, 256], [x, 252], [x - 14, 256], [x - 27, 251], [x - 40, 254]], 4), cloth, { sh: 4, hi: 1 });
        paint(p, ell(x - 1, 232, 36, 5), cloth, { sh: 0, hi: 2 });
        p.rect(x - 8, 223, 5, 8, mix(neon[1], [255, 255, 255], 0.3), 0.9);
        paint(p, box(x + 16, 222, 4, 10), ramp(t(hex('#e3ab3a'))), { sh: 1 });
        paint(p, poly([[x + 9, 223], [x + 13, 212], [x + 24, 212], [x + 28, 223]]), ramp(late ? '#ffb070' : t(hex('#d8885a'))), { sh: late ? 0 : 2, hi: 1 });
        if (late)
            glowAt(p, x + 18, 220, 36, 26, [255, 180, 110], 0.55 + 0.1 * m.pulse);
    });
}
