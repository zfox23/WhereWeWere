/**
 * Band Class — how strong a preview's bass, middle and high parts are
 * through time, and how intense each part of the song is (pure: runs in the
 * worker, at export, and in tests). The rooms move to these: speakers to the
 * bass, windows and fires to the middle, sparkle and lights to the highs, and
 * the whole show to the energy.
 */
/** Levels per second. */
export declare const LEVEL_FPS = 12;
export interface Levels {
    /** Frames × [bass, mids, highs, energy], each 0..1. */
    data: Float32Array;
}
export declare function analyseLevels(samples: Float32Array, rate: number): Levels;
/** The levels `seconds` in, between frames smoothly: [bass, mids, highs, energy]. */
export declare function levelsAt(l: Levels, seconds: number): [number, number, number, number];
export declare const packLevels: (l: Levels) => string;
export declare function unpackLevels(s: unknown): Levels | null;
