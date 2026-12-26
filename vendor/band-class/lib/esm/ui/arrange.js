/**
 * Band Class — a room arranged by hand, on its debug page: who's there and
 * where they stand, the objects put in it, and the part of it a wallpaper
 * shows (wallpaper/). All in the room's own px. Kept in this browser, for each
 * room; it's nothing to do with anybody's class.
 */
import { KITS, MODIFIER_GROUPS, WALL_PROPS, riseIn, sizeIn } from '../core/catalog';
import { BOARDS, BOARD_SIZE, PLAIN, anotherPalette, anotherSkin, isBoard, isColours, isSkin } from './art/boards';
import { STAND, TIMES } from './art/stage';
import { wholeOf } from './look';
/** What can be put in a room: students' props, and some that are only for this. */
export const OBJECTS = [...MODIFIER_GROUPS.find((g) => g.id === 'props').items, ...BOARDS];
/** What a wallpaper shows of a room: at 6 screen px to each of these, all of a 4K screen. */
export const WALL_W = 640;
export const WALL_H = 360;
/** How far the frame can be moved. */
export const FRAME_X = [-40, 200];
export const FRAME_Y = [10, 60];
/** Where it starts: the core in the middle, but for rooms with their sights elsewhere. */
export const FRAME = [80, 40];
const FRAMES = { tahoe: [60, 50] };
/** How much of a room a wallpaper shows: of one with something to look up at, all of it. */
export function wallOf(kit) {
    const whole = wholeOf(riseIn(kit));
    return whole ? { w: whole.w, h: whole.h } : { w: WALL_W, h: WALL_H };
}
const frameOf = (kit) => {
    const whole = wholeOf(riseIn(kit));
    return whole ? [whole.ox, whole.oy] : (FRAMES[kit] ?? FRAME);
};
/** How far the frame can be moved, in a room. */
export function frameRange(kit) {
    const at = riseIn(kit) ? frameOf(kit) : FRAME;
    return riseIn(kit) ? { x: [at[0] - 80, at[0] + 80], y: [at[1] - 20, at[1] + 20], at } : { x: FRAME_X, y: FRAME_Y, at };
}
export const plainRoom = (kit) => ({ things: [], pins: {}, frame: frameOf(kit), cycles: 0 });
/** The most cycles an hour (a day in half a minute), and how many there are when they're first switched on (four minutes). */
export const MOST_CYCLES = 120;
export const USUAL_CYCLES = 15;
/** How much further round the day it is, `seconds` on (0 dawn ... 4 dawn again). */
export const cycled = (cycles, seconds) => (cycles / 3600) * seconds * TIMES.length;
/** So many seconds, said shortly. */
export const spell = (s) => (s < 59.5 ? `${Math.round(s)} s` : s < 595 ? `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')} min` : `${Math.round(s / 60)} min`);
export const MOST_THINGS = 40;
const KEY = 'wwp.band.debug.arranged.v1';
const num = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
const isPt = (v) => Array.isArray(v) && v.length === 2 && v.every((n) => num(n, -2000, 2000));
const cleanFinish = (v) => {
    const f = (v && typeof v === 'object' ? v : {});
    return { skin: isSkin(f.skin) ? f.skin : PLAIN.skin, colours: isColours(f.colours) ? f.colours : PLAIN.colours };
};
/** Arrangements as they were kept, without whatever makes no sense. */
export function cleanArranged(v) {
    const out = {};
    if (!v || typeof v !== 'object')
        return out;
    for (const [kit, a] of Object.entries(v)) {
        if (!a || !KITS.some((k) => k.id === kit))
            continue;
        const things = (Array.isArray(a.things) ? a.things : []).filter((t) => t && OBJECTS.some((o) => o.id === t.id) && isPt([t.x, t.y])).slice(0, MOST_THINGS);
        const pins = Object.fromEntries(Object.entries(a.pins ?? {}).filter(([, p]) => isPt(p)));
        const f = a.frame;
        out[kit] = { things: things.map((t, i) => ({ id: t.id, x: t.x, y: t.y, key: `k${i}`, ...(isBoard(t.id) ? { finish: cleanFinish(t.finish) } : {}) })), pins, frame: isPt(f) && num(f[0], ...frameRange(kit).x) && num(f[1], ...frameRange(kit).y) ? f : plainRoom(kit).frame, cycles: num(a.cycles, 0, MOST_CYCLES) ? a.cycles : 0 };
    }
    return out;
}
export function loadArranged() {
    try {
        return cleanArranged(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    }
    catch {
        return {};
    }
}
export function keepArranged(all) {
    try {
        localStorage.setItem(KEY, JSON.stringify(all));
    }
    catch {
        /* private mode or full */
    }
}
let made = 0;
/** One more object, somewhere there isn't one yet. */
export function newThing(id, kit, there, middle) {
    const y = hangs(id, kit) ? 80 : 284;
    const steps = [44, -44, 88, -88, 132, -132, 176, -176, 0];
    const free = steps.map((dx) => middle + dx).find((x) => !there.some((t) => Math.abs(t.x - x) < 22 && Math.abs(t.y - y) < 30));
    return { id, ...(isBoard(id) ? { finish: { skin: anotherSkin(), colours: anotherPalette() } } : {}), key: `n${++made}`, x: Math.round(free ?? middle + ((made * 37) % 260) - 130), y };
}
/** Whether an object hangs on the wall here, from (x, y), rather than standing there. */
export const hangs = (id, kit) => WALL_PROPS.has(id) && !!KITS.find((k) => k.id === kit)?.indoor;
/** How much room each takes up (px, where people are full size): across, and up. */
const TAKES = {
    lamp: [28, 82], balloons: [46, 82], bicycle: [58, 38], dog: [78, 38], telescope: [40, 50], plant: [48, 56], suitcase: [36, 34], turntable: [42, 36], camera: [26, 42], skateboard: [44, 14], ...BOARD_SIZE,
};
const HUNG = { poster: [36, 48], map: [52, 36], 'neon-sign': [56, 24] };
/** Where an object is, to take hold of. (The lights go right across: take them down from the list.) */
export function boxOf({ id, x, y }, kit) {
    if (id === 'string-lights')
        return null;
    const hung = HUNG[id];
    if (hung && hangs(id, kit))
        return { x: x - hung[0] / 2, y, w: hung[0], h: hung[1] };
    const z = sizeIn(kit);
    // (Never too small to take hold of.)
    const [w, h] = (hung ? [56, 58] : (TAKES[id] ?? [36, 34])).map((v) => Math.max(14, v * z));
    return { x: x - w / 2, y: y - h, w, h: h + 3 };
}
export function personBox([x, y], kit) {
    const z = sizeIn(kit);
    return { x: x - 26 * z, y: y - 78 * z, w: 52 * z, h: 80 * z };
}
export const inside = (b, x, y) => !!b && x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;
/** Everyone who's there: those in the middle, and those who've been put somewhere. `star`: who a touch of "the student" is of. */
export const presentIn = (here, pinned, star) => [
    // (Picked up out of the middle, they're not also on their way out of it.)
    ...here.filter(({ id }) => !pinned.some(([key]) => key === id)).map(({ id, along, back, walk, stride }) => ({ key: id, along, back, walk, stride, look: 0, ...(id === star ? {} : { other: true }) })),
    ...pinned.map(([key, [x, y]]) => ({ key, along: x - STAND[0], back: STAND[1] - y, walk: 0, stride: 0, look: 0, ...(key === star ? {} : { other: true }) })),
];
/** What a wallpaper shows: `w`×`h` of the room, with nowhere to look but ahead. */
export const wallOutlook = (w, h, [ox, oy]) => ({ view: { w, h, ox, oy }, world: { w, h, ox, oy, reach: 0 }, free: { from: -ox, to: w - ox }, reach: 0 });
