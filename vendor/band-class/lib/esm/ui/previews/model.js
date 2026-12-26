/**
 * Band Class — previews: pictures and videos of a room to show people, on
 * social media, a store's page, a link. There's one list of them, for every
 * room: what size each is, what's in it, how long it lasts. Where each is
 * framed is kept for each room by itself. All of it in this browser. Pure, but for that.
 */
import { KITS, riseIn } from '../../core/catalog';
import { TIMES } from '../art/stage';
import { wallOf, plainRoom } from '../arrange';
export const FPS = [24, 30, 60];
export const SIZES = { least: 64, most: 3840 };
export const SECONDS = { least: 1, most: 120 };
export const BPM = { least: 40, most: 240 };
export const DAYS = { most: 3, step: 0.25 };
export const FAR = { least: 5, most: 60 };
export const MOST_PREVIEWS = 24;
const FILM = { seconds: 30, fps: 60, from: 0, days: 1, quality: 'high', most: 0, pan: 'none', far: 20, loop: false };
/** What there is to start from. (Sizes as of December 2026.) */
export const PRESETS = [
    { id: 'wide', name: 'Widescreen', hint: 'Steam screenshots and trailer, YouTube, X', w: 1920, h: 1080 },
    { id: 'wide-4k', name: 'Widescreen 4K', hint: 'YouTube, a desktop', w: 3840, h: 2160 },
    { id: 'wide-1440', name: 'Widescreen 1440p', hint: 'A desktop', w: 2560, h: 1440 },
    { id: 'ultrawide', name: 'Ultrawide', hint: 'A 21:9 desktop', w: 3440, h: 1440 },
    { id: 'vertical', name: 'Vertical', hint: 'Reels, TikTok, Shorts, stories, a phone', w: 1080, h: 1920, o: { film: { seconds: 15 } } },
    { id: 'feed', name: 'Feed', hint: 'Instagram, 4:5', w: 1080, h: 1350, o: { film: { seconds: 15 } } },
    { id: 'square', name: 'Square', hint: 'Anywhere', w: 1080, h: 1080, o: { film: { seconds: 15 } } },
    { id: 'link', name: 'Link card', hint: 'What a link shows in a message or a post', w: 1200, h: 630, o: { video: false, hours: [2] } },
    { id: 'workshop', name: 'Workshop icon', hint: 'Steam Workshop: square, under 1 MB', w: 512, h: 512, o: { video: false, hours: [2], format: 'jpeg' } },
];
let made = 0;
export function fromPreset(id, there = []) {
    const p = PRESETS.find((q) => q.id === id) ?? PRESETS[0];
    // (Two of a kind have to be told apart: their files are named after them.)
    let name = p.name;
    for (let n = 2; there.some((q) => q.name === name); n++)
        name = `${p.name} ${n}`;
    return { id: `${Date.now().toString(36)}-${++made}`, name, w: p.w, h: p.h, on: true, photos: true, hours: TIMES.map((_, i) => i), format: 'png', video: true, ...p.o, film: { ...FILM, ...p.o?.film } };
}
export const freshPreviews = () => {
    const list = [];
    for (const id of ['wide', 'vertical', 'link', 'workshop'])
        list.push({ ...fromPreset(id, list), id });
    return { list, bpm: 120, lively: 0.8, crops: {} };
};
// --- framing ------------------------------------------------------------------------------
/** How far a room may be looked along while it's filmed, either way (its px). */
export const REACH = 120;
/**
 * How much of a room there is to frame: all of it's painted for every preview,
 * so that what's seen while framing is what's got. `far`: for those that are
 * zoomed out past the usual, as far as every room still looks right. (Not for all
 * of them: whoever stands right in front of us, at a concert, is at the bottom
 * of what's painted, and that would take them out of the others.)
 */
export function stageOf(kit, far = false) {
    const rise = riseIn(kit);
    if (far)
        return { w: 1728, h: 720, ox: 624, oy: rise ? rise + 96 : 260, reach: REACH };
    return rise ? { w: 1200, h: rise + 346, ox: 360, oy: rise + 34, reach: REACH } : { w: 1200, h: 420, ox: 360, oy: 80, reach: REACH };
}
/** As wide as one can be without that. */
const COLS = 960;
/** People's feet, and a little ground under them: a crop starts out with them in it. */
const FEET = 302;
/**
 * How closely one can be framed. By whole numbers, so that every pixel of the
 * art comes out as large as the next; and once by a half, if that's what it takes
 * to have all of it in (that one's painted twice as large, and made smaller: see film.ts).
 */
