/**
 * Band Class — has pictures painted without holding up the page. For a room,
 * two workers: `quick` paints a new setting at the hour that's showing, and
 * takes over as soon as it has; then `full` paints it at every hour, and takes
 * over from that. Meanwhile whichever was showing carries on, so the room
 * keeps moving while a lamp that's been touched is painted in. Once `full` is
 * showing, `quick` works out the sun's rays for it, so that they keep up with
 * the hour without holding up what moves. (The classroom
 * and the camp have the one hour: there the two just take turns.) Where there
 * are no workers (a page that's all one file, an old browser), it's all done here;
 * what's needed for that (scene.ts, with every room in it) is only loaded then.
 */
import { TIMES } from './art/stage';
import { graphics } from './graphics';
import { hasWorkers } from './host';
import { Px } from './pixel';
import { shownRight } from './stack';
import { timesAt } from './shot';
/** With nothing changed that's known of, rays are asked for this often (ms): balloons drift in front of the sun. */
const RAYS_IDLE = 500;
/** Whether see-through bitmaps come out right in this browser; found out once. Where they don't, layers come as plain pixels. */
let bitmaps = null;
/** For tests: as if just opened. */
export const forgetBrowser = () => void (bitmaps = null);
let newWorker = () => new Worker(new URL('./room.worker.js', import.meta.url), { type: 'module' });
/** For a page that has to start them some other way (one opened off a disk: wallpaper/). */
export const workersFrom = (make) => void (newWorker = make);
/** A worker, and what's been asked of it. */
class Hand {
    worker;
    n = 0;
    waiting = new Map();
    /** The turn of each setting it's been given, by the number it was asked with. */
    turns = new Map();
    constructor(onLost) {
        this.worker = newWorker();
        this.worker.onmessage = ({ data }) => {
            this.waiting.get(data.n)?.(data);
            this.waiting.delete(data.n);
        };
        this.worker.onerror = () => {
            this.end();
            onLost();
        };
    }
    ask(m) {
        return new Promise((resolve) => {
            this.waiting.set(m.n, resolve);
            this.worker.postMessage(m);
        });
    }
    /** `turn`: what its frames are to be known by. */
    async set(setting, times, turn) {
        const n = ++this.n;
        this.turns.set(n, turn);
        return !!(await this.ask({ do: 'set', n, setting, times }));
    }
    async shoot(shot) {
        const r = await this.ask({ do: 'shoot', n: ++this.n, shot });
        return r?.did === 'shoot' ? { px: Px.of(r.w, r.h, r.data), touch: r.touch, secrets: r.secrets } : null;
    }
    async rays(shot) {
        const r = await this.ask({ do: 'rays', n: ++this.n, shot, bitmaps: (await bitmaps) ?? false });
        const turn = r?.did === 'rays' ? this.turns.get(r.of) : undefined;
        return r?.did === 'rays' && turn !== undefined ? { turn, sets: r.sets } : null;
    }
    /** It's to work out rays from now on. */
    light(times) {
        this.worker.postMessage({ do: 'light', times });
    }
    async layers(shot, o) {
        bitmaps ??= this.ask({ do: 'probe', n: ++this.n }).then((r) => {
            // (A worker that went away hasn't said: ask the next.)
            if (!r)
                bitmaps = null;
            return r?.did === 'probe' && shownRight(r.bmp);
        });
        const r = await this.ask({ do: 'layers', n: ++this.n, shot, ...o, bitmaps: await bitmaps });
        if (r?.did === 'failed')
            graphics.plain();
        if (r?.did !== 'layers')
            return null;
        // It says itself which setting this is of: it takes up a new one before it has said it's done, and what it
        // sends only once (the layers that stay as they are) mustn't be put down to the last.
        const turn = this.turns.get(r.of);
        if (turn === undefined)
            return null;
        for (const n of this.turns.keys())
            if (n < r.of)
                this.turns.delete(n);
        return { turn, sets: r.sets, touch: r.touch, secrets: r.secrets, ms: r.ms };
    }
    forget() {
        this.worker.postMessage({ do: 'forget' });
    }
    end() {
        this.worker.terminate();
        for (const answer of this.waiting.values())
            answer(null);
        this.waiting.clear();
    }
}
export class Painter {
    quick = null;
    full = null;
    showing = null;
    /** The workers went away: it's all done here from now on. */
    lone = false;
    /** Painting here, without workers. */
    here = null;
    timer;
    setting = null;
    turn = 0;
    /** Whoever works out the sun's rays, when it isn't who's showing; and what they were last asked for. */
    lighter = null;
    rayed = { key: '', at: 0 };
    ended = false;
    hands() {
        if (this.quick)
            return true;
        if (this.ended || this.here || this.lone || !hasWorkers())
            return false;
        try {
            const lost = () => this.alone();
            this.quick = new Hand(lost);
            this.full = new Hand(lost);
            return true;
        }
        catch {
            return false;
        }
    }
    /** The workers can't be had: carry on here. */
    alone() {
        if (this.lone)
            return;
        this.lone = true;
        this.quick?.end();
        this.full?.end();
        this.quick = this.full = this.showing = this.lighter = null;
        graphics.plain();
        if (this.setting && !this.ended)
            void this.setHere(this.setting, 0);
    }
    async setHere(setting, hour) {
        const { turn } = this;
        const { sceneFor } = await import('./scene');
        // (Something newer has been asked for meanwhile.)
        if (this.ended || turn !== this.turn)
            return;
        const scene = (this.here = sceneFor(setting));
        // The hours to come are painted ahead, one at a time, so scrolling doesn't wait for them.
        clearTimeout(this.timer);
        if (setting.kind !== 'room')
            return;
        const left = this.from(hour);
        const ahead = () => {
            const t = left.shift();
            if (!t || this.here !== scene)
                return;
            scene.ready(t);
            this.timer = setTimeout(ahead, 250);
        };
        this.timer = setTimeout(ahead, 250);
    }
    /** Every time of day, from the one at `hour` on. */
    from(hour) {
        const i = Math.floor(hour);
        return TIMES.map((_, k) => TIMES[(i + k) % TIMES.length]);
    }
    /** Paint this from now on. `hour`: what's showing, in a room. `anew`: a different picture, so nothing of the last is shown meanwhile. */
    async set(setting, hour = 0, anew = false) {
        this.setting = setting;
        const turn = ++this.turn;
        if (!this.hands())
            return this.setHere(setting, hour);
        if (anew)
            this.showing = null;
        this.lighter = null;
        const one = setting.kind !== 'room';
        // (The one that isn't showing, where there's no telling them apart.)
        const first = one && this.showing === this.quick ? this.full : this.quick;
        if (!(await first.set(setting, one ? [] : timesAt(hour), turn)) || turn !== this.turn)
            return;
        this.showing = first;
        if (one)
            return;
        const { full } = this;
        if (!(await full.set(setting, this.from(hour), turn)) || turn !== this.turn)
            return;
        this.showing = full;
        this.lighter = this.quick;
        this.rayed = { key: '', at: 0 };
        this.lighter?.light(this.from(hour));
    }
    /** A frame (null: not painted yet). Straight away, when it's painted here. */
    shoot(shot) {
        return this.here ? this.here.shoot(shot) : (this.showing?.shoot(shot) ?? null);
    }
    /** A frame in layers, for a Stack (null: not painted yet, or there are no workers). */
    layers(shot, o) {
        return this.showing?.layers(shot, { ...o, rays: o.rays && !this.lighter }) ?? null;
    }
    /** Whether someone's free to work out the sun's rays by themselves. */
    get lights() {
        return !!this.lighter;
    }
    /** The sun's rays, where someone's free to work them out while the rest is painted (null: nobody is, or they're as they were). `t`: ms. */
    rays(shot, t) {
        if (!this.lighter || shot.kind !== 'room')
            return null;
        const { hour, view } = shot;
        const key = `${hour}|${view?.pan}|${view?.w}|${view?.h}|${view?.ox}|${view?.oy}`;
        if (key === this.rayed.key && t - this.rayed.at < RAYS_IDLE)
            return null;
        this.rayed = { key, at: t };
        return this.lighter.rays(shot);
    }
    /** A new Stack: it has none of the still layers yet. */
    forget() {
        this.rayed = { key: '', at: 0 };
        this.quick?.forget();
        this.full?.forget();
    }
    end() {
        this.ended = true;
        this.turn++;
        clearTimeout(this.timer);
        this.here = null;
        this.quick?.end();
        this.full?.end();
        this.quick = this.full = this.showing = this.lighter = null;
    }
}
/** Paints one still picture after another, off the page where it can: for lists of them. */
export class Stills {
    hand = null;
    constructor() {
        if (!hasWorkers())
            return;
        try {
            this.hand = new Hand(() => void (this.hand = null));
        }
        catch {
            /* here, then */
        }
    }
    /** (Asked for one at a time.) */
    async paint(setting, shot) {
        if (this.hand && (await this.hand.set(setting, shot.kind === 'room' ? timesAt(shot.hour) : [], 0))) {
            const f = await this.hand.shoot(shot);
            if (f)
                return f.px;
        }
        if (this.hand)
            return null;
        const { sceneFor } = await import('./scene');
        // A breath between them, for the page.
        await new Promise((r) => setTimeout(r, 0));
        return sceneFor(setting).shoot(shot).px;
    }
    end() {
        this.hand?.end();
        this.hand = null;
    }
}
/**
 * Paints a room one moment after another, to be saved: each of them whole and
 * in its own time, however long that takes. One worker for the room, and one for the sun's rays.
 */
