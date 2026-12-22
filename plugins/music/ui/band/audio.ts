/**
 * Band Class — the toy's sound.
 *
 * The classroom: each student plays through their songs' previews, in an
 * order shuffled afresh on every visit; where the
 * cursor (or, on a touch screen, the finger) is sets the mix: the nearest few
 * students, louder the closer they are, and only one student when it's right
 * on them. Volumes glide, so moving around crossfades.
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

import { previewAudioUrl } from '../api';
import { beatOf, beatPhase, hearingOf, playhead, type Groove, type Hearing } from './tempo';

/** Where `el`, playing song `key` at `level`, is in the beat (null: not playing, no steady beat, or not known yet). */
function grooveOf(el: HTMLAudioElement, key: string, level: number): Groove | null {
  if (el.paused || level <= 0) return null;
  const grid = beatOf(key);
  return grid ? { phase: beatPhase(grid, playhead(el)), amount: level } : null;
}

/** How much louder another song must get to take the lead (so a crossfade doesn't make the class stumble back and forth). */
const LEAD_MARGIN = 0.1;

const SOUND_KEY = 'wwp.band.sound';

export const soundWanted = (): boolean => {
  try {
    return localStorage.getItem(SOUND_KEY) === 'on';
  } catch {
    return false;
  }
};
export const rememberSound = (on: boolean) => {
  try {
    localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
  } catch {
    /* private mode */
  }
};

// --- volume -------------------------------------------------------------------

const VOLUME_KEY = 'wwp.band.volume';
/** Half of full loudness until the user picks. */
export const DEFAULT_VOLUME = 0.5;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

let volume = (() => {
  try {
    const v = parseFloat(localStorage.getItem(VOLUME_KEY) ?? '');
    return Number.isFinite(v) ? clamp01(v) : DEFAULT_VOLUME;
  } catch {
    return DEFAULT_VOLUME;
  }
})();
const volumeListeners = new Set<(v: number) => void>();

export const getVolume = () => volume;
export function setVolume(v: number) {
  volume = clamp01(v);
  try {
    localStorage.setItem(VOLUME_KEY, String(volume));
  } catch {
    /* private mode */
  }
  for (const f of volumeListeners) f(volume);
}
export function onVolume(f: (v: number) => void): () => void {
  volumeListeners.add(f);
  return () => volumeListeners.delete(f);
}

/** Sound was started by a click in this visit, so a new page may start it at once. */
let live = false;
export const soundLive = () => live;
export const setSoundLive = (on: boolean) => {
  live = on;
};

/** A page asking for sound to go on (say, a play button pressed with it off); the sound control answers. */
const soundRequests = new Set<() => void>();
export function onSoundRequest(f: () => void): () => void {
  soundRequests.add(f);
  return () => soundRequests.delete(f);
}
export const requestSound = () => {
  for (const f of soundRequests) f();
};

// --- handing a song from the classroom to a student's page ------------------------

export interface Handoff {
  id: string;
  el: HTMLAudioElement;
  key: string;
  /** How loud it was heard (0–1, before the volume). */
  level: number;
  /** The student's playlist, in the order it was playing. */
  list: string[];
}

let handoff: (Handoff & { claimed: boolean }) | null = null;
let handoffTimer: ReturnType<typeof setTimeout> | null = null;

function dropHandoff() {
  if (handoff && !handoff.claimed) {
    handoff.el.pause();
    handoff.el.src = '';
  }
  handoff = null;
}

function setHandoff(h: Handoff) {
  dropHandoff();
  if (handoffTimer) clearTimeout(handoffTimer);
  handoff = { ...h, claimed: false };
  // Nobody took it (the page never opened): quiet.
  handoffTimer = setTimeout(dropHandoff, 3000);
}

/** The song handed over for student `id`, if there is one. */
export function takeHandoff(id: string): Handoff | null {
  if (!handoff || handoff.id !== id) return null;
  handoff.claimed = true;
  return handoff;
}

// --- the classroom ---------------------------------------------------------------

export interface Point {
  id: string;
  x: number;
  y: number;
}

/**
 * How loud each student is with the cursor at `cursor` (null: off the room).
 * `solo`: the student right under the cursor, heard alone. `radius`: how far
 * a student carries (same units as the points).
 */