export function zoomsOf({ w, h }, kit) {
    const [s, all] = [stageOf(kit), stageOf(kit, true)];
    const near = Math.max(1, Math.ceil(w / COLS), Math.ceil(h / s.h));
    const wall = wallOf(kit);
    const usual = Math.max(near, Math.ceil(h / (riseIn(kit) ? wall.h : 400) - 0.01), Math.ceil(w / (riseIn(kit) ? wall.w : 860) - 0.01));
    const least = Math.max(1, w / all.w, h / all.h);
    const from = Math.ceil(least);
    const most = Math.max(usual, Math.floor(Math.min(w, h) / 48));
    return { steps: [...(from - 0.5 >= least ? [from - 0.5] : []), ...Array.from({ length: most - from + 1 }, (_, i) => from + i)], usual, near };
}
/** The step nearest to so close. */
export const stepOf = (z, px) => z.steps.reduce((best, q) => (Math.abs(q - px) < Math.abs(best - px) ? q : best));
const clamp = (v, a, b) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)));
export function framedIn(p, kit, crop) {
    const z = zoomsOf(p, kit);
    const px = stepOf(z, crop?.px ?? z.usual);
    const far = px < z.near;
    const s = stageOf(kit, far);
    const [cols, rows] = [Math.ceil(p.w / px), Math.ceil(p.h / px)];
    // It moves no further than there's room for.
    const part = p.film.far / 100;
    const { pan } = p.film;
    const across = p.video && (pan === 'left' || pan === 'right');
    const upward = p.video && (pan === 'up' || pan === 'down');
    const panX = across ? Math.min(Math.round(cols * part), REACH * 2, s.w - cols) : 0;
    const panY = upward ? Math.min(Math.round(rows * part), s.h - rows) : 0;
    let { x, y } = crop ?? { x: 0, y: 0 };
    if (!crop) {
        const wall = wallOf(kit);
        const [ox, oy] = plainRoom(kit).frame;
        [x, y] = [wall.w / 2 - ox, wall.h / 2 - oy];
        y = Math.max(y, FEET - rows / 2);
    }
    return {
        x: Math.round(clamp(x - cols / 2, panX / 2 - s.ox, s.w - s.ox - cols - panX / 2)),
        y: Math.round(clamp(y - rows / 2, panY / 2 - s.oy, s.h - s.oy - rows - panY / 2)),
        cols, rows, px, far, panX, panY,
    };
}
/** That, as it's kept. */
export const cropOf = (f) => ({ x: f.x + f.cols / 2, y: f.y + f.rows / 2, px: f.px });
/** How far along a slow look about is, `u` of the way through: it sets off gently, and comes to rest; there and back again, in a `loop`. */
export function panned(u, loop = false) {
    if (loop)
        return (1 - Math.cos(2 * Math.PI * u)) / 2;
    const a = 0.12;
    const k = 2 * a * (1 - a);
    return u < a ? (u * u) / k : u > 1 - a ? 1 - (1 - u) ** 2 / k : (u - a / 2) / (1 - a);
}
// --- how large, how long --------------------------------------------------------------------
const BITS = { good: 0.08, high: 0.13, best: 0.22 };
/** Bits a second: enough for pixel art, which is all edges, or as many as fit. */
export function bitrateOf({ w, h, film }, bpm) {
    const wanted = w * h * film.fps * BITS[film.quality];
    return Math.round(film.most ? Math.min(wanted, (film.most * 8e6 * 0.92) / timingOf(film, bpm).seconds) : wanted);
}
/** The sun's rays are worked out ten times a second (once in so many frames), and blended between. */
export const raysEvery = (fps) => Math.max(1, Math.round(fps / 10));
/** How long a blend is (s). */
const BLEND = 1;
/**
 * One that loops has a whole number of bars and of days, so that everyone who
 * dances, and the light, are at its end as they were at its beginning; and a pan
 * goes there and back. What goes by a clock of its own (skiers, clouds, water)
 * never comes round again, so the last second turns into what would have come
 * just before the first frame. (The tempo gives, by less than anyone could
 * hear, for the bars to come out at a whole frame.)
 */
