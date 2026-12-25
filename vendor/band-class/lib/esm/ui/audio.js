/**
 * Band Class — the toy's sound.
 *
 * The classroom: each student plays through their songs' previews, in an
 * order shuffled afresh on every visit; where the
 * cursor (or, on a touch screen, the finger) is sets the mix: the nearest few
 * students, louder the closer they are, and only one student when it's right
 * on them. Volumes glide, so moving around crossfades; and each student's
 * songs fade into one another as they do on their page.
 *
 * A student's page: their previews one after another, each fading into the
 * next (SongMix). A play button crossfades to its song, and the list carries
 * on from there in the same shuffled order. Opening a student from the
 * classroom hands over the song heard from them (the same <audio>, so it
 * plays on from where it was).
 *
 * Browsers only play sound after a click, so it starts from a button; whether
 * the user wants sound is remembered, and once it has started, moving between
 * the classroom and a student's page carries on without another click. One
 * volume, remembered, sets the loudness of everything here.
 *
 * The students dance: the whole classroom together to the loudest song heard,
 * and a student on their page to whichever of their songs is playing. Each
 * engine says where in that song's beat it is, from the audio's own clock,
 * so the bounce stays on the music.
 */
import { previewAudioUrl } from './media';
import { beatOf, beatPhase, hearingOf, playhead } from './tempo';
/** Where `el`, playing song `key` at `level`, is in the beat (null: not playing, no steady beat, or not known yet). */
function grooveOf(el, key, level) {
    if (el.paused || level <= 0)
        return null;
    const grid = beatOf(key);
    return grid ? { phase: beatPhase(grid, playhead(el)), amount: level } : null;
}
/** How much louder another song must get to take the lead (so a crossfade doesn't make the class stumble back and forth). */
const LEAD_MARGIN = 0.1;
const SOUND_KEY = 'wwp.band.sound';
export const soundWanted = () => {
    try {
        return localStorage.getItem(SOUND_KEY) === 'on';
    }
    catch {
        return false;
    }
};
/** Whether sound's ever been on here. (It's only ever put down as off by somebody who had it on.) */
let tried = false;
export const soundTried = () => {
    try {
        return tried || localStorage.getItem(SOUND_KEY) !== null;
    }
    catch {
        return tried;
    }
};
/** For the next person at the same screen: as if it never had been. (Left alone while it's playing: they can hear it.) */
export const forgetSound = () => {
    if (live)
        return;
    tried = false;
    try {
        localStorage.removeItem(SOUND_KEY);
    }
    catch {
        /* private mode */
    }
};
export const rememberSound = (on) => {
    tried = true;
    try {
        localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
    }
    catch {
        /* private mode */
    }
};
// --- volume -------------------------------------------------------------------
const VOLUME_KEY = 'wwp.band.volume';
/** Half of full loudness until the user picks. */
export const DEFAULT_VOLUME = 0.5;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
let volume = (() => {
    try {
        const v = parseFloat(localStorage.getItem(VOLUME_KEY) ?? '');
        return Number.isFinite(v) ? clamp01(v) : DEFAULT_VOLUME;
    }
    catch {
        return DEFAULT_VOLUME;
    }
})();
const volumeListeners = new Set();
export const getVolume = () => volume;
export function setVolume(v) {
    volume = clamp01(v);
    try {
        localStorage.setItem(VOLUME_KEY, String(volume));
    }
    catch {
        /* private mode */
    }
    for (const f of volumeListeners)
        f(volume);
}
export function onVolume(f) {
    volumeListeners.add(f);
    return () => volumeListeners.delete(f);
}
/** Sound was started by a click in this visit, so a new page may start it at once. */
let live = false;
export const soundLive = () => live;
export const setSoundLive = (on) => {
    live = on;
};
/** A page asking for sound to go on (say, a play button pressed with it off); the sound control answers. */
const soundRequests = new Set();
export function onSoundRequest(f) {
    soundRequests.add(f);
    return () => soundRequests.delete(f);
}
/** `by`: what was pressed. */
export const requestSound = (by = 'play button') => {
    for (const f of soundRequests)
        f(by);
};
let handoff = null;
let handoffTimer = null;
function dropHandoff() {
    if (handoff && !handoff.claimed) {
        handoff.el.pause();
        handoff.el.src = '';
    }
    handoff = null;
}
function setHandoff(h) {
    dropHandoff();
    if (handoffTimer)
        clearTimeout(handoffTimer);
    handoff = { ...h, claimed: false };
    // Nobody took it (the page never opened): quiet.
    handoffTimer = setTimeout(dropHandoff, 3000);
}
/** The song handed over for student `id`, if there is one. */
export function takeHandoff(id) {
    if (!handoff || handoff.id !== id)
        return null;
    handoff.claimed = true;
    return handoff;
}
/**
 * How loud each student is with the cursor at `cursor` (null: off the room).
 * `solo`: the student right under the cursor, heard alone. `radius`: how far
 * a student carries (same units as the points).
 */
