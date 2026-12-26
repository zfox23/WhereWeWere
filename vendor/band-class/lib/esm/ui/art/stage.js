/**
 * Band Class art — a room as layers. The background (sky, city, what's
 * outside a window) is painted in its final colours; the foreground is
 * painted in plain colours and then lit by the room's own lights; things that
 * move are drawn each frame, behind the foreground, on it, or in front of
 * the student. The still layers are painted once and kept.
 *
 * Rooms are composed round a 480×300 core and run on to a larger frame's
 * edges. The page shows a part of the frame and looks around it: what's
 * further off is on layers of its own (`distance`), which slide past slower,
 * and what's close to us (`c.close`) quicker.
 */
import { Crisp, Px, SHARP, blunted, hex, lay, mix, rng } from '../pixel';
import { blob, box, ell, flat, glow, limb, lightFigure, paint, poly, ramp, relight, screen, shrunk } from './canvas';
import { modifierGroupOf } from '../../core/catalog';
import { ARC, FACE, eclipsed, drawStill, bodyReach, bodyZone, castSprite, drawBody, drawShadows, findOpen, findUprights, layGround, nowAt } from './heavens';
import { dip, nearest, paceOf, stepping, steps, sway } from './dance';
import { airspace, depths, fallen, flying, layRays, lightAir, raysOf, shineIn } from './rays';
import { feelOf, figureFrame, seedOf } from './figure';
export const CORE_W = 480;
export const CORE_H = 300;
/** Where the student stands. */
export const STAND = [240, 278];
export const newFlow = () => ({ clock: null, t: null, roll: 0, energy: 0, bass: 0, mids: 0 });
function carryOn(flow, m) {
    // (After a while hidden, carry on from where it was.)
    const dt = Math.min(0.5, Math.max(0, m.clock - (flow.clock ?? m.clock)));
    const beats = m.on && flow.t !== null ? m.t - flow.t : NaN;
    // Follow the song's beat; across a change of song, keep going at about its pace.
    const by = beats > -0.1 && beats < 2 ? beats : dt * (m.on ? 2 : IDLE_BEATS);
    flow.roll += by;
    if (m.on && by > 0) {
        // A new song's beats fall elsewhere: over a second or so, run a little
        // fast or slow until `roll` is whole on them too (never backwards).
        const off = m.t - flow.roll - Math.round(m.t - flow.roll);
        flow.roll += Math.max(-by / 2, Math.min(by / 2, off * Math.min(1, dt * 4)));
    }
    flow.energy += m.energy * dt;
    flow.bass += m.bass * dt;
    flow.mids += m.mids * dt;
    flow.clock = m.clock;
    flow.t = m.on ? m.t : null;
    return { roll: flow.roll, ran: { energy: flow.energy, bass: flow.bass, mids: flow.mids } };
}
/** Beats a second with nothing playing. */
const IDLE_BEATS = 0.55;
/** What's heard, as the room feels it. `poked`: when each thing was last touched (clock seconds). `flow`: what the room carries from its last frame. */
export function musicOf(h, clock, poked = {}, flow) {
    const m = feltNow(h, clock, poked);
    return { ...m, ...(flow ? carryOn(flow, m) : { roll: m.t, ran: { energy: 0, bass: 0, mids: 0 } }) };
}
function feltNow(h, clock, poked) {
    const since = (id) => (id in poked ? clock - poked[id] : Infinity);
    if (!h)
        return { on: false, t: clock * IDLE_BEATS, pulse: 0, dip: 0, near: nearest(clock * IDLE_BEATS), pace: 1, bass: 0, mids: 0, highs: 0, energy: 0, clock, since };
    const on = h.phase !== null;
    const t = h.phase ?? clock * IDLE_BEATS;
    const f = t - Math.floor(t);
    const k = Math.min(1, h.amount * 1.6);
    // Softer when the song is quiet.
    const strong = (0.35 + 0.65 * h.energy) * k;
    return {
        on, t, clock, since,
        pulse: on ? Math.max(0, 1 - f * 2) ** 2 * strong : 0,
        dip: on ? dip(t) * strong : 0,
        near: nearest(t),
        pace: paceOf(h.bpm),
        bass: h.bass * k,
        mids: h.mids * k,
        highs: h.highs * k,
        energy: h.energy * k,
    };
}
export const newVisit = () => ({ flipped: {}, poked: {}, flow: newFlow(), time: null, rev: 0 });
export const TIMES = ['dawn', 'day', 'dusk', 'night'];
/** Touch something: what it does to the visit. */
export function touch(v, z, time, clock) {
    v.poked[z.id] = clock;
    if (z.kind === 'sky') {
        v.time = TIMES[(TIMES.indexOf(time) + 1) % 4];
        v.rev++;
    }
    else if (z.kind === 'flip') {
        v.flipped[z.id] = !v.flipped[z.id];
        v.rev++;
    }
}
/**
 * A layer that stands on the ground and is painted SHARP times as finely as the
 * rest: from (x, y) of the room, `w`×`h` of its px. What's drawn on it goes by its
 * own px, SHARP to each of the room's, from the same corner of the core. It's lit
 * by whoever paints it. What moves there is drawn with `sharply` (pixel.ts).
 */
export function sharpen(c, x, y, w, h) {
    const p = new Px(w * SHARP, h * SHARP);
    [p.ox, p.oy] = [-x * SHARP, -y * SHARP];
    return (c.sharp = p);
}
/** The ground is painted (from `y0` down, its lines meeting at `hz`): what's painted on the foreground after this stands on it. */
export function laid(c, hz, y0) {
    if (!c.fixed)
        c.ground = layGround(c.fg, hz, typeof y0 === 'number' ? () => y0 : y0);
}
const sized = (f) => {
    const p = new Px(f.w, f.h);
    p.ox = f.ox;
    p.oy = f.oy;
    return p;
};
export const CORE = { w: CORE_W, h: CORE_H, ox: 0, oy: 0 };
/** The room's own time of day: what the visitor last set, else the student's. */
export function timeOf(c, visit) {
    return visit?.time ?? c.scene.modifiers.find((m) => modifierGroupOf(m) === 'time') ?? 'day';
}
/** How far to scroll for the next time of day (px), at most and at least. */
const STEP = [600, 150];
/**
 * How many times of day have gone by, `top` px down something that scrolls
 * `max` px: one every STEP, or sooner on a short page, so that reading any
 * page through is at least a whole day and night.
 */
export function hoursScrolled(top, max) {
    const at = Math.max(0, Math.min(top, max));
    return at / Math.max(STEP[1], Math.min(STEP[0], max / TIMES.length));
}
/** The light `steps` times of day on from `start`: it holds a while, then fades (`k`, 0..1) into the next. */
export function lightAt(start, steps) {
    const i = Math.floor(steps);
    const f = Math.max(0, (steps - i - 0.25) / 0.75);
    const at = (n) => TIMES[(TIMES.indexOf(start) + n) % TIMES.length];
    return { from: at(i), to: at(i + 1), k: f * f * (3 - 2 * f) };
}
/** Fade `p` into `q` (same size) by `k`, in place. */
export function fade(p, q, k) {
    const a = p.data;
    const b = q.data;
    for (let i = 0; i < a.length; i++)
        a[i] += (b[i] - a[i]) * k;
    return p;
}
/**
 * Something hidden: it happens when these are touched one after another, in
 * this order, all of them `within` so many seconds. Gives the seconds since
 * the last of them was (Infinity: it hasn't happened), like `m.since` does.
 */
