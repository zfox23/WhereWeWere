/**
 * Band Class art — Lower Manhattan as it's seen from Downtown Brooklyn, tower
 * by tower, after the user's photographs: each one where it is in them, as
 * wide, as tall and of the same stuff. Also what paints them: walls with
 * windows in them (`City`), and what keeps account of the windows, so that
 * they can be played, and go out as it gets late.
 *
 * Where anything is: a photograph's px (at 2000 across) times 0.24, less 22 going down.
 */
import { type Px, type RGB } from '../pixel';
import { type Tones } from './land';
import type { Ctx, Pt, Time } from './stage';
export declare const STONE: RGB[];
export declare const WHITE: RGB[];
export declare const GREY: RGB[];
export declare const BROWN: RGB[];
export declare const BLACK: RGB[];
export declare const TEAL: RGB[];
export declare const BLUE: RGB[];
export declare const BRICK: RGB[];
export declare const SAND: RGB[];
export declare const YELLOW: RGB[];
export declare const VERDE: RGB[];
/** How a city's lit at an hour. */
export interface Lit {
    amb: RGB;
    haze: RGB;
    /** What glass has to reflect, at its top and at its foot. */
    glass: readonly [RGB, RGB];
    /** ... and glass that faces the sunrise. */
    gold: readonly [RGB, RGB];
    /** How many windows are on, against how many there'd be at night. */
    on: number;
}
export declare const LIT: Record<Time, Lit>;
/** A window that's on: where, what colour, what colour it is when it's off, and a number of its own, 0..1. */
export interface Win {
    x: number;
    y: number;
    w: number;
    h: number;
    col: RGB;
    off: RGB;
    q: number;
    /** Which wall it's in. */
    of: number;
}
export interface Face {
    x0: number;
    x1: number;
    top: number;
    base: number;
    wall: Tones;
    /** How light it is, 0..1. */
    v?: number;
    /** Windows: how far apart, across and down, and how big. */
    px?: number;
    py?: number;
    wx?: number;
    wy?: number;
    /** All of it glass; `gold`: it faces the sunrise. */
    glass?: boolean | 'gold';
    /** How many are on at night; in flats they are here and there, in offices along a floor. */
    lit?: number;
    how?: 'home' | 'office';
    /** How many of them are white rather than warm. */
    cool?: number;
    /** Rows at the top with none (plant, a parapet). */
    cap?: number;
    seed: number;
    /** Its own shape: how far in from either side it is, at each height. */
    inset?: (y: number) => number;
}
/** Glass that the light can move over. */
export interface Sheet {
    x0: number;
    x1: number;
    top: number;
    base: number;
    gold: boolean;
    /** Which wall it is, for telling what's been built in front of it. */
    of: number;
}
/** Buildings on one layer of the background, `far` into the haze. */
export declare class City {
    readonly c: Ctx;
    readonly p: Px;
    readonly far: number;
    /** (Those that nothing stands in front of, once `light` has been.) */
    wins: Win[];
    readonly sheets: Sheet[];
    /** The top of whatever's highest, at each x from `c.L`. */
    readonly tops: Int16Array;
    readonly lit: Lit;
    /** Which wall's at each pixel, and the one that's being built. */
    private readonly own;
    id: number;
    constructor(c: Ctx, p: Px, far: number);
    dyed(cols: Tones, far?: number): RGB[];
    private at;
    /** Nothing's been built in front of that wall, here. */
    seen(of: number, x: number, y: number): boolean;
    put(x: number, y: number, col: RGB): void;
    /** One wall of a building. */
    face(f: Face): this;
    /** Windows go in last: light spills over the edges of whatever's next to them. */
    light(): void;
    /** Floodlight on what's just been built: the last `n` walls of it, between two heights. */
    flood(n: number, y0: number, y1: number, col: RGB, a: number): this;
    /** A roof that comes to a point (or, with `flat`, to a ridge that wide). */
    peak(x0: number, x1: number, top: number, base: number, cols: Tones, flat?: number, v?: number): this;
    /** A mast. */
    mast(x: number, top: number, base: number, col?: Tones, w?: number): this;
    /** A plain box: tanks, plant, whatever's on a roof. */
    box(x: number, y: number, w: number, h: number, cols: Tones, v?: number): this;
}
/** One World Trade Center: from its left to its right, its roof, and the tip of its mast. */
export declare const ONE: {
    x0: number;
    x1: number;
    roof: number;
    tip: number;
    foot: number;
};
/** Lights to keep planes off, on whatever's tall: the red ones, and white lanterns. */
export declare const BEACONS: readonly Pt[];
export declare const LANTERNS: readonly Pt[];
/** The far shore's own land, over the Hudson: ridges of New Jersey, and a few towers of it. */
export declare function jersey(c: Ctx): void;
/** The towers at the back, behind the ones on the river. */
export declare function towers(c: Ctx): City;
/** Those along the river, down to the highway; and that, and what's moored there. */
export declare function waterfront(c: Ctx): City;
/** Light moving over glass: `at` says how far along the sun's got, 0..1; `v` how strong. */
export declare function gleam(p: Px, city: City, sheets: readonly Sheet[], at: number, v: number, col: RGB, from: number, to: number): void;