export function timingOf({ seconds, fps, days, loop }, bpm) {
    if (!loop) {
        const frames = Math.max(1, Math.round(seconds * fps));
        return { frames, seconds: frames / fps, bpm, bars: null, days, blend: 0 };
    }
    const bar = 240 / bpm;
    const bars = Math.max(1, Math.min(Math.floor(SECONDS.most / bar), Math.round(seconds / bar)));
    const frames = Math.round(bars * bar * fps);
    return { frames, seconds: frames / fps, bpm: (bars * 240 * fps) / frames, bars, days: Math.round(days), blend: Math.floor(Math.min(BLEND * fps, frames / 3) / raysEvery(fps)) * raysEvery(fps) };
}
/** Frames to paint for it: those that are blended are painted twice. */
export const paintedOf = (film, bpm) => {
    const t = timingOf(film, bpm);
    return t.frames + t.blend;
};
/** About how long they take to make, for one room (s), going by a desktop of 2026. */
export const takes = (list, bpm) => list.reduce((sum, p) => sum + (p.photos ? p.hours.length * 0.6 : 0) + (p.video ? paintedOf(p.film, bpm) * (0.0165 + (p.w * p.h * 1.7) / 1e9) : 0), 3);
const HOURS = ['dawn', 'day', 'dusk', 'night'];
/** An hour, in a file's name or a list. */
export const hourName = (h) => (Number.isInteger(h) ? HOURS[h] : `${HOURS[Math.floor(h)]}+${Math.round((h % 1) * 100)}`);
/** A name for a file, that any computer will take. */
export const fileName = (s) => s.replace(/[^\p{L}\p{N} ._-]+/gu, '').replace(/\s+/g, ' ').trim().toLowerCase() || 'preview';
/** Those that'll be exported. */
export const wantedOf = (v) => v.list.filter((p) => p.on && ((p.photos && p.hours.length) || p.video));
// --- kept -------------------------------------------------------------------------------------
const KEY = 'wwp.band.previews.v1';
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const num = (v, a, b, or) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : or);
const one = (v, of, or) => (of.includes(v) ? v : or);
/** (Video has its colours in twos: an odd size can't be encoded.) */
export const evenSize = (v) => Math.round(num(v, SIZES.least, SIZES.most, 1080) / 2) * 2;
export function cleanPreviews(v) {
    const r = obj(v);
    if (!Array.isArray(r.list))
        return freshPreviews();
    const list = r.list.slice(0, MOST_PREVIEWS).map((q, i) => {
        const [p, f] = [obj(q), obj(obj(q).film)];
        return {
            id: typeof p.id === 'string' && p.id ? p.id : `p${i}`, name: typeof p.name === 'string' ? p.name.slice(0, 60) : 'Preview',
            w: evenSize(p.w), h: evenSize(p.h), on: p.on !== false, photos: p.photos !== false, video: p.video === true,
            hours: [...new Set((Array.isArray(p.hours) ? p.hours : []).filter((h) => typeof h === 'number' && h >= 0 && h < 4))].sort((a, b) => a - b).slice(0, 24),
            format: one(p.format, ['png', 'jpeg'], 'png'),
            film: {
                seconds: num(f.seconds, SECONDS.least, SECONDS.most, FILM.seconds), fps: one(f.fps, FPS, FILM.fps), from: num(f.from, 0, 3.99, 0), days: num(f.days, 0, DAYS.most, FILM.days),
                quality: one(f.quality, ['good', 'high', 'best'], 'high'), most: num(f.most, 0, 4000, 0), pan: one(f.pan, ['none', 'right', 'left', 'up', 'down'], 'none'), far: num(f.far, FAR.least, FAR.most, FILM.far), loop: f.loop === true,
            },
        };
    });
    const crops = {};
    for (const [kit, of] of Object.entries(obj(r.crops))) {
        if (!KITS.some((k) => k.id === kit))
            continue;
        const mine = Object.entries(obj(of)).flatMap(([id, c]) => {
            const { x, y, px } = obj(c);
            return list.some((p) => p.id === id) && [x, y, px].every((n) => typeof n === 'number' && Number.isFinite(n)) ? [[id, { x, y, px }]] : [];
        });
        if (mine.length)
            crops[kit] = Object.fromEntries(mine);
    }
    return { list, bpm: num(r.bpm, BPM.least, BPM.most, 120), lively: num(r.lively, 0, 1, 0.8), crops };
}
export function loadPreviews() {
    try {
        return cleanPreviews(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    }
    catch {
        return freshPreviews();
    }
}
export function keepPreviews(v) {
    try {
        localStorage.setItem(KEY, JSON.stringify(v));
    }
    catch {
        /* private mode or full */
    }
}