export function secret(c, ids, within = 12) {
    c.secrets.push(ids);
    return (m) => {
        const ago = ids.map(m.since);
        const last = ago[ago.length - 1];
        return ago.every((s, i) => Number.isFinite(s) && (!i || s <= ago[i - 1])) && ago[0] - last <= within ? last : Infinity;
    };
}
/** Paint a room's still layers. `dress` adds the student's props, weather and lighting before the light is worked out. */
export function buildRoom(art, time, pal, seed, f = CORE, visit, dress) {
    const c = {
        time, pal, seed,
        L: -f.ox, R: f.w - f.ox, T: -f.oy, B: f.h - f.oy,
        bg: sized(f), fg: sized(f), near: sized(f),
        lights: [], ambient: [255, 255, 255], emit: [], emitNear: [], liveBg: [], inside: new Set(), live: [], front: [], placed: [],
        figure: { ambient: [255, 255, 255], rim: { col: [255, 255, 255], a: 0.2, side: 1 } },
        is: (id, usual = true) => usual !== !!visit?.flipped[id],
        touch: [], secrets: [], floor: [[60, 286], [420, 284], [100, 294], [380, 294]], wall: [[240, 60]], gear: [308, 280], size: 1,
        outdoors: false, dark: false, fixed: false, heaven: null, flyers: [], ground: null, floorboards: null, depths: null, now: nowAt(TIMES.indexOf(time)),
        close: sized({ ...f, w: f.w + CLOSE_PAD * 2, ox: f.ox + CLOSE_PAD }), layers: [], edge: { l: -f.ox - 0.4 * (f.reach ?? 0) - TUCKED, r: f.w - f.ox + 0.4 * (f.reach ?? 0) + TUCKED }, rate: 0.62, reach: f.reach ?? 0, rise: f.rise ?? 0, sharp: null, beyond: 0, from: -f.ox, to: f.w - f.ox, past: 0,
    };
    art(c);
    if (c.heaven)
        c.now = nowAt(TIMES.indexOf(time), c.heaven.arc, c.heaven.r);
    dress?.(c);
    // Shadows are for out of doors: inside, the light comes from all round.
    if (!c.outdoors)
        [c.floorboards, c.ground] = [c.ground, null];
    for (const g of [c.ground, c.floorboards])
        if (g)
            findUprights(g, c.fg, c.near);
    const lights = c.lights.map((l) => ({ ...l, x: l.x + f.ox, y: l.y + f.oy }));
    relight(c.fg, c.ambient, lights);
    for (const e of c.emit)
        e(c.fg);
    if (dress) {
        relight(c.near, c.ambient, lights);
        for (const e of c.emitNear)
            e(c.near);
        for (const t of c.placed) {
            relight(t.px, c.ambient, c.lights.map((l) => ({ ...l, x: l.x + t.px.ox, y: l.y + t.px.oy })));
            for (const e of t.emit)
                e(t.px);
            byRows(t.px);
        }
        c.placed.sort((a, b) => a.foot - b.foot);
    }
    relight(c.close, c.ambient.map((v) => v * 0.62), []);
    const painted = new Uint32Array(c.bg.data.buffer).slice();
    fillGaps(c.bg);
    if (!c.fixed)
        for (const p of [c.fg, c.near, c.close])
            byRows(p);
    for (const g of [c.ground, c.floorboards])
        if (g)
            g.laid = new Uint32Array(0);
    return { c, layers: layersOf(c, painted), rims: new Map(), air: null, rays: { key: '', pieces: [] } };
}
/** Where the background was left unpainted, carry on what's above (or below) it. */
function fillGaps(p) {
    const d = new Uint32Array(p.data.buffer);
    for (let x = 0; x < p.w; x++) {
        let last = 0;
        for (let y = 0; y < p.h; y++) {
            const i = y * p.w + x;
            if (d[i])
                last = d[i] = (d[i] | 0xff000000) >>> 0;
            else if (last)
                d[i] = last;
        }
        for (let y = p.h - 1; y >= 0; y--) {
            const i = y * p.w + x;
            if (d[i])
                last = d[i];
            else
                d[i] = last || 0xff201820;
        }
    }
}
/** `src` onto `p`, each where its own `ox`, `oy` say it is. */
export function over(p, src) {
    const a = new Uint32Array(p.data.buffer);
    const b = new Uint32Array(src.data.buffer);
    const dx = src.ox - p.ox;
    const dy = src.oy - p.oy;
    const from = Math.max(0, -dx);
    const to = Math.min(p.w, src.w - dx);
    if (to <= from)
        return;
    for (let y = Math.max(0, -dy); y < p.h && y + dy < src.h; y++) {
        const kind = src.rows?.[y + dy];
        if (kind === 0)
            continue;
        if (kind === 2) {
            const j = (y + dy) * src.w + dx;
            a.set(b.subarray(j + from, j + to), y * p.w + from);
            continue;
        }
        for (let x = from; x < to; x++) {
            const j = (y + dy) * src.w + x + dx;
            const v = b[j];
            if (v >>> 24 === 255)
                a[y * p.w + x] = v;
            else if (v >>> 24) {
                const i = y * p.w + x;
                const k = (v >>> 24) / 255;
                if (p.glass) {
                    lay(p.data, i * 4, src.data[j * 4], src.data[j * 4 + 1], src.data[j * 4 + 2], k);
                    continue;
                }
                for (let q = 0; q < 3; q++)
                    p.data[i * 4 + q] += (src.data[j * 4 + q] - p.data[i * 4 + q]) * k;
            }
        }
    }
}
// --- looking around --------------------------------------------------------------------
/** Note which rows of a finished layer are clear (0) and which are solid (2), so they're quick to lay down. */
export function byRows(p) {
    const d = new Uint32Array(p.data.buffer);
    p.rows = new Uint8Array(p.h);
    for (let y = 0; y < p.h; y++) {
        let [clear, solid] = [true, true];
        for (let i = y * p.w; i < (y + 1) * p.w && (clear || solid); i++) {
            if (d[i])
                clear = false;
            if (d[i] >>> 24 !== 255)
                solid = false;
        }
        p.rows[y] = clear ? 0 : solid ? 2 : 1;
    }
    return p;
}
/** How fast the sky goes by, and what's close to us, against the ground's 1. */
const SKY_RATE = 0.02;
const CLOSE_RATE = 1.4;
/** Room at the sides of the close layer, for how much further it slides. */
const CLOSE_PAD = 140;
/** How far close things are tucked out past the picture's edges, to leave more of the room clear. */
const TUCKED = 38;
/**
 * Everything painted on the background since the last call (or since the sky)
 * is this far away: it goes by at `rate` (0.02, the sky; 1, the ground) as we
 * look around, with what was pushed onto `liveBg` meanwhile. What's painted
 * after it is nearer. The last layer needs no call: it goes by at `c.rate`.
 */
export function distance(c, rate) {
    if (c.fixed)
        return;
    const now = new Uint32Array(c.bg.data.buffer);
    c.layers.push({ rate, snap: now.slice(), live: c.liveBg.length, touch: c.touch.length });
    // What's there so far is marked, just short of solid. Whatever's painted after this is solid again, so it can be told that it was,
    // even where it's the very colour of what it covers (snow on snow): by its colour alone, it would be a hole.
    for (let i = 0; i < now.length; i++)
        if (now[i] >>> 24 === 255)
            now[i] = (now[i] & 0xffffff) | MARKED;
}
const MARKED = 254 << 24;
/**
 * Something that moves on the layer of the background being painted, and is
 * hidden by whatever nearer layers have in front of it: an aurora behind a
 * mountain, lights on a building behind trees. (What's only pushed onto
 * `liveBg` is drawn over all of the background, which does for what's in
 * front of it anyway.)
 */
export function within(c, draw) {
    c.liveBg.push(draw);
    c.inside.add(draw);
}
/**
 * Paint something `dx` px along from where it's drawn: all of it, its lights,
 * what moves, and where it's touched. For spreading a room out. (Things in
 * `draw` that run the whole width of the room belong outside it.)
 */
