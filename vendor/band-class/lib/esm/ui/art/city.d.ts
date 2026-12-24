/** Band Class art — Times Square, and a castle in its moat; and how cities look at each hour, for those that are elsewhere (places.ts, overlooks.ts, newyork.ts, tokyo.ts). */
import { Px, type RGB } from '../pixel';
import { type Ctx, type Music, type Pt, type Time } from './stage';
import { type CityLook } from './land';
export declare const CITY: Record<Time, CityLook>;
export declare const DECK: Record<Time, readonly [string, string, string]>;
export declare const low: (t: Time) => t is "dawn" | "dusk";
/** What the towers that play are lit in: the student's colours, or an old meter's. */
export declare const showLights: (pal: Ctx['pal']) => [RGB, RGB, RGB][];
/** The pixels of a layer as they are now. */
export declare const painted: (p: Px) => Uint32Array<ArrayBuffer>;
/**
 * What's been painted on the background since it was `was`, upside down in the
 * water below `y0`: like `mirror`, but only that, so a reflection goes by with
 * what it's of and not with what's further away.
 */
export declare function reflect(c: Ctx, was: Uint32Array, o: {
    y0: number;
    y1: number;
    tint: RGB;
    a: number;
    squash: number;
    wob: number;
}): void;
/** How strong one part of the song is; with nothing playing, about as much as a breath of wind. */
export declare const hears: (m: Music, part: 'bass' | 'mids' | 'highs', idle?: number) => number;
/** Cloth on a pole at (x, y), `len` long and `hh` deep. It hangs when `v` is low, and streams out in deep waves when it's strong. */
export declare function cloth(p: Px, m: Music, o: {
    x: number;
    y: number;
    len: number;
    hh: number;
    d?: 1 | -1;
    v: number;
    k?: number; /** How deep its waves are (1: a flag's). */
    wave?: number; /** How much of its depth there is at `u`, for what isn't square. */
    shape?: (u: number) => number;
    col: (u: number, v: number) => RGB;
    light: (c: RGB) => RGB;
}): void;
/** Glass that catches the sun: each of `spots` comes and goes in its own time, more of them and brighter with the highs. */
export declare function glints(p: Px, m: Music, c: Ctx, spots: readonly Pt[], a?: number, col?: RGB): void;
/** Sun (or the lights of the town) broken up on water, from `y0` to `y1`: it glitters with the highs. */
export declare function glitter(p: Px, m: Music, c: Ctx, o: {
    y0: number;
    y1: number;
    x0?: number;
    x1?: number;
    n: number;
    col: RGB;
    seed: number;
    a?: number;
    at?: (x: number, y: number) => boolean;
}): void;
/** A note of music, drifting: `k` picks a crotchet or a pair of quavers. */
export declare function note(p: Px, x: number, y: number, k: number, col: RGB, a: number): void;
/** A billboard that never stops: `k` picks what it's showing. */
export declare function billboard(p: Px, x: number, y: number, w: number, h: number, k: number, m: Parameters<Ctx['live'][number]>[1], cols: RGB[], dim: number): void;
export declare function square(c: Ctx): void;
export declare function castle(c: Ctx): void;
