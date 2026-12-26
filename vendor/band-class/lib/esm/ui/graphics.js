/**
 * Band Class — how finely the pictures are drawn, so that they keep up. By
 * itself it starts at the best the device ought to manage, watches how long
 * frames really take, and steps down when they're late (and back up, warily,
 * when there's time to spare). What a device settled on is remembered. Once
 * someone has chosen for themselves (SettingsDialog.tsx) it's kept to that.
 *
 * In the address, for this tab: ?graphics=high, medium, low or basic holds it
 * there (auto lets go), and ?fps=1 shows how it's doing (?fps=0 hides it).
 */
import { useSyncExternalStore } from 'react';
import { hasWorkers } from './host';
export const LEVELS = ['high', 'medium', 'low', 'basic'];
export const QUALITY = {
    high: { layers: true, paints: 60, both: true, close: true, rays: true, shadows: true },
    medium: { layers: true, paints: 30, both: false, close: true, rays: true, shadows: true },
    low: { layers: true, paints: 20, both: false, close: false, rays: false, shadows: false },
    basic: { layers: false, paints: 20, both: false, close: false, rays: true, shadows: true },
};
/** How often things that move may be painted, a second. */
export const PAINTS = [15, 20, 30, 45, 60];
/** A choice as it was kept; null when it's no use. */
export function cleanChoice(v) {
    const r = (v && typeof v === 'object' ? v : {});
    if (!['high', 'medium', 'low', 'custom'].includes(r.preset))
        return null;
    const c = r.custom && typeof r.custom === 'object' ? r.custom : null;
    const on = (k) => (typeof c?.[k] === 'boolean' ? c[k] : QUALITY.medium[k]);
    const custom = c ? { paints: PAINTS.includes(c.paints) ? c.paints : QUALITY.medium.paints, both: on('both'), close: on('close'), rays: on('rays'), shadows: on('shadows') } : null;
    return r.preset === 'custom' && !custom ? null : { preset: r.preset, custom };
}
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
const CHOSEN = 'wwp.band.graphics.chosen.v1';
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
/** Whether layers can be had: they're painted in a worker. */
export function canLayer() {
    return hasWorkers();
}
/** A first guess, before anything's been timed. */
export function guess(cores = navigator.hardwareConcurrency ?? 4, memory = navigator.deviceMemory ?? 8) {
    if (cores <= 2 || memory <= 2)
        return 'low';
    if (cores <= 4 && memory <= 4)
        return 'medium';
    return 'high';
}
const nowAt = (level, o = {}) => ({ level, preset: level === 'basic' ? 'low' : level, quality: QUALITY[level], forced: false, chosen: false, custom: null, meter: false, ...o });
class Graphics {
    governor = null;
    listeners = new Set();
    snapshot = nowAt('high');
    started = false;
    readings = { fps: 0, paint: 0, paints: 0 };
    /** What moves is never painted more often than this (a second), whatever the level: a wallpaper is told how often it may be. */
    most = Infinity;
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
        let kept = null;
        try {
            kept = cleanChoice(JSON.parse(get(device, CHOSEN) ?? 'null'));
        }
        catch {
            /* not one of ours */
        }
        const custom = kept?.custom ?? null;
        // (Without layers there's only basic, whatever's asked.)
        if (!can)
            this.snapshot = nowAt('basic', { forced: !!level, custom, meter });
        else if (level)
            this.snapshot = nowAt(level, { forced: true, custom, meter });
        else if (kept)
            this.snapshot = this.chose(kept, meter);
        else
            this.byItself(custom, meter);
    }
    chose({ preset, custom }, meter) {
        return preset === 'custom' ? nowAt('high', { preset, quality: { ...custom, layers: true }, chosen: true, custom, meter }) : nowAt(preset, { chosen: true, custom, meter });
    }
    byItself(custom, meter) {
        const settled = get(device, SETTLED);
        const from = isLevel(settled) ? settled : guess();
        this.governor = new Governor(from);
        this.snapshot = nowAt(from, { custom, meter });
    }
    tell() {
        this.listeners.forEach((f) => f());
    }
    /** Keep to this from now on, on this device; `custom` to change one's own mixture. */
    choose(preset, custom) {
        this.start();
        if (!canLayer())
            return;
        const { quality, custom: had, meter } = this.snapshot;
        // One's own begins as whatever is showing.
        const { layers: _, ...now } = quality;
        const choice = { preset, custom: custom ?? had ?? (preset === 'custom' ? now : null) };
        put(device, CHOSEN, JSON.stringify(choice));
        put(tab, FORCED, null);
        this.governor = null;
        this.snapshot = this.chose(choice, meter);
        this.tell();
    }
    /** Let it see for itself again what the device can manage. */
    letGo() {
        this.start();
        if (!canLayer())
            return;
        put(device, CHOSEN, null);
        put(device, SETTLED, null);
        put(tab, FORCED, null);
        this.byItself(this.snapshot.custom, this.snapshot.meter);
        this.tell();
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
        this.snapshot = nowAt(level, { custom: this.snapshot.custom, meter: this.snapshot.meter });
        this.tell();
    }
    /** What moves has been painted, in `ms`. */
    paint(ms) {
        this.painted++;
        this.readings.paint = this.readings.paint ? this.readings.paint * 0.9 + ms * 0.1 : ms;
    }
    settle(t) {
        this.governor?.settle(t);
    }
    /** Layers can't be had after all (the workers won't start, or can't make them). */
    plain() {
        if (this.snapshot.level === 'basic')
            return;
        this.governor = null;
        this.snapshot = nowAt('basic', { forced: this.snapshot.forced, custom: this.snapshot.custom, meter: this.snapshot.meter });
        this.tell();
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