export function moved(c, dx, draw) {
    const lists = [c.liveBg, c.live, c.front];
    const painted = [c.emit, c.emitNear];
    const from = [...lists, ...painted].map((l) => l.length);
    const [touch, lights] = [c.touch.length, c.lights.length];
    const all = [c.bg, c.fg, c.near, c.close];
    for (const p of all)
        p.ox += dx;
    draw();
    for (const p of all)
        p.ox -= dx;
    lists.forEach((l, k) => {
        for (let i = from[k]; i < l.length; i++) {
            const d = l[i];
            l[i] = (p, m) => {
                p.ox += dx;
                d(p, m);
                p.ox -= dx;
            };
            if (c.inside.has(d))
                c.inside.add(l[i]);
        }
    });
    painted.forEach((l, k) => {
        for (let i = from[lists.length + k]; i < l.length; i++) {
            const d = l[i];
            l[i] = (p) => {
                p.ox += dx;
                d(p);
                p.ox -= dx;
            };
        }
    });
    for (const z of c.touch.slice(touch))
        z.x += dx;
    for (const l of c.lights.slice(lights))
        l.x += dx;
}
/** Take the painted background apart into its layers, each with what it hid of the one behind. `last`: as it was left, marks and all (see `distance`). */
function layersOf(c, last) {
    const { w, h, ox, oy } = c.bg;
    const f = { w, h, ox, oy };
    const out = [];
    const sky = c.heaven;
    if (sky)
        findOpen(sky, w);
    let before = new Uint32Array(w * h);
    const skyPx = sized(f);
    if (sky) {
        new Uint32Array(skyPx.data.buffer).set(sky.clouded);
        before = sky.clouded;
        out.push({ px: skyPx, rate: SKY_RATE, cut: -1 });
    }
    const cuts = [...c.layers.map((l) => ({ rate: l.rate, d: l.snap, marks: l.snap })), { rate: c.rate, d: new Uint32Array(c.bg.data.buffer), marks: last }];
    for (const [cut, { rate, d, marks }] of cuts.entries()) {
        const px = sized(f);
        const q = new Uint32Array(px.data.buffer);
        for (let i = 0; i < d.length; i++) {
            // (Before the first of them nothing's marked: there's only the sky.)
            const same = cut ? marks[i] >>> 24 === 254 && (d[i] & 0xffffff) === (before[i] & 0xffffff) : d[i] === before[i];
            if (same || !d[i])
                continue;
            q[i] = cut ? (d[i] | 0xff000000) >>> 0 : d[i];
        }
        // (One that only things drawn live are on has nothing to lay down.)
        if (q.some((v) => v) || !out.length)
            out.push({ px, rate, cut });
        before = d;
    }
    // Never a hole behind something that has slid aside.
    if (out.length)
        fillGaps(out[0].px);
    // (What the ground hides all the way along needn't be kept.)
    if (!c.fixed)
        for (const l of out) {
            // (Looking up, the ground goes down past what's behind it.)
            const kept = top(l.px, Math.min(l.px.h, coveredFrom(c.fg) + c.rise));
            kept.data = kept.data.slice();
            l.px = byRows(kept);
        }
    c.layers = c.layers.map((l) => ({ ...l, snap: new Uint32Array(0) }));
    if (sky)
        sky.bare = sky.clouded = new Uint32Array(0);
    return out;
}
/** How much of our looking along something going by at `rate` slides. Indoors, what's outside keeps within what was painted of it. */
function slideOf(c, rate, far) {
    if (rate === 1 || c.outdoors || !far)
        return rate;
    return Math.max(rate, 1 - c.beyond / Math.max(1, c.reach));
}
const slid = (c, rate, pan, far) => Math.round(pan * slideOf(c, rate, far));
/** The rate of whatever was `n`th to be added to a list of the background's, by the layers' counts of it. */
const rateOf = (c, n, of) => c.layers.find((l) => n < l[of])?.rate ?? c.rate;
/** Grass and the like: what `draw` paints on the ground is part of it, for shadows to fall on, not something standing there. */
export function growing(c, draw) {
    const now = new Uint32Array(c.fg.data.buffer);
    const was = now.slice();
    draw();
    const g = c.ground;
    if (g)
        for (let i = 0; i < now.length; i++)
            if (now[i] !== was[i] && was[i] === g.laid[i])
                g.laid[i] = now[i];
}
/** Something that's drawn live stands on the ground too, its foot at `foot`: throw this shape's shadow. */
export function stands(c, s, foot) {
    const { ox, oy } = c.fg;
    c.ground?.uprights.push({ x: s.x + ox, y: s.y + oy, w: s.w, h: s.h, foot: foot + oy, solid: (x, y) => s.has(x - ox, y - oy) });
}
const small = new WeakMap();
/** A student's picture, as big as people are in this room. */
function asBig(px, size) {
    if (size === 1)
        return px;
    const was = small.get(px);
    if (was?.size === size)
        return was.px;
    const q = shrunk(px, size);
    small.set(px, { size, px: q });
    return q;
}
/** Paint something, with its foot at (x, y), as big as people are in this room: what it's made of, its lights, what moves and where it's touched. */
export function asBigAs(c, x, y, draw) {
    const k = c.size;
    if (k === 1)
        return draw();
    const layers = ['fg', 'near'];
    const [W, H, UP] = [260, 190, 140];
    const blank = () => {
        const q = new Px(W, H);
        [q.ox, q.oy] = [W / 2 - x, UP - y];
        return q;
    };
    /** Its picture, made small, onto the room's. */
    const lay = (p, q) => {
        // (Smaller about its foot.)
        [q.ox, q.oy] = [W / 2, UP];
        const t = shrunk(q, k);
        p.blit(t, x - t.ox, y - t.oy);
        [q.ox, q.oy] = [W / 2 - x, UP - y];
    };
    const own = layers.map((l) => c[l]);
    const lists = [c.liveBg, c.live, c.front];
    const painted = [c.emit, c.emitNear];
    const from = [...lists, ...painted].map((l) => l.length);
    const [touch, lights] = [c.touch.length, c.lights.length];
    const mine = layers.map(blank);
    layers.forEach((l, i) => (c[l] = mine[i]));
    draw();
    layers.forEach((l, i) => {
        c[l] = own[i];
        lay(c[l], mine[i]);
    });
    const again = blank();
    again.glass = true;
    lists.forEach((l, n) => {
        for (let i = from[n]; i < l.length; i++) {
            const d = l[i];
            l[i] = (p, m) => {
                if (x < c.from - 60 || x > c.to + 60)
                    return;
                again.data.fill(0);
                d(again, m);
                lay(p, again);
            };
        }
    });
    painted.forEach((l, n) => {
        for (let i = from[lists.length + n]; i < l.length; i++) {
            const d = l[i];
            l[i] = (p) => {
                const q = blank();
                q.glass = true;
                d(q);
                lay(p, q);
            };
        }
    });
    // (Never too small for a finger.)
    for (const z of c.touch.slice(touch)) {
        const [w, h] = [Math.max(14, z.w * k), Math.max(14, z.h * k)];
        const [mx, foot] = [x + (z.x + z.w / 2 - x) * k, y + (z.y + z.h - y) * k];
        Object.assign(z, { x: mx - w / 2, y: foot - h, w, h });
    }
    for (const l of c.lights.slice(lights))
        Object.assign(l, { x: x + (l.x - x) * k, y: y + (l.y - y) * k, rx: l.rx * k, ry: l.ry * k });
}
/** The light on the student: its edge is on the side the sun's on (`off` px away), and thinner when it's overhead. */
function lightOn({ c, rims }, off) {
    if (!c.heaven || !c.outdoors)
        return c.figure;
    const n = Math.max(-3, Math.min(3, Math.round(off / 30))) || 1;
    let l = rims.get(n);
    if (!l)
        rims.set(n, (l = { ...c.figure, rim: c.figure.rim && { ...c.figure.rim, side: n < 0 ? -1 : 1, a: c.figure.rim.a * (0.4 + 0.2 * Math.abs(n)) } }));
    return l;
}
/** Everything in a room that moves, each on its own slot of the easel. `still`: called when a layer that doesn't move belongs next. */
function perform(room, who, m, hours, v, easel, o) {
    const { c } = room;
    const { heaven, ground, fg } = c;
    const now = nowAt(hours, heaven?.arc ?? ARC, heaven?.r);
    if (heaven)
        now.seen = shown(room, { ...v, pan: 0 }, now.x + v.ox, now.y + v.oy) * (heaven.eclipse ? 1 - eclipsed(now).dark : 1);
    // Where the sun is in the picture, from its left edge as the core is.
    const sunX = now.x - slid(c, SKY_RATE, v.pan, true);
    const lift = v.lift ?? 0;
    const sunY = now.y + slid(c, SKY_RATE, lift, true);
    /** Look at what goes by at `rate`: what's drawn on the picture it gives lands where that is. */
    const at = (slot, rate, far = true) => {
        const slide = slideOf(c, rate, far);
        const p = easel(slot, slide);
        c.from = Math.max(c.L, -p.ox);
        c.to = Math.min(c.R, p.w - p.ox);
        // The sun, from where this is.
        c.past = Math.round(v.pan * slide);
        c.now = { ...now, x: sunX + c.past, y: sunY - Math.round(lift * slide) };
        return p;
    };
    /** Draw one thing: with those before it, or on a picture of its own when the easel has one for it. */
    const draw = (id, on, d, slot) => {
        if (o.each)
            o.each(id, slot, on, (p) => d(p, m));
        else
            d(on(slot), m);
    };
    // Each thing that belongs in among the layers, by the layer it goes straight after.
    const inside = c.liveBg.flatMap((d, i) => {
        if (!c.inside.has(d))
            return [];
        const cut = c.layers.findIndex((l) => i < l.live);
        return [{ d, i, k: Math.max(0, room.layers.filter((l) => cut < 0 || l.cut <= cut).length - 1) }];
    });
    for (const [k, l] of room.layers.entries()) {
        if (o.still)
            o.still(at('all', l.rate), l.px);
        if (k === 0 && heaven && o.sun === 'with the sky')
            drawBody(at('all', l.rate), heaven, c.now, l.px);
        for (const { d, i, k: of } of inside)
            if (of === k)
                draw(`far${i}`, (slot) => at(slot, rateOf(c, i, 'live')), d, `far-in${k}`);
        o.rays?.(at('all', l.rate), k);
    }
    c.liveBg.forEach((d, i) => {
        if (c.inside.has(d))
            return;
        const rate = rateOf(c, i, 'live');
        draw(`far${i}`, (slot) => at(slot, rate), d, `far${rate}`);
    });
    let p = at('main', 1, false);
    o.still?.(p, fg);
    if (c.sharp && o.still)
        o.still(p, bluntOf(room));
    // The sun's direction is the same wherever we look, and wherever they've walked to: only the hour changes it.
    const aside = now.x - STAND[0];
    // Everyone who's there, each dancing in their own way to the one song. Whoever's further back is drawn first.
    const there = (Array.isArray(who) ? [...who].sort((a, b) => (b.back ?? 0) - (a.back ?? 0)) : who ? [who] : []).map((w) => {
        const feel = feelOf(m.t, m.on ? m.energy : null, m.clock, seedOf(w.character), w.look, m.pace);
        const px = asBig(figureFrame(w.character, w.pal, w.walk ? { ...feel, stride: (w.stride ?? 0) & 7, walk: w.walk, look: w.walk } : feel, lightOn(room, aside)), c.size);
        return { px, x: STAND[0] + Math.round(w.along ?? 0), y: STAND[1] - (w.back ?? 0), other: w.other };
    });
    if (ground && heaven && o.shade !== 'none') {
        // Behind a hill or a tower, the sun throws next to nothing.
        const a = (now.kind === 'sun' ? 0.44 : 0.26) * now.a * (0.25 + 0.75 * now.seen);
        p.casting = { ground, sun: { aside, y: now.y + fg.oy }, hz: ground.hz + fg.oy, a, w: fg.w, h: fg.h, dx: fg.ox - p.ox, dy: fg.oy - p.oy };
        drawShadows(p, p.casting, there.map((f) => ({ px: f.px, x: f.x - f.px.ox + p.ox, y: f.y - f.px.oy + p.oy, foot: f.px.oy })), o.shade === 'too');
    }
    o.rays?.(p, 'ground');
    const casting = p.casting;
    /** The foreground's picture, whichever it is: they all throw their shadows on the one ground. */
    const near = (slot) => {
        p = at(slot, 1, false);
        p.casting = casting;
        return p;
    };
    c.live.forEach((d, i) => draw(`live${i}`, near, d, 'main'));
    // (Whoever stands in front of it all.)
    p = near(o.each ? 'top' : 'main');
    let put = 0;
    /** Objects put there by hand, as far forward as this. */
    const upTo = (foot) => {
        for (; put < c.placed.length && c.placed[put].foot <= foot; put++) {
            over(p, c.placed[put].px);
            for (const d of c.placed[put].live)
                d(p, m);
        }
    };
    for (const f of there) {
        upTo(f.y);
        // Touched, they hop.
        const s = f.other ? Infinity : m.since('student');
        const hop = s < 0.5 ? Math.round(9 * c.size * Math.sin((s / 0.5) * Math.PI)) : 0;
        shadow(p, f.x, f.y, Math.round(20 * c.size) - (hop >> 1));
        p.blit(f.px, f.x - f.px.ox, f.y - f.px.oy - hop);
    }
    upTo(Infinity);
    // (With nowhere to look, as in a thumbnail, what's at the edges would only be in the way.)
    const close = !!c.reach && o.close;
    if (close && o.still)
        o.still(at('close', CLOSE_RATE, false), c.close);
    if (c.front.length) {
        const f = at(close ? 'front' : o.each ? 'top' : 'main', 1, false);
        f.casting = casting;
        for (const d of c.front)
            d(f, m);
        f.casting = undefined;
    }
    p.casting = undefined;
    at('main', 1, false);
}
/**
 * One frame of a room. `hours`: how far round the day it is (0 dawn, 1 day,
 * 2 dusk, 3 night), for the sun, the moon and shadows; its own time of day if
 * not said. `view`: the part of it to show; all of it if not said. `hold`: the
 * sun's rays may stay as they are, if there are any.
 */