export function mixWeights(points: Point[], cursor: { x: number; y: number } | null, solo: string | null, radius: number, voices = 3): Map<string, number> {
  const out = new Map<string, number>();
  if (solo) {
    out.set(solo, 1);
    return out;
  }
  if (!cursor || points.length === 0) return out;
  const near = points
    .map((p) => ({ id: p.id, d: Math.hypot(p.x - cursor.x, p.y - cursor.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, voices);
  const raw = near.map((n) => ({ id: n.id, w: 1 / (1 + (n.d / radius) ** 2) }));
  const sum = raw.reduce((s, r) => s + r.w, 0);
  // The loudest is at most full volume; together they never clip past 1.
  const scale = sum > 1 ? 1 / sum : 1;
  for (const r of raw) if (r.w * scale > 0.02) out.set(r.id, Math.min(1, r.w * scale));
  return out;
}

export class ClassAudio {
  private els = new Map<string, HTMLAudioElement>();
  private target = new Map<string, number>();
  private level = new Map<string, number>();
  /** Each student's playlist (song_keys; students without one stay silent). */
  private songs = new Map<string, string[]>();
  /** The song each student's element is on now. */
  private current = new Map<string, string>();
  /** Previews in a row that wouldn't load, per student (all of them: that student goes quiet). */
  private failures = new Map<string, number>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private on = false;
  private leader: string | null = null;

  /**
   * Each student's playlist, played in this order, each song once through
   * and then the next, round and round. A student whose song is still in
   * the new list carries on with it.
   */
  setSongs(songs: Map<string, string[]>) {
    this.songs = songs;
    for (const [id, el] of this.els) {
      const list = songs.get(id) ?? [];
      const key = this.current.get(id);
      if (!key || !list.includes(key)) {
        el.pause();
        el.src = '';
        this.els.delete(id);
        this.level.delete(id);
        this.current.delete(id);
        this.failures.delete(id);
      } else {
        el.loop = list.length === 1;
      }
    }
  }

  get playing() {
    return this.on;
  }

  start() {
    this.on = true;
    if (!this.timer) this.timer = setInterval(() => this.step(), 50);
  }

  stop() {
    this.on = false;
    this.leader = null;
    for (const el of this.els.values()) el.pause();
    this.level.clear();
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  setTargets(weights: Map<string, number>) {
    this.target = weights;
  }

  /**
   * The beat the whole class dances to: the loudest song heard, as strongly
   * as it's heard. Nobody dances while that song has no steady beat (or it's
   * still being found).
   */
  groove(): Groove | null {
    const id = this.lead();
    const key = id ? this.current.get(id) : undefined;
    return id && key ? grooveOf(this.els.get(id)!, key, this.heard(id)) : null;
  }

  /** The song the class is following as it sounds now (its beat, its levels), for the room to move to. */
  hearing(): Hearing | null {
    const id = this.lead();
    const key = id ? this.current.get(id) : undefined;
    return id && key ? hearingOf(this.els.get(id)!, key, this.heard(id)) : null;
  }

  /** The song the class is following (the loudest heard; the chalkboard shows it), or null when nothing is heard. */
  nowPlaying(): { id: string; key: string } | null {
    const id = this.lead();
    const key = id ? this.current.get(id) : undefined;
    return id && key && this.heard(id) > 0.001 ? { id, key } : null;
  }

  /**
   * Give up student `id`'s song, still playing, for their page to carry on
   * (see takeHandoff). Nothing to give when they aren't being heard.
   */
  handOff(id: string) {
    const el = this.els.get(id);
    const key = this.current.get(id);
    const level = this.heard(id);
    if (!el || !key || level <= 0.001) return;
    this.els.delete(id);
    this.level.delete(id);
    this.current.delete(id);
    this.target = new Map([...this.target].filter(([k]) => k !== id));
    el.loop = false;
    setHandoff({ id, el, key, level, list: this.songs.get(id) ?? [key] });
  }

  private heard(id: string | null): number {
    const el = id ? this.els.get(id) : undefined;
    return el && !el.paused ? (this.level.get(id!) ?? 0) : 0;
  }

  /** Who leads: the loudest heard, changing only when another is clearly louder. */
  private lead(): string | null {
    if (!this.on) return null;
    let loudest: string | null = null;
    for (const id of this.level.keys()) if (this.heard(id) > this.heard(loudest)) loudest = id;
    const held = this.heard(this.leader);
    if (held <= 0.001 || (loudest && this.heard(loudest) > held + LEAD_MARGIN)) this.leader = loudest;
    return this.leader;
  }

  destroy() {
    this.stop();
    for (const el of this.els.values()) el.src = '';
    this.els.clear();
    this.current.clear();
  }

  private element(id: string): HTMLAudioElement | null {
    let el = this.els.get(id);
    if (el) return el;
    const list = this.songs.get(id);
    if (!list?.length || (this.failures.get(id) ?? 0) >= list.length) return null;
    const key = list[0];
    const made = new Audio(previewAudioUrl(key));
    el = made;
    el.loop = list.length === 1;
    el.preload = 'auto';
    el.volume = 0;
    el.addEventListener('playing', () => this.failures.delete(id));
    el.addEventListener('ended', () => this.advance(id, made));
    el.addEventListener('error', () => {
      if (this.els.get(id) !== made) return;
      this.failures.set(id, (this.failures.get(id) ?? 0) + 1);
      this.advance(id, made);
    });
    this.els.set(id, el);
    this.current.set(id, key);
    return el;
  }

  /** On to the student's next song (on the same element, so its volume carries on). */
  private advance(id: string, el: HTMLAudioElement) {
    if (this.els.get(id) !== el) return;
    const list = this.songs.get(id) ?? [];
    if (list.length === 0 || (this.failures.get(id) ?? 0) >= list.length) {
      el.pause();
      return;
    }
    const at = list.indexOf(this.current.get(id) ?? '');
    const key = list[(at + 1) % list.length];
    this.current.set(id, key);
    el.loop = list.length === 1;
    el.src = previewAudioUrl(key);
    if (this.on && (this.level.get(id) ?? 0) > 0.001) el.play().catch(() => {});
  }

  private step() {
    if (!this.on) return;
    const ids = new Set([...this.target.keys(), ...this.level.keys()]);
    for (const id of ids) {
      const goal = this.target.get(id) ?? 0;
      const now = this.level.get(id) ?? 0;
      const next = now + Math.sign(goal - now) * Math.min(Math.abs(goal - now), 0.06);
      const el = next > 0.001 ? this.element(id) : this.els.get(id);
      if (!el) continue;
      el.volume = clamp01(next * volume);
      if (next > 0.001) {
        this.level.set(id, next);
        if (el.paused) el.play().catch(() => {});
      } else {
        this.level.delete(id);
        if (!el.paused) el.pause();
      }
    }
  }
}

// --- a student's page --------------------------------------------------------------

/** Seconds each song fades in and out over; the next starts as one fades out. */
export const FADE = 4;

/** How loud a song is `t` seconds in (duration unknown yet: no fade out). */
export function envelope(t: number, duration: number, fade = FADE): number {
  const fadeIn = Math.min(1, Math.max(0, t / fade));
  const fadeOut = Number.isFinite(duration) && duration > 0 ? Math.min(1, Math.max(0, (duration - t) / fade)) : 1;
  return Math.min(fadeIn, fadeOut);
}

/** Seconds a play button's song takes to crossfade in (and the one before it out). */
export const SWITCH = 1.2;

interface Voice {
  el: HTMLAudioElement;
  key: string;
  /** The next song has been started (as this one ends, or a play button moved on). */
  handedOff: boolean;
  /** Seconds it fades in over from its start. */
  fadeIn: number;
  /** A gain on top of its fades, gliding to `goal` (0: fading out, then gone). */
  gain: number;
  goal: number;
}

/** What a student's mix is playing: its song, how far in (seconds), how long it is (NaN until known), and whether it's held. */
export interface MixNow {
  key: string;
  t: number;
  duration: number;
  paused: boolean;
}

/** How loud a voice is now (0–1, before the volume). */
function voiceLevel(v: Voice): number {
  const { currentTime: t, duration: d } = v.el;
  const fadeIn = v.fadeIn > 0 ? Math.min(1, Math.max(0, t / v.fadeIn)) : 1;
  return Math.min(fadeIn, fadeOutOf(t, d)) * v.gain;
}
const fadeOutOf = (t: number, d: number) => (Number.isFinite(d) && d > 0 ? Math.min(1, Math.max(0, (d - t) / FADE)) : 1);

/** A student's songs, one after another, each crossfading into the next, round and round. */
export class SongMix {
  private keys: string[] = [];
  private voices: Voice[] = [];
  private next = 0;
  private failures = 0;
  private on = false;
  private paused = false;
  private timer: ReturnType<typeof setInterval> | null = null;

  /**
   * Song keys with previews, in playing order. If the song playing now is
   * still in the new list (say a preview turned up mid-visit), it plays on
   * and the list carries on after it; otherwise the new list starts afresh.
   */
  setSongs(keys: string[]) {
    if (keys.join('\n') === this.keys.join('\n')) return;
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
    if (this.on && !this.paused) this.begin();
  }

  /**
   * Carry on with a song handed over from the classroom: it plays on from
   * where it is, rising from how loud it was to full, and the playlist goes
   * on after it.
   */
  adopt(h: Handoff) {
    this.clear();
    this.keys = h.list;
    const at = h.list.indexOf(h.key);
    this.next = at < 0 ? 0 : (at + 1) % h.list.length;
    this.failures = 0;
    h.el.loop = false;
    const voice: Voice = { el: h.el, key: h.key, handedOff: false, fadeIn: 0, gain: h.level, goal: 1 };
    this.listen(voice);
    this.voices.push(voice);
  }

  get playing() {
    return this.on && !this.paused;
  }

  start() {
    this.on = true;
    this.paused = false;
    if (this.voices.length === 0) this.begin();
    else for (const v of this.voices) v.el.play().catch(() => {});
    if (!this.timer) this.timer = setInterval(() => this.step(), 100);
  }

  stop() {
    this.on = false;
    this.paused = false;
    this.clear();
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Hold the song playing; resume() carries on where it was. */
  pause() {
    if (!this.on) return;
    this.paused = true;
    for (const v of this.voices) v.el.pause();
  }

  resume() {
    if (!this.on || !this.paused) return;
    this.paused = false;
    if (this.voices.length === 0) this.begin();
    for (const v of this.voices) v.el.play().catch(() => {});
  }

  /**
   * Crossfade to song `key` (from its start), the songs after it following
   * in the list's order. With the mix off, it's where the mix will start.
   */
  playNow(key: string) {
    const at = this.keys.indexOf(key);
    if (at < 0) return;
    this.next = at;
    this.failures = 0;
    if (!this.on || this.paused) {
      // Nothing heard to fade from.
      this.clear();
      this.paused = false;
      if (this.on) this.begin(SWITCH);
      return;
    }
    for (const v of this.voices) {
      v.handedOff = true;
      v.goal = 0;
    }
    this.begin(SWITCH);
  }

  /** The song the mix is on (the newest one not fading out), or null with the sound off. */
  now(): MixNow | null {
    if (!this.on) return null;
    const v = this.voices.filter((x) => x.goal > 0).at(-1);
    return v ? { key: v.key, t: v.el.currentTime, duration: v.el.duration, paused: this.paused } : null;
  }

  destroy() {
    this.stop();
  }

  /** The beat of whichever song is loudest now (while two crossfade, the one fading in takes over). */
  groove(): Groove | null {
    const best = this.loudest();
    return best ? grooveOf(best.v.el, best.v.key, Math.max(0.5, best.level)) : null;
  }

  /** That song as it sounds now (its beat, its levels), for the room to move to. */
  hearing(): Hearing | null {
    const best = this.loudest();
    return best ? hearingOf(best.v.el, best.v.key, Math.max(0.5, best.level)) : null;
  }

  private loudest(): { v: Voice; level: number } | null {
    if (!this.on || this.paused) return null;
    let best: { v: Voice; level: number } | null = null;
    for (const v of this.voices) {
      const level = voiceLevel(v);
      if (!best || level > best.level) best = { v, level };
    }
    return best;
  }

  private clear() {
    for (const v of this.voices) {
      v.el.pause();
      v.el.src = '';
    }
    this.voices = [];
  }

  private drop(v: { el: HTMLAudioElement }) {
    v.el.pause();
    this.voices = this.voices.filter((x) => x !== v);
  }

  private listen(voice: Voice) {
    const { el } = voice;
    el.addEventListener('playing', () => (this.failures = 0));
    el.addEventListener('error', () => {
      if (!this.voices.includes(voice)) return;
      this.drop(voice);
      this.failures++;
      if (!voice.handedOff && this.on) {
        voice.handedOff = true;
        this.begin();
      }
    });
    el.addEventListener('ended', () => {
      if (!this.voices.includes(voice)) return;
      this.drop(voice);
      if (!voice.handedOff && this.on && !this.paused) {
        voice.handedOff = true;
        this.begin();
      }
    });
  }

  private begin(fadeIn = FADE) {
    if (this.keys.length === 0 || this.failures >= this.keys.length) return;
    const key = this.keys[this.next % this.keys.length];
    this.next = (this.next + 1) % this.keys.length;
    const el = new Audio(previewAudioUrl(key));
    el.preload = 'auto';
    el.volume = 0;
    const voice: Voice = { el, key, handedOff: false, fadeIn, gain: 1, goal: 1 };
    this.listen(voice);
    this.voices.push(voice);
    if (!this.paused) el.play().catch(() => {});
  }

  private step() {
    if (!this.on || this.paused) return;
    for (const v of [...this.voices]) {
      v.gain += Math.sign(v.goal - v.gain) * Math.min(Math.abs(v.goal - v.gain), 0.1 / SWITCH);
      if (v.goal === 0 && v.gain <= 0.001) {
        // Faded out after a play button moved on.
        this.drop(v);
        v.el.src = '';
        continue;
      }
      const { currentTime: t, duration: d } = v.el;
      v.el.volume = clamp01(voiceLevel(v) * volume);
      if (!v.handedOff && Number.isFinite(d) && d > 0 && d - t <= FADE) {
        v.handedOff = true;
        this.begin();
      }
    }
  }
}
