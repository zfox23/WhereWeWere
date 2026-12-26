/**
 * Band Class art — pieces rooms are built from: skies by the hour with a sun
 * or moon to touch, clouds, hills, trees, water, windows, lamps and
 * furniture. Each room mixes its own from these.
 */
import { Px, hex, mix, rng } from '../pixel';
import { bayer, ditherSky } from './canvas';
import { newHeaven, skyPainted } from './heavens';
import { swing } from './dance';
import { INK, blob, box, ell, flat, glowAt, limb, mod, paint, poly, ramp } from './stage';
export const HOURS = {
    dawn: { sky: ['#4a4684', '#94679f', '#e58a98', '#fbb98f', '#ffe6b4'], cloud: '#f2aaa8', far: '#a989b0', amb: [214, 184, 198], fig: [242, 220, 224], rim: [255, 200, 150], rimA: 0.5, side: -1, sun: [255, 206, 160] },
    day: { sky: ['#3f86d8', '#6fb1ea', '#a9d8f4', '#e2f3f6'], cloud: '#f4f8fb', far: '#8fb4d2', amb: [255, 252, 246], fig: [255, 253, 248], rim: [255, 250, 226], rimA: 0.3, side: 1, sun: [255, 246, 208], high: true },
    dusk: { sky: ['#2a2360', '#6a3a8a', '#c4507f', '#f6825f', '#ffcb78'], cloud: '#a8487e', far: '#6e4680', amb: [186, 136, 156], fig: [230, 190, 194], rim: [255, 156, 90], rimA: 0.65, side: 1, sun: [255, 160, 90] },
    night: { sky: ['#070a24', '#101542', '#1f2a64', '#3a4a8c'], cloud: '#2c2f66', far: '#232a5c', amb: [84, 92, 150], fig: [176, 178, 220], rim: [170, 196, 255], rimA: 0.5, side: 1, sun: [150, 170, 240] },
};
/** Set the light of an outdoor room for its hour; returns the hour's colours. */
export function daylight(c, over = {}) {
    const h = { ...HOURS[c.time], ...over };
    c.ambient = h.amb;
    c.figure = { ambient: h.fig, rim: { col: h.rim, a: h.rimA, side: h.side } };
    return h;
}
/** Light for an indoor room: its own by hour, with `sun` through the windows at (x, y). */
export function indoorLight(c, amb, opts = {}) {
    const h = HOURS[c.time];
    c.ambient = amb[c.time];
    const lift = (v) => Math.min(255, v * 0.45 + 140);
    const a = amb[c.time];
    c.figure = {
        ambient: opts.fig?.[c.time] ?? [lift(a[0]), lift(a[1]), lift(a[2])],
        rim: { col: opts.rim?.[c.time] ?? h.rim, a: c.time === 'day' ? 0.35 : 0.55, side: opts.side ?? -1 },
    };
    return h;
}
export const isDark = (t) => t === 'night' || t === 'dusk';
/**
 * A sky in x..x+w, y..y+h of the background, with stars, clouds, and a sun or
 * moon (touch it to move the hour on), which `arc` says the way of: across
 * the whole of it, unless told.
 */