export function drawRoom(room, who, m, hours = TIMES.indexOf(room.c.time), view, hold = false) {
    const { fg } = room.c;
    const v = view ?? { w: fg.w, h: fg.h, ox: fg.ox, oy: fg.oy, pan: 0 };
    const p = sized(v);
    const easel = (_slot, slide) => {
        p.ox = v.ox - Math.round(v.pan * slide);
        p.oy = v.oy + Math.round((v.lift ?? 0) * slide);
        return p;
    };
    const rays = hold && room.rays.pieces.length ? room.rays.pieces : rayPieces(room, hours, v, m);
    const a = glimmer(m);
    const lay = (to, after) => {
        const q = rays.find((r) => r.slot === `ray-${after}`);
        if (q)
            through(to, q.px, a);
    };
    perform(room, who, m, hours, v, easel, { still: over, sun: 'with the sky', shade: 'too', rays: lay, close: true });
    return p;
}
/** From one layer of the background to the next, in `z`: room between for what moves among them, and for the sun. */
const LAYER_Z = 8;
/** The pieces that never move of themselves: each layer, the ground, what's close. */
export function stillPieces({ c, layers }) {
    const piece = (slot, z, px, slide) => ({ slot, z, x: -px.ox, y: -px.oy, slide, px });
    return [
        ...layers.map((l, k) => piece(`layer${k}`, k * LAYER_Z, l.px, slideOf(c, l.rate, true))),
        piece('ground', 200, c.fg, 1),
        ...(c.sharp ? [{ slot: 'sharp', z: 202, x: -c.sharp.ox / SHARP, y: -c.sharp.oy / SHARP, slide: 1, px: c.sharp, k: SHARP }] : []),
        ...(c.reach ? [piece('close', 203, c.close, CLOSE_RATE)] : []),
    ];
}
/** Its sharp layer, no finer than the rest. */
function bluntOf(room) {
    return room.c.sharp && (room.blunt ??= byRows(blunted(room.c.sharp)));
}
/** That, to show in place of the sharp one where the screen's too coarse for it (stack.ts). */
export function bluntPiece(room) {
    const px = bluntOf(room);
    return px && { slot: 'blunt', z: 202, x: -px.ox, y: -px.oy, slide: 1, px };
}
/** The first rows of a picture (sharing its pixels). */
const top = (px, h) => {
    const p = Px.of(px.w, h, px.data.subarray(0, px.w * h * 4));
    p.ox = px.ox;
    p.oy = px.oy;
    return p;
};
/** From which row down the foreground hides everything behind it. */
function coveredFrom(fg) {
    let y = fg.h;
    while (y > 0 && fg.rows?.[y - 1] === 2)
        y--;
    return Math.max(1, y);
}
/** How far past the picture's edges what moves is painted, so that there's some to spare while the next frame is on its way (px). */
export const SPARE = 40;
/**
 * What's remembered of a room from frame to frame: its pictures, used again,
 * and how long each moving thing takes to draw. Whatever takes long gets a
 * picture of its own, painted less often than the rest, so that a bank of fog
 * never holds up the dancing. What's long depends on the device: it's timed.
 */
