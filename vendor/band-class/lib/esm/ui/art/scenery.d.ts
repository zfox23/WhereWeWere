/**
 * Band Class art — pieces rooms are built from: skies by the hour with a sun
 * or moon to touch, clouds, hills, trees, water, windows, lamps and
 * furniture. Each room mixes its own from these.
 */
import { Px, type RGB } from '../pixel';
import { type Arc } from './heavens';
import { type Ctx, type Music, type Pt, type Time } from './stage';
export interface Hour {
    sky: string[];
    /** Colour of clouds, far hills and nearer land at this hour. */
    cloud: string;
    far: string;
    /** What daylight does to plain colours. */
    amb: RGB;
    fig: RGB;
    rim: RGB;
    rimA: number;
    side: -1 | 1;
    sun: RGB;
    /** The sun's overhead: clouds are lit from above. */
    high?: boolean;
}
export declare const HOURS: Record<Time, Hour>;
/** Set the light of an outdoor room for its hour; returns the hour's colours. */
export declare function daylight(c: Ctx, over?: Partial<Hour>): Hour;
/** Light for an indoor room: its own by hour, with `sun` through the windows at (x, y). */
export declare function indoorLight(c: Ctx, amb: Record<Time, RGB>, opts?: {
    fig?: Record<Time, RGB>;
    rim?: Partial<Record<Time, RGB>>;
    side?: -1 | 1;
}): Hour;
export declare const isDark: (t: Time) => t is "dusk" | "night";
/**
 * A sky in x..x+w, y..y+h of the background, with stars, clouds, and a sun or
 * moon (touch it to move the hour on), which `arc` says the way of: across
 * the whole of it, unless told.
 */
export declare function sky(c: Ctx, x: number, y: number, w: number, h: number, o?: {
    sun?: Pt;
    r?: number;
    clouds?: number;
    hour?: Hour;
    stars?: number;
    arc?: Partial<Arc>;
}): void;
export declare function cloud(p: Px, x: number, y: number, s: number, h: Hour, seed: number): void;
/** Rolling land along the background, from `y` (its average top) down to `to`. */
export declare function hills(p: Px, L: number, R: number, y: number, to: number, amp: number, col: RGB, seed: number, side: number, texture?: number): void;
/** A conifer. */
export declare function pine(p: Px, x: number, y: number, h: number, col: RGB, snow?: boolean, lean?: number): void;
/** A round leafy tree. */
export declare function tree(p: Px, x: number, y: number, s: number, col: RGB, trunk?: RGB, seed?: number): void;
/** Water from y0 to y1, still; `ripples` then moves it. */
export declare function water(p: Px, x: number, w: number, y0: number, y1: number, near: RGB, far: RGB): void;
export declare function ripples(p: Px, x: number, w: number, y0: number, y1: number, m: Music, col: RGB, glint?: {
    x: number;
    col: RGB;
    a?: number;
} | null, at?: (x: number, y: number) => boolean): void;
/** Birds: a few gliding across by day. */
export declare function birds(c: Ctx, y: number, n?: number, col?: RGB): void;
/** A hole in the foreground with the outside behind it, framed; blinds or curtains can be drawn by touching them. */
export declare function window_(c: Ctx, x: number, y: number, w: number, h: number, frame: RGB, o?: {
    bars?: [number, number];
    sill?: boolean;
    paintIn?: () => void;
}): void;
/** Curtains either side of a window; touch them to draw or open them. */
export declare function curtains(c: Ctx, id: string, x: number, y: number, w: number, h: number, col: RGB): void;
/** A lamp that can be switched: a floor lamp, a desk lamp, or hanging. */
export declare function lamp(c: Ctx, id: string, x: number, y: number, kind: 'floor' | 'table' | 'hang', shade: RGB, o?: {
    on?: boolean;
    a?: number;
    rx?: number;
    ry?: number;
    near?: boolean;
}): void;
/** A box of shelves filled with books, records and the odd thing. */
export declare function shelves(p: Px, x: number, y: number, w: number, rows: number, rowH: number, wood: RGB, cols: RGB[], seed: number): void;
export declare const BOOKS: RGB[];
/** A chair, side on or facing. */
export declare function table(p: Px, x: number, y: number, w: number, h: number, wood: RGB): void;
/** A cat with its own opinions: naps, keeps time with its tail, jumps when petted. */
export declare function cat(c: Ctx, id: string, x: number, y: number, col: RGB, d?: -1 | 1, layer?: 'live' | 'front'): void;
/** A dog: lies about, sits up and wags for a loud part or a pat. */
export declare function dog(c: Ctx, id: string, x: number, y: number, col: RGB, collar: RGB): void;
/** Someone behind a counter or in a seat: seen from the chest up when `y` is below the ledge. */
export declare function steam(p: Px, x: number, y: number, m: Music, a: number): void;
/** A sleeper's Z, floating up and away. */
export declare function snooze(p: Px, x: number, y: number, clock: number): void;
/** Words big enough to read, in the 3×5 font at `k` times. */
export declare function bigText(p: Px, x: number, y: number, s: string, c: RGB, k: number, a?: number): void;
