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
/**
 * Who's heard at `cursor` (null: off the room, nobody), and how loud (0..1).
 * Close to somebody, only them; between two (or more), each by how near they
 * are, never louder together than one would be. `on`: the student right under
 * the cursor. `radius`: how far a student carries (same units as the points).
 */
export declare function heardFrom(points: Point[], cursor: {
    x: number;
    y: number;
} | null, on: string | null, radius: number): Map<string, number>;
export declare class ClassAudio {
    /** What's sounding or has; those not heard are held, and moved on when they next are. */
    private voices;
    private tracks;
    private target;
    /** Who's heard, and how loud. */
    private level;
    /** Each student's playlist (song_keys; students without one stay silent). */
    private songs;
    /** Previews that wouldn't load: skipped. */
    private bad;
    /** How long each song is, once known. */
    private lengths;
    private timer;
    private on;
    private leader;
    /** The room's clock (seconds): it goes while there's sound. */
    private gone;
    private since;
    /**
     * Each student's playlist, played in this order, each song once through
     * and then the next, round and round. A student whose song is still in the
     * new list carries on with it.
     */
    setSongs(songs: Map<string, string[]>): void;
    get playing(): boolean;
    start(): void;
    stop(): void;
    /** Who's to be heard from now on, and how loud (`heardFrom`). */
    hear(mix: ReadonlyMap<string, number>): void;
    /**
     * The beat the whole class dances to: the loudest song heard, as strongly
     * as it's heard. Nobody dances while that song has no steady beat (or it's
     * still being found).
     */
    groove(): Groove | null;
    /** The song the class is following as it sounds now (its beat, its levels), for the room to move to. */
    hearing(): Hearing | null;
    /** The song the class is following (the loudest heard; the chalkboard shows it), or null when nothing is heard. */
    nowPlaying(): {
        id: string;
        key: string;
    } | null;
    /**
     * Give up student `id`'s song, still playing, for their page to carry on
     * (see takeHandoff). Nothing to give when they aren't being heard.
     */
    handOff(id: string): void;
    destroy(): void;
    private clock;
    /** How loud a student is heard. */
    private heard;
    /** Who leads: the loudest heard, changing only when another is clearly louder. */
    private lead;
    /** Stop a student's song and let it go. */
    private silence;
    /** The song after `key` in a student's playlist that can be played, or null when none can. */
    private after;
    /** Where a student who isn't being heard has got to by now. (They all began when the sound did.) */
    private reached;
    /** Somebody comes to be heard: their song, from where it's got to. */
    private join;
    /** And stops being heard: it's held, and goes on without sounding. */
    private leave;
    private begin;
    /** On to a student's next song: the one they were on is over. */
    private next;
    private step;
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
