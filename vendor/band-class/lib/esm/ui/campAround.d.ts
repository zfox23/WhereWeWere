/**
 * Band Camp — what else there is to hear besides the music, each from where
 * it is: the fire, the lake, the woods, birds and crickets by the hour, a few
 * people clapping, whoever's talking, and the steps of whoever's being
 * walked. It keeps under the song, and comes up a little when there isn't one.
 */
import type { Time } from './art/stage';
import { type Footing } from './campNoise';
import { type Ear } from './speakers';
export interface Around {
    time: Time;
    /** The campfire's lit. */
    fire: boolean;
    /** How many are gathered at the stage. */
    crowd: number;
    /** Whose words are being shown, and where they are. */
    talking: {
        key: string;
        text: string;
        x: number;
        y: number;
    } | null;
    /** Whoever's being walked. */
    walker: {
        x: number;
        y: number;
        walking: boolean;
    } | null;
}
/** What's underfoot. */
export declare function footing(x: number, y: number): Footing;
/** Someone's voice: always the same one. Its pitch (Hz), and how big they sound. */
export declare function voiceOf(key: string): {
    hz: number;
    size: number;
};
/** How a line would be said, without its words: for each syllable when (s), how long, which vowel, and how high (1: as usual). */
export declare function babble(text: string): {
    at: number;
    lasts: number;
    vowel: number;
    high: number;
}[];
export declare class Soundscape {
    private readonly ctx;
    private readonly out;
    private loops;
    private kept;
    /** What's still to be made: one at a time, so that nothing stutters. */
    private toMake;
    private songs;
    private nextBird;
    private nextOwl;
    private said;
    private hush;
    private walked;
    private steps;
    constructor(ctx: AudioContext);
    private buffer;
    private keep;
    /** `near`: as loud as it gets this near (m). */
    private at;
    private loop;
    private put;
    private play;
    /** As things are now. `level`: the volume, 0–1; `music`: how strongly a song is playing, 0–1. */
    tick(s: Around, ear: Ear, level: number, music: number): void;
    private wildlife;
    /** The song's over: those by the stage clap. */
    applaud(crowd: number, ear: Ear): void;
    private speak;
    private walk;
    close(): void;
}
