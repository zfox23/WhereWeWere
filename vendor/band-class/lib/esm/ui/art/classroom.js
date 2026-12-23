/**
 * Band Class art — the band room, with everyone in it: chalkboard,
 * instrument lockers, shelves, posters and amps, lit by the hour it really is
 * where the viewer is, always. The wall fills up with
 * more of the room as it widens; the students stand on the floor in rows,
 * guests at the front.
 *
 * A ceiling band (`top`) sits above the wall, under the page's floating
 * header. Seats come back in canvas coordinates, so the page can put names
 * under them and know what the cursor is over.
 */
import { Px, hex, mix, rng, textWidth } from '../pixel';
import { beam, bayer, ditherSky, relight, vivid } from './canvas';
import { swing } from './dance';
import { BODY_H, BODY_W, FIG_X, FIG_Y, feelOf, figureFrame, seedOf } from './figure';
import { bigText } from './scenery';
import { INK, blob, box, ell, flat, glowAt, limb, mod, motes, paint, plant, poly, ramp, shadow, wire } from './stage';
/** The least room the scene is drawn for. */
export const ROOM_W = 290;
export const ROOM_H = 290;
export const CORE_FRAME = { w: 480, h: 330, top: 0 };
/** The hour outside, by the viewer's own clock. */
export function hourOf(d) {
    const h = d.getHours() + d.getMinutes() / 60;
    return h < 5 ? 'night' : h < 8 ? 'dawn' : h < 17 ? 'day' : h < 20 ? 'dusk' : 'night';
}
const boardOf = (W) => {
    const w = W < 420 ? Math.max(120, W - 34) : Math.max(200, Math.min(330, Math.round(W * 0.4)));
    return { x: Math.round(W / 2 - w / 2), w };
};
/** The chalkboard's frame, in canvas coordinates (so a page can tell when it's out of view). */
export function boardRect(f) {
    const b = boardOf(f.w);
    return { x: b.x - 7, y: f.top + 18, w: b.w + 14, h: 92 };
}
/** Where the wall meets the floor (from the top of the wall): higher up in a short room, so there's floor to stand on. */
export const wallHeight = (f) => Math.max(150, Math.min(176, 176 - (330 - (f.h - f.top))));
// --- where everyone stands ---------------------------------------------------------
const CELL_W = BODY_W + 10;
const CELL_H = BODY_H + 4;
/** Heads may come up to the board's ledge; when it's tight, over the doodles at its foot (never its words). */
const HEADS = [106, 79];
const MAX_K = 4;
/** Whether `n` people (each `k` times their size) fit, and in rows of how many. */
function rowsFor(n, f, label, k, heads) {
    const perRow = Math.min(n, Math.floor((f.w - 8) / Math.max(CELL_W * k, label.w)));
    if (perRow < 1)
        return null;
    return Math.ceil(n / perRow) * (CELL_H * k + label.h) <= f.h - 2 - f.top - heads ? perRow : null;
}
/**
 * Where everyone stands: guests at the front, then the students in order,
 * in rows on the floor, each whole and as big as lets everyone fit with
 * `label` (art px) of room under them for their name.
 */
export function layoutClass(studentIds, guestIds = [], f = CORE_FRAME, label = { w: 0, h: 10 }, maxK = 1) {
    const ids = [...guestIds.map((id) => ({ id, guest: true })), ...studentIds.map((id) => ({ id, guest: false }))];
    const n = ids.length;
    if (n === 0)
        return [];
    let k = 1;
    let heads = HEADS[1];
    let perRow = 0;
    for (let q = Math.min(maxK, MAX_K); q >= 1 && !perRow; q--) {
        for (const hd of HEADS) {
            const r = rowsFor(n, f, label, q, hd);
            if (r) {
                [k, heads, perRow] = [q, hd, r];
                break;
            }
        }
    }
    const top = f.top + heads;
    const W = f.w - 8;
    const H = f.h - 2 - top;
    // Too many for the room: as many to a row as leaves the rows their height, however close.
    if (!perRow)
        perRow = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(H / (CELL_H + label.h)))));
    const rows = Math.ceil(n / perRow);
    const base = Math.floor(n / rows);
    const more = n % rows;
    const sizes = Array.from({ length: rows }, (_, r) => base + (r < more ? 1 : 0));
    const needH = CELL_H * k + label.h;
    const sx = Math.min(W / sizes[0], Math.max(CELL_W * k, label.w) * 1.45);
    const sy = Math.min(H / rows, needH * 1.2);
    // Down from the board, but never with their feet on the wall (as far as there's room).
    const onFloor = f.top + wallHeight(f) + 6 * k + label.h + 2 - sy;
    const start = Math.max(top + Math.max(0, H - sy * rows) * 0.6, Math.min(onFloor, f.h - 2 - sy * rows));
    const seats = [];
    let r = 0;
    let c = 0;
    // Those at the back are the first rows drawn; the guests' row is the first of all.
    for (const { id, guest } of ids) {
        if (c === sizes[r]) {
            r++;
            c = 0;
        }
        const cx = Math.round(f.w / 2 - (sx * (sizes[r] - 1)) / 2 + c * sx);
        const feet = Math.round(start + r * sy + sy - label.h - 2);
        const w = BODY_W * k;
        const h = BODY_H * k;
        seats.push({ id, cx, cy: feet - Math.round(h / 2), x: cx - w / 2, y: feet - h, w, h, feet, k, labelY: feet + 2, ...(guest ? { guest: true } : {}) });
        c++;
    }
    return seats;
}
/**
 * How to fill a window with the room: whole device pixels per art pixel, as
 * many as leave everyone room to stand; `header` CSS px of it is under the
 * page's header.
 */
