/**
 * Band Camp — its sound. Each gathering plays through its people's songs by
 * the camp's clock (core/camp/jam.ts), so everyone listening hears the same
 * thing at the same moment. One hears the nearest gathering or two, louder
 * the closer one is.
 */
import { OVERLAP_MS, TURN_MS } from '../core/camp/jam';
import { getVolume } from './audio';
import { previewAudioUrl } from './media';
import { beatPhase, hearingOf, knownBeat } from './tempo';
/** How far a song may drift from the camp's clock before it's put right (s). */
const DRIFT = 0.4;
/** Softer than this isn't worth fetching a song for. */
const FAINT = 0.05;
/** How loud a turn's song is at time `t`, 0–1: up as it comes in, down as the next does. */
export const turnLevel = (turn, t) => Math.max(0, Math.min(1, (t - turn.from) / OVERLAP_MS, (turn.from + TURN_MS + OVERLAP_MS - t) / OVERLAP_MS));
export class CampAudio {
    clock;
    voices = new Map();
    levels = new Map();
    wanted = new Map();
    timer = null;
    on = false;
    /** `clock`: the camp's time now (ms). */
    constructor(clock) {
        this.clock = clock;
    }
    get playing() {
        return this.on;
    }
    start() {
        this.on = true;
        if (!this.timer)
            this.timer = setInterval(() => this.step(), 50);
    }
    stop() {
        this.on = false;
        for (const id of [...this.voices.keys()])
            this.drop(id);
        this.levels.clear();
        if (this.timer)
            clearInterval(this.timer);
        this.timer = null;
    }
    destroy() {
        this.stop();
    }
    /** What each spot in earshot is playing, and how loud it is from here. */
    setSpots(spots) {
        this.wanted = spots;
    }
    /** The song at a spot as it sounds now; null when it isn't being heard. */
    hearing(spot) {
        if (!this.on)
            return null;
        let best = null;
        for (const v of this.voices.values()) {
            if (v.spot !== spot || v.failed)
                continue;
            const level = turnLevel(v.turn, this.clock());
            if (!best || level > best.level)
                best = { v, level };
        }
        return best ? hearingOf(best.v.el, best.v.turn.song, Math.max(0.5, this.levels.get(spot) ?? 0)) : null;
    }
    /** The spot heard most. */
    loudest() {
        let best = null;
        for (const [s, l] of this.levels)
            if (l > FAINT && l > (this.levels.get(best ?? '') ?? 0))
                best = s;
        return this.on ? best : null;
    }
    drop(id) {
        const v = this.voices.get(id);
        if (!v)
            return;
        this.voices.delete(id);
        v.el.pause();
        v.el.src = '';
    }
    step() {
        const now = this.clock();
        for (const spot of new Set([...this.levels.keys(), ...this.wanted.keys()])) {
            const goal = this.wanted.get(spot)?.level ?? 0;
            const at = this.levels.get(spot) ?? 0;
            const next = at + Math.sign(goal - at) * Math.min(Math.abs(goal - at), 0.05);
            if (next <= 0.001)
                this.levels.delete(spot);
            else
                this.levels.set(spot, next);
        }
        for (const [spot, { turn, level }] of this.wanted) {
            const id = `${spot}|${turn.n}`;
            if (level < FAINT || this.voices.has(id))
                continue;
            const el = new Audio(previewAudioUrl(turn.song));
            const v = { spot, turn, el, failed: false, checked: 0 };
            el.preload = 'auto';
            el.volume = 0;
            el.addEventListener('error', () => (v.failed = true));
            el.addEventListener('loadedmetadata', () => this.align(v));
            this.voices.set(id, v);
            el.play().catch(() => { });
        }
        for (const [id, v] of this.voices) {
            const level = this.levels.get(v.spot) ?? 0;
            if (level === 0 || now > v.turn.from + TURN_MS + OVERLAP_MS) {
                this.drop(id);
                continue;
            }
            v.el.volume = Math.max(0, Math.min(1, level * turnLevel(v.turn, now) * getVolume()));
            if (v.failed || v.el.ended)
                continue;
            if (v.el.paused)
                v.el.play().catch(() => { });
            if (now - v.checked > 2000)
                this.align(v);
        }
    }
    /** Put a song where the camp's clock says it is. */
    align(v) {
        const now = this.clock();
        v.checked = now;
        const at = Math.max(0, (now - v.turn.from) / 1000);
        if (v.el.readyState < 1 || (Number.isFinite(v.el.duration) && at >= v.el.duration))
            return;
        if (Math.abs(v.el.currentTime - at) > DRIFT)
            v.el.currentTime = at;
    }
}
/**
 * A gathering out of earshot (or with the sound off) still plays: to its
 * song's beat when that's known, or a steady one of its own.
 */
export function unheard(turn, now) {
    const t = Math.max(0, (now - turn.from) / 1000);
    const grid = knownBeat(turn.song);
    return { phase: grid ? beatPhase(grid, t) : t * 1.75, amount: 0.7, bass: 0.5, mids: 0.5, highs: 0.4, energy: 0.35 };
}
