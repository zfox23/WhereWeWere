/**
 * Band Class — hearing a song's beat from its 30-second preview (pure: no
 * browser APIs, so it runs in a worker and in tests).
 *
 * 1. Onset strength: spectral flux of a log-mel spectrogram (how much louder
 *    each band got since the last frame), which catches strums and hats as
 *    well as kicks.
 * 2. Tempo: the onsets' autocorrelation (strong at the beat period and its
 *    multiples; summed over the first four) times their Fourier tempogram
 *    (strong at the beat frequency and its multiples): only the true tempo is
 *    strong in both, which rules out the 2/3 and 4/3 mistakes either one makes
 *    alone. A lean toward ~120 BPM, falling away past ~185 (which people tap
 *    at half), settles half or double.
 * 3. Beats: dynamic programming (Ellis 2007) for the beat times that land on
 *    the most onsets while keeping close to that tempo, so a band that drifts
 *    is followed. Here low, middle and high frequencies count alike, so a
 *    house track's off-beat hats (many bands) don't outvote its kick (few).
 *    Beats that are regular to within a frame or so are made exactly regular.
 *
 * Tuned on 59 Apple previews of well-known songs and checked on 40 more:
 * 92 of 99 at the published tempo (librosa: 84), 97 at it or half/double;
 * beats land on the kick drum more often than librosa's. How closely it keeps
 * to the tempo (TIGHT) was then chosen on about 400 steady previews from a
 * real library, against a neural beat tracker's beats: 231 right (from 225 at
 * 100), and 28 that slip off the beat part way (from 43), though 35 are on the
 * off-beat throughout (from 25). The other known fault is songs heard at double
 * time (56). Moving the beats to wherever the kick is stronger didn't help.
 */
export interface BeatGrid {
    bpm: number;
    /** Beat times, seconds into the preview. */
    beats: number[];
}
export interface Onsets {
    /** Every band alike (for the tempo: hats help). */
    env: Float64Array;
    /** Low, middle and high regions weighted (for where beats fall: kicks and snares, not off-beat hats). */
    beatEnv: Float64Array;
    /** Frames per second. */
    fps: number;
}
/** Onset strength: mean rise of the log-mel bands, one frame per `hop` samples (frame t is centred on sample t·hop). */
export declare function onsetStrength(samples: Float32Array, sampleRate: number): Onsets;
/** How likely each tempo is from the onsets alone (bpm → score), on a grid of `step` BPM. */
export declare function tempoScores({ env, fps }: Onsets, step?: number): {
    bpm: number;
    score: number;
}[];
/** The likeliest tempo, and how strongly the onsets repeat at it (its score before the lean, 0..1). */
export declare function estimateTempo(onsets: Onsets): {
    bpm: number;
    strength: number;
} | null;
/** Beat frames: the path through the onsets that lands on the most of them at about `period` frames apart. */
export declare function trackBeats(env: Float64Array, period: number, tightness?: number): number[];
/** Beat times without the jitter of whole frames, when they're as good as regular; otherwise as they were. */
export declare function evened(beats: number[]): number[];
/** Tempo and beat times of mono `samples` at `sampleRate` (null: too short, or no steady beat). */
export declare function analyseBeats(samples: Float32Array, sampleRate: number): BeatGrid | null;
/** Where `seconds` into the preview falls in the beat: whole beats since the first, and the fraction through the next. */
export declare function beatPhase(grid: BeatGrid, seconds: number): number;