export class Pace {
    clock;
    most;
    pictures = new Map();
    spent = new Map();
    slow = new Map();
    /** What draws things that glide: it's never put off, however long it takes, or they'd go in jerks. */
    always = new Set();
    crisps = new Map();
    /** Which slow thing's turn it is in this frame. */
    next = null;
    frames = 0;
    /** `most`: longer than this to draw (ms) is long. */
    constructor(clock = () => performance.now(), most = 1.6) {
        this.clock = clock;
        this.most = most;
    }
    begin() {
        this.frames++;
        // Whichever has waited longest, of those that have waited long enough for what they cost. (By the order they're drawn in,
        // the first few would have every turn on a slow device, and the rest would stand still.)
        this.next = null;
        const now = this.clock();
        let since = Infinity;
        for (const [id, s] of this.slow) {
            const wait = Math.max(30, Math.min(110, (this.spent.get(id) ?? 0) * 7));
            if (s.at < since && now - s.at >= wait)
                [this.next, since] = [id, s.at];
        }
    }
    picture(slot, w, h) {
        let p = this.pictures.get(slot);
        if (!p || p.w !== w || p.h !== h)
            this.pictures.set(slot, (p = new Px(w, h)));
        else
            p.data.fill(0);
        p.glass = true;
        return p;
    }
    isSlow = (id) => this.slow.has(id);
    never(id) {
        this.always.add(id);
        this.slow.delete(id);
    }
    /** Whether a slow thing's turn has come: it has waited long enough for what it costs, and no other has gone this frame; or we've looked too far along for what there is of it. */
    due(id, pan, lift = 0) {
        const s = this.slow.get(id);
        if (!Number.isFinite(s.at) || Math.max(Math.abs(pan - s.pan), Math.abs(lift - s.lift)) > SPARE - 8)
            return true;
        return id === this.next;
    }
    time(id, pan, draw, lift = 0) {
        const from = this.clock();
        draw();
        const ms = this.clock() - from;
        const was = this.spent.get(id);
        // (The first few frames are slow whatever they draw.)
        const now = was === undefined ? ms : was * 0.85 + ms * 0.15;
        this.spent.set(id, now);
        const s = this.slow.get(id);
        if (s) {
            s.at = from;
            s.pan = pan;
            s.lift = lift;
        }
        else if (this.frames > 20 && now > this.most && !this.always.has(id))
            this.slow.set(id, { at: -Infinity, pan, lift });
    }
}
/**
 * What moves in a frame, in see-through pieces to lay between the still ones.
 * Every slot there is comes back each time, if only to say it's `kept`; one
 * that doesn't is gone. `close`: whether the close layer is being shown (what's
 * in the air has to go in front of it). `shadows`: whether what's out of doors throws any.
 */
export function livePieces(room, who, m, hours, v, pace, close = true, shadows = true) {
    const { c } = room;
    const out = new Map();
    const lift = v.lift ?? 0;
    /** Some to spare over and under it, too, where there's anything to look up at. */
    const up = c.rise ? SPARE : 0;
    const below = coveredFrom(c.fg) - c.fg.oy + v.oy + lift + up;
    const [w, h] = [v.w + SPARE * 2, v.h + up * 2];
    pace.begin();
    // What follows a slow thing goes in front of it: on another picture than what came before.
    const after = new Map();
    // What glides goes over the rest of its layer, on a picture finer than that.
    // (No finer than its sharp layer, in a room that has one: they're to look as if they were made of the same thing.)
    // (And as fine as that even where the screen isn't: it's quicker to coarsen all that glides at once, below, than each by itself.)
    const fine = c.sharp ? SHARP : v.fine && v.fine > 1 ? v.fine : 0;
    const coarse = !!c.sharp && !(v.fine && v.fine > 1);
    const crisps = new Map();
    let glided = 0;
    const crispFor = (slot, of, slide) => () => {
        glided++;
        // (One for all there is in a layer, or among what's in front of them.)
        const key = `fine-${slot.startsWith('far-in') ? slot.slice(4).split('+')[0] : slot.startsWith('far') ? `far${slide}` : 'near'}`;
        let q = crisps.get(key);
        if (!q) {
            const kept = pace.crisps.get(key);
            const same = kept && kept.k === fine && kept.px.w === of.w * fine && kept.px.h === of.h * fine;
            const c = same ? kept : new Crisp(of.w, of.h, fine);
            c.clear();
            pace.crisps.set(key, c);
            crisps.set(key, (q = { c, of, slide }));
        }
        return q.c;
    };
    // What's in front of what, by its place in the order things are drawn: always the same for a thing, painted again or not.
    const depth = new Map([['main', 300], ['top', 800], ['front', 900]]);
    const easel = (asked, slide) => {
        // (With nothing slow among what's near, one picture does for all of it.)
        const slot = asked === 'top' && !after.has('main') ? 'main' : asked;
        const was = out.get(slot);
        if (was && 'px' in was)
            return was.px;
        const far = slot.startsWith('far');
        const px = pace.picture(slot, w, Math.max(1, far ? Math.min(h, below) : h));
        px.ox = v.ox + SPARE - Math.round(v.pan * slide);
        px.oy = v.oy + up + Math.round(lift * slide);
        px.behind = far ? undefined : c.fg;
        px.crisp = fine ? crispFor(slot, px, slide) : undefined;
        px.apart = (o) => {
            glided++;
            const among = /^far-in(\d+)/.exec(slot);
            const z = among ? Number(among[1]) * LAYER_Z + 6 : far ? 199 : 799;
            out.set(`glide-${o.id}`, { slot: `glide-${o.id}`, z, x: o.x - o.px.ox, y: o.y - o.px.oy, slide: slideOf(c, o.rate, far), px: o.px, ...(o.to === undefined ? {} : { to: slideOf(c, o.to, far) }) });
        };
        out.set(slot, { slot, z: depth.get(slot) ?? 100, x: -px.ox, y: -px.oy, slide, px });
        return px;
    };
    const each = (id, slot, on, draw) => {
        const far = slot.startsWith('far');
        const among = slot.startsWith('far-in') ? Number(slot.slice(6)) : -1;
        const z = among >= 0 ? among * LAYER_Z + 2 : (far ? 100 : 301) + Number(id.replace(/\D/g, '')) * 2;
        if (!depth.has(slot))
            depth.set(slot, z);
        const next = z + (among >= 0 ? 2 : 0);
        if (!pace.isSlow(id)) {
            const before = glided;
            pace.time(id, v.pan, () => draw(on(after.get(slot) ?? slot)), lift);
            if (glided > before)
                pace.never(id);
            return;
        }
        const own = `${far ? 'far' : 'near'}:${id}`;
        depth.set(own, next);
        if (pace.due(id, v.pan, lift))
            pace.time(id, v.pan, () => draw(on(own)), lift);
        else
            out.set(own, { slot: own, kept: true });
        after.set(slot, `${slot}+${id}`);
        depth.set(`${slot}+${id}`, next + 1);
    };
    perform(room, who, m, hours, v, easel, { each, sun: 'by itself', shade: shadows ? 'by itself' : 'none', close });
    for (const [slot, { c: q, of, slide }] of crisps) {
        const cut = q.cut((cw, ch) => pace.picture(slot, cw, ch));
        if (!cut)
            continue;
        const among = /^fine-in(\d+)/.exec(slot);
        if (coarse)
            cut.px = blunted(cut.px);
        out.set(slot, { slot, z: among ? Number(among[1]) * LAYER_Z + 6 : slot === 'fine-near' ? 799 : 199, x: cut.x - of.ox, y: cut.y - of.oy, slide, px: cut.px, ...(coarse ? {} : { k: q.k }) });
    }
    return [...out.values()];
}
/** The shadows of what stands still, by themselves: they only change with the hour. Null where there are none. */
export function shadePiece({ c }) {
    const g = c.ground;
    if (!g || !c.heaven || !g.key)
        return null;
    const px = new Px(c.fg.w, c.fg.h);
    px.glass = true;
    px.ox = c.fg.ox;
    px.oy = c.fg.oy;
    drawStill(px, g);
    return { slot: 'shade', z: 201, x: -px.ox, y: -px.oy, slide: 1, px };
}
/** The sun or moon in its sky, by itself: it only changes with the hour. */
export function sunPiece({ c, layers }, hours) {
    if (!c.heaven)
        return null;
    const now = nowAt(hours, c.heaven.arc, c.heaven.r);
    const reach = bodyReach(c.heaven.r);
    const [cx, cy] = [Math.round(now.x), Math.round(now.y)];
    const px = new Px(reach.x * 2 + 1, reach.y * 2 + 1);
    px.glass = true;
    px.ox = reach.x - cx;
    px.oy = reach.y - cy;
    drawBody(px, c.heaven, now, layers[0].px);
    return { slot: 'sun', z: 1, x: -px.ox, y: -px.oy, slide: slideOf(c, SKY_RATE, true), px };
}
/** How strongly rays show just now, 0..1: the haze drifts, and the middle of the song stirs it. */
export const glimmer = (m) => 0.74 + 0.05 * Math.sin(m.clock * 0.31) + 0.21 * m.mids;
/** See-through `src` onto `p`, as much of it as `a`. */
export function through(p, src, a) {
    const [dx, dy] = [src.ox - p.ox, src.oy - p.oy];
    const [d, s] = [p.data, src.data];
    for (let y = Math.max(0, -dy); y < p.h && y + dy < src.h; y++)
        for (let x = Math.max(0, -dx); x < p.w && x + dx < src.w; x++) {
            const j = ((y + dy) * src.w + x + dx) * 4;
            if (!s[j + 3])
                continue;
            const k = (s[j + 3] / 255) * a;
            const i = (y * p.w + x) * 4;
            for (let q = 0; q < 3; q++)
                d[i + q] += (s[j + q] - d[i + q]) * k;
        }
}
/** How far past the picture's edges rays are painted (px). */
export const RAY_SPARE = 64;
/** They're worked out again each time we've looked this much further along (px), and as often round the day as this. */
export const RAY_PAN = 6;
const RAY_HOUR = 0.005;
/** Which rays there are to see from here just now: the same for the same. */
export const raysKey = ({ c }, hours, v, m) => `${Math.round(mod(hours, 4) / RAY_HOUR)}|${Math.round(v.pan / RAY_PAN)}|${v.w}|${v.h}|${v.ox}|${v.oy}|${c.flyers.map((f) => f(m).map((q) => `${Math.round(q.x / 3)},${Math.round(q.y / 3)}`)).join()}`;
/** Find what's in the light's way in a room, if any gets there: it takes a while, once. (Under the sea, and in a cave, it's another matter; indoors, what comes in at the window has beams of its own.) */
export function airOf(room) {
    const { c, layers } = room;
    if (!c.heaven || !c.outdoors || c.dark || c.fixed)
        return null;
    return (room.air ??= airspace({ fg: c.fg, ground: c.ground, open: c.heaven.open, hz: c.heaven.arc.hz, layers: layers.slice(1) }));
}
/** For one who only works out rays: let go of a room's pictures, once it's known what's in the light's way. False if there are never any rays in it. */
export function onlyAir(room) {
    const some = !!airOf(room);
    const { c, layers } = room;
    const none = () => new Uint8ClampedArray(new ArrayBuffer(0));
    for (const p of [c.bg, c.fg, c.near, c.close, ...layers.map((l) => l.px)])
        p.data = none();
    if (c.ground)
        Object.assign(c.ground, { at: new Uint8Array(0), shade: new Uint8Array(0), still: new Uint8Array(0), uprights: [], broad: [] });
    return some;
}
/** Below this, by our feet, there's hardly any air between us and the ground for light to show on. */
const RAYS_END = 316;
/**
 * The sun's rays, in see-through pieces: one before each layer of the
 * background, for the air between it and the next, and one on the ground and
 * what stands there. They change with the hour, and as things pass in front of
 * the sun when we look along.
 */
