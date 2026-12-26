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
/**
 * Rays of light take the place of those before over about as long as there was
 * between them (ms), and no more than this; the first after a while, sooner.
 * (They aren't slid along with the sun meanwhile: what cuts them stays where it
 * is, so they turn about that, and sliding only puts them further out.)
 */
const BLEND = 600;
const BLEND_FIRST = 60;
/** After longer than this they aren't keeping up with anything: it's the first of some new ones. */
const BLEND_GAP = 900;
/** Everything that makes up one time of day in one room, as painted for one setting. */
class Group {
    el;
    layers = new Map();
    /** Rays of light: the newest, and those they're taking the place of. */
    rays = new Map();
    /** When the newest came, and how long they take to come in. */
    blend = { at: -Infinity, for: 0 };
    glow = 1;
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
            const next = r?.was ?? this.canvas(s.z, 'transform, opacity');
            this.lay(next, s);
            this.rays.set(s.slot, { now: next, was: r?.now ?? null });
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
            const { x, y, slide, w, h } = l.at;
            const size = `${w * c.scale}px ${h * c.scale}px`;
            if (size !== l.size) {
                [l.el.style.width, l.el.style.height] = size.split(' ');
                l.size = size;
            }
            const moved = `translate3d(${snap((c.ox + x - c.pan * slide) * c.scale)}px, ${snap((c.oy + y) * c.scale)}px, 0)`;
            if (moved !== l.moved)
                l.el.style.transform = l.moved = moved;
        };
        for (const [slot, l] of this.layers) {
            if ((slot === 'close' || slot === 'shade') && l.at?.image)
                l.el.style.display = (slot === 'close' ? wanted.close : wanted.shadows) ? '' : 'none';
            put(l);
        }
        const k = this.blend.for ? Math.min(1, Math.max(0, (t - this.blend.at) / this.blend.for)) : 1;
        const fade = (l, a) => {
            const o = (wanted.rays ? a : 0).toFixed(3);
            if (l.el.style.opacity !== o)
                l.el.style.opacity = o;
        };
        for (const { now, was } of this.rays.values()) {
            put(now);
            fade(now, this.glow * k);
            if (!was)
                continue;
            if (k < 1)
                put(was);
            fade(was, this.glow * (1 - k));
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
