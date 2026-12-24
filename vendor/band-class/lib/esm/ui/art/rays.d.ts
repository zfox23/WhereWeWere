/**
 * Band Class art — crepuscular rays: sunlight (or moonlight) seen on the haze
 * between us and things, with the shadows of whatever is in its way.
 *
 * Worked out, not painted. Follow the air from our eye to what's seen at some
 * point of the picture: each bit of it is lit if nothing stands between it and
 * the sun. The sun is endlessly far off, so in the picture the way to it is a
 * straight line to where the sun is; a bit of air `z` away is in the shadow of
 * something `Z` away (z < Z) if that something is at z / Z of the way out from
 * the sun to it. So a ridge the sun has gone behind lets light over its top and
 * through its gaps and none across its face, clouds and trees comb it into
 * shafts, and a shaft goes behind what's nearer than it and stops at what it
 * reaches. How far off things are is what they already say by how fast they
 * slide (`distance`), and by where on the ground they stand.
 *
 * It's soft, so it's worked out on a coarse grid and filled in between; what it
 * stops at is cut to the pixel. Pure (no DOM).
 */
import { Px, type RGB } from '../pixel';
import type { Ground, Now } from './heavens';
/** The grid's step (px). */
export declare const CELL = 6;
/** Something the light has to get past, on the grid. */
export interface Blocker {
    w: number;
    h: number;
    /** How much gets through at each cell, 0 to 255. */
    through: Uint8Array;
    /** Where its core is, in px from its top-left. */
    ox: number;
    oy: number;
    /** How far off it is (what we stand on is 1). */
    z: number;
    /** What's below its last row: more of the same (land), or nothing. */
    under: 0 | 255;
}
/** What gets through `px`: `solid` says how much of a pixel (by its place in the data) is in the way, 0 to 255. */
export declare function blocker(px: {
    w: number;
    h: number;
    ox: number;
    oy: number;
}, z: number, under: 0 | 255, solid: (i: number) => number): Blocker;
/** Something round in the air. */
export interface Flyer {
    x: number;
    y: number;
    r: number;
    /** How fast its layer goes by. */
    rate: number;
}
/** It's in the light's way too. */
export declare function flying({ x, y, r, rate }: Flyer): Blocker;
export interface Air {
    /** The sun, in the picture's core coordinates. */
    sun: {
        x: number;
        y: number;
    };
    /** The part of the picture to work out (core coordinates). */
    x: number;
    y: number;
    w: number;
    h: number;
    /** What's in the way, and how far along each has slid. */
    blockers: readonly {
        b: Blocker;
        slid: number;
    }[];
    /** How far one sees through the haze before most of the light is lost. */
    haze: number;
    /** Stretches of air to add up, each from one distance to another. */
    parts: readonly (readonly [number, number])[];
    /** And one that ends at the ground, wherever that is at a height in the picture. */
    ground?: (y: number) => number;
}
/** How brightly each stretch of air is lit, on the grid, 0 to 1 for all the air there is; and with nothing in the way. */
export interface Lit {
    w: number;
    h: number;
    parts: Float32Array[];
    ground: Float32Array | null;
}
/** Work out where the light gets to. */
export declare function lightAir(o: Air): Lit;
/** The colour of the light just now, and how strongly it shows on the haze. */
export declare function raysOf(n: Now, copper?: boolean, own?: RGB, moonless?: boolean): {
    col: RGB;
    a: number;
};
/**
 * Lay what's lit (`field`, from the grid) on an empty see-through picture whose
 * core is at its `ox`, `oy`; the grid begins at (x, y). `pick`: which field to
 * use for a pixel, by its place in the picture, null for none.
 */
export declare function layRays(p: Px, lit: Lit, x: number, y: number, light: {
    col: RGB;
    a: number;
}, field: Float32Array | null, pick?: (px: number, py: number) => Float32Array | null): void;
/** What's in a room for light to get past, and to land on: worked out once. */
export interface Airspace {
    /** The clouds first; then the background's layers but the sky, furthest first. */
    clouds: Blocker;
    layers: Blocker[];
    /** What stands on the ground, by about how far off it is, nearest first. */
    things: Blocker[];
    /** For each pixel of the foreground: 0, there's none; 1, it's ground; from 2 on, one of `things`. */
    on: Uint8Array;
    ground: (y: number) => number;
    haze: number;
}
interface Place {
    fg: Px;
    ground: Ground | null;
    /** How much of the sky shows through its clouds, 0 to 255, at each pixel (0: no sky there), and where its core is. */
    open: Uint8Array;
    /** Where the sky's own horizon is, for a room whose ground hasn't said. */
    hz: number;
    /** The background's layers without the sky, furthest first. */
    layers: readonly {
        px: Px;
        rate: number;
    }[];
}
/** How far off each pixel of a foreground is (0: there's none): the ground by its row, and what stands on it as far as its foot. `bare`: 1 where it's ground. */
export interface Depths {
    away: Float32Array;
    bare: Uint8Array;
    wall: number;
    ground: (y: number) => number;
}
/** `walls`: indoors, what isn't something standing on the floor is as far as the wall behind it all. */
export declare function depths(fg: Px, ground: Ground | null, horizon: number, walls?: boolean): Depths;
/** Sort out what's where, and how far off. */
export declare function airspace(o: Place): Airspace;
/** A beam in at a window: from (x..x+w, y), its top, down to `foot` (its left and right) at `end`. */
export interface Beam {
    x: number;
    w: number;
    y: number;
    foot: readonly [number, number];
    end: number;
    /** How much of it is gone by its foot. */
    fade: number;
    /** How far in from each side curtains hang (px). */
    drawn?: number;
    /** Where its panes are, across it (from, to), for a window that's painted rather than cut out. */
    panes?: readonly (readonly [number, number])[];
}
/** Which of a beam's light there is to see at each pixel of a box: 0 to 255. */
export interface Fallen {
    x: number;
    y: number;
    w: number;
    h: number;
    a: Uint8Array;
}
/**
 * Where a beam shows in a room. It comes from the far wall to the floor near
 * us, so it goes behind what's nearer to us than it is, in front of what's
 * further, and where it runs into something it ends, lighting it up. The
 * window's bars and curtains leave their shade all down it. `dx`: how far what's
 * being painted has been moved along (`moved`).
 */
export declare function fallen(fg: Px, d: Depths, b: Beam, dx?: number): Fallen;
/** Lay a beam's light down, `a` strong. */
export declare function shineIn(p: Px, f: Fallen, col: RGB, a: number): void;
export {};