export function rayPieces(room, hours, v, m) {
    const { c, layers } = room;
    const { heaven, fg } = c;
    const air = airOf(room);
    if (!heaven || !air)
        return [];
    const key = raysKey(room, hours, v, m);
    if (room.rays.key === key)
        return room.rays.pieces;
    const pan = Math.round(v.pan / RAY_PAN) * RAY_PAN;
    const now = nowAt(Math.round(mod(hours, 4) / RAY_HOUR) * RAY_HOUR, heaven.arc, heaven.r);
    const light = raysOf(now, heaven.copper, heaven.own?.glow, heaven.moonless);
    if (heaven.eclipse)
        light.a *= 1 - eclipsed(now).dark;
    const slides = layers.map((l) => slid(c, l.rate, pan, true));
    const sun = { x: now.x - slides[0], y: now.y };
    const [w, h] = [v.w + RAY_SPARE * 2, Math.min(v.h, v.oy + RAYS_END)];
    const below = Math.max(1, Math.min(h, coveredFrom(fg) - fg.oy + v.oy));
    // Each layer's air: from it to the next one nearer.
    const zs = [air.clouds.z, ...air.layers.map((l) => l.z)];
    const parts = [...zs.map((z, k) => [zs[k + 1] ?? 0, z]), ...air.things.map((t) => [0, t.z])];
    const from = { x: -v.ox - RAY_SPARE, y: -v.oy };
    const lit = light.a < 0.01 ? null : lightAir({
        sun, ...from, w, h, haze: air.haze, parts, ground: air.ground,
        blockers: [{ b: air.clouds, slid: slides[0] }, ...air.layers.map((b, k) => ({ b, slid: slides[k + 1] })), ...air.things.map((b) => ({ b, slid: pan })), ...c.flyers.flatMap((f) => f(m)).map((q) => ({ b: flying(q), slid: slid(c, q.rate, pan, true) }))],
    });
    const piece = (slot, z, slide, rows, field, pick) => {
        const px = new Px(w, rows);
        px.glass = true;
        px.ox = v.ox + RAY_SPARE;
        px.oy = v.oy;
        if (lit)
            layRays(px, lit, from.x, from.y, light, field, pick);
        // (Worked out where it is in the picture; it's to be put where it is in the room.)
        px.ox -= Math.round(pan * slide);
        return { slot, z, x: -px.ox, y: -px.oy, slide, px };
    };
    const pieces = layers.map((l, k) => piece(`ray-${k}`, k * LAYER_Z + 7, slideOf(c, l.rate, true), below, lit?.parts[k] ?? null));
    const on = (px, py) => {
        const [x, y] = [px - v.ox - RAY_SPARE + pan + fg.ox, py - v.oy + fg.oy];
        const what = x >= 0 && y >= 0 && x < fg.w && y < fg.h ? air.on[y * fg.w + x] : 0;
        return what === 0 ? null : what === 1 ? lit.ground : lit.parts[layers.length + what - 2];
    };
    pieces.push(piece('ray-ground', 202, 1, h, null, on));
    room.rays = { key, pieces };
    return pieces;
}
/** Where a room's sun or moon is at an hour. */
export const nowOf = ({ c }, hours) => nowAt(hours, c.heaven?.arc, c.heaven?.r);
/** How much of the sun or moon can be seen past what's in front of it, 0..1, at (x, y) of the picture (looking straight ahead: a glance aside doesn't put the room in the shade). */
function shown({ c, layers }, v, x, y) {
    let sum = 0;
    for (const [a, b] of FACE) {
        const i = Math.round(x + a * c.heaven.r);
        const j = Math.round(y + b * c.heaven.r);
        // (Indoors, the wall doesn't count: it's what comes through its windows that matters.)
        const solid = (q, ox) => {
            const [s, t] = [i + q.ox - ox, j + q.oy - v.oy];
            return s >= 0 && t >= 0 && s < q.w && t < q.h && q.data[(t * q.w + s) * 4 + 3] >= 200;
        };
        if ((c.outdoors && solid(c.fg, v.ox - v.pan)) || layers.some((l, k) => k > 0 && solid(l.px, v.ox - slid(c, l.rate, v.pan, true))))
            continue;
        // (Out of the picture, nothing's known to be in the way.)
        const q = layers[0].px;
        const s = (j + q.oy - v.oy) * q.w + i + q.ox - (v.ox - slid(c, SKY_RATE, v.pan, true));
        sum += j < 0 ? 1 : 0.5 + (c.heaven.open[s] ?? 255) / 510;
    }
    return sum / FACE.length;
}
// --- shared pieces ---------------------------------------------------------------
export const mod = (a, n) => ((a % n) + n) % n;
export const INK = [28, 20, 38];
/**
 * Something that comes through by itself `every` so many seconds, or when `id`
 * is touched: seconds into its pass, or Infinity when it isn't there. One that
 * would already be half way when the touched one has gone waits its next turn.
 */
