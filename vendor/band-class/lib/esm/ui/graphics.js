/**
 * Band Class — how finely the pictures are drawn, so that they keep up. By
 * itself it starts at the best the device ought to manage, watches how long
 * frames really take, and steps down when they're late (and back up, warily,
 * when there's time to spare). What a device settled on is remembered.
 *
 * In the address, for this tab: ?graphics=high, medium, low or basic holds it
 * there (auto lets go), and ?fps=1 shows how it's doing (?fps=0 hides it).
 */
import { useSyncExternalStore } from 'react';
import { isExported } from './host';
export const LEVELS = ['high', 'medium', 'low', 'basic'];
export const QUALITY = {
    high: { layers: true, paints: 60, both: true, close: true },
    medium: { layers: true, paints: 30, both: false, close: true },
    low: { layers: true, paints: 20, both: false, close: false },
    basic: { layers: false, paints: 20, both: false, close: false },
};
/** The frame rate to keep to, and what counts as a late frame (ms): one and a half of its frames. */
const TARGET = 60;
const LATE = (1000 / TARGET) * 1.5;
/** Frames to judge by, and how many of them may be late. */
const WINDOW = 90;
const MAY_BE_LATE = 0.1;
/** After any change, let things settle (ms). */
const SETTLE = 2500;
/** On time for this long, try the next level up (ms); twice as long each time that fails. */
const TRY_UP = 30_000;
/**
 * Decides the level from frames' lengths. Pure: it's told the time.
 * A screen, or a phone saving its battery, can also be held to fewer frames
 * than we're after; nothing we leave out changes that. So a step down that
 * doesn't help is taken back, and the rate there is becomes the one to keep.
 */
