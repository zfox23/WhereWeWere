/**
 * Band Class — the toy's sound.
 *
 * The classroom: one song at a time, never two. It's that of whoever's nearest
 * to where the cursor (or, on a touch screen, a dragged finger) is, louder the
 * closer it is. Going over to somebody else fades the one out before the other
 * starts. Each student plays through their songs' previews, in an order
 * shuffled afresh on every visit.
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
 * The students dance: the whole classroom together to the song heard,
 * and a student on their page to whichever of their songs is playing. Each
 * engine says where in that song's beat it is, from the audio's own clock,
 * so the bounce stays on the music.
 */
import { type Groove, type Hearing } from './tempo';
export declare const soundWanted: () => boolean;
export declare const soundTried: () => boolean;
/** For the next person at the same screen: as if it never had been. (Left alone while it's playing: they can hear it.) */
export declare const forgetSound: () => void;
export declare const rememberSound: (on: boolean) => void;
/** Half of full loudness until the user picks. */
export declare const DEFAULT_VOLUME = 0.5;
export declare const getVolume: () => number;
export declare function setVolume(v: number): void;
export declare function onVolume(f: (v: number) => void): () => void;
export declare const soundLive: () => boolean;
export declare const setSoundLive: (on: boolean) => void;
export declare function onSoundRequest(f: (by: string) => void): () => void;
/** `by`: what was pressed. */
export declare const requestSound: (by?: string) => void;
export interface Handoff {
    id: string;
    el: HTMLAudioElement;
    key: string;
    /** How loud it was heard (0–1, before the volume). */
    level: number;
    /** The student's playlist, in the order it was playing. */
    list: string[];
}
/** The song handed over for student `id`, if there is one. */
export declare function takeHandoff(id: string): Handoff | null;
export interface Point {
    id: string;
    x: number;
    y: number;
}
/** Whom one hears in the classroom, and how loud (0..1). */
export interface Listening {
    id: string;
    level: number;
}
/**
 * Whom somebody at `cursor` hears (null: off the room, nobody): the nearest,
 * quieter further off. `on`: the student right under the cursor. `held`: who's
 * being heard now. `radius`: how far a student carries (same units as the points).
 */
export declare function nearestTo(points: Point[], cursor: {
    x: number;
    y: number;
} | null, on: string | null, radius: number, held?: string | null): Listening | null;
export declare class ClassAudio {
    /** The song each student is on: all of them held but one. */
    private voices;
    private target;
    /** Who's being heard, and how loud. */
    private current;
    /** Each student's playlist (song_keys; students without one stay silent). */
    private songs;
    /** Previews in a row that wouldn't load, per student (all of them: that student goes quiet). */
    private failures;
    private timer;
    private on;
    /**
     * Each student's playlist, played in this order, each song once through
     * and then the next, round and round. A student whose song is still in the
     * new list carries on with it.
     */
    setSongs(songs: Map<string, string[]>): void;
    get playing(): boolean;
    start(): void;
    stop(): void;
    /** Whom to hear from now on; null: nobody. */
    listenTo(whom: Listening | null): void;
    /** Whom it's on its way to, or on. */
    get listeningTo(): string | null;
    /**
     * The beat the whole class dances to: the song heard, as strongly as it's
     * heard. Nobody dances while that song has no steady beat (or it's still
     * being found).
     */
    groove(): Groove | null;
    /** The song heard as it sounds now (its beat, its levels), for the room to move to. */
    hearing(): Hearing | null;
    /** The song heard (the chalkboard shows it), or null when none is. */
    nowPlaying(): {
        id: string;
        key: string;
    } | null;
    /**
     * Give up student `id`'s song, still playing, for their page to carry on
     * (see takeHandoff). Nothing to give when they aren't being heard.
     */
    handOff(id: string): void;
    private heard;
    destroy(): void;
    /** Stop a student's song and let it go. */
    private silence;
    /** The song a student is on, starting their playlist if they haven't begun. */
    private voice;
    private begin;
    /** On to the student's next song: the one they were on is over. */
    private advance;
    private step;
    private sound;
}
/** Seconds each song fades in and out over; the next starts as one fades out. */
export declare const FADE = 4;
/** How loud a song is `t` seconds in (duration unknown yet: no fade out). */
export declare function envelope(t: number, duration: number, fade?: number): number;
/** Seconds a play button's song takes to crossfade in (and the one before it out). */
export declare const SWITCH = 1.2;
/** What a student's mix is playing: its song, how far in (seconds), how long it is (NaN until known), and whether it's held. */
export interface MixNow {
    key: string;
    t: number;
    duration: number;
    paused: boolean;
}
/** A student's songs, one after another, each crossfading into the next, round and round. */
export declare class SongMix {
    private readonly loud;
    private keys;
    private voices;
    private next;
    private failures;
    private on;
    private paused;
    private timer;
    /** `loud`: how much of the volume is its. */
    constructor(loud?: number);
    /**
     * Song keys with previews, in playing order. If the song playing now is
     * still in the new list (say a preview turned up mid-visit), it plays on
     * and the list carries on after it; otherwise the new list starts afresh.
     */
    setSongs(keys: string[]): void;
    /**
     * Carry on with a song handed over from the classroom: it plays on from
     * where it is, rising from how loud it was to full, and the playlist goes
     * on after it.
     */
    adopt(h: Handoff): void;
    get playing(): boolean;
    start(): void;
    stop(): void;
    /** Hold the song playing; resume() carries on where it was. */
    pause(): void;
    resume(): void;
    /**
     * Crossfade to song `key` (from its start), the songs after it following
     * in the list's order. With the mix off, it's where the mix will start.
     */
    playNow(key: string): void;
    /** The song the mix is on (the newest one not fading out), or null with the sound off. */
    now(): MixNow | null;
    destroy(): void;
    /** The beat of whichever song is loudest now (while two crossfade, the one fading in takes over). */
    groove(): Groove | null;
    /** That song as it sounds now (its beat, its levels), for the room to move to. */
    hearing(): Hearing | null;
    private loudest;
    private clear;
    private drop;
    private listen;
    private begin;
    private step;
}
