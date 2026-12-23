/**
 * Band Class — each preview's beats, so the students bounce in time.
 *
 * No source we use gives a song's tempo, so it's heard from the 30-second
 * preview itself (beat.ts), in a worker so the animation doesn't stutter.
 * Results are kept in memory and in localStorage; songs are analysed one at
 * a time, only once someone is listening to them. An exported toy carries
 * the beats of its songs (found at export, see snapshot.ts).
 */
import { beatPhase, type BeatGrid } from './beat';
import { type Levels } from './levels';
export { beatPhase, type BeatGrid };
/** What a sprite needs to dance: whole beats so far, and how strongly (0..1, from how loud it's heard). */
export interface Groove {
    phase: number;
    amount: number;
}
/** A song as it sounds this moment: its beat (null without a steady one), and how strong its parts are, 0..1. */
export interface Hearing {
    phase: number | null;
    /** How fast that beat is, when there's one. */
    bpm?: number;
    amount: number;
    bass: number;
    mids: number;
    highs: number;
    /** How intense this part of the song is, over a couple of seconds. */
    energy: number;
}
/** Stored compactly: BPM, then beat times in milliseconds. */
export type StoredGrids = Record<string, [number, number[]] | null>;
/** Where an exported toy keeps its songs' beats (host.exported). */
export declare const EXPORT_BEATS_KEY = "music.band.beats";
export declare const packGrid: (g: BeatGrid | null) => [number, number[]] | null;
/** Where an exported toy keeps its songs' levels. */
export declare const EXPORT_LEVELS_KEY = "music.band.levels";
export type StoredLevels = Record<string, string>;
/** A song's levels, if they're known. */
export declare function levelsOf(songKey: string): Levels | null;
export declare const packedLevelsOf: (songKey: string) => string | undefined;
/** Where an exported toy keeps them. */
export declare const EXPORT_LOUDNESS_KEY = "music.band.loudness";
/** Null: not known (yet). */
export declare function loudnessOf(songKey: string): number | null;
/** A song's beats if they're known; otherwise starts finding them (null until then, and when it has no steady beat). */
export declare function beatOf(songKey: string): BeatGrid | null;
/** A song's beats if they happen to be known (it isn't looked into). */
export declare const knownBeat: (songKey: string) => BeatGrid | null;
/** A song's beats, found now if they aren't known (for an export). Undefined when finding them failed. */
export declare function findBeats(songKey: string): Promise<BeatGrid | null | undefined>;
/**
 * Where `el` is in its song now. Some browsers move currentTime on in steps
 * of tens of milliseconds; between steps this carries on by the wall clock,
 * so the bounce stays smooth.
 */
export declare function playhead(el: HTMLMediaElement): number;
/** Song `key` as it sounds at `el`'s playhead, heard at `amount`. */
export declare function hearingOf(el: HTMLMediaElement, key: string, amount: number): Hearing | null;