export function sky(c, x, y, w, h, o = {}) {
    const { bg, time } = c;
    const k = o.hour ?? HOURS[time];
    ditherSky(bg, x, y, w, h, k.sky.map(hex), 16);
    const r = rng(c.seed + Math.round(x) + 5);
    if (time !== 'day') {
        const n = ((o.stars ?? 1) * (time === 'night' ? 1 : 0.25) * w * h) / 420;
        for (let i = 0; i < n; i++) {
            const sx = x + r() * w;
            const v = r() ** 1.3;
            const a = (time === 'night' ? 1 : 0.6) * (1 - v * 0.9);
            bg.set(sx, y + v * h * 0.85, i % 9 ? [228, 228, 255] : [255, 226, 180], a);
            if (i % 29 === 0 && time === 'night')
                for (const [a1, b1] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
                    bg.set(sx + a1, y + v * h * 0.85 + b1, [190, 190, 255], 0.4);
        }
    }
    const R = o.r ?? 13;
    if (!c.fixed) {
        // Drawn as it goes, once everything else is known.
        const wide = w > 300;
        c.heaven ??= newHeaven(bg, { x0: wide ? 56 : x - w * 0.1, x1: wide ? 424 : x + w * 1.1, hz: y + h, top: wide ? y + h - 36 : h * 0.76, ...o.arc }, R);
        skyPainted(c.heaven, bg, x, y, w, h, true);
    }
    const at = o.sun ?? [x + w * 0.74, y + h * (time === 'day' ? 0.24 : time === 'night' ? 0.28 : 0.62)];
    if (c.fixed && time === 'night') {
        glowAt(bg, at[0], at[1], R * 4, R * 4, [120, 130, 220], 0.55);
        paint(bg, ell(Math.round(at[0]), Math.round(at[1]), R), ramp('#efe8d2'), { sh: Math.round(R / 3), hi: 0, line: false });
        if (R > 8)
            for (const [a, b, q] of [[-5, -3, 3], [4, 5, 2], [3, -6, 1]])
                flat(bg, ell(Math.round(at[0]) + a, Math.round(at[1]) + b, q), hex('#cfc5b4'));
    }
    else if (c.fixed) {
        glowAt(bg, at[0], at[1], R * (time === 'day' ? 5 : 9), R * (time === 'day' ? 5 : 6), time === 'day' ? [255, 246, 208] : k.sun, 0.85);
        flat(bg, ell(Math.round(at[0]), Math.round(at[1]), Math.round(R * (time === 'day' ? 0.85 : 1.25))), [255, 250, 224]);
    }
    const reach = Math.max(R + 6, 16);
    c.touch.push({ id: 'sky', kind: 'sky', x: at[0] - reach, y: at[1] - reach, w: reach * 2, h: reach * 2 });
    const n = o.clouds ?? Math.max(1, Math.round(w / 170));
    for (let i = 0; i < n; i++)
        cloud(bg, x + ((i + 0.3 + r() * 0.4) / n) * w, y + h * (0.16 + r() * 0.3), 9 + r() * 8, k, i + c.seed);
    if (c.heaven)
        skyPainted(c.heaven, bg, x, y, w, h, false);
}
export function cloud(p, x, y, s, h, seed) {
    const q = rng(seed * 13 + 3);
    const parts = Array.from({ length: 6 }, (_, i) => ell(Math.round(x + (i - 2.5) * s * 0.78), Math.round(y - q() * s * 0.45 - (i > 0 && i < 5 ? s * 0.3 : 0)), Math.round(s * (0.42 + q() * 0.4))));
    const all = parts.reduce((a, b) => a.or(b)).and((_, yy) => yy <= y + s * 0.18);
    paint(p, all, ramp(h.cloud), { sh: Math.round(s * 0.4), hi: 1, line: false, dx: 0.3, dy: h.high ? 0.9 : -0.8 });
}
/** Rolling land along the background, from `y` (its average top) down to `to`. */
export function hills(p, L, R, y, to, amp, col, seed, side, texture = 0.25) {
    const r = ramp(col);
    for (let x = L; x < R; x++) {
        const top = Math.round(y - amp * (0.5 * Math.sin(x * 0.012 + seed) + 0.3 * Math.sin(x * 0.031 + seed * 2.3) + 0.14 * Math.sin(x * 0.09 + seed)));
        const rise = Math.cos(x * 0.012 + seed) * side > 0;
        for (let j = top; j < to; j++) {
            const d = j - top;
            p.set(x, j, d < 2 ? r[3] : (rise ? d < amp * 0.8 : d > amp * 1.6) && bayer(x, j) < texture + 0.35 ? (rise ? r[3] : r[1]) : r[2]);
        }
    }
}
/** A conifer. */
export function pine(p, x, y, h, col, snow = false, lean = 0) {
    const g = ramp(col);
    p.rect(x - 1, y - h * 0.1, 3, h * 0.12, hex('#5a3d30'));
    const n = Math.max(3, Math.round(h / 14));
    for (let t = n - 1; t >= 0; t--) {
        const top = y - h + (t * h * 0.8) / n;
        const w = h * (0.1 + (0.2 * (t + 1)) / n);
        const off = lean * (1 - t / n) ** 2;
        const pts = [[x + off, top - h * 0.05], [x + w * 0.5 + off * 0.8, top + h * 0.13], [x + w * 0.35, top + h * 0.13], [x + w, top + h * 0.26], [x, top + h * 0.22], [x - w, top + h * 0.26], [x - w * 0.35, top + h * 0.13], [x - w * 0.5 + off * 0.8, top + h * 0.13]];
        paint(p, poly(pts), g, { sh: 3, hi: 1 });
        if (snow)
            p.line(x + off, top - h * 0.05, x - w * 0.6, top + h * 0.16, [244, 248, 255]);
    }
}
/** A round leafy tree. */
export function tree(p, x, y, s, col, trunk = hex('#7a4f38'), seed = 1) {
    const q = rng(seed * 31);
    paint(p, limb([[x, y], [x + 1, y - s * 0.7]], [s * 0.09, s * 0.06]), ramp(trunk), { sh: 1 });
    paint(p, limb([[x, y - s * 0.4], [x + s * 0.2, y - s * 0.65]], [s * 0.04, s * 0.03]), ramp(trunk), { sh: 0 });
    const parts = Array.from({ length: 7 }, (_, i) => ell(Math.round(x + Math.cos(i * 0.9) * s * 0.26), Math.round(y - s * 0.82 + Math.sin(i * 0.9) * s * 0.18), Math.round(s * (0.2 + q() * 0.08))));
    const all = parts.reduce((a, b) => a.or(b));
    const g = ramp(col);
    paint(p, all, g, { sh: Math.round(s * 0.14), hi: 2 });
    for (let i = 0; i < s * 0.7; i++) {
        const a = Math.round(x + (q() - 0.5) * s * 0.9);
        const b = Math.round(y - s * 0.82 + (q() - 0.5) * s * 0.7);
        if (all.has(a - 1, b - 1) && all.has(a + 3, b + 2))
            p.rect(a, b, 2, 1, i % 2 ? g[3] : g[1]);
    }
}
/** Water from y0 to y1, still; `ripples` then moves it. */
export function water(p, x, w, y0, y1, near, far) {
    ditherSky(p, x, y0, w, y1 - y0, [far, mix(far, near, 0.6), near], 8);
    p.rect(x, y0, w, 1, mix(far, [255, 255, 255], 0.35));
}
export function ripples(p, x, w, y0, y1, m, col, glint = null, at) {
    const n = Math.round((w * (y1 - y0)) / 260);
    const roll = m.roll * 2.2;
    for (let k = 0; k < n; k++) {
        const v = ((k * 37) % 100) / 100;
        const y = y0 + 3 + v * v * (y1 - y0 - 4);
        const len = 3 + v * 9;
        const xx = x + mod(k * 53.7 + roll * (1 + v * 3) * (k % 2 ? 1 : -1), w);
        if (at && !at(xx + len, y))
            continue;
        p.rect(xx, y, len, 1, col, 0.35 + 0.35 * v);
    }
    if (glint && (glint.a ?? 1) > 0.04)
        for (let k = 0; k < 46; k++) {
            const v = k / 46;
            const sp = 4 + v * 20;
            if (Math.sin(k * 2.7 + m.clock * 3 + roll) > -0.2 - 0.6 * m.highs)
                p.rect(glint.x + Math.sin(k * 12.9) * sp - 2, y0 + 1 + v * (y1 - y0 - 2), 3 + v * 5, 1, glint.col, 0.75 * (glint.a ?? 1));
        }
}
/** Birds: a few gliding across by day. */
export function birds(c, y, n = 4, col = [70, 74, 100]) {
    if (c.time === 'night')
        return;
    c.liveBg.push((p, m) => {
        for (let k = 0; k < n; k++) {
            const x = c.L + mod(m.clock * (9 + k * 2) + k * 90, c.R - c.L + 60) - 30;
            const yy = y + Math.sin(m.clock * 0.7 + k * 2) * 5 + (k % 3) * 7;
            const f = Math.floor(m.clock * 4 + k) % 3;
            p.line(x - 4, yy - (f === 0 ? 2 : f === 1 ? 0 : -1), x, yy, col);
            p.line(x, yy, x + 4, yy - (f === 0 ? 2 : f === 1 ? 0 : -1), col);
        }
    });
}
/** A hole in the foreground with the outside behind it, framed; blinds or curtains can be drawn by touching them. */
export function window_(c, x, y, w, h, frame, o = {}) {
    const { fg } = c;
    // Cut the glass out.
    for (let j = Math.round(y + fg.oy); j < y + h + fg.oy; j++) {
        for (let i = Math.round(x + fg.ox); i < x + w + fg.ox; i++)
            if (i >= 0 && j >= 0 && i < fg.w && j < fg.h)
                fg.data[(j * fg.w + i) * 4 + 3] = 0;
    }
    const r = ramp(frame);
    for (const [a, b, ww, hh] of [[x - 5, y - 5, w + 10, 6], [x - 5, y + h - 1, w + 10, 6], [x - 5, y - 5, 6, h + 10], [x + w - 1, y - 5, 6, h + 10]])
        paint(fg, box(a, b, ww, hh), r, { sh: 1, hi: 1 });
    const [bx, by] = o.bars ?? [1, 1];
    for (let k = 1; k <= bx; k++)
        paint(fg, box(Math.round(x + (w * k) / (bx + 1)) - 1, y, 3, h), r, { sh: 1, hi: 0 });
    for (let k = 1; k <= by; k++)
        paint(fg, box(x, Math.round(y + (h * k) / (by + 1)) - 1, w, 3), r, { sh: 1, hi: 0 });
    if (o.sill !== false)
        paint(fg, box(x - 9, y + h + 4, w + 18, 5), r, { sh: 2, hi: 1 });
}
/** Curtains either side of a window; touch them to draw or open them. */
export function curtains(c, id, x, y, w, h, col) {
    const open = c.is(id);
    const amb = c.ambient;
    const r = ramp(col.map((v, i) => Math.min(255, (v * (amb[i] + 50)) / 255)));
    c.touch.push({ id, kind: 'flip', x: x - 14, y: y - 12, w: 26, h: h + 26 }, { id, kind: 'flip', x: x + w - 12, y: y - 12, w: 26, h: h + 26 });
    c.live.push((p, m) => {
        // Swing across when touched, and stir with the song.
        const s = Math.min(1, m.since(id) / 0.5);
        const k = open ? 1 - s : s;
        const cover = (0.2 + 0.32 * (Number.isFinite(k) ? k : open ? 0 : 1)) * w;
        const stir = Math.sin(m.clock * 0.9) + (m.on ? swing(m.t) * 0.9 : 0);
        for (const q of [-1, 1]) {
            const e = q < 0 ? x - 10 : x + w + 10;
            const d = -q;
            const s1 = poly([[e, y - 9], [e + d * (cover + 10), y - 9], [e + d * (cover + 6 + stir), y + h + 11], [e, y + h + 11]]);
            paint(p, s1, r, { sh: 3, hi: 1 });
            for (let i = 6; i < cover + 6; i += 7)
                p.line(e + d * i, y - 8, e + d * (i * 0.94 + stir * (i / cover)), y + h + 9, i % 2 ? r[1] : r[3]);
        }
        p.rect(x - 16, y - 12, w + 33, 3, [90, 60, 52]);
    });
}
/** A lamp that can be switched: a floor lamp, a desk lamp, or hanging. */
export function lamp(c, id, x, y, kind, shade, o = {}) {
    const fg = o.near ? c.near : c.fg;
    const on = c.is(id, o.on ?? isDark(c.time));
    const top = kind === 'floor' ? y - 74 : kind === 'table' ? y - 26 : y;
    const metal = ramp('#5b5068');
    if (kind === 'floor') {
        paint(fg, box(x - 7, y - 3, 15, 3), metal, { sh: 1 });
        fg.rect(x, top + 10, 1, 64, metal[1]);
        fg.rect(x + 1, top + 10, 1, 64, metal[3]);
    }
    else if (kind === 'table') {
        paint(fg, blob([[x - 4, y], [x - 5, y - 6], [x, y - 11], [x + 5, y - 6], [x + 4, y]]), ramp(mix(shade, [120, 90, 110], 0.4)), { sh: 1 });
    }
    else if (!c.outdoors)
        fg.line(x, c.T, x, top - 4, INK);
    else
        fg.line(x, top - 9, x, top - 4, INK);
    const cone = kind === 'hang' ? poly([[x - 11, top + 5], [x - 4, top - 5], [x + 4, top - 5], [x + 11, top + 5]]) : poly([[x - 11, top + 13], [x - 7, top], [x + 7, top], [x + 11, top + 13]]);
    paint(fg, cone, ramp(shade), { sh: 3, hi: 1 });
    const ly = kind === 'hang' ? top + 6 : top + 13;
    c.touch.push({ id, kind: 'flip', x: x - 13, y: top - 7, w: 27, h: kind === 'hang' ? 18 : y - top + 7 });
    if (!on)
        return;
    c.lights.push({ x, y: ly + 12, rx: o.rx ?? 110, ry: o.ry ?? 100, col: [255, 198, 116], a: o.a ?? 1.1 });
    (o.near ? c.emitNear : c.emit).push((p) => {
        if (kind === 'hang')
            p.rect(x - 8, top + 4, 17, 2, [255, 246, 208]);
        else
            flat(p, cone, mix(shade, [255, 238, 184], 0.72));
    });
    c.live.push((p, m) => glowAt(p, x, ly, 34, 30, [255, 198, 120], 0.4 + 0.18 * m.pulse));
}
/** A box of shelves filled with books, records and the odd thing. */
export function shelves(p, x, y, w, rows, rowH, wood, cols, seed) {
    const r = rng(seed);
    paint(p, box(x, y, w, rows * rowH + 6), ramp(wood), { sh: 3, hi: 1 });
    for (let j = 0; j < rows; j++) {
        const yy = y + 4 + j * rowH;
        p.rect(x + 4, yy, w - 8, rowH - 4, ramp(wood)[0]);
        for (let u = x + 5; u < x + w - 6;) {
            const bw = 2 + Math.floor(r() * 4);
            const bh = Math.floor(rowH * (0.5 + r() * 0.3));
            const what = r();
            if (u + bw > x + w - 5)
                break;
            if (what < 0.04 && u + 9 < x + w - 5) {
                paint(p, ell(u + 4, yy + rowH - 9, 4), ramp(cols[Math.floor(r() * cols.length)]), { sh: 1 });
                u += 10;
                continue;
            }
            if (what > 0.1) {
                const c = ramp(cols[Math.floor(r() * cols.length)]);
                p.rect(u, yy + rowH - 4 - bh, bw, bh, c[2]);
                p.rect(u, yy + rowH - 4 - bh, 1, bh, c[3]);
                if (bw > 2) {
                    p.rect(u + bw - 1, yy + rowH - 4 - bh, 1, bh, c[1]);
                    p.rect(u + 1, yy + rowH - 4 - bh + 3, bw - 2, 1, c[4]);
                }
            }
            u += bw;
        }
    }
}
export const BOOKS = ['#b8433a', '#3f6f8a', '#d9a13f', '#5a8a5c', '#7a4f8f', '#d8cbb0', '#8a5a3c'].map(hex);
/** A chair, side on or facing. */
export function table(p, x, y, w, h, wood) {
    const r = ramp(wood);
    for (const u of [x + 3, x + w - 7])
        paint(p, box(u, y - h + 4, 4, h - 4), r, { sh: 1 });
    paint(p, box(x, y - h, w, 5), r, { sh: 2, hi: 1 });
}
/** A cat with its own opinions: naps, keeps time with its tail, jumps when petted. */
export function cat(c, id, x, y, col, d = 1, layer = 'live') {
    c.touch.push({ id, kind: 'poke', x: x - 18, y: y - 28, w: 34, h: 32 });
    const amb = c.figure.ambient;
    const k = ramp(col.map((v, i) => (v * amb[i]) / 255));
    // (Once woken it takes a quieter part to settle again, so it isn't up and down at the threshold.)
    let up = false;
    c[layer].push((p, m) => {
        const s = m.since(id);
        up = m.energy > (up ? 0.22 : 0.35);
        const hop = s < 0.45 ? Math.round(12 * Math.sin((s / 0.45) * Math.PI)) : 0;
        const awake = up || s < 6;
        const yy = y - hop;
        const tail = swing(m.t) * (m.on ? 4 : 1.5);
        for (let i = -11; i <= 11; i++)
            p.set(x + i, y + 1, [14, 8, 28], 0.3);
        if (!awake) {
            paint(p, blob([[x - 14, yy], [x - 13, yy - 8], [x, yy - 11], [x + 13, yy - 7], [x + 14, yy]]), k, { sh: 3, hi: 1 });
            paint(p, ell(Math.round(x + d * 9), yy - 5, 6, 5), k, { sh: 1, hi: 1 });
            for (const q of [-1, 1])
                paint(p, poly([[x + d * 9 + q * 5, yy - 8], [x + d * 9 + q * 5, yy - 14], [x + d * 9 + q, yy - 10]]), k, { sh: 0, hi: 0 });
            p.rect(x + d * 9 - 3, yy - 5, 2, 1, INK);
            p.rect(x + d * 9 + 2, yy - 5, 2, 1, INK);
            const a = mod(m.clock * 0.4, 1);
            p.text(x + d * (14 + a * 6) - 1, yy - 16 - a * 10, 'Z', [240, 236, 246], 1 - a);
            return;
        }
        paint(p, limb([[x - d * 6, yy - 2], [x - d * 13, yy - 5], [x - d * 13 + tail, yy - 15]], [2, 1.7, 1.3]), k, { sh: 1 });
        paint(p, blob([[x - 8, yy], [x - 7, yy - 9], [x, yy - 13], [x + 7, yy - 9], [x + 8, yy]]), k, { sh: 2, hi: 1 });
        const hx = x + d * 2;
        const hy = yy - 16 + (m.on ? Math.round(1.4 * m.pulse) : 0);
        paint(p, ell(hx, hy, 8, 6), k, { sh: 2, hi: 1 });
        for (const q of [-1, 1])
            paint(p, poly([[hx + q * 7, hy - 3], [hx + q * 6, hy - 11], [hx + q, hy - 5]]), k, { sh: 0, hi: 0 });
        const blink = mod(m.clock, 5) < 0.2 || (s > 0.45 && s < 2);
        for (const q of [-4, 3])
            p.rect(hx + q, hy - 1, 2, blink ? 1 : 3, blink ? INK : hex('#ffe26b'));
        p.set(hx, hy + 2, hex('#e2788e'));
    });
}
/** A dog: lies about, sits up and wags for a loud part or a pat. */
export function dog(c, id, x, y, col, collar) {
    c.touch.push({ id, kind: 'poke', x: x - 38, y: y - 34, w: 78, h: 38 });
    const amb = c.figure.ambient;
    const tint = (v) => v.map((q, i) => (q * amb[i]) / 255);
    const d = ramp(tint(col));
    const ear = ramp(tint(mix(col, [90, 50, 36], 0.55)));
    let up = false;
    c.live.push((p, m) => {
        const s = m.since(id);
        up = m.energy > (up ? 0.36 : 0.5);
        const awake = up || s < 5;
        const hop = s < 0.5 ? Math.round(8 * Math.sin((s / 0.5) * Math.PI)) : 0;
        const wag = s < 5 ? Math.sin(m.clock * 18) * 5 : awake ? swing(m.t, 0.5) * 5 : 0;
        const yy = y - hop;
        const br = Math.sin(m.clock * 1.6) * 0.8;
        for (let i = -30; i <= 30; i++)
            p.set(x + i, y + 1, [14, 8, 28], 0.35);
        paint(p, limb([[x + 22, yy - 5], [x + 31, yy - 6 - (awake ? 6 : 0)], [x + 36, yy - 3 - (awake ? 14 : 0) + wag]], [3, 2.6, 1.5]), d, { sh: 1 });
        paint(p, blob([[x - 18, yy], [x - 19, yy - 11], [x - 6, yy - 16 - br], [x + 14, yy - 16 - br], [x + 25, yy - 8], [x + 23, yy]]), d, { sh: 4, hi: 2 });
        paint(p, limb([[x - 12, yy - 2], [x - 30, yy - 1]], [3, 2.6]), d, { sh: 1 });
        const hy = awake ? yy - 22 + 1.5 * m.pulse : yy - 9;
        const hx = x - 23;
        if (awake)
            paint(p, limb([[x - 12, yy - 10], [hx + 2, hy + 4]], [7, 6]), d, { sh: 2 });
        paint(p, blob([[hx - 14, hy + 3], [hx - 12, hy - 2], [hx - 5, hy - 8], [hx + 5, hy - 8], [hx + 9, hy], [hx + 5, hy + 7], [hx - 10, hy + 7]]), d, { sh: 3, hi: 1 });
        paint(p, blob([[hx + 2, hy - 8], [hx + 9, hy - 5], [hx + 10, hy + 7], [hx + 4, hy + 7]]), ear, { sh: 1 });
        p.rect(hx - 15, hy + 1, 3, 3, INK);
        p.rect(hx - 6, hy - 2, awake ? 2 : 3, awake ? 3 : 1, INK);
        if (awake)
            p.rect(hx - 10, hy + 6, 3, 4, hex('#e2788e'));
        p.rect(hx + 1, hy + 7, 9, 2, collar);
        if (!awake)
            for (let q = 0; q < 2; q++) {
                const a = mod(m.clock * 0.4 + q * 0.5, 1);
                p.text(hx - 12 - a * 7, hy - 14 - a * 14, 'Z', [240, 236, 246], 1 - a);
            }
    });
}
/** Someone behind a counter or in a seat: seen from the chest up when `y` is below the ledge. */
export function steam(p, x, y, m, a) {
    for (let q = 0; q < 6; q++) {
        const age = mod(m.clock * 0.35 + q / 6, 1);
        const r = 1.5 + age * 5;
        const cx = x + Math.sin(age * 5 + q) * 4 * age + age * 7;
        const cy = y - age * 28;
        // (Thinner as it goes, and soft at its edges: in a pattern of whole pixels it would sparkle.)
        const thick = a * Math.min(1, (1 - age) * 0.8 + 0.06) * Math.min(1, age * 8);
        for (let j = Math.floor(cy - r); j <= cy + r + 1; j++)
            for (let i = Math.floor(cx - r); i <= cx + r + 1; i++) {
                const edge = r + 0.5 - Math.hypot(i - cx, j - cy);
                if (edge > 0)
                    p.set(i, j, [236, 232, 244], thick * Math.min(1, edge));
            }
    }
}
/** A sleeper's Z, floating up and away. */
export function snooze(p, x, y, clock) {
    const a = mod(clock * 0.45, 1);
    p.text(Math.round(x + a * 8), Math.round(y - a * 14), 'Z', [240, 236, 246], 0.9 * (1 - a));
}
/** Words big enough to read, in the 3×5 font at `k` times. */
export function bigText(p, x, y, s, c, k, a = 1) {
    const t = new Px(Math.max(1, s.length * 4), 5);
    t.text(0, 0, s, [1, 1, 1]);
    for (let j = 0; j < 5; j++)
        for (let i = 0; i < t.w; i++)
            if (t.data[(j * t.w + i) * 4 + 3])
                p.rect(x + i * k, y + j * k, k, k, c, a);
}
