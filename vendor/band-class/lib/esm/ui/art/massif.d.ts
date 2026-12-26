/**
 * Band Class art — mountains with a shape. A height for every place on them,
 * seen from in front and a little above: spurs that fan out from the tops and
 * branch on their way down, gullies between, each side of each lit by which way
 * it faces. Snow lies where it can, in the gullies and on whatever isn't steep;
 * rock shows where it can't, and where the wind has the crests bare.
 *
 * Working out the shape takes a while and is the same at every hour, so it's
 * kept: `massif` gives what's seen at each pixel, and `paintMassif` colours it.
 */
import type { Px, RGB } from '../pixel';
import type { Tones } from './land';
export interface Shape {
    /** Its skyline: what's asked for; it's kept to but for a pixel or two of crags. */
    top: (x: number) => number;
    /** Where its foot is seen, and how much of the picture its face takes up, for being looked down on. */
    foot: number;
    from: number;
    to: number;
    /** Where the spurs fan out from, and how wide they are at the crest (px). */
    peaks: readonly {
        x: number;
        reach: number;
    }[];
    spur: number;
    /** How far they stand out (px), and how rough it all is. */
    relief: number;
    craggy: number;
    /** How deep it is, front to back (px): the deeper, the gentler it looks. */
    deep: number;
    seed: number;
}
/** What's seen at each pixel, row by row, from (`x0`, `y0`): 0 where there's none of it. */
export interface Massif {
    x0: number;
    y0: number;
    w: number;
    h: number;
    /** 1 where it's there. */
    is: Uint8Array;
    /** Which way it faces: to the right (above 0) or left, and up. */
    aside: Float32Array;
    up: Float32Array;
    /** How far it stands out from what's round it: a crest (above 0) or a gully. */
    crest: Float32Array;
    /** How far up it is, from its foot to the top there (0..1). */
    high: Float32Array;
    /** Its skyline as it came out, for each x from `x0`. */
    sky: Int16Array;
}
/** (`name`: what it's kept by, with how far it's drawn.) */
export declare function massif(name: string, o: Shape): Massif;
export interface Look {
    snow: Tones;
    rock: Tones;
    /** Which side the light's on (1: the right), and how low it is (0 overhead, 1 level): the lower, the more every fold shows. */
    side: number;
    low: number;
    /** How much rock there is, 0..1; and how much of the top's under fresh snow. */
    bare: number;
    fresh: number;
    /** A low sun's colour, on whatever faces it. */
    sun?: RGB;
    seed: number;
}
/** One of these, or between two of them; a little dithered, so that they don't band. */
export declare function shadeOf(cols: Tones, v: number, x: number, y: number): RGB;
export declare function paintMassif(p: Px, m: Massif, o: Look, tint?: (col: RGB, x: number, y: number, high: number) => RGB): void;