export function mixWeights(points, cursor, solo, radius, voices = 3) {
    const out = new Map();
    if (solo) {
        out.set(solo, 1);
        return out;
    }
    if (!cursor || points.length === 0)
        return out;
    const near = points
        .map((p) => ({ id: p.id, d: Math.hypot(p.x - cursor.x, p.y - cursor.y) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, voices);
    const raw = near.map((n) => ({ id: n.id, w: 1 / (1 + (n.d / radius) ** 2) }));
    const sum = raw.reduce((s, r) => s + r.w, 0);
    // The loudest is at most full volume; together they never clip past 1.
    const scale = sum > 1 ? 1 / sum : 1;
    for (const r of raw)
        if (r.w * scale > 0.02)
            out.set(r.id, Math.min(1, r.w * scale));
    return out;
}
const fadeInOf = (v) => (v.fadeIn > 0 ? clamp01(v.el.currentTime / v.fadeIn) : 1);
/** How far a song is faded up, within how loud its student is heard. (A lone song loops, so it doesn't fade.) */
const fadeOf = (v) => (v.el.loop ? 1 : Math.min(fadeInOf(v), fadeOutOf(v.el.currentTime, v.el.duration)));
export class ClassAudio {
    /** The song each student is on. */
    voices = new Map();
    /** The one before it, while it fades out. */
    leaving = new Map();
    target = new Map();
    level = new Map();
    /** Each student's playlist (song_keys; students without one stay silent). */
    songs = new Map();
    /** Previews in a row that wouldn't load, per student (all of them: that student goes quiet). */
    failures = new Map();
    timer = null;
    on = false;
    leader = null;
    /**
     * Each student's playlist, played in this order, each song once through
     * and fading into the next, round and round. A student whose song is still
     * in the new list carries on with it.
     */
    setSongs(songs) {
        for (const id of this.failures.keys())
            if (songs.get(id)?.join('\n') !== this.songs.get(id)?.join('\n'))
                this.failures.delete(id);
        this.songs = songs;
        for (const [id, v] of this.voices) {
            const list = songs.get(id) ?? [];
            if (!list.includes(v.key)) {
                this.silence(this.voices, id);
                this.silence(this.leaving, id);
                this.level.delete(id);
            }
            else {
                v.el.loop = list.length === 1;
            }
        }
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
        this.leader = null;
        for (const v of this.voices.values())
            v.el.pause();
        for (const id of [...this.leaving.keys()])
            this.silence(this.leaving, id);
        this.level.clear();
        if (this.timer)
            clearInterval(this.timer);
        this.timer = null;
    }
    setTargets(weights) {
        this.target = weights;
    }
    /**
     * The beat the whole class dances to: the loudest song heard, as strongly
     * as it's heard. Nobody dances while that song has no steady beat (or it's
     * still being found).
     */
    groove() {
        const id = this.lead();
        const v = this.front(id);
        return v ? grooveOf(v.el, v.key, this.heard(id)) : null;
    }
    /** The song the class is following as it sounds now (its beat, its levels), for the room to move to. */
    hearing() {
        const id = this.lead();
        const v = this.front(id);
        return v ? hearingOf(v.el, v.key, this.heard(id)) : null;
    }
    /** The song the class is following (the loudest heard; the chalkboard shows it), or null when nothing is heard. */
    nowPlaying() {
        const id = this.lead();
        const v = this.front(id);
        return id && v && this.heard(id) > 0.001 ? { id, key: v.key } : null;
    }
    /**
     * Give up student `id`'s song, still playing, for their page to carry on
     * (see takeHandoff). Nothing to give when they aren't being heard. Between
     * two songs it's the louder; if that's the one ending, the page fades into
     * the next itself.
     */
    handOff(id) {
        const v = this.front(id);
        const level = this.heard(id);
        if (!v || level <= 0.001)
            return;
        for (const from of [this.voices, this.leaving]) {
            if (from.get(id) === v)
                from.delete(id);
            else
                this.silence(from, id);
        }
        this.level.delete(id);
        this.target = new Map([...this.target].filter(([k]) => k !== id));
        v.el.loop = false;
        // (The page works out the fade at the song's end for itself.)
        setHandoff({ id, el: v.el, key: v.key, level: level * fadeInOf(v), list: this.songs.get(id) ?? [v.key] });
    }
    /** The song mostly heard from a student: the one they're on or, early in a crossfade, the one before. */
    front(id) {
        if (!id)
            return undefined;
        const now = this.voices.get(id);
        const last = this.leaving.get(id);
        return last && (!now || fadeOf(last) > fadeOf(now)) ? last : now;
    }
    /** How loud a student is heard (steady through a crossfade, so the lead doesn't change for one). */
    heard(id) {
        const v = this.front(id);
        return v && !v.el.paused ? (this.level.get(id) ?? 0) : 0;
    }
    /** Who leads: the loudest heard, changing only when another is clearly louder. */
    lead() {
        if (!this.on)
            return null;
        let loudest = null;
        for (const id of this.level.keys())
            if (this.heard(id) > this.heard(loudest))
                loudest = id;
        const held = this.heard(this.leader);
        if (held <= 0.001 || (loudest && this.heard(loudest) > held + LEAD_MARGIN))
            this.leader = loudest;
        return this.leader;
    }
    destroy() {
        this.stop();
        for (const id of [...this.voices.keys()])
            this.silence(this.voices, id);
    }
    /** Stop a student's song and let it go. */
    silence(from, id) {
        const v = from.get(id);
        if (!v)
            return;
        // (Let go first: emptying it can raise an error, which mustn't count as a song failing.)
        from.delete(id);
        v.el.pause();
        v.el.src = '';
    }
    /** The song a student is on, starting their playlist if they haven't begun. */
    voice(id) {
        return this.voices.get(id) ?? this.begin(id, this.songs.get(id)?.[0], 0);
    }
    begin(id, key, fadeIn) {
        const list = this.songs.get(id) ?? [];
        if (!key || (this.failures.get(id) ?? 0) >= list.length)
            return null;
        const el = new Audio(previewAudioUrl(key));
        const v = { el, key, fadeIn };
        el.loop = list.length === 1;
        el.preload = 'auto';
        el.volume = 0;
        el.addEventListener('playing', () => this.failures.delete(id));
        el.addEventListener('ended', () => {
            if (this.leaving.get(id) === v)
                this.silence(this.leaving, id);
            // (Its length was never known, so nothing had started to follow it.)
            else if (this.voices.get(id) === v)
                this.advance(id, FADE);
        });
        el.addEventListener('error', () => {
            if (this.leaving.get(id) === v)
                this.silence(this.leaving, id);
            if (this.voices.get(id) !== v)
                return;
            this.failures.set(id, (this.failures.get(id) ?? 0) + 1);
            this.silence(this.voices, id);
            this.advance(id, v.fadeIn, key);
        });
        this.voices.set(id, v);
        return v;
    }
    /** On to the student's next song after `from`, fading in while the one they were on fades out. */
    advance(id, fadeIn, from = this.voices.get(id)?.key) {
        const list = this.songs.get(id) ?? [];
        const last = this.voices.get(id);
        if (last) {
            this.silence(this.leaving, id);
            this.voices.delete(id);
            if (!last.el.ended)
                this.leaving.set(id, last);
        }
        const v = this.begin(id, list[(list.indexOf(from ?? '') + 1) % list.length], fadeIn);
        if (v && this.on && (this.level.get(id) ?? 0) > 0.001)
            v.el.play().catch(() => { });
    }
    step() {
        if (!this.on)
            return;
        const ids = new Set([...this.target.keys(), ...this.level.keys()]);
        for (const id of ids) {
            const goal = this.target.get(id) ?? 0;
            const now = this.level.get(id) ?? 0;
            const next = now + Math.sign(goal - now) * Math.min(Math.abs(goal - now), 0.06);
            if (next <= 0.001) {
                this.level.delete(id);
                this.silence(this.leaving, id);
                this.voices.get(id)?.el.pause();
                continue;
            }
            const v = this.voice(id);
            if (!v)
                continue;
            this.level.set(id, next);
            const { currentTime: t, duration: d } = v.el;
            if (!v.el.loop && Number.isFinite(d) && d > 0 && d - t <= FADE)
                this.advance(id, FADE);
            for (const x of [this.voices.get(id), this.leaving.get(id)]) {
                if (!x)
                    continue;
                x.el.volume = clamp01(next * fadeOf(x) * volume);
                if (x.el.paused && !x.el.ended)
                    x.el.play().catch(() => { });
            }
        }
    }
}
// --- a student's page --------------------------------------------------------------
/** Seconds each song fades in and out over; the next starts as one fades out. */
export const FADE = 4;
/** How loud a song is `t` seconds in (duration unknown yet: no fade out). */
export function envelope(t, duration, fade = FADE) {
    const fadeIn = Math.min(1, Math.max(0, t / fade));
    const fadeOut = Number.isFinite(duration) && duration > 0 ? Math.min(1, Math.max(0, (duration - t) / fade)) : 1;
    return Math.min(fadeIn, fadeOut);
}
/** Seconds a play button's song takes to crossfade in (and the one before it out). */
export const SWITCH = 1.2;
/** How loud a voice is now (0–1, before the volume). */
function voiceLevel(v) {
    const { currentTime: t, duration: d } = v.el;
    const fadeIn = v.fadeIn > 0 ? Math.min(1, Math.max(0, t / v.fadeIn)) : 1;
    return Math.min(fadeIn, fadeOutOf(t, d)) * v.gain;
}
const fadeOutOf = (t, d) => (Number.isFinite(d) && d > 0 ? Math.min(1, Math.max(0, (d - t) / FADE)) : 1);
/** A student's songs, one after another, each crossfading into the next, round and round. */
export class SongMix {
    loud;
    keys = [];
    voices = [];
    next = 0;
    failures = 0;
    on = false;
    paused = false;
    timer = null;
    /** `loud`: how much of the volume is its. */
    constructor(loud = 1) {
        this.loud = loud;
    }
    /**
     * Song keys with previews, in playing order. If the song playing now is
     * still in the new list (say a preview turned up mid-visit), it plays on
     * and the list carries on after it; otherwise the new list starts afresh.
     */
    setSongs(keys) {
        if (keys.join('\n') === this.keys.join('\n'))
            return;
        const now = this.voices.at(-1)?.key;
        if (now && keys.includes(now)) {
            this.keys = keys;
            this.next = (keys.indexOf(now) + 1) % keys.length;
            this.failures = 0;
            return;
        }
        this.keys = keys;
        this.clear();
        this.next = 0;
        this.failures = 0;
        if (this.on && !this.paused)
            this.begin();
    }
    /**
     * Carry on with a song handed over from the classroom: it plays on from
     * where it is, rising from how loud it was to full, and the playlist goes
     * on after it.
     */
    adopt(h) {
        this.clear();
        this.keys = h.list;
        const at = h.list.indexOf(h.key);
        this.next = at < 0 ? 0 : (at + 1) % h.list.length;
        this.failures = 0;
        h.el.loop = false;
        const voice = { el: h.el, key: h.key, handedOff: false, fadeIn: 0, gain: h.level, goal: 1 };
        this.listen(voice);
        this.voices.push(voice);
    }
    get playing() {
        return this.on && !this.paused;
    }
    start() {
        this.on = true;
        this.paused = false;
        if (this.voices.length === 0)
            this.begin();
        else
            for (const v of this.voices)
                v.el.play().catch(() => { });
        if (!this.timer)
            this.timer = setInterval(() => this.step(), 100);
    }
    stop() {
        this.on = false;
        this.paused = false;
        this.clear();
        if (this.timer)
            clearInterval(this.timer);
        this.timer = null;
    }
    /** Hold the song playing; resume() carries on where it was. */
    pause() {
        if (!this.on)
            return;
        this.paused = true;
        for (const v of this.voices)
            v.el.pause();
    }
    resume() {
        if (!this.on || !this.paused)
            return;
        this.paused = false;
        if (this.voices.length === 0)
            this.begin();
        for (const v of this.voices)
            v.el.play().catch(() => { });
    }
    /**
     * Crossfade to song `key` (from its start), the songs after it following
     * in the list's order. With the mix off, it's where the mix will start.
     */
    playNow(key) {
        const at = this.keys.indexOf(key);
        if (at < 0)
            return;
        this.next = at;
        this.failures = 0;
        if (!this.on || this.paused) {
            // Nothing heard to fade from.
            this.clear();
            this.paused = false;
            if (this.on)
                this.begin(SWITCH);
            return;
        }
        for (const v of this.voices) {
            v.handedOff = true;
            v.goal = 0;
        }
        this.begin(SWITCH);
    }
    /** The song the mix is on (the newest one not fading out), or null with the sound off. */
    now() {
        if (!this.on)
            return null;
        const v = this.voices.filter((x) => x.goal > 0).at(-1);
        return v ? { key: v.key, t: v.el.currentTime, duration: v.el.duration, paused: this.paused } : null;
    }
    destroy() {
        this.stop();
    }
    /** The beat of whichever song is loudest now (while two crossfade, the one fading in takes over). */
    groove() {
        const best = this.loudest();
        return best ? grooveOf(best.v.el, best.v.key, Math.max(0.5, best.level)) : null;
    }
    /** That song as it sounds now (its beat, its levels), for the room to move to. */
    hearing() {
        const best = this.loudest();
        return best ? hearingOf(best.v.el, best.v.key, Math.max(0.5, best.level)) : null;
    }
    loudest() {
        if (!this.on || this.paused)
            return null;
        let best = null;
        for (const v of this.voices) {
            const level = voiceLevel(v);
            if (!best || level > best.level)
                best = { v, level };
        }
        return best;
    }
    clear() {
        for (const v of this.voices) {
            v.el.pause();
            v.el.src = '';
        }
        this.voices = [];
    }
    drop(v) {
        v.el.pause();
        this.voices = this.voices.filter((x) => x !== v);
    }
    listen(voice) {
        const { el } = voice;
        el.addEventListener('playing', () => (this.failures = 0));
        el.addEventListener('error', () => {
            if (!this.voices.includes(voice))
                return;
            this.drop(voice);
            this.failures++;
            if (!voice.handedOff && this.on) {
                voice.handedOff = true;
                this.begin();
            }
        });
        el.addEventListener('ended', () => {
            if (!this.voices.includes(voice))
                return;
            this.drop(voice);
            if (!voice.handedOff && this.on && !this.paused) {
                voice.handedOff = true;
                this.begin();
            }
        });
    }
    begin(fadeIn = FADE) {
        if (this.keys.length === 0 || this.failures >= this.keys.length)
            return;
        const key = this.keys[this.next % this.keys.length];
        this.next = (this.next + 1) % this.keys.length;
        const el = new Audio(previewAudioUrl(key));
        el.preload = 'auto';
        el.volume = 0;
        const voice = { el, key, handedOff: false, fadeIn, gain: 1, goal: 1 };
        this.listen(voice);
        this.voices.push(voice);
        if (!this.paused)
            el.play().catch(() => { });
    }
    step() {
        if (!this.on || this.paused)
            return;
        for (const v of [...this.voices]) {
            v.gain += Math.sign(v.goal - v.gain) * Math.min(Math.abs(v.goal - v.gain), 0.1 / SWITCH);
            if (v.goal === 0 && v.gain <= 0.001) {
                // Faded out after a play button moved on.
                this.drop(v);
                v.el.src = '';
                continue;
            }
            const { currentTime: t, duration: d } = v.el;
            v.el.volume = clamp01(voiceLevel(v) * volume * this.loud);
            if (!v.handedOff && Number.isFinite(d) && d > 0 && d - t <= FADE) {
                v.handedOff = true;
                this.begin();
            }
        }
    }
}
