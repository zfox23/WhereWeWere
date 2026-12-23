/**
 * Band Camp — its sound: one song at a time for the whole camp, by the camp's
 * clock (core/camp/jam.ts), so everyone listening hears the same thing at the
 * same moment. It comes from the two speakers on the stage (speakers.ts), so
 * it sounds like where one is standing. Each fades out before the next comes
 * in; loud recordings are turned down to the quiet ones; and it all drops
 * while two characters are heard talking. What else there is to hear at the
 * camp is in campAround.ts.
 */
import { SONG_MS } from '../core/camp/jam';
import { getVolume } from './audio';
import { Soundscape } from './campAround';
import { previewAudioUrl } from './media';
import { Speakers } from './speakers';
import { beatOf, beatPhase, hearingOf, knownBeat, loudnessOf } from './tempo';
/** How far a song may drift from the camp's clock before it's put right (s). */
const DRIFT = 0.4;
/** How long a song takes to come in, and to go (ms). */
export const FADE_MS = 1_500;
/** The next song is fetched this long before it starts (ms). */
const AHEAD_MS = 8_000;
/** What's left of the music under a conversation. */
export const UNDER_TALK = 0.33;
/** How loud every recording is brought down to (RMS), and by how much at most. */
const EVEN = 0.126;
const LEAST_GAIN = 0.25;
const STEP_MS = 50;
/** How loud a turn's song is at time `t`, 0–1: up as it comes in, and gone before the next. */
export const turnLevel = (turn, t) => Math.max(0, Math.min(1, (t - turn.from) / FADE_MS, (turn.from + SONG_MS - t) / FADE_MS));
/** What to turn a recording this loud down to (one that isn't known yet: somewhere between). */
export const evenGain = (rms) => (rms === null ? 0.6 : rms <= 0 ? 1 : Math.max(LEAST_GAIN, Math.min(1, EVEN / rms)));
const toward = (at, goal, by) => at + Math.sign(goal - at) * Math.min(Math.abs(goal - at), by);
export class CampAudio {
    clock;
    /** The song now, and the next once it's being fetched; by turn. */
    voices = new Map();
    now = null;
    next = null;
    level = 0;
    duck = 1;
    talking = false;
    timer = null;
    on = false;
    /** Undefined: not tried yet. */
    speakers;
    ear = null;
    scape = null;
    around = null;
    /** The last song that was clapped for. */
    clapped = '';
    woke = 0;
    /** `clock`: the camp's time now (ms). */
    constructor(clock) {
        this.clock = clock;
    }
    get playing() {
        return this.on;
    }
    start() {
        this.on = true;
        if (this.speakers === undefined)
            this.speakers = Speakers.make();
        this.speakers?.wake();
        if (this.speakers && !this.scape)
            this.scape = this.tried(() => new Soundscape(this.speakers.ctx, this.speakers.out));
        if (!this.timer)
            this.timer = setInterval(() => this.step(), STEP_MS);
    }
    stop() {
        this.on = false;
        for (const id of [...this.voices.keys()])
            this.drop(id);
        this.level = 0;
        if (this.timer)
            clearInterval(this.timer);
        this.timer = null;
        this.speakers?.rest();
    }
    destroy() {
        this.stop();
        this.tried(() => this.scape?.close());
        this.scape = null;
        this.speakers?.close();
        this.speakers = undefined;
    }
    /** What the camp is playing, what's next, whether a conversation is being heard, and where one listens from. */
    set(now, next, talking, ear = null) {
        this.ear = ear;
        this.now = now;
        this.next = next;
        this.talking = talking;
    }
    /** What else is going on that can be heard. */
    setAround(around) {
        this.around = around;
    }
    /** The music matters most: if the rest can't be had here, do without. */
    tried(f) {
        try {
            return f();
        }
        catch {
            this.scape = null;
            return null;
        }
    }
    surround(now) {
        const { scape, ear, around } = this;
        if (!scape || !ear || !around)
            return;
        const v = this.now && this.voices.get(idOf(this.now));
        const music = v && !v.failed && !v.el.paused ? turnLevel(v.turn, now) : 0;
        this.tried(() => {
            scape.tick(around, ear, this.level * getVolume(), music);
            // They clap as it ends, for what they've heard at least some of.
            if (!v || v.failed || now < v.turn.from + SONG_MS - 800 || this.clapped === idOf(v.turn) || this.level < 1)
                return;
            this.clapped = idOf(v.turn);
            scape.applaud(around.crowd, ear);
        });
    }
    /** The song as it sounds now; null when it isn't being heard. */
    hearing() {
        const v = this.on && this.now ? this.voices.get(idOf(this.now)) : undefined;
        return v && !v.failed ? hearingOf(v.el, v.turn.song, Math.max(0.5, this.level)) : null;
    }
    drop(id) {
        const v = this.voices.get(id);
        if (!v)
            return;
        this.voices.delete(id);
        v.el.pause();
        v.channel?.end();
        v.el.src = '';
    }
    fetch(turn) {
        if (this.voices.has(idOf(turn)))
            return;
        const el = new Audio(previewAudioUrl(turn.song));
        const v = { turn, el, failed: false, checked: 0, gain: evenGain(loudnessOf(turn.song)), channel: this.plugged(el) };
        el.preload = 'auto';
        el.volume = v.channel ? 1 : 0;
        el.addEventListener('error', () => (v.failed = true));
        el.addEventListener('loadedmetadata', () => this.align(v));
        this.voices.set(idOf(turn), v);
        // How loud it is, and its beat, are found while it's on its way.
        beatOf(turn.song);
    }
    plugged(el) {
        try {
            return this.speakers?.plug(el) ?? null;
        }
        catch {
            return null;
        }
    }
    step() {
        const now = this.clock();
        if (this.ear)
            this.speakers?.hear(this.ear);
        // (A call, or another app, can put it to sleep.)
        if (++this.woke % 20 === 0)
            this.speakers?.wake();
        this.level = toward(this.level, 1, 0.05);
        this.surround(now);
        this.duck = toward(this.duck, this.talking ? UNDER_TALK : 1, 0.03);
        if (this.now && now < this.now.from + SONG_MS)
            this.fetch(this.now);
        if (this.next && now >= this.next.from - AHEAD_MS)
            this.fetch(this.next);
        const wanted = new Set([this.now, this.next].flatMap((t) => (t ? [idOf(t)] : [])));
        for (const [id, v] of this.voices) {
            if (!wanted.has(id) || now >= v.turn.from + SONG_MS) {
                this.drop(id);
                continue;
            }
            if (now < v.turn.from)
                continue;
            v.gain = toward(v.gain, evenGain(loudnessOf(v.turn.song)), 0.01);
            const loud = Math.max(0, Math.min(1, this.level * this.duck * v.gain * turnLevel(v.turn, now) * getVolume()));
            if (v.channel)
                v.channel.volume(loud);
            else
                v.el.volume = loud;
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
        if (now < v.turn.from)
            return;
        v.checked = now;
        const at = (now - v.turn.from) / 1000;
        if (v.el.readyState < 1 || (Number.isFinite(v.el.duration) && at >= v.el.duration))
            return;
        if (Math.abs(v.el.currentTime - at) > DRIFT)
            v.el.currentTime = at;
    }
}
const idOf = (t) => `${t.n}|${t.song}`;
/**
 * With the sound off, the camp still plays: to its song's beat when that's
 * known, or a steady one of its own.
 */
export function unheard(turn, now) {
    const t = Math.max(0, (now - turn.from) / 1000);
    const grid = knownBeat(turn.song);
    return { phase: grid ? beatPhase(grid, t) : t * 1.75, amount: 0.7, bass: 0.5, mids: 0.5, highs: 0.4, energy: 0.35 };
}
