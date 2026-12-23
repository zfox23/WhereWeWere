/** Band Class art — Times Square, and a castle in its moat; and how cities look at each hour, for those that are elsewhere (places.ts, overlooks.ts, newyork.ts, tokyo.ts). */
import { Px, type RGB } from '../pixel';
import { type Ctx, type Time } from './stage';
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
/** A billboard that never stops: `k` picks what it's showing. */
export declare function billboard(p: Px, x: number, y: number, w: number, h: number, k: number, m: Parameters<Ctx['live'][number]>[1], cols: RGB[], dim: number): void;
export declare function square(c: Ctx): void;
export declare function castle(c: Ctx): void;