export function passing(m, id, every, lasts, offset = 0) {
    const touched = m.since(id);
    if (touched < lasts)
        return touched;
    const own = mod(m.clock + offset, every);
    return own < lasts && touched - lasts >= own ? own : Infinity;
}
export function shadow(p, x, y, r, a = 0.34) {
    for (let j = -3; j <= 3; j++)
        for (let i = -r; i <= r; i++)
            if ((i / r) ** 2 + (j / 3.4) ** 2 <= 1)
                p.set(x + i, y + j, [14, 8, 28], a);
}
/**
 * The shadow something throws along the ground: its pixels, laid over from
 * its foot at `y`. Every px of height falls `dx` across and `dy` down.
 */
export function cast(p, pts, y, dx, dy, a = 0.3) {
    const done = new Set();
    for (const [i, j] of pts) {
        const up = y - j;
        if (up < 0)
            continue;
        const x1 = Math.round(i + up * dx);
        const y1 = Math.round(y + up * dy);
        const key = (y1 + 2000) * 8192 + x1 + 2000;
        if (done.has(key))
            continue;
        done.add(key);
        p.set(x1, y1, [24, 12, 34], a * (1 - Math.min(0.6, up / 260)));
    }
}
/** What can be touched in a room, looking `pan` px along and `lift` up, each where it is against the ground: the sun or moon is where it was last drawn. */
export function touchable({ c }, pan = 0, lift = 0) {
    const at = c.heaven && bodyZone(c.now, c.heaven.r);
    return c.touch.flatMap((z, i) => {
        if (z.id === 'sky' && c.heaven)
            return at ? [{ ...z, ...at }] : [];
        const rate = rateOf(c, i, 'touch');
        return z.far ? [{ ...z, x: z.x + pan - slid(c, rate, pan, true), ...(lift ? { y: z.y - lift + slid(c, rate, lift, true) } : {}) }] : [z];
    });
}
/** From `shown` hours toward `target`, the short way round the day, `dt` seconds on. */
export function easeHours(shown, target, dt) {
    const d = mod(target - shown + 2, 4) - 2;
    return Math.abs(d) < 0.002 ? mod(target, 4) : mod(shown + d * (1 - Math.exp(-dt / 0.14)), 4);
}
/** How the light from the window leans now, on this side of it: `most` at sunrise, across to -`most` at sunset. */
export const leaning = (c, most) => c.now.lean * most;
/**
 * A sunbeam (or a moonbeam) in at a window, for a room to draw live: `at` says
 * where it goes just now. It goes behind furniture and onto it, the window's
 * bars and curtains (`curtain`: their id) are in its way, and it's gone when the
 * sun is behind something outside.
 */
