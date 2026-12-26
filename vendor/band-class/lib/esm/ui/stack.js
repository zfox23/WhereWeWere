/**
 * Band Class — a picture in layers, put together by the browser: each piece
 * of it is a small canvas, blown up and slid along with a transform, which the
 * graphics chip does without painting anything. So looking around is as smooth
 * as the screen, however long what moves in the room takes to paint.
 */
/** A see-through pixel, and what it has to look like over black. */
export const PROBE = [200, 100, 40, 128];
const OVER_BLACK = [100, 50, 20];
/** Whether a see-through bitmap is shown as it should be here: tried, on the very kind of canvas it would be shown on. */
export function shownRight(bmp, doc = document) {
    if (!bmp)
        return false;
    try {
        const canvas = doc.createElement('canvas');
        const show = canvas.getContext('bitmaprenderer');
        const eye = doc.createElement('canvas');
        [eye.width, eye.height] = [1, 1];
        const look = eye.getContext('2d', { willReadFrequently: true });
        if (!show || !look)
            return false;
        show.transferFromImageBitmap(bmp);
        look.fillStyle = '#000';
        look.fillRect(0, 0, 1, 1);
        look.drawImage(canvas, 0, 0);
        const seen = look.getImageData(0, 0, 1, 1).data;
        return OVER_BLACK.every((v, k) => Math.abs(seen[k] - v) < 8);
    }
    catch {
        return false;
    }
}
/** Let go of a sheet that won't be shown. */
export const drop = ({ image }) => {
    if (image && 'close' in image)
        image.close();
};
function fill(el, { image, w, h }) {
    if (!image)
        return;
    if ('close' in image)
        return el.getContext('bitmaprenderer')?.transferFromImageBitmap(image);
    if (el.width !== w)
        el.width = w;
    if (el.height !== h)
        el.height = h;
    el.getContext('2d')?.putImageData(new ImageData(image, w, h), 0, 0);
}
/** A sharp layer's pixels mustn't be smaller than the screen's own, or some would be left out: below this many of those to one of the art's, there's another of it to show instead ('blunt'), as coarse as the rest. */
const SHARP_FROM = 1.99;
/** Where a sheet's edges go, across (`right`: only for one that's drawn out between two speeds; it can come to be left of the other), and its top. */
function edges({ x, y, slide, w, k = 1, to }, c, snap) {
    return {
        left: snap((c.ox + x - c.pan * slide) * c.scale),
        top: snap((c.oy + y + (c.lift ?? 0) * slide) * c.scale),
        ...(to === undefined ? {} : { right: snap((c.ox + x + w / k - c.pan * to) * c.scale) }),
    };
}
/**
 * Rays of light take the place of those before over about as long as there was
 * between them (ms), and no more than this; the first after a while, sooner.
 * (They aren't slid along with the sun meanwhile: what cuts them stays where it
 * is, so they turn about that, and sliding only puts them further out.)
 */
const BLEND = 1000;
const BLEND_FIRST = 60;
/** After longer than this they aren't keeping up with anything: it's the first of some new ones. */
const BLEND_GAP = 1200;
/** How strongly rays show follows the song over about this long (ms): quicker, and the whole sky flickers with it. */
const GLOW = 900;
/** Something to draw a sheet from again and again. */
function source(doc, s) {
    if (!s.image)
        return null;
    if ('close' in s.image)
        return s.image;
    const el = doc.createElement('canvas');
    fill(el, s);
    return el;
}
/**
 * The rays between one layer and the next. New ones take the place of the last
 * by being mixed with them, so much of one and the rest of the other: laid one
 * over the other and faded, the two would never quite add up to either.
 */
