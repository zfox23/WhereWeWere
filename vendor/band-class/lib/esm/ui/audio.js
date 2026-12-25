/**
 * Band Class — the toy's sound.
 *
 * The classroom: whoever's nearest to the cursor (or, on a touch screen, to
 * where a finger's been dragged) is heard, louder the closer it is. Going from
 * one to another, their songs fade into each other by how near each is; close
 * to somebody they're heard alone. Everybody's songs go on all the while,
 * heard or not: each student goes through their previews, in an order shuffled
 * afresh on every visit. (Only those heard are really playing: for the others
 * it's worked out how far they'd have got.)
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
/** How sharply somebody further off gives way: at half as far again as the nearest, they're all but gone. */
const GIVES_WAY = 6;
/** Quieter than this, next to the others, isn't heard at all. */
const FAINT = 0.06;
/**
 * Who's heard at `cursor` (null: off the room, nobody), and how loud (0..1).
 * Close to somebody, only them; between two (or more), each by how near they
 * are, never louder together than one would be. `on`: the student right under
 * the cursor. `radius`: how far a student carries (same units as the points).
 */
export function heardFrom(points, cursor, on, radius) {
    if (on)
        return new Map([[on, 1]]);
    if (!cursor || !points.length)
        return new Map();
    const far = points.map((p) => ({ id: p.id, d: Math.max(1, Math.hypot(p.x - cursor.x, p.y - cursor.y)) }));
    const least = Math.min(...far.map((p) => p.d));
    const near = far.map((p) => ({ id: p.id, w: (least / p.d) ** GIVES_WAY })).filter((p) => p.w > FAINT);
    const all = near.reduce((sum, p) => sum + p.w, 0);
    const loud = 1 / (1 + (least / radius) ** 2);
    return new Map(near.map((p) => [p.id, (p.w / all) * loud]));
}
/** In the classroom a song fades out over its last seconds, and the next comes in, once it's over, as quickly. */
const ROOM_FADE = 1.2;
/** How much louder or quieter somebody gets in a step (50 ms), at most: all the way takes less than a second. */
const GLIDE = 0.07;
/** How much louder another song must get to take the lead (so that a crossfade doesn't make the class stumble back and forth). */
const LEAD_MARGIN = 0.1;
/** How long a preview is until it's known (seconds). */
const PREVIEW = 30;
/** Further out than this from where a song should be by now, it's moved there (seconds). */
const OUT_BY = 0.4;
/** How far a song is faded up, within how loud its student is heard. (A lone song loops, so it doesn't fade.) */
const fadeOf = ({ el }) => (el.loop ? 1 : Math.min(clamp01(el.currentTime / ROOM_FADE), fadeOutOf(el.currentTime, el.duration, ROOM_FADE)));
export class ClassAudio {
    /** What's sounding or has; those not heard are held, and moved on when they next are. */
    voices = new Map();
    tracks = new Map();
    target = new Map();
    /** Who's heard, and how loud. */
    level = new Map();
    /** Each student's playlist (song_keys; students without one stay silent). */
    songs = new Map();
    /** Previews that wouldn't load: skipped. */
    bad = new Set();
    /** How long each song is, once known. */
    lengths = new Map();
    timer = null;
    on = false;
    leader = null;
    /** The room's clock (seconds): it goes while there's sound. */
    gone = 0;
    since = 0;
    /**
     * Each student's playlist, played in this order, each song once through
     * and then the next, round and round. A student whose song is still in the
     * new list carries on with it.
     */
    setSongs(songs) {
        for (const [id, list] of songs)
            if (list.join('\n') !== this.songs.get(id)?.join('\n'))
                for (const key of list)
                    this.bad.delete(key);
        this.songs = songs;
        for (const [id, track] of this.tracks) {
            const list = songs.get(id) ?? [];
            if (!list.includes(track.key)) {
                this.silence(id);
                this.tracks.delete(id);
                this.level.delete(id);
                continue;
            }
            const v = this.voices.get(id);
            if (v)
                v.el.loop = list.length === 1;
        }
    }
    get playing() {
        return this.on;
    }
    start() {
        if (!this.on)
            this.since = performance.now();
        this.on = true;
        if (!this.timer)
            this.timer = setInterval(() => this.step(), 50);
    }
    stop() {
        for (const id of [...this.level.keys()])
            this.leave(id);
        this.gone = this.clock();
        this.on = false;
        this.leader = null;
        if (this.timer)
            clearInterval(this.timer);
        this.timer = null;
    }
    /** Who's to be heard from now on, and how loud (`heardFrom`). */
    hear(mix) {
        this.target = mix;
    }
    /**
     * The beat the whole class dances to: the loudest song heard, as strongly
     * as it's heard. Nobody dances while that song has no steady beat (or it's
     * still being found).
     */
    groove() {
        const id = this.lead();
        return id ? grooveOf(this.voices.get(id).el, this.voices.get(id).key, this.heard(id)) : null;
    }
    /** The song the class is following as it sounds now (its beat, its levels), for the room to move to. */
    hearing() {
        const id = this.lead();
        return id ? hearingOf(this.voices.get(id).el, this.voices.get(id).key, this.heard(id)) : null;
    }
    /** The song the class is following (the loudest heard; the chalkboard shows it), or null when nothing is heard. */
    nowPlaying() {
        const id = this.lead();
        return id ? { id, key: this.voices.get(id).key } : null;
    }
    /**
     * Give up student `id`'s song, still playing, for their page to carry on
     * (see takeHandoff). Nothing to give when they aren't being heard.
     */
    handOff(id) {
        const level = this.heard(id);
        if (level <= 0.001)
            return;
        const v = this.voices.get(id);
        const { currentTime: t } = v.el;
        this.tracks.set(id, { key: v.key, t, at: this.clock() });
        this.voices.delete(id);
        this.level.delete(id);
        this.target = new Map([...this.target].filter(([k]) => k !== id));
        v.el.loop = false;
        // (The page works out the fade at the song's end for itself.)
        setHandoff({ id, el: v.el, key: v.key, level: level * clamp01(t / ROOM_FADE), list: this.songs.get(id) ?? [v.key] });
    }
    destroy() {
        this.stop();
        for (const id of [...this.voices.keys()])
            this.silence(id);
    }
    clock = () => this.gone + (this.on ? (performance.now() - this.since) / 1000 : 0);
    /** How loud a student is heard. */
    heard(id) {
        const v = id ? this.voices.get(id) : null;
        return v && !v.el.paused ? (this.level.get(id) ?? 0) : 0;
    }
    /** Who leads: the loudest heard, changing only when another is clearly louder. */
    lead() {
        let loudest = null;
        for (const id of this.level.keys())
            if (this.heard(id) > this.heard(loudest))
                loudest = id;
        const held = this.heard(this.leader);
        if (held <= 0.001 || (loudest && this.heard(loudest) > held + LEAD_MARGIN))
            this.leader = loudest;
        return this.heard(this.leader) > 0.001 ? this.leader : null;
    }
    /** Stop a student's song and let it go. */
    silence(id) {
        const v = this.voices.get(id);
        if (!v)
            return;
        // (Let go first: emptying it can raise an error, which mustn't count as a song failing.)
        this.voices.delete(id);
        v.el.pause();
        v.el.src = '';
    }
    /** The song after `key` in a student's playlist that can be played, or null when none can. */
    after(id, key) {
        const list = this.songs.get(id) ?? [];
        const from = list.indexOf(key);
        for (let i = 1; i <= list.length; i++) {
            const next = list[(from + i) % list.length];
            if (!this.bad.has(next))
                return next;
        }
        return null;
    }
    /** Where a student who isn't being heard has got to by now. (They all began when the sound did.) */
    reached(id) {
        const list = this.songs.get(id) ?? [];
        const first = list.find((k) => !this.bad.has(k));
        if (!first)
            return null;
        const now = this.clock();
        const was = this.tracks.get(id) ?? { key: first, t: 0, at: 0 };
        const track = this.bad.has(was.key) ? { key: this.after(id, was.key), t: 0, at: was.at } : { ...was };
        track.t += now - track.at;
        track.at = now;
        const long = (key) => this.lengths.get(key) ?? PREVIEW;
        // (All the way round as often as it has been, without counting every time.)
        const round = list.filter((k) => !this.bad.has(k)).reduce((sum, k) => sum + long(k), 0);
        track.t %= Math.max(1, round);
        while (track.t >= long(track.key)) {
            track.t -= long(track.key);
            track.key = this.after(id, track.key);
        }
        this.tracks.set(id, track);
        return track;
    }
    /** Somebody comes to be heard: their song, from where it's got to. */
    join(id) {
        const track = this.reached(id);
        if (!track)
            return null;
        const v = this.voices.get(id);
        if (v?.key !== track.key)
            return this.begin(id, track);
        if (Math.abs(v.el.currentTime - track.t) > OUT_BY)
            v.el.currentTime = track.t;
        return v;
    }
    /** And stops being heard: it's held, and goes on without sounding. */
    leave(id) {
        const v = this.voices.get(id);
        this.level.delete(id);
        if (!v)
            return;
        this.tracks.set(id, { key: v.key, t: v.el.currentTime, at: this.clock() });
        v.el.pause();
    }
    begin(id, { key, t }) {
        this.silence(id);
        const el = new Audio(previewAudioUrl(key));
        const v = { el, key };
        const mine = () => this.voices.get(id) === v;
        el.loop = this.songs.get(id)?.length === 1;
        el.preload = 'auto';
        el.volume = 0;
        if (t > 0)
            el.currentTime = t;
        el.addEventListener('loadedmetadata', () => {
            if (Number.isFinite(el.duration) && el.duration > 0)
                this.lengths.set(key, el.duration);
            // (Some won't be told where to start before they know how long they are.)
            if (mine() && t - el.currentTime > OUT_BY && t < el.duration)
                el.currentTime = t;
        });
        el.addEventListener('ended', () => {
            if (mine())
                this.next(id, key);
        });
        el.addEventListener('error', () => {
            if (!mine())
                return;
            this.bad.add(key);
            this.next(id, key);
        });
        this.voices.set(id, v);
        return v;
    }
    /** On to a student's next song: the one they were on is over. */
    next(id, key) {
        this.silence(id);
        const to = this.after(id, key);
        if (!to)
            return;
        const track = { key: to, t: 0, at: this.clock() };
        this.tracks.set(id, track);
        if (this.on && this.level.has(id))
            this.begin(id, track).el.play().catch(() => { });
    }
    step() {
        if (!this.on)
            return;
        for (const id of new Set([...this.target.keys(), ...this.level.keys()])) {
            const goal = this.target.get(id) ?? 0;
            const now = this.level.get(id) ?? 0;
            const level = now + Math.max(-GLIDE, Math.min(GLIDE, goal - now));
            if (level <= 0.001) {
                this.leave(id);
                continue;
            }
            const v = this.level.has(id) ? this.voices.get(id) : this.join(id);
            if (!v) {
                this.level.delete(id);
                continue;
            }
            this.level.set(id, level);
            v.el.volume = clamp01(level * fadeOf(v) * volume);
            if (v.el.paused && !v.el.ended)
                v.el.play().catch(() => { });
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
const fadeOutOf = (t, d, fade = FADE) => (Number.isFinite(d) && d > 0 ? Math.min(1, Math.max(0, (d - t) / fade)) : 1);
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