export function sunbeam(c, at, col, o = {}) {
    const dx = c.fg.ox + c.L;
    let was = '';
    let light = null;
    return (p, a) => {
        const b = at();
        // (Curtains hang in a fifth of the window at each side, open.)
        const drawn = o.curtain ? (c.is(o.curtain) ? 0.2 : 0.52) * b.w : 0;
        const key = `${b.x}|${b.y}|${b.w}|${b.end}|${b.foot.map(Math.round)}`;
        if (key !== was || !light) {
            was = key;
            c.depths ??= depths(c.fg, c.floorboards, 150, true);
            light = fallen(c.fg, c.depths, { ...b, foot: [Math.round(b.foot[0]), Math.round(b.foot[1])], drawn }, dx);
        }
        // (High up, it's over whatever's across the way.)
        shineIn(p, light, col, a * c.now.a * Math.max(c.now.seen, c.now.high) * (c.now.kind === 'sun' ? 1 : (o.moon ?? 0.4)));
    };
}
/** The sun's (or moon's) track on water, for `ripples`: strongest when it's low. */
export const glint = (c, col) => ({ x: c.now.x, col: c.now.kind === 'sun' ? col : [214, 220, 255], a: c.now.a * c.now.seen * (1 - 0.7 * c.now.high) });
/** A floor in perspective: `f(u, v)` gives the colour at a point on it. */
export function floor3d(c, p, y0, vanish, f) {
    for (let y = y0; y < c.B; y++) {
        const k = 100 / (y - vanish);
        const v = 60 * k;
        for (let x = c.L; x < c.R; x++)
            p.set(x, y, f((x - 240) * k, v, x, y));
    }
    if (p === c.fg)
        laid(c, vanish, y0);
}
/** Boards running away from the viewer. */
export function boards(c, y0, vanish, base, width = 14) {
    const tones = [ramp(base)[2], mix(ramp(base)[2], ramp(base)[1], 0.3), mix(ramp(base)[2], ramp(base)[3], 0.35), mix(ramp(base)[2], ramp(base)[1], 0.15)];
    const line = mix(ramp(base)[1], ramp(base)[0], 0.45);
    floor3d(c, c.fg, y0, vanish, (u, v, x, y) => {
        const b = Math.floor(u / width);
        const fu = mod(u / width, 1);
        const off = mod(b * 37, 11);
        if (fu < 100 / (y - vanish) / width)
            return line;
        const seam = mod(v + off * 4, 42);
        if (seam < 1.1)
            return line;
        // A few streaks of grain.
        if (mod(b * 13 + Math.floor((v + off) * 1.7), 17) === 0 && (x + b) % 7 < 4)
            return mix(tones[mod(b * 5, 4)], line, 0.3);
        return tones[mod(b * 5 + Math.floor((v + off * 4) / 42), 4)];
    });
}
export function bricks(p, x, y, w, h, base, bw = 9, bh = 4) {
    const r = ramp(base);
    p.rect(x, y, w, h, mix(r[1], r[0], 0.4));
    for (let j = 0, row = 0; j < h; j += bh + 1, row++) {
        for (let i = row % 2 ? -Math.floor(bw / 2) : 0; i < w; i += bw + 1) {
            const k = mod(i * 7 + row * 13, 9);
            const col = k === 0 ? r[3] : k < 3 ? mix(r[2], r[1], 0.5) : k < 5 ? mix(r[2], r[3], 0.3) : r[2];
            const x0 = Math.max(0, i);
            const x1 = Math.min(w, i + bw);
            if (x1 <= x0)
                continue;
            const hh = Math.min(bh, h - j);
            p.rect(x + x0, y + j, x1 - x0, hh, col);
            p.rect(x + x0, y + j, x1 - x0, 1, mix(col, r[4], 0.25));
            if (hh === bh)
                p.rect(x + x0, y + j + bh - 1, x1 - x0, 1, mix(col, r[1], 0.5));
        }
    }
}
/** A sagging wire with bulbs; returns where the bulbs are. */
export function wire(p, a, b, sag, every) {
    const out = [];
    const n = Math.max(2, Math.round(Math.abs(b[0] - a[0])));
    for (let i = 0; i <= n; i++) {
        const t = i / n;
        const x = a[0] + (b[0] - a[0]) * t;
        const y = a[1] + (b[1] - a[1]) * t + sag * 4 * t * (1 - t);
        p.set(x, y, INK);
        if (i % every === Math.floor(every / 2))
            out.push([Math.round(x), Math.round(y) + 1]);
    }
    return out;
}
/** A leafy plant in a pot. */
export function plant(p, x, y, size, pot, leaf = hex('#4d9a5b'), seed = 1) {
    const r = rng(seed * 97);
    const g = ramp(leaf);
    const n = Math.round(size * 0.7);
    for (let k = 0; k < n; k++) {
        const ang = -Math.PI * (0.08 + 0.84 * ((k + 0.5) / n));
        const len = size * (0.65 + r() * 0.5);
        const tip = [x + Math.cos(ang) * len * 0.8, y - size * 0.35 + Math.sin(ang) * len];
        const midp = [x + Math.cos(ang) * len * 0.3, y - size * 0.45 + Math.sin(ang) * len * 0.75];
        paint(p, limb([[x, y - size * 0.35], midp, tip], [1, 2.2, 0.5]), [g[0], g[1], k % 3 ? g[2] : g[3], g[3], g[4]], { sh: 1, hi: 1, line: k % 2 === 0 });
    }
    const w = size * 0.34;
    paint(p, poly([[x - w, y - size * 0.42], [x + w, y - size * 0.42], [x + w * 0.72, y], [x - w * 0.72, y]]), ramp(pot), { sh: 3, hi: 1 });
    paint(p, box(Math.round(x - w - 1), Math.round(y - size * 0.45), Math.round(w * 2 + 3), 3), ramp(pot), { sh: 1, hi: 1 });
}
const people = new Map();
/** Someone in the background, about 44 px tall (`big` times that), dancing at `amp` (kept pose by pose, like the students). */
export function extra(p, x, y, l, t, amp, pace = 1, big = 1) {
    const size = amp < 0.12 ? 0 : amp < 0.6 ? 0.5 : 1;
    // Idle, they only breathe.
    const down = size ? steps(dip(t)) : mod(t, 2) < 1 ? 0 : 1;
    const side = size ? steps(sway(t, pace)) : 0;
    const foot = size > 0.2 ? stepping(t, pace) : 0;
    const sh = l.shade;
    const key = `${l.skin}|${l.hair}|${l.top}|${l.bottom}|${l.arms}|${l.hairStyle}|${sh ? `${sh.ambient}${sh.rim}${sh.a}${sh.side}` : ''}|${down},${side},${foot}|${size}|${big}`;
    let q = people.get(key);
    if (!q) {
        q = person(l, down, side, foot, size);
        if (big !== 1)
            q = shrunk(q, big);
        if (people.size > 1800)
            people.clear();
        people.set(key, q);
    }
    if (p.casting)
        castSprite(p, q, Math.round(x) - q.ox + p.ox, Math.round(y) - q.oy + p.oy, q.oy);
    p.blit(q, x - q.ox, y - q.oy);
}
function person(l, down, side, foot, amp) {
    const q = new Px(56, 70);
    q.ox = 28;
    q.oy = 66;
    const drop = down * (amp ? 2 * amp : 0.6);
    const hx = side * 1.6 * amp;
    const skin = ramp(l.skin ?? '#c98f68');
    const top = ramp(l.top);
    const bot = ramp(l.bottom ?? '#4a4e70');
    const hair = ramp(l.hair ?? '#3a2630');
    const hip = [hx * 0.5, -11 + drop];
    const sh = [hx, -22 + drop];
    const hd = [Math.round(sh[0] * 1.3), Math.round(-32 + drop)];
    if (l.hairStyle === 'long')
        paint(q, blob([[hd[0], hd[1] - 11], [hd[0] + 11, hd[1] - 4], [hd[0] + 11, hd[1] + 12], [hd[0] - 11, hd[1] + 12], [hd[0] - 11, hd[1] - 4]]), hair, { sh: 2 });
    if (l.hairStyle === 'bun')
        paint(q, ell(hd[0], hd[1] - 11, 4), hair, { sh: 1 });
    for (const s of [-1, 1]) {
        const lift = foot === s ? 2 * amp : 0;
        paint(q, limb([[hip[0] + s * 2.6, hip[1]], [s * 3.6, -3 - lift]], [2.9, 2.4]), bot, { sh: 1, hi: 0 });
        q.rect(s * 3.6 - 3, -2 - lift, 7, 2, INK);
    }
    paint(q, poly([[sh[0] - 5, sh[1]], [sh[0] + 5, sh[1]], [sh[0] + 6, sh[1] + 3], [hip[0] + 5, hip[1] + 1], [hip[0] - 5, hip[1] + 1], [sh[0] - 6, sh[1] + 3]]), top, { sh: 2 });
    const a = l.arms ?? 'down';
    for (const s of [-1, 1]) {
        const from = [sh[0] + s * 5, sh[1] + 2];
        const up = a === 'up' || (a === 'one' && s > 0);
        const to = up ? [sh[0] + s * 13 + side, sh[1] - 12 + drop * 2] : a === 'fold' ? [sh[0] - s * 2, sh[1] + 6] : a === 'mop' ? [sh[0] + 9 + s * 2, sh[1] + 5 + s * 2] : a === 'glass' ? [sh[0] + s * 4 + 2, sh[1] + 5] : [sh[0] + s * 8, sh[1] + 10];
        const el = up ? [from[0] + s * 5, from[1] - 3] : [(from[0] + to[0]) / 2 + s * 2, (from[1] + to[1]) / 2 + 1];
        paint(q, limb([from, el, to], [2.2, 2, 1.7]), skin, { sh: 0, hi: 0 });
        paint(q, limb([from, [(from[0] + el[0]) / 2, (from[1] + el[1]) / 2]], [2.5, 2.4]), top, { sh: 0, hi: 0 });
    }
    if (a === 'mop') {
        q.line(sh[0] + 10, sh[1] - 8, sh[0] + 16, -2, hex('#d8b487'));
        paint(q, blob([[sh[0] + 11, -5], [sh[0] + 20, -5], [sh[0] + 23, 0], [sh[0] + 8, 0]]), ramp('#e7e2ea'), { sh: 1 });
    }
    paint(q, ell(hd[0], hd[1], 9.5, 9), skin, { sh: 2, hi: 0 });
    for (const s of [-1, 1])
        q.rect(hd[0] + s * 4, hd[1] + 1, 1, 3, INK);
    q.rect(hd[0], hd[1] + 6, 2, 1, skin[0]);
    if (l.hairStyle === 'cap') {
        paint(q, blob([[hd[0] - 10, hd[1] - 2], [hd[0] - 9, hd[1] - 9], [hd[0], hd[1] - 12], [hd[0] + 9, hd[1] - 9], [hd[0] + 10, hd[1] - 2]]), top, { sh: 2 });
        q.rect(hd[0] + 4, hd[1] - 3, 11, 2, top[1]);
    }
    else
        paint(q, blob([[hd[0] - 10, hd[1] + 2], [hd[0] - 10, hd[1] - 7], [hd[0], hd[1] - 12], [hd[0] + 10, hd[1] - 7], [hd[0] + 10, hd[1] + 2], [hd[0] + 7, hd[1] - 3], [hd[0] - 3, hd[1] - 4]]), hair, { sh: 2 });
    if (l.shade)
        lightFigure(q, l.shade.ambient, { col: l.shade.rim, a: l.shade.a, side: l.shade.side });
    return q;
}
/** Dust or sparks drifting in a box. */
export function motes(p, x, y, w, h, n, clock, col, a, rise = 3) {
    for (let k = 0; k < n; k++) {
        // (The sway is outside the wrap, or one near the edge would flick from side to side.)
        const mx = x + mod(k * 47.3, w) + Math.sin(clock * 0.4 + k) * 9;
        const my = y + mod(k * 31.7 - clock * rise * (1 + (k % 3) * 0.4), h);
        const tw = 0.5 + 0.5 * Math.sin(clock * 1.7 + k * 2.1);
        if (tw > 0.25)
            screen(p, mx, my, col, a * tw);
    }
}
export const glowAt = (p, x, y, rx, ry, col, a) => glow(p, { x, y, rx, ry, col, a });
export { blob, box, ell, flat, limb, paint, poly, ramp, screen };
