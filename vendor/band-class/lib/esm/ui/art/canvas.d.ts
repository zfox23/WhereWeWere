/**
 * Band Class art — drawing tools for the detailed pixel art: colour ramps
 * with shifted hues, shapes that shade themselves the way a pixel artist
 * would (a dark line, a band of shadow away from the light, a rim of light
 * toward it), ordered dithering, and a light map. Pure (no DOM).
 */
import { Px, type RGB } from '../pixel';
/** Line, shadow, base, light, shine. */
export type Ramp = readonly [RGB, RGB, RGB, RGB, RGB];
/** Five steps of a colour: shadows lean violet, lights lean yellow. */
export declare function ramp(base: RGB | string): Ramp;
/** The same hue as light: bright and saturated (neon, screens, stage lights). */
export declare function vivid(c: RGB, l?: number): RGB;
export type Pt = readonly [number, number];
/** A set of pixels. */
export declare class Shape {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
    readonly bits: Uint8Array;
    constructor(x: number, y: number, w: number, h: number, bits: Uint8Array);
    has(x: number, y: number): boolean;
    static of(x0: number, y0: number, x1: number, y1: number, test: (x: number, y: number) => boolean): Shape;
    and(test: (x: number, y: number) => boolean): Shape;
    or(o: Shape): Shape;
}
/** A polygon (straight sides). */
export declare function poly(pts: readonly Pt[]): Shape;
/** A closed curve through the points (soft shapes: heads, hair, guitar bodies). */
export declare function blob(pts: readonly Pt[], steps?: number): Shape;
export declare const ell: (cx: number, cy: number, rx: number, ry?: number) => Shape;
export declare const box: (x: number, y: number, w: number, h: number) => Shape;
/** A tube along points, with a radius at each (arms, legs, necks). */
export declare function limb(pts: readonly Pt[], radii: readonly number[]): Shape;
export interface Shading {
    /** How wide the shadow is, on the side away from the light. */
    sh?: number;
    /** How wide the light is, on the side toward it (0: none). */
    hi?: number;
    /** A dark line round the edge. */
    line?: boolean;
    /** Which way is away from the light. */
    dx?: number;
    dy?: number;
}
/** Fill a shape in a ramp, shaded by its own edges. */
export declare function paint(p: Px, s: Shape, r: Ramp, { sh, hi, line, dx, dy }?: Shading): void;
/** Fill a shape flat. */
export declare function flat(p: Px, s: Shape, c: RGB, a?: number): void;
/** Small hand-placed pixels: each character is a colour in `key`; '.' and ' ' are clear. */
export declare function dots(p: Px, x: number, y: number, rows: readonly string[], key: Record<string, RGB>, flip?: boolean): void;
/** A curved stroke through three points (or straight between two), kept inside `clip` when given. */
export declare function stroke(p: Px, pts: readonly Pt[], c: RGB, clip?: Shape, a?: number): void;
/**
 * A picture made smaller, `k` of its size, about the point (`ox`, `oy`) it's
 * drawn from, which stays where it is. An edge is kept hard, and a cell takes
 * after whatever stands out in it, so that eyes and lines aren't lost.
 */
export declare function shrunk(src: Px, k: number): Px;
/** The dither threshold at a pixel, 0..1. */
export declare const bayer: (x: number, y: number) => number;
/** A number 0..1 for a whole-numbered place, always the same one. */
export declare function speck(x: number, y: number, seed?: number): number;
/** Smooth noise, 0..1, a bump about every unit. */
export declare function noise(x: number, y: number, seed?: number): number;
/**
 * Smooth noise along a row, for what's drawn live over a wide stretch: worked
 * out every `step` px (as `at` says) and drawn straight between, so keep the
 * bumps a few steps wide. Ask for x going up.
 */
export declare function gently(at: (x: number) => number, step?: number): (x: number) => number;
/**
 * Smooth noise over a wide patch, for fog, mist and light on water drawn live:
 * `at` is worked out on a grid `sx` by `sy` px and filled in evenly between.
 * Gives a row at a time, for y going up: its values from x = `from` to `to`.
 */
export declare function patch(at: (x: number, y: number) => number, from: number, to: number, sx?: number, sy?: number): (y: number) => Float32Array;
/** Noise on noise, finer and fainter each time: rock, cloud, dirt. About 0..1, mostly near a half. */
export declare function rough(x: number, y: number, seed?: number, octaves?: number): number;
/** One of several tones, dark to light: `v` 0..1, dithered from each to the next. */
export declare const tone: (cols: readonly RGB[], v: number, x: number, y: number) => RGB;
/** A vertical run through colours, in bands with dithered edges. */
export declare function ditherSky(p: Px, x: number, y: number, w: number, h: number, stops: readonly RGB[], bands?: number): void;
export interface Light {
    x: number;
    y: number;
    /** Reach, across and down. */
    rx: number;
    ry: number;
    /** Colour (0..255) and how strong (1 = doubles a mid grey's brightness). */
    col: RGB;
    a: number;
}
/** Light a finished picture: everything × (ambient + lights). Coordinates are the canvas's own. */
export declare function relight(p: Px, ambient: RGB, lights: readonly Light[]): void;
/** Add light on top of what's drawn (glows): screen blending, in dithered steps. */
export declare function glow(p: Px, l: Light): void;
export declare function screen(p: Px, x: number, y: number, c: RGB, a: number): void;
/** A beam of light: a dithered polygon, fading along it from `y0` to `y1`. */
export declare function beam(p: Px, pts: readonly Pt[], c: RGB, a: number, fade?: number): void;
/** Light a cut-out figure: ambient, then a coloured rim along the edge facing a light. */
export declare function lightFigure(p: Px, ambient: RGB, rim?: {
    col: RGB;
    a: number;
    side: -1 | 1;
}): void;