export class Reel {
    room;
    sun;
    lost = false;
    constructor() {
        if (!hasWorkers())
            throw new Error('This browser can’t paint pictures to save');
        const lost = () => this.end();
        this.room = new Hand(lost);
        this.sun = new Hand(lost);
    }
    async set(setting) {
        const all = await Promise.all([this.room, this.sun].map((h) => h.set(setting, [...TIMES], 0)));
        this.check(all.every(Boolean));
    }
    async frame(shot) {
        return this.check(await this.room.layers(shot, { both: true, close: true, rays: false, shadows: true, every: true }));
    }
    /** The rays at a moment: of each hour there's any of then, those that have changed since the last that was asked for. (Ask for a frame first.) */
    async rays(shot) {
        return this.check(await this.sun.rays(shot));
    }
    /** Whoever puts them together has nothing any more: send all of it again. */
    anew() {
        this.room.forget();
        this.sun.forget();
    }
    /** The next rays are another picture's: all of them are wanted, changed or not. */
    afresh() {
        this.sun.forget();
    }
    check(got) {
        if (this.lost || !got)
            throw new Error('The room couldn’t be painted');
        return got;
    }
    end() {
        if (this.lost)
            return;
        this.lost = true;
        this.room.end();
        this.sun.end();
    }
}