class Shaft {
    shown;
    now;
    was = null;
    drawn = '';
    turn = 0;
    constructor(shown, s) {
        this.shown = shown;
        this.now = { s, from: source(shown.el.ownerDocument, s) };
    }
    next(s) {
        const { shown, was } = this;
        if (was && shown.at) {
            // Still on their way from the last ones: on from just as they are.
            const el = shown.el.ownerDocument.createElement('canvas');
            [el.width, el.height] = [shown.el.width, shown.el.height];
            el.getContext('2d')?.drawImage(shown.el, 0, 0);
            drop(was.s);
            drop(this.now.s);
            this.was = { s: { ...shown.at, image: null }, from: el };
        }
        else
            this.was = this.now;
        this.now = { s, from: source(this.shown.el.ownerDocument, s) };
        this.turn++;
    }
    /** Show them `k` of the way from the last to the newest. */
    blend(k) {
        const what = `${this.turn}|${this.was ? k.toFixed(3) : 1}`;
        if (what === this.drawn)
            return;
        this.drawn = what;
        const { shown, now, was } = this;
        const mix = [...(was && k < 1 ? [{ ...was, a: 1 - k }] : []), { ...now, a: was ? k : 1 }].filter((q) => q.from);
        shown.el.style.display = mix.length ? '' : 'none';
        if (!mix.length)
            return void (shown.at = null);
        // Room for both, wherever each is.
        const [x, y] = [Math.min(...mix.map((q) => q.s.x)), Math.min(...mix.map((q) => q.s.y))];
        const [w, h] = [Math.max(...mix.map((q) => q.s.x + q.s.w)) - x, Math.max(...mix.map((q) => q.s.y + q.s.h)) - y];
        const { el } = shown;
        const g = el.getContext('2d');
        if (el.width !== w || el.height !== h)
            [el.width, el.height] = [w, h];
        else
            g?.clearRect(0, 0, w, h);
        shown.at = { ...now.s, x, y, w, h };
        if (!g)
            return;
        g.imageSmoothingEnabled = false;
        g.globalCompositeOperation = 'lighter';
        for (const q of mix) {
            g.globalAlpha = q.a;
            g.drawImage(q.from, q.s.x - x, q.s.y - y);
        }
        if (was && k >= 1) {
            drop(was.s);
            this.was = null;
            this.drawn = `${this.turn}|1`;
        }
    }
    end() {
        drop(this.now.s);
        if (this.was)
            drop(this.was.s);
    }
}
/** Everything that makes up one time of day in one room, as painted for one setting. */
class Group {
    el;
    layers = new Map();
    /** Rays of light: the newest, and those they're taking the place of. */
    rays = new Map();
    /** When the newest came, and how long they take to come in. */
    blend = { at: -Infinity, for: 0 };
    glow = 1;
    /** How strongly they show just now: it follows, slowly, what the song makes of it. */
    glowing = null;
    constructor(host) {
        this.el = host.ownerDocument.createElement('div');
        this.el.style.cssText = 'position:absolute;inset:0;overflow:hidden;visibility:hidden;pointer-events:none';
        host.append(this.el);
    }
    canvas(z, change = 'transform') {
        const el = this.el.ownerDocument.createElement('canvas');
        el.style.cssText = `position:absolute;left:0;top:0;transform-origin:0 0;image-rendering:pixelated;will-change:${change};z-index:${z}`;
        this.el.append(el);
        return { el, at: null, moved: '', size: '' };
    }
    put(s) {
        let l = this.layers.get(s.slot);
        if (!l)
            this.layers.set(s.slot, (l = this.canvas(s.z)));
        this.lay(l, s);
    }
    /** Rays come all together, and fade in over the last ones, so that few of them do for smooth. `t`: ms. */
    shine(sheets, t) {
        const gap = t - this.blend.at;
        this.blend = { at: t, for: this.rays.size ? (gap > BLEND_GAP ? BLEND_FIRST : Math.min(gap, BLEND)) : 0 };
        for (const s of sheets) {
            const r = this.rays.get(s.slot);
            if (r)
                r.next(s);
            else
                this.rays.set(s.slot, new Shaft(this.canvas(s.z, 'transform, opacity'), s));
        }
    }
    lay(l, s) {
        fill(l.el, s);
        if (l.at?.z !== s.z)
            l.el.style.zIndex = String(s.z);
        if (!s.image !== !l.at?.image || !l.at)
            l.el.style.display = s.image ? '' : 'none';
        // (What it was made from has been handed on: only whether there was anything matters now.)
        l.at = s;
    }
    /** How strongly rays of light show. */
    glimmer(a) {
        this.glow = a;
    }
    /** Only these of the slots that come and go are there now. */
    keep(live, still) {
        for (const [slot, l] of this.layers)
            if (!live.has(slot) && !still.has(slot)) {
                l.el.remove();
                this.layers.delete(slot);
            }
    }
    place(c, dpr, wanted, t) {
        // To the nearest of the screen's own pixels: finer than the art's, so it glides, and never blurred.
        const snap = (v) => Math.round(v * dpr) / dpr;
        const put = (l) => {
            if (!l.at?.image)
                return;
            const { w, h, k = 1 } = l.at;
            const size = `${(w * c.scale) / k}px ${(h * c.scale) / k}px`;
            if (size !== l.size) {
                [l.el.style.width, l.el.style.height] = size.split(' ');
                l.size = size;
            }
            const { left, top, right } = edges(l.at, c, snap);
            let drawnOut = '';
            if (right !== undefined) {
                // From the one edge to the other, whichever way round they've come to be; never quite nothing.
                const wide = right - left;
                const least = c.scale;
                drawnOut = ` scaleX(${((Math.abs(wide) < least ? (wide < 0 ? -least : least) : wide) / ((w * c.scale) / k)).toFixed(5)})`;
            }
            const moved = `translate3d(${left}px, ${top}px, 0)${drawnOut}`;
            if (moved !== l.moved)
                l.el.style.transform = l.moved = moved;
        };
        // (Having the browser smooth the sharp one instead turned what's see-through black on a phone.)
        const coarse = c.scale * dpr < SHARP_FROM && !!this.layers.get('blunt')?.at?.image;
        for (const [slot, l] of this.layers) {
            if ((slot === 'sharp' || slot === 'blunt') && l.at?.image)
                l.el.style.display = (slot === 'blunt') === coarse ? '' : 'none';
            if ((slot === 'close' || slot === 'shade') && l.at?.image)
                l.el.style.display = (slot === 'close' ? wanted.close : wanted.shadows) ? '' : 'none';
            put(l);
        }
        const k = this.blend.for ? Math.min(1, Math.max(0, (t - this.blend.at) / this.blend.for)) : 1;
        const had = this.glowing;
        this.glowing = { a: had ? had.a + (this.glow - had.a) * (1 - Math.exp(-Math.max(0, t - had.t) / GLOW)) : this.glow, t };
        const o = (wanted.rays ? this.glowing.a : 0).toFixed(3);
        for (const r of this.rays.values()) {
            if (wanted.rays)
                r.blend(k);
            put(r.shown);
            if (r.shown.el.style.opacity !== o)
                r.shown.el.style.opacity = o;
        }
    }
    show(on, opacity = 1, z = 0) {
        const [v, o] = [on ? 'visible' : 'hidden', String(opacity)];
        if (this.el.style.visibility !== v)
            this.el.style.visibility = v;
        if (this.el.style.opacity !== o)
            this.el.style.opacity = o;
        if (this.el.style.zIndex !== String(z))
            this.el.style.zIndex = String(z);
    }
    remove() {
        for (const r of this.rays.values())
            r.end();
        this.el.remove();
    }
}
/** These change with the hour, and only come when they do. */
const HOURLY = ['sun', 'shade'];
/** And these are rays of light, which change with that and as we look along. */
const isRay = (slot) => slot.startsWith('ray-');
export class Stack {
    host;
    groups = new Map();
    stills = new Map();
    constructor(host) {
        this.host = host;
    }
    has = (key) => this.groups.has(key);
    group(key) {
        let g = this.groups.get(key);
        if (!g)
            this.groups.set(key, (g = new Group(this.host)));
        return g;
    }
    /** The pieces that stay as they are. */
    still(key, sheets) {
        const g = this.group(key);
        for (const s of sheets)
            g.put(s);
        this.stills.set(key, new Set([...(this.stills.get(key) ?? []), ...sheets.map((s) => s.slot)]));
    }
    /** What moves, as it is now. `slots`: all there are; those without a new sheet stay as they were. */
    live(key, sheets, slots, rays = 1, t = performance.now()) {
        const g = this.groups.get(key);
        if (!g)
            return sheets.forEach(drop);
        for (const s of sheets)
            if (!isRay(s.slot))
                g.put(s);
        g.glimmer(rays);
        this.rays(key, sheets.filter((s) => isRay(s.slot)), t);
        g.keep(new Set(slots), new Set([...(this.stills.get(key) ?? []), ...HOURLY]));
    }
    /** The sun's rays, as they are now. */
    rays(key, sheets, t = performance.now()) {
        if (!sheets.length)
            return;
        const g = this.groups.get(key);
        if (g)
            g.shine(sheets, t);
        else
            sheets.forEach(drop);
    }
    /** Lay it all out for this moment. */
    show(s, c, dpr, wanted, t = performance.now()) {
        for (const [key, g] of this.groups) {
            const on = key === s.from || (key === s.to && s.k > 0);
            g.show(on, key === s.to ? s.k : 1, key === s.to ? 1 : 0);
            if (on)
                g.place(c, dpr, wanted, t);
        }
    }
    /** Forget the groups that aren't wanted any more. */
    only(wanted) {
        for (const [key, g] of this.groups)
            if (!wanted(key)) {
                g.remove();
                this.groups.delete(key);
                this.stills.delete(key);
            }
    }
    clear() {
        this.only(() => false);
    }
}
/**
 * The same picture as a Stack shows, but on a canvas, to be saved: every
 * layer drawn where it goes, at a whole number of px to each of the art's.
 */