export function fitClass(boxW, boxH, header, n, dpr, label) {
    const at = (s) => {
        const scale = s / dpr;
        const frame = { w: Math.max(200, Math.ceil(boxW / scale)), h: Math.max(200, Math.ceil(boxH / scale)), top: Math.ceil(header / scale) };
        return { scale, frame, label: { w: Math.ceil(label.w / scale), h: Math.ceil(label.h / scale) } };
    };
    const most = Math.floor(Math.min((boxW * dpr) / ROOM_W, (boxH * dpr) / ROOM_H));
    for (let s = Math.max(1, most); s >= 2; s--) {
        const a = at(s);
        if (HEADS.some((h) => rowsFor(Math.max(1, n), a.frame, a.label, 1, h)))
            return { ...a, maxK: 1 };
    }
    return { ...at(1), maxK: MAX_K };
}
/** `s` in the chalk font's letters, cut to `max` characters. */
export function chalkLine(s, max) {
    const t = chalkText(s);
    return t.length <= max ? t : `${t.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}
/** `s` in the chalk font's letters (upper case, no accents). */
export function chalkText(s) {
    return s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[“”"]/g, "'")
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();
}
/** Eighths of a second a long line rests at its start before sliding. */
const MARQUEE_HOLD = 16;
const MARQUEE_GAP = 16;
/**
 * One line of chalk in a `w`-wide slot at (x, y): centred when it fits,
 * otherwise sliding past like a marquee, one pixel per tick, after a rest.
 */
export function chalkMarquee(p, x, y, w, s, c, a, tick, k = 1) {
    const t = chalkText(s);
    const tw = textWidth(t) * k;
    if (tw <= w) {
        bigText(p, x + Math.floor((w - tw) / 2), y, t, c, k, a);
        return;
    }
    const loop = tw + MARQUEE_GAP;
    const phase = ((tick % (MARQUEE_HOLD + loop)) + MARQUEE_HOLD + loop) % (MARQUEE_HOLD + loop);
    const off = Math.max(0, phase - MARQUEE_HOLD);
    const strip = new Px(w, 5 * k);
    bigText(strip, -off, 0, t, c, k, a);
    bigText(strip, -off + loop, 0, t, c, k, a);
    p.blit(strip, x, y);
}
/** The slim strip a phone shows under its header once the board has scrolled away. */
export const STRIP_H = 9;
export function drawSongStrip(song, w, tick) {
    const p = new Px(w, STRIP_H);
    p.rect(0, 0, w, STRIP_H, hex('#2e4a3d'));
    p.rect(0, STRIP_H - 1, w, 1, hex('#83572f'));
    const chalk = [236, 238, 228];
    if (song)
        chalkMarquee(p, 3, 2, w - 6, `${song.title} · ${song.artist}`, chalk, 1, tick);
    return p;
}
// --- the room ------------------------------------------------------------------------
const LOOK = {
    dawn: { sky: ['#6b6bb8', '#d88fae', '#ffd2a4'], amb: [168, 146, 172], fig: [236, 216, 224], rim: [255, 196, 170], rimA: 0.5, side: -1, sun: [255, 184, 160], sunA: 0.7, lamps: 0 },
    day: { sky: ['#4d9be0', '#9dd3f3', '#e6f5f8'], amb: [226, 218, 208], fig: [255, 252, 246], rim: [255, 250, 226], rimA: 0.35, side: -1, sun: [255, 244, 206], sunA: 0.6, lamps: 0 },
    dusk: { sky: ['#3a2c70', '#b34f86', '#ff9a62', '#ffd07c'], amb: [144, 106, 126], fig: [238, 202, 198], rim: [255, 160, 92], rimA: 0.65, side: -1, sun: [255, 146, 84], sunA: 0.95, lamps: 0.55 },
    night: { sky: ['#070b26', '#141c50', '#2c3476'], amb: [84, 74, 116], fig: [230, 208, 202], rim: [255, 206, 140], rimA: 0.5, side: 1, sun: [110, 130, 220], sunA: 0.3, lamps: 1 },
};
export function buildClassroom(f, time, accents, visit) {
    const is = (id, usual = true) => usual !== !!visit?.flipped[id];
    const touch = [];
    const live = [];
    const zone = (id, kind, x, y, w, h) => touch.push({ id, kind, x, y: y + f.top, w, h });
    const k = LOOK[time];
    const p = new Px(f.w, f.h);
    p.oy = f.top;
    const W = f.w;
    const B = f.h - f.top;
    const WALL_H = wallHeight(f);
    /** How much shorter the wall is than it was drawn for. */
    const up = 176 - WALL_H;
    const lights = [];
    const mid = Math.round(W / 2);
    const col = (i) => accents[i % accents.length];
    // --- wall: plaster over a painted dado ---
    const wall = ramp('#e2cfb0');
    const dado = ramp('#5f8f8a');
    p.rect(0, -f.top, W, WALL_H + f.top, wall[2]);
    for (let y = 6; y < 122 - up; y++)
        for (let x = 0; x < W; x++)
            if ((x * 7 + y * 13 + ((x * y) >> 3)) % 97 === 0)
                p.set(x, y, wall[3]);
    p.rect(0, 122 - up, W, WALL_H - 122 + up, dado[2]);
    for (let x = 0; x < W; x += 16) {
        p.rect(x, 128 - up, 1, 39, dado[1]);
        p.rect(x + 1, 128 - up, 1, 39, dado[3]);
    }
    paint(p, box(-2, 120 - up, W + 4, 6), ramp('#9a6239'), { sh: 2, hi: 1 });
    paint(p, box(-2, WALL_H - 9, W + 4, 9), ramp('#7d4d34'), { sh: 3, hi: 1 });
    p.rect(0, -f.top, W, Math.max(0, f.top) + 3, ramp('#efe4cd')[2]);
    p.rect(0, 2, W, 2, wall[1]);
    for (let x = 0; x < W; x += 46)
        p.rect(x, -f.top, 1, f.top + 2, wall[1]);
    // --- floor ---
    const fl = ramp('#b57a48');
    const tones = [fl[2], mix(fl[2], fl[3], 0.4), mix(fl[2], fl[1], 0.25), mix(fl[2], fl[1], 0.12)];
    for (let y = WALL_H; y < B; y++) {
        const g = 200 / (y - WALL_H + 210);
        for (let x = 0; x < W; x++) {
            const u = (x - mid) * g;
            const b = Math.floor(u / 15);
            const v = 420 * g + mod(b * 53, 60);
            const seam = mod(v, 60) < 420 * 200 / (y - WALL_H + 210) ** 2;
            p.set(x, y, mod(u, 15) < g || seam ? mix(fl[1], fl[0], 0.35) : tones[mod(b * 5 + Math.floor(v / 60) * 3, 4)]);
        }
    }
    p.rect(0, WALL_H, W, 3, INK, 0.3);
    // A court line and a round rug, from before it was the band room.
    for (let y = WALL_H + 14; y < WALL_H + 17; y++)
        p.rect(0, y, W, 1, hex('#f0e3c8'), 0.35);
    // --- the board ---
    const { x: bx, w: bw } = boardOf(W);
    paint(p, box(bx - 7, 18, bw + 14, 92), ramp('#9a6239'), { sh: 3, hi: 2 });
    p.rect(bx, 25, bw, 78, hex('#2c4f43'));
    const dust = rng(4);
    for (let q = 0; q < 26; q++) {
        // Half-rubbed smears.
        const x = bx + dust() * (bw - 60);
        const y = 28 + dust() * 66;
        for (let i = 0; i < 50; i++)
            for (let j = 0; j < 7; j++)
                if (bayer(Math.round(x + i), Math.round(y + j)) < 0.1)
                    p.set(x + i, y + j - i * 0.08, [255, 255, 255], 0.1);
    }
    // Chalk: a stave with a tune on it, a chord chart, a doodle.
    const ch = [226, 236, 224];
    for (let q = 0; q < 5; q++)
        p.rect(bx + 10, 80 + q * 4, 74, 1, ch, 0.45);
    [[16, 92], [26, 88], [36, 84], [46, 90], [58, 82], [68, 86], [76, 80]].forEach(([x, y], q) => {
        p.rect(bx + x, y, 4, 3, ch, 0.8);
        p.rect(bx + x + 3, y - 9, 1, 10, ch, 0.8);
        if (q % 2)
            p.rect(bx + x + 4, y - 9, 3, 1, ch, 0.8);
    });
    for (let q = 0; q < 3; q++) {
        const x = bx + bw - 78 + q * 25;
        for (let i = 0; i < 5; i++)
            p.rect(x + i * 3, 80, 1, 16, ch, 0.5);
        for (let j = 0; j < 5; j++)
            p.rect(x, 80 + j * 4, 13, 1, ch, 0.5);
        for (let i = 0; i < 3; i++)
            p.rect(x + ((i * 5 + q * 4) % 4) * 3 + 1, 82 + ((i + q) % 4) * 4, 2, 2, hex(['#ffd166', '#f28aa0', '#8fd6c8'][q]));
    }
    paint(p, box(bx - 7, 105, bw + 14, 5), ramp('#b57a48'), { sh: 1, hi: 1 });
    for (const [x, c1] of [[14, '#f4f0e6'], [24, '#ffd166'], [32, '#f28aa0']])
        p.rect(bx + x, 103, 7, 2, hex(c1));
    paint(p, box(bx + 54, 99, 16, 6), ramp('#5a4a63'), { sh: 1 });
    // A metronome waits at the end of the ledge (its arm moves; see below).
    paint(p, poly([[bx + bw - 24, 105], [bx + bw - 20, 82], [bx + bw - 12, 82], [bx + bw - 8, 105]]), ramp('#8a4f33'), { sh: 2 });
    p.rect(bx + bw - 18, 87, 5, 13, hex('#efe0c0'));
    zone('metronome', 'poke', bx + bw - 26, 78, 22, 28);
    // --- windows, two or more, with the time of day in them ---
    const windows = [];
    const winW = 70;
    const left = bx - 16;
    for (let x = left - winW - 6; x >= 10; x -= 220)
        windows.push(x);
    for (let x = bx + bw + 24; x + winW <= W - 10; x += 220)
        windows.push(x);
    windows.forEach((x, i) => {
        ditherSky(p, x, 22, winW, 84, k.sky.map(hex), 10);
        if (time === 'night') {
            const s = rng(i + 3);
            for (let q = 0; q < 22; q++)
                p.set(x + s() * winW, 22 + s() * 50, [236, 236, 255], 0.5 + s() * 0.5);
            if (i === 0) {
                paint(p, ell(x + 50, 47, 8), ramp('#efe8d2'), { sh: 3, hi: 0, line: false });
            }
        }
        else if (i === 0)
            flat(p, ell(x + 20, time === 'day' ? 46 : 74, time === 'day' ? 6 : 9), [255, 250, 222]);
        // The schoolyard: hills, a tree, the goalposts.
        const g = time === 'night' ? '#1b2b52' : time === 'dusk' ? '#5a3f66' : time === 'dawn' ? '#7a7f8f' : '#6fae6a';
        paint(p, blob([[x - 10, 110], [x, 90], [x + 25, 84], [x + 50, 91], [x + 82, 84], [x + 84, 112]]).and((a, b) => a >= x && a < x + winW && b < 106), ramp(g), { sh: 2, hi: 1, line: false });
        const tree = blob([[x + 52, 90], [x + 42, 82], [x + 46, 66], [x + 58, 58], [x + 69, 66], [x + 70, 82], [x + 62, 90]]).and((a) => a < x + winW);
        p.rect(x + 57, 88, 3, 12, hex(time === 'day' ? '#7a4d34' : '#33243f'));
        paint(p, tree, ramp(mix(hex(g), time === 'day' ? hex('#3f8a4f') : hex('#2a2448'), 0.5)), { sh: 4, hi: 2 });
        if (time === 'night')
            for (const [a, b] of [[8, 92], [13, 92], [8, 97]])
                p.rect(x + a, b, 3, 3, hex('#ffcf7a'));
        const fr = ramp('#f0e6d2');
        for (const [a, b, w, h] of [[x - 5, 17, winW + 10, 6], [x - 5, 105, winW + 10, 6], [x - 5, 17, 6, 94], [x + winW - 1, 17, 6, 94], [x + winW / 2 - 1, 22, 3, 84], [x, 60, winW, 3]])
            paint(p, box(a, b, w, h), fr, { sh: 1, hi: 1 });
        paint(p, box(x - 9, 110, winW + 18, 5), fr, { sh: 2, hi: 1 });
        // A blind, half down.
        for (let y = 22; y < 22 + (i % 2 ? 24 : 12); y += 3) {
            p.rect(x, y, winW, 2, ramp('#d8c39a')[2]);
            p.rect(x, y + 2, winW, 1, ramp('#d8c39a')[1]);
        }
        if (i % 2 === 0)
            plant(p, x + 14, 111, 17, hex('#c96f4a'), hex('#4f9a62'), i + 2);
        lights.push({ x: x + 35, y: f.top + 170, rx: 190, ry: 150, col: k.sun, a: k.sunA });
    });
    const glassKeep = new Px(p.w, p.h);
    glassKeep.data.set(p.data);
    // --- everything else on the wall, left and right ---
    const busy = [[bx - 12, bx + bw + 12], ...windows.map((x) => [x - 12, x + winW + 12])];
    const free = (a, b) => a >= 4 && b <= W - 4 && busy.every(([m, n]) => b <= m || a >= n);
    const poster = (x, y, i) => {
        const c1 = ramp(col(i));
        const c2 = ramp(col(i + 1));
        paint(p, box(x, y, 30, 42), c1, { sh: 0, hi: 0 });
        if (i % 4 === 0) {
            paint(p, ell(x + 15, y + 17, 10), c2, { sh: 4, hi: 2 });
            flat(p, ell(x + 15, y + 17, 3), c1[0]);
        }
        else if (i % 4 === 1) {
            for (let q = 0; q < 5; q++)
                p.rect(x + 4 + q * 5, y + 30 - ((q * 7) % 17) - 6, 3, ((q * 7) % 17) + 6, c2[2 + (q % 3)]);
        }
        else if (i % 4 === 2) {
            paint(p, poly([[x + 17, y + 4], [x + 8, y + 19], [x + 14, y + 19], [x + 11, y + 32], [x + 23, y + 14], [x + 16, y + 14], [x + 21, y + 4]]), c2, { sh: 2, hi: 1 });
        }
        else
            for (let q = 0; q < 3; q++)
                paint(p, poly([[x + 3 + q * 5, y + 30], [x + 10 + q * 5, y + 9 + q * 4], [x + 17 + q * 5, y + 30]]), ramp(col(i + q + 1)), { sh: 2, hi: 0 });
        p.rect(x + 4, y + 35, 22, 1, [250, 244, 230]);
        p.rect(x + 7, y + 38, 16, 1, [250, 244, 230], 0.7);
        for (const [a, b] of [[1, 1], [27, 1]])
            p.rect(x + a, y + b, 2, 2, hex('#f0d35c'));
    };
    // A clock that tells the real time, on the first free patch of wall past the board.
    for (let x = bx + bw + 14; x < W - 26; x += 4)
        if (free(x, x + 24)) {
            paint(p, ell(x + 12, 40, 12), ramp('#8a4f33'), { sh: 2, hi: 1 });
            flat(p, ell(x + 12, 40, 9), hex('#fbf6ea'));
            for (let q = 0; q < 12; q++)
                p.set(x + 12 + Math.sin(q * 0.5236) * 8, 40 - Math.cos(q * 0.5236) * 8, INK);
            busy.push([x - 3, x + 27]);
            zone('clock', 'poke', x, 28, 24, 24);
            live.push((q2, m) => {
                const now = new Date();
                const spin = m.since('clock') < 1.5 ? (1 - (1 - m.since('clock') / 1.5) ** 2) * Math.PI * 4 : 0;
                const mm = ((now.getMinutes() + now.getSeconds() / 60) / 60) * Math.PI * 2 + spin;
                const hh = ((now.getHours() % 12) / 12 + now.getMinutes() / 720) * Math.PI * 2 + spin / 2;
                const ss = (now.getSeconds() / 60) * Math.PI * 2;
                q2.line(x + 12, 40, x + 12 + Math.sin(hh) * 4.5, 40 - Math.cos(hh) * 4.5, INK);
                q2.line(x + 12, 40, x + 12 + Math.sin(mm) * 7.5, 40 - Math.cos(mm) * 7.5, INK);
                q2.line(x + 12, 40, x + 12 + Math.sin(ss) * 7, 40 - Math.cos(ss) * 7, hex('#d8344e'));
            });
            break;
        }
    for (let x = 6, i = 0; x < W - 34; x += 4)
        if (free(x - 2, x + 34)) {
            if (i % 5 === 4) {
                // Pennants instead, now and then.
                paint(p, poly([[x, 34], [x + 32, 42], [x, 52]]), ramp(col(i)), { sh: 2, hi: 1 });
                paint(p, poly([[x, 62], [x + 32, 70], [x, 80]]), ramp(col(i + 1)), { sh: 2, hi: 1 });
            }
            else
                poster(x, 30 + ((i * 17) % 3) * 9, i);
            busy.push([x - 4, x + 36]);
            i++;
        }
    // Along the foot of the wall: lockers, a shelf of cases, a piano, amps, the bin.
    const lowLive = (d) => live.push((q2, m) => {
        q2.oy -= up;
        d(q2, m);
        q2.oy += up;
    });
    const low = [
        (x) => {
            for (let q = 0; q < 5; q++) {
                const lk = ramp(q % 2 ? '#d9774a' : '#e0a04a');
                paint(p, box(x + q * 15, 92, 15, 80), lk, { sh: 2, hi: 1 });
                for (let j = 0; j < 3; j++)
                    p.rect(x + q * 15 + 4, 98 + j * 3, 7, 1, lk[0]);
                p.rect(x + q * 15 + 11, 130, 2, 5, lk[0]);
                if (q === 1) {
                    p.rect(x + q * 15 + 4, 114, 7, 7, col(2));
                    p.rect(x + q * 15 + 5, 142, 6, 4, hex('#f0d35c'));
                }
                if (q === 3)
                    p.rect(x + q * 15 + 3, 112, 6, 9, col(4));
            }
            zone(`locker-${Math.round(x)}`, 'poke', x, 92 - up, 75, 80);
            lowLive((q2, m) => {
                const s = m.since(`locker-${Math.round(x)}`);
                if (s > 3.4)
                    return;
                // One swings open on what's inside: coats, a cello case, a stack of music.
                const o = Math.min(1, s * 4, (3.4 - s) * 4);
                q2.rect(x + 31, 94, 13, 76, hex('#3a2a30'));
                q2.rect(x + 32, 104, 11, 1, hex('#c9ced8'));
                paint(q2, blob([[x + 34, 106], [x + 41, 106], [x + 43, 134], [x + 33, 134]]), ramp(col(1)), { sh: 2 });
                for (let j = 0; j < 6; j++)
                    q2.rect(x + 32, 164 - j * 3, 11, 2, j % 2 ? hex('#f4efe2') : col(j));
                q2.rect(x + 45, 93, Math.max(2, 13 * o), 78, hex('#c98a3a'));
            });
            // Cases on top.
            paint(p, blob([[x + 2, 92], [x + 4, 78], [x + 18, 76], [x + 26, 82], [x + 44, 82], [x + 46, 92]]), ramp('#3a3448'), { sh: 3, hi: 1 });
            paint(p, box(x + 50, 80, 22, 12), ramp('#8a5236'), { sh: 2 });
            p.rect(x + 58, 78, 6, 2, INK);
            return 75;
        },
        (x) => {
            const pn = ramp('#7a3f36');
            paint(p, box(x, 106, 84, 66), pn, { sh: 4, hi: 2 });
            paint(p, box(x - 2, 102, 88, 6), pn, { sh: 1, hi: 1 });
            paint(p, box(x + 6, 112, 72, 18), ramp('#6a332e'), { sh: 1 });
            paint(p, box(x - 2, 134, 88, 12), pn, { sh: 2, hi: 1 });
            p.rect(x + 2, 136, 80, 6, [246, 240, 226]);
            for (let q = 0; q < 27; q++) {
                p.rect(x + 2 + q * 3, 136, 1, 6, [186, 176, 184]);
                if (![2, 6, 9, 13, 16, 20, 23].includes(q))
                    p.rect(x + 4 + q * 3 - 1, 136, 2, 4, INK);
            }
            paint(p, poly([[x + 28, 130], [x + 30, 116], [x + 42, 118], [x + 54, 116], [x + 56, 130]]), ramp('#f4efe2'), { sh: 1 });
            for (let q = 0; q < 4; q++)
                p.rect(x + 32, 119 + q * 3, 8, 1, INK, 0.5);
            for (let q = 0; q < 4; q++)
                p.rect(x + 45, 119 + q * 3, 8, 1, INK, 0.5);
            zone('piano', 'poke', x, 102 - up, 84, 66);
            lowLive((q2, m) => {
                // Keys go down by themselves, with the song, or in a run when touched.
                const s = m.since('piano');
                const run = s < 1.6 ? Math.floor((s / 1.6) * 27) : -1;
                for (let q = 0; q < 27; q++)
                    if (q === run || (m.on && mod(q * 5 + Math.floor(m.t * 2), 9) === 0 && m.mids > 0.3))
                        q2.rect(x + 3 + q * 3, 138, 2, 4, [255, 206, 110]);
            });
            // A trophy and a bust on top.
            paint(p, blob([[x + 8, 90], [x + 18, 90], [x + 16, 97], [x + 10, 97]]), ramp('#e3ab3a'), { sh: 2 });
            p.rect(x + 12, 97, 3, 3, hex('#b8862a'));
            p.rect(x + 9, 100, 9, 2, INK);
            paint(p, ell(x + 68, 89, 5, 6), ramp('#e8e2d8'), { sh: 2 });
            paint(p, poly([[x + 60, 102], [x + 63, 95], [x + 73, 95], [x + 76, 102]]), ramp('#e8e2d8'), { sh: 2 });
            return 86;
        },
        (x) => {
            paint(p, box(x, 124, 46, 48), ramp('#3b3448'), { sh: 4, hi: 1 });
            p.rect(x + 4, 136, 38, 32, hex('#231d30'));
            for (let y = 137; y < 167; y += 2)
                for (let q = 0; q < 19; q++)
                    p.set(x + 5 + q * 2 + ((y >> 1) & 1), y, hex('#4c4464'));
            p.rect(x + 4, 128, 38, 5, hex('#c9a45a'));
            for (let q = 0; q < 6; q++)
                p.rect(x + 7 + q * 5, 129, 3, 3, INK);
            const amp = `amp-${Math.round(x)}`;
            zone(amp, 'poke', x, 104 - up, 46, 68);
            lowLive((q2, m) => {
                const s = m.since(amp);
                const r = 5 + Math.round(5 * m.bass + (s < 0.8 ? 5 * (1 - s / 0.8) : 0));
                for (let a = 0; a < 40; a++)
                    q2.set(x + 23 + Math.cos(a * 0.157) * r, 152 + Math.sin(a * 0.157) * r, hex('#7a7098'));
                q2.rect(x + 39, 129, 2, 2, m.pulse > 0.25 || s < 0.8 ? [255, 90, 80] : [130, 60, 60]);
            });
            paint(p, box(x + 8, 104, 30, 20), ramp(col(0)), { sh: 3, hi: 1 });
            p.rect(x + 11, 109, 24, 12, hex('#231d30'));
            for (let y = 110; y < 120; y += 2)
                for (let q = 0; q < 11; q++)
                    p.set(x + 12 + q * 2, y, hex('#4c4464'));
            return 48;
        },
        (x) => {
            const sh = ramp('#a9683a');
            paint(p, box(x, 88, 74, 84), sh, { sh: 3, hi: 1 });
            const q = rng(x + 9);
            for (const y of [92, 119, 146]) {
                p.rect(x + 4, y, 66, 23, hex('#5a3530'));
                for (let u = x + 5; u < x + 68;) {
                    const w = 2 + Math.floor(q() * 4);
                    const h = 12 + Math.floor(q() * 9);
                    const cc = ramp(accents[Math.floor(q() * accents.length)]);
                    if (u + w < x + 70 && q() > 0.08) {
                        p.rect(u, y + 23 - h, w, h, cc[2]);
                        p.rect(u, y + 23 - h, 1, h, cc[3]);
                        p.rect(u + w - 1, y + 23 - h, 1, h, cc[1]);
                    }
                    u += w;
                }
            }
            const gl = `globe-${Math.round(x)}`;
            zone(gl, 'poke', x + 6, 66 - up, 24, 24);
            lowLive((q2, m) => {
                const s = m.since(gl);
                const sp = m.clock * 3 + (s < 3 ? 84 * (1 - (1 - s / 3) ** 2) : 0);
                const g = ell(x + 18, 78, 9);
                const am = k.fig;
                paint(q2, g, ramp(hex('#5a9ad0').map((v, i) => (v * am[i]) / 255)), { sh: 3, hi: 2 });
                for (let q = 0; q < 4; q++) {
                    const lx = Math.round(x + 4 + mod(q * 11 + sp, 28));
                    for (let j = -3; j < 4; j++)
                        for (let i = -3; i < 4; i++)
                            if (i * i + j * j < 9 && g.has(lx + i - 1, 74 + ((q * 5) % 9) + j) && g.has(lx + i + 1, 74 + ((q * 5) % 9) + j + 1))
                                q2.set(lx + i, 74 + ((q * 5) % 9) + j, hex('#6fae6a').map((v, z) => (v * am[z]) / 255));
                }
            });
            p.rect(x + 14, 87, 9, 2, hex('#b8862a'));
            paint(p, box(x + 40, 74, 26, 14), ramp('#d8c39a'), { sh: 2 });
            p.text(x + 43, 79, 'MICS', INK);
            return 76;
        },
        (x) => {
            // A guitar on a stand.
            paint(p, limb([[x + 10, 172], [x + 16, 150], [x + 22, 172]], [1, 1, 1]), ramp('#4c4058'), { sh: 0, line: false });
            paint(p, limb([[x + 16, 140], [x + 16, 118]], [1.6, 1.4]), ramp('#5d3427'), { sh: 1 });
            paint(p, blob([[x + 16, 136], [x + 24, 134], [x + 23, 144], [x + 28, 154], [x + 22, 164], [x + 10, 164], [x + 4, 154], [x + 9, 144], [x + 8, 134]]), ramp(col(3)), { sh: 3, hi: 2 });
            flat(p, ell(x + 16, 150, 3), INK);
            paint(p, box(x + 13, 111, 7, 8), ramp('#5d3427'), { sh: 1 });
            return 34;
        },
    ];
    const lowBusy = [[bx - 6, bx + bw + 6]];
    const put = (from, to, order) => {
        let x = from;
        for (const o of order) {
            const need = [75, 88, 48, 76, 34][o];
            if (x + need > to)
                continue;
            // What's low on the wall stands on the floor, wherever that is.
            p.oy = f.top - up;
            low[o](x);
            p.oy = f.top;
            x += need + 7;
        }
    };
    if (W >= 420) {
        put(8, lowBusy[0][0], [0, 2, 4, 3, 1]);
        put(lowBusy[0][1], W - 6, [4, 1, 3, 2, 0]);
    }
    else {
        // A narrow room: along the wall under the board.
        put(6, mid - 42, [4, 2, 0]);
        put(mid + 44, W - 4, [2, 4]);
    }
    // Under the board: a radiator and coiled cables.
    // (No radiator where the board comes down to it.)
    const rad = up > 14 ? 0 : W >= 420 ? 14 : 9;
    if (rad)
        paint(p, box(mid - rad * 4 - 4, 134 - up, rad * 8 + 8, 34), ramp('#d8d0c4'), { sh: 2, hi: 1 });
    for (let q = 0; q < rad; q++)
        paint(p, box(mid - rad * 4 - 1 + q * 8, 136 - up, 6, 30), ramp('#d8d0c4'), { sh: 1, hi: 1 });
    // --- light it ---
    const lamps = [];
    const n = Math.max(2, Math.round(W / 150));
    for (let q = 0; q < n; q++) {
        const x = Math.round((W * (q + 0.5)) / n);
        lamps.push({ x, on: is(`lamp-${q}`, k.lamps > 0) });
        zone(`lamp-${q}`, 'flip', x - 14, -4, 28, 18);
    }
    for (const { x, on } of lamps)
        if (on)
            lights.push({ x, y: f.top + 150, rx: 170, ry: Math.max(190, B * 0.75), col: [255, 206, 140], a: Math.max(0.5, k.lamps) });
    const lit = new Px(p.w, p.h);
    lit.data.set(p.data);
    relight(lit, k.amb, lights);
    lit.oy = f.top;
    // The glass keeps its own brightness.
    for (const x of windows)
        for (let y = 22; y < 105; y++)
            for (let i = 0; i < winW; i++) {
                const q = ((y + f.top) * p.w + x + i) * 4;
                const same = [0, 1, 2].every((d) => glassKeep.data[q + d] === p.data[q + d]);
                const frame = i === winW / 2 - 1 || i === winW / 2 || i === winW / 2 + 1 || (y >= 60 && y < 63) || y < 22 + (windows.indexOf(x) % 2 ? 24 : 12);
                if (same && !frame)
                    for (let d = 0; d < 3; d++)
                        lit.data[q + d] = p.data[q + d];
            }
    return { still: lit, frame: f, time, lamps, windows, board: { x: bx, w: bw }, touch, live, figure: { ambient: k.fig, rim: { col: k.rim, a: k.rimA, side: k.side } } };
}
const outlines = new WeakMap();
/** A figure's outline, for one that's pointed at (kept with it). */
export function outlineOf(p) {
    let o = outlines.get(p);
    if (!o)
        outlines.set(p, (o = p.outline([255, 247, 200])));
    return o;
}
/** One frame of the classroom: everyone dances together to `m`, and the board shows `song`. */
export function drawClassroom(r, title, song, students, seats, m, hovered = null, 
/** Where the cursor is (canvas px): they glance at it. */
cursor = null) {
    const k = LOOK[r.time];
    const f = r.frame;
    const p = new Px(f.w, f.h);
    p.data.set(r.still.data);
    p.oy = f.top;
    const tick = Math.floor(m.clock * 8);
    const { x: bx, w: bw } = r.board;
    const chalk = [236, 240, 228];
    // The room's name as big as fits; what's playing under it, sliding past when it's long.
    const big = textWidth(title) * 3 <= bw - 12 ? 3 : 2;
    chalkMarquee(p, bx + 5, 31, bw - 10, title, chalk, 0.95, tick, big);
    if (song) {
        chalkMarquee(p, bx + 5, 52, bw - 10, song.title, [255, 226, 140], 0.92, tick, 2);
        chalkMarquee(p, bx + 5, 67, bw - 10, song.artist, chalk, 0.88, tick, textWidth(chalkText(song.artist)) * 2 <= bw - 10 ? 2 : 1);
    }
    // The metronome.
    const mx = bx + bw - 16;
    const sw = m.on ? swing(m.t) * 0.5 : m.since('metronome') < 6 ? Math.cos(Math.PI * m.since('metronome') * 2) * 0.5 : 0;
    p.line(mx, 101, mx + Math.sin(sw) * 22, 101 - Math.cos(sw) * 22, INK);
    p.rect(mx + Math.sin(sw) * 14 - 1, 101 - Math.cos(sw) * 14 - 1, 3, 3, hex('#e3ab3a'));
    for (const d of r.live)
        d(p, m);
    // Paper garland and bulbs across the top.
    const bulbs = [];
    for (let q = 0; q + 1 < r.lamps.length; q++)
        bulbs.push(...wire(p, [r.lamps[q].x, 4], [r.lamps[q + 1].x, 4], 9, 15));
    const cols = [hex('#ffd884'), vivid(hex('#e2577c'), 0.7), hex('#8fe0d0')];
    bulbs.forEach(([x, y], q) => {
        const on = k.lamps ? (m.on ? (mod(q + Math.floor(m.t), 2) ? 0.6 + 0.4 * m.highs : 0.6 + 0.4 * m.pulse) : 0.8) : 0.25 + (m.on ? 0.5 * m.pulse : 0);
        p.rect(x - 1, y, 3, 3, mix(hex('#a89a94'), cols[q % 3], on));
        if (k.lamps)
            glowAt(p, x, y + 1, 9, 9, cols[q % 3], 0.4 * on);
    });
    // Pendant lamps swing a little, wider as the song builds.
    r.lamps.forEach(({ x, on }, q) => {
        const s = Math.round((m.on ? swing(m.t + q, 2) : Math.sin(m.clock + q)) * (0.6 + 1.6 * m.energy) + (m.since(`lamp-${q}`) < 2 ? 4 * Math.sin(m.since(`lamp-${q}`) * 7) * (1 - m.since(`lamp-${q}`) / 2) : 0));
        p.line(x, -f.top, x + s, 2, INK);
        paint(p, poly([[x - 12 + s, 10], [x - 5 + s, 2], [x + 5 + s, 2], [x + 12 + s, 10]]), ramp(mix(hex('#3f7a78'), k.amb, 0.15)), { sh: 3, hi: 1 });
        p.rect(x - 8 + s, 10, 17, 2, on ? [255, 244, 204] : hex('#cfc6b8'));
        if (on) {
            const a = Math.max(0.35, k.lamps);
            glowAt(p, x + s, 13, 46, 34, [255, 210, 140], 0.5 * a + 0.2 * m.pulse * m.energy);
            beam(p, [[x - 9 + s, 12], [x + 9 + s, 12], [x + 62 + s * 3, 190], [x - 62 + s * 3, 190]], [255, 214, 150], 0.12 * a, 0.9);
        }
    });
    if (r.time !== 'night')
        for (const x of r.windows) {
            // (The bar down the middle of the window is in its way.)
            for (const [a, b] of [[0, 33], [38, 70]])
                beam(p, [[x + a, 40], [x + b, 40], [x + 70 + b * 1.43, f.h - f.top], [x + 70 + a * 1.43, f.h - f.top]], k.sun, r.time === 'day' ? 0.13 : 0.2, 0.6);
            motes(p, x + 10, 60, 130, 180, 14, m.clock + x, k.sun, 0.7, 2);
        }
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
