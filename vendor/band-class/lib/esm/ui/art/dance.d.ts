/**
 * Band Class art — how anything moves to the beat, for everyone and
 * everything that does: people, animals, and what swings or hangs.
 *
 * What's seen on the beat is where a movement arrives, not where it starts.
 * A dancer is on their way down before the beat, lowest and furthest over as
 * it lands, and on the way up after it; a pendulum is at the end of its
 * swing. So: `dip` for up and down, `swing` from side to side, and `nearest`
 * for whose turn it is (it changes half way between beats, while everything's
 * passing through the middle). Never start a move on `Math.floor(t)`: that
 * comes half a move late. Lights are another matter: they flash as the beat
 * sounds, and fade (`Music.pulse`).
 *
 * `t` is beats so far, whole on a beat. To set things apart, offset them by
 * whole beats (`t + k`), or they land off it.
 */
/** 1 on the beat, 0 between: gliding down into it, landing, and easing back up. */
export declare function dip(t: number): number;
/** From 1 on an even beat to -1 on an odd one, like a metronome's arm; `every`: beats from side to side. */
export declare const swing: (t: number, every?: number) => number;
/** A dancer's sway: a swing that settles on each side a little before it goes back. */
export declare function sway(t: number, every?: number): number;
/** The foot (-1 the viewer's left, 1 right) that's come up on the way over to it, to land as the weight does; 0 with both down. */
export declare function stepping(t: number, every?: number): -1 | 0 | 1;
/** The number of the beat this is nearest to. */
export declare const nearest: (t: number) => number;
/** Off the ground and back every other beat, 0..1, landing on it. */
export declare function leap(t: number): number;
/** Faster than this, a dancer sways to every other beat (and still dips on each). */
export declare const BRISK = 140;
export declare const paceOf: (bpm: number | undefined) => 1 | 2;
/** To the nearest of `n` steps from 0 to 1, so a move has a few poses and each is drawn once. */
export declare const steps: (v: number, n?: number) => number;