export class Governor {
    level;
    best;
    worst;
    gaps = [];
    last = null;
    quietUntil = 0;
    goodSince = null;
    tryUp = TRY_UP;
    late = LATE;
    /** Where a step down came from, and how it was there, until it's known whether it helped. */
    trial = null;
    climbed = false;
    constructor(level, best = 'high', worst = 'basic') {
        this.level = level;
        this.best = best;
        this.worst = worst;
    }
    /** A frame, at `t` ms. True when the level has changed. */
    frame(t) {
        const gap = this.last === null ? null : t - this.last;
        this.last = t;
        // (A long gap is a hidden tab or a stall that has nothing to do with drawing.)
        if (gap === null || gap > 400 || t < this.quietUntil)
            return false;
        this.gaps.push(gap);
        if (this.gaps.length < WINDOW)
            return false;
        const sorted = [...this.gaps].sort((a, b) => a - b);
        const typical = sorted[sorted.length >> 1];
        const late = this.gaps.filter((g) => g > this.late).length / this.gaps.length;
        this.gaps = [];
        const at = LEVELS.indexOf(this.level);
        if (this.trial) {
            const { from, typical: was } = this.trial;
            this.trial = null;
            if (late > MAY_BE_LATE && typical > was * 0.88 && sorted[sorted.length >> 3] > 1000 / TARGET + 6) {
                // Just as slow with less to do: it's being held to this rate. Go back, and keep to it.
                this.late = typical * 1.5;
                return this.to(from, t);
            }
        }
        if (late > MAY_BE_LATE) {
            this.goodSince = null;
            if (this.climbed)
                this.tryUp *= 2;
            this.climbed = false;
            if (at >= LEVELS.indexOf(this.worst))
                return false;
            this.trial = { from: this.level, typical };
            return this.to(LEVELS[at + 1], t);
        }
        this.goodSince ??= t;
        if (at > LEVELS.indexOf(this.best) && t - this.goodSince > this.tryUp) {
            this.climbed = true;
            this.goodSince = null;
            return this.to(LEVELS[at - 1], t);
        }
        if (this.climbed && t - this.goodSince > TRY_UP)
            this.climbed = false;
        return false;
    }
    /** Something is about to take a moment (a room being painted): don't judge by it. */
    settle(t) {
        this.quietUntil = Math.max(this.quietUntil, t + SETTLE);
        this.gaps = [];
    }
    to(level, t) {
        this.level = level;
        this.settle(t);
        return true;
    }
}
const isLevel = (v) => LEVELS.includes(v);
const FORCED = 'wwp.band.graphics';
const METER = 'wwp.band.fps';
const SETTLED = 'wwp.band.graphics.settled.v1';
const get = (s, k) => {
    try {
        return s().getItem(k);
    }
    catch {
        return null;
    }
};
const put = (s, k, v) => {
    try {
        if (v === null)
            s().removeItem(k);
        else
            s().setItem(k, v);
    }
    catch {
        /* private mode */
    }
};
const tab = () => sessionStorage;
const device = () => localStorage;
/** What the address asks for, kept for the tab (links inside the toy don't carry it). */
export function askedFor(search) {
    const q = new URLSearchParams(search);
    const level = q.get('graphics')?.toLowerCase() ?? null;
    if (isLevel(level))
        put(tab, FORCED, level);
    else if (level === 'auto')
        put(tab, FORCED, null);
    const fps = q.get('fps');
    if (fps !== null)
        put(tab, METER, fps === '0' ? null : '1');
    const kept = get(tab, FORCED);
    return { level: isLevel(kept) ? kept : null, meter: get(tab, METER) === '1' };
}
/** Whether layers can be had: painted in a worker, handed over as bitmaps. */
export function canLayer() {
    return !isExported() && typeof Worker !== 'undefined' && typeof createImageBitmap === 'function' && typeof ImageBitmapRenderingContext !== 'undefined';
}
/** A first guess, before anything's been timed. */
export function guess(cores = navigator.hardwareConcurrency ?? 4, memory = navigator.deviceMemory ?? 8) {
    if (cores <= 2 || memory <= 2)
        return 'low';
    if (cores <= 4 && memory <= 4)
        return 'medium';
    return 'high';
}
class Graphics {
    governor = null;
    forced = null;
    listeners = new Set();
    snapshot = { level: 'high', forced: false, meter: false };
    started = false;
    readings = { fps: 0, paint: 0, paints: 0 };
    frames = 0;
    painted = 0;
    since = 0;
    /** Read the address, and what this device settled on before. */
    start() {
        if (this.started || typeof window === 'undefined')
            return;
        this.started = true;
        const { level, meter } = askedFor(window.location.search);
        const can = canLayer();
        this.forced = level;
        const settled = get(device, SETTLED);
        // (Without layers there's only basic, whatever's asked.)
        const from = !can ? 'basic' : (level ?? (isLevel(settled) ? settled : guess()));
        this.governor = can && !level ? new Governor(from) : null;
        this.snapshot = { level: from, forced: !!level, meter };
    }
    subscribe = (f) => {
        this.listeners.add(f);
        return () => void this.listeners.delete(f);
    };
    get = () => {
        this.start();
        return this.snapshot;
    };
    /** A frame has been shown, at `t` ms. */
    frame(t) {
        this.frames++;
        if (t - this.since > 1000) {
            const s = (t - this.since) / 1000;
            this.readings = { ...this.readings, fps: this.since ? this.frames / s : 0, paints: this.since ? this.painted / s : 0 };
            [this.frames, this.painted, this.since] = [0, 0, t];
        }
        if (!this.governor?.frame(t))
            return;
        const { level } = this.governor;
        put(device, SETTLED, level);
        this.snapshot = { ...this.snapshot, level };
        this.listeners.forEach((f) => f());
    }
    /** What moves has been painted, in `ms`. */
    paint(ms) {
        this.painted++;
        this.readings.paint = this.readings.paint ? this.readings.paint * 0.9 + ms * 0.1 : ms;
    }
    settle(t) {
        this.governor?.settle(t);
    }
    /** Layers can't be had after all (the workers won't start, or can't make bitmaps). */
    plain() {
        if (this.snapshot.level === 'basic')
            return;
        this.governor = null;
        this.snapshot = { ...this.snapshot, level: 'basic' };
        this.listeners.forEach((f) => f());
    }
    /** For tests: as if just opened. */
    reset() {
        this.started = false;
        this.governor = null;
        this.readings = { fps: 0, paint: 0, paints: 0 };
        this.since = this.frames = this.painted = 0;
    }
}
export const graphics = new Graphics();
export const useGraphics = () => useSyncExternalStore(graphics.subscribe, graphics.get, graphics.get);
