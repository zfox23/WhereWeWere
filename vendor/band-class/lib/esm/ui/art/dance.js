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
const { cos, floor, abs, sign, PI } = Math;
/** 1 on the beat, 0 between: gliding down into it, landing, and easing back up. */
export function dip(t) {
    const f = t - floor(t);
    if (f < 0.04)
        return 1;
    if (f < 0.42) {
        const u = (f - 0.04) / 0.38;
        return 1 - u * u * (3 - 2 * u);
    }
    // Down, faster as it goes: that's what makes it land.
    return f < 0.52 ? 0 : ((f - 0.52) / 0.48) ** 1.7;
}
/** From 1 on an even beat to -1 on an odd one, like a metronome's arm; `every`: beats from side to side. */
export const swing = (t, every = 1) => cos((PI * t) / every);
/** A dancer's sway: a swing that settles on each side a little before it goes back. */
export function sway(t, every = 1) {
    const s = swing(t, every);
    return sign(s) * abs(s) ** 0.7;
}
/** The foot (-1 the viewer's left, 1 right) that's come up on the way over to it, to land as the weight does; 0 with both down. */
export function stepping(t, every = 1) {
    const u = t / every;
    const f = u - floor(u);
    return f < 0.4 || f > 0.88 ? 0 : floor(u) & 1 ? 1 : -1;
}
/** The number of the beat this is nearest to. */
export const nearest = (t) => floor(t + 0.5);
/** Off the ground and back every other beat, 0..1, landing on it. */
export function leap(t) {
    const f = t / 2 - floor(t / 2);
    return f < 0.5 ? 0 : 4 * (2 * f - 1) * (2 - 2 * f);
}
/** Faster than this, a dancer sways to every other beat (and still dips on each). */
export const BRISK = 140;
export const paceOf = (bpm) => ((bpm ?? 0) > BRISK ? 2 : 1);
/** To the nearest of `n` steps from 0 to 1, so a move has a few poses and each is drawn once. */
export const steps = (v, n = 4) => Math.round(v * n) / n || 0;
