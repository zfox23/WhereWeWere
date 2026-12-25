/**
 * Band Class art — light that plays the music: bars that rise with the bass,
 * middle and highs, buildings that are one great equalizer, auroras that are
 * another, lasers and beams.
 *
 * Nothing here flashes: levels come smoothed (levels.ts), and what answers a
 * beat fades. Anything big and bright (a bank of lamps on the crowd) comes no
 * more than every other beat.
 */
import type { Px } from '../pixel';
import { type RGB } from '../pixel';
import { type Music } from './stage';
/** How strong the music is at `u`, from its lowest (0) to its highest (1). */
export declare const heard: (m: Music, u: number) => number;
/** How high bar `k` of `n` stands, 0..1: its part of the music, each with a life of its own, the low ones kicking. Barely stirring when nothing plays. */
export declare function bar(m: Music, k: number, n: number): number;
export interface Facade {
    x: number;
    w: number;
    /** Its foot and its roof. */
    base: number;
    top: number;
    /** From the bottom of a bar to its tip. */
    cols: readonly [RGB, RGB, RGB];
    /** Its bars are apart from the next building's. */
    seed?: number;
}
/** A building with lights all over its face, playing as an equalizer: one bar for each column of them, or one for all of a narrow one. */
export declare function facade(p: Px, m: Music, f: Facade): void;
/** A laser: a thin line from (x, y), `a` round from straight up (clockwise), thinning out over `len`. Not past `till` down. */
export declare function laser(p: Px, x: number, y: number, a: number, len: number, col: RGB, k: number, till?: number): void;
/** Which way one of them points now: another way every eight beats, going over to it in one. */
export declare function way(m: Music, u: number, from?: number): number;
/** Bright on every other beat, and gone well before the next: for whatever's too big to go on each. */
export declare const flare: (t: number) => number;
export interface Curtain {
    /** Where its foot hangs. */
    foot: (x: number) => number;
    /** How tall it is when the music's loud. */
    tall: number;
    /** How bright, 0..1. */
    a: number;
    /** Px for each bar. */
    wide: number;
    /** Its pleats are apart from another's. */
    seed: number;
}
/** A curtain of northern lights from `x0` to `x1`, that's an equalizer too: it stands taller and burns brighter where the music is strong, lows to the left and highs to the right. */
export declare function curtain(p: Px, m: Music, x0: number, x1: number, c: Curtain): void;
/**
 * Several curtains, one behind another, that are soft at the foot: a whole
 * sky of them. Their light's added up first and laid down once, which costs a
 * good deal less than each by itself, and looks the same however the page
 * puts the picture together. They hang from `x0` to `x1` wherever we look, and
 * only what's between `from` and `to` is drawn. `below(x)`: where the land hides them.
 */
export declare function curtains(p: Px, m: Music, { x0, x1, from, to }: {
    x0: number;
    x1: number;
    from: number;
    to: number;
}, all: readonly (Curtain & {
    soft: number;
})[], top: number, below: (x: number) => number): void;
/** Fireflies from `x0` to `x1`, wandering between `y0` and `y1`: with a song on, half of them light on one beat and half on the next. */
export declare function fireflies(p: Px, m: Music, o: {
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    n: number;
    seed: number;
    from: number;
    to: number;
}): void;
/** Stars that keep time: a fifth of them to a beat, and a glint of the rest with the highs. `below(x)`: where the land starts. */
export declare function starlight(p: Px, m: Music, o: {
    x0: number;
    x1: number;
    top: number;
    below: (x: number) => number;
    n: number;
    seed: number;
    from: number;
    to: number;
}): void;