export class Flat {
    doc;
    groups = new Map();
    stills = new Map();
    rays = new Map();
    spare = null;
    blend = null;
    look;
    /** `soft`: without the graphics chip, where it can't be relied on. */
    constructor(doc = document, soft = false) {
        this.doc = doc;
        this.look = { willReadFrequently: soft };
    }
    /** Some of an hour's layers, as they come from the worker. `still`: they stay. `slots`: all there are of the others. */
    take(key, still, sheets, slots) {
        let g = this.groups.get(key);
        if (!g)
            this.groups.set(key, (g = new Map()));
        for (const s of sheets) {
            const had = g.get(s.slot);
            if (had)
                drop(had.s);
            g.set(s.slot, { s, from: source(this.doc, s) });
        }
        const stay = this.stills.get(key) ?? new Set(HOURLY);
        this.stills.set(key, stay);
        if (still)
            return sheets.forEach((s) => stay.add(s.slot));
        const live = new Set(slots);
        for (const [slot, { s }] of g)
            if (!stay.has(slot) && !live.has(slot)) {
                drop(s);
                g.delete(slot);
            }
    }
    /** Draw it, all over `g`'s canvas. `rays`: by the time of day, and `glow`: how strongly they show. `later`: others that will be wanted again. */
    draw(g, s, c, rays, glow, later = []) {
        const { width, height } = g.canvas;
        g.globalAlpha = 1;
        g.fillStyle = '#000';
        g.fillRect(0, 0, width, height);
        this.group(g, s.from, c, rays.get(s.from), glow);
        // (What fades in does so as one picture, not a layer at a time.)
        if (s.to && s.k > 0) {
            const over = (this.spare ??= this.doc.createElement('canvas'));
            if (over.width !== width || over.height !== height)
                [over.width, over.height] = [width, height];
            const o = over.getContext('2d', this.look);
            o.clearRect(0, 0, width, height);
            this.group(o, s.to, c, rays.get(s.to), glow);
            g.globalAlpha = s.k;
            g.drawImage(over, 0, 0);
            g.globalAlpha = 1;
        }
        // Rays that have gone by aren't wanted again.
        const kept = new Set([...rays.values(), ...later].flatMap((t) => [...t.was, ...t.next]));
        for (const q of this.rays.keys())
            if (!kept.has(q)) {
                drop(q);
                this.rays.delete(q);
            }
    }
    group(g, key, c, rays, glow) {
        const layers = this.groups.get(key);
        if (!layers)
            return;
        g.imageSmoothingEnabled = false;
        const coarse = c.scale < SHARP_FROM && !!layers.get('blunt')?.from;
        const list = [];
        for (const [slot, l] of layers)
            if (l.from && slot !== (coarse ? 'sharp' : 'blunt'))
                list.push({ z: l.s.z, draw: () => this.lay(g, l.s, l.from, c) });
        for (const slot of new Set(rays ? [...rays.was, ...rays.next].map((s) => s.slot) : [])) {
            const [was, next] = [rays.was, rays.next].map((l) => l.find((s) => s.slot === slot));
            list.push({ z: (next ?? was).z, draw: () => this.shine(g, was, next, rays.u, glow, c) });
        }
        for (const l of list.sort((a, b) => a.z - b.z))
            l.draw();
    }
    lay(g, s, from, c) {
        const { left, top, right } = edges(s, c, Math.round);
        const [w, h] = [(s.w * c.scale) / (s.k ?? 1), (s.h * c.scale) / (s.k ?? 1)];
        if (right === undefined || right > left)
            return g.drawImage(from, left, top, right === undefined ? w : right - left, h);
        // (Its edges have changed places.)
        g.save();
        g.translate(left, top);
        g.scale(-1, 1);
        g.drawImage(from, 0, 0, Math.max(1, left - right), h);
        g.restore();
    }
    /** Rays, so much of what they were and the rest of what they'll be, mixed before they're laid over anything (see `Shaft`). */
    shine(g, was, next, u, glow, c) {
        const mix = [{ s: was, a: next ? 1 - u : 1 }, { s: next, a: was ? u : 1 }].flatMap(({ s, a }) => {
            if (!s || a <= 0)
                return [];
            if (!this.rays.has(s))
                this.rays.set(s, source(this.doc, s));
            const from = this.rays.get(s);
            return from ? [{ s, from, a }] : [];
        });
        if (!mix.length)
            return;
        const [x, y] = [Math.min(...mix.map((q) => q.s.x)), Math.min(...mix.map((q) => q.s.y))];
        const [w, h] = [Math.max(...mix.map((q) => q.s.x + q.s.w)) - x, Math.max(...mix.map((q) => q.s.y + q.s.h)) - y];
        const el = (this.blend ??= this.doc.createElement('canvas'));
        // (Setting its size wipes it.)
        [el.width, el.height] = [w, h];
        const b = el.getContext('2d', this.look);
        b.imageSmoothingEnabled = false;
        b.globalCompositeOperation = 'lighter';
        for (const q of mix) {
            b.globalAlpha = q.a;
            b.drawImage(q.from, q.s.x - x, q.s.y - y);
        }
        g.globalAlpha = glow;
        this.lay(g, { ...mix[0].s, x, y, w, h }, el, c);
        g.globalAlpha = 1;
    }
    clear() {
        for (const g of this.groups.values())
            for (const { s } of g.values())
                drop(s);
        for (const s of this.rays.keys())
            drop(s);
        this.groups.clear();
        this.stills.clear();
        this.rays.clear();
    }
}
