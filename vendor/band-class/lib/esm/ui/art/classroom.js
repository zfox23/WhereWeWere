/**
 * Band Class art — the classroom, as far as a page needs to know it: how big
 * the room is, what's where along its wall, where everybody stands, and the
 * lettering on the board. The room itself is painted in bandroom.ts.
 *
 * A ceiling band (`top`) sits above the wall, under the page's floating
 * header. Seats come back in canvas coordinates, so the page can put names
 * under them and know what the cursor is over.
 */
import { Px, hex, textWidth } from '../pixel';
import { BODY_H, BODY_W } from './figure';
import { bigText } from './scenery';
/** The least room the scene is drawn for. */
export const ROOM_W = 290;
export const ROOM_H = 290;
export const CORE_FRAME = { w: 480, h: 330, top: 0 };
/** The hour outside, by the viewer's own clock. */
export function hourOf(d) {
    const h = d.getHours() + d.getMinutes() / 60;
    return h < 5 ? 'night' : h < 8 ? 'dawn' : h < 17 ? 'day' : h < 20 ? 'dusk' : 'night';
}
export const WINDOW_W = 70;
/** From one window to the next. */
const WINDOWS_APART = 214;
export function planOf(W) {
    const tight = W < 560;
    const dw = !tight ? 52 : W >= 350 ? 46 : W >= 270 ? 38 : 28;
    // (A doorway, its frame's and the board's, and a bit of wall between.)
    const beside = tight ? 5 + dw + 11 : dw + 15 + WINDOW_W + 26;
    const w = tight ? W - 2 * beside : Math.min(330, Math.max(200, Math.round(W * 0.4)), W - 2 * beside);
    const x = Math.round(W / 2 - w / 2);
    const camp = { x: tight ? 5 : x - 15 - dw, w: dw };
    const stars = { x: tight ? W - 5 - dw : x + w + 15, w: dw };
    const windows = [];
    if (!tight) {
        for (let a = camp.x - 14 - WINDOW_W; a >= 7; a -= WINDOWS_APART)
            windows.push(a);
        for (let a = stars.x + dw + 14; a + WINDOW_W <= W - 7; a += WINDOWS_APART)
            windows.push(a);
    }
    return { tight, board: { x, w }, camp, stars, windows, clock: Math.round(x + w * 0.2), bell: Math.round(x + w * 0.8) };
}
/** The chalkboard's frame, in canvas coordinates (so a page can tell when it's out of view). */
export function boardRect(f) {
    const b = planOf(f.w).board;
    return { x: b.x - 7, y: f.top + 18, w: b.w + 14, h: 92 };
}
/** The doorways, by the id each is touched by; and as much of them as shows over people's heads. */
export const DOORS = { camp: 'door-camp', stars: 'door-stars' };
export function doorRect(f, which) {
    const d = planOf(f.w)[which];
    return { x: d.x, y: f.top + 19, w: d.w, h: wallHeight(f) - 19 };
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
const outlines = new WeakMap();
/** A figure's outline, for one that's pointed at (kept with it). */
export function outlineOf(p) {
    let o = outlines.get(p);
    if (!o)
        outlines.set(p, (o = p.outline([255, 247, 200])));
    return o;
}
