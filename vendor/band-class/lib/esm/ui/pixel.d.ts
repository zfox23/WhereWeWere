/**
 * Band Class — a tiny pixel canvas: an RGBA buffer with rectangles, lines,
 * circles and a 3×5 font. Pure (no DOM), so the art can be drawn in Node too
 * (see the preview script in the tests) and blitted with ImageData in the page.
 */
import type { Casting } from './art/heavens';
export type RGB = [number, number, number];
export declare function hex(h: string): RGB;
export declare const toHex: (c: RGB) => string;
export declare const mix: (a: RGB, b: RGB, t: number) => RGB;
/** Lighter (f > 0) or darker (f < 0). */
export declare const shade: (c: RGB, f: number) => RGB;
export declare const luminance: (c: RGB) => number;
/** A deterministic random source (mulberry32). */
export declare function rng(seed: number): () => number;
/**
 * Lay a colour over a pixel of see-through paint (`k`: where its red is), so
 * that the two look right over whatever's put behind them later.
 */
export declare function lay(d: Uint8ClampedArray, k: number, r: number, g: number, b: number, a: number): void;
/** Shine a light on it: `r`, `g`, `b` is how much of each is added (0..255). It shows on whatever's behind, too. */
export declare function shine(d: Uint8ClampedArray, k: number, r: number, g: number, b: number): void;
/** A colour as a picture keeps it, whole: for laying down a pixel at once. `a`: 0..255. */
export declare function ink(r: number, g: number, b: number, a?: number): number;
export declare const textWidth: (s: string) => number;
export declare class Px {
    #private;
    readonly w: number;
    readonly h: number;
    data: Uint8ClampedArray<ArrayBuffer>;
    /** Shift applied to every draw (for sprites drawn into a scene). */
    ox: number;
    oy: number;
    /** The light things drawn on this throw shadows in, if any. */
    casting?: Casting;
    /** See-through: what's drawn on it will be put over something else (see `lay`). */
    glass: boolean;
    /** What it will be put over, for the few things that look at what's behind them. */
    behind?: Px;
    /** For what glides: the same picture, finer (see `Crisp`). Made when it's first drawn on; without it, `sprite` goes by whole pixels. */
    crisp?: () => Crisp;
    /**
     * For what's between two layers, and goes by at a speed of its own: `px` with
     * its (0, 0) at (x, y) of the room, at `rate`; if there's a `to`, its right
     * edge at that. The page moves it itself, so it keeps up however late it's
     * painted. (Not there when it's all one picture: draw it where it is just now.)
     */
    apart?: (o: {
        id: string;
        px: Px;
        x: number;
        y: number;
        rate: number;
        to?: number;
    }) => void;
    /** Of a finished layer: which rows have nothing on them (0), and which are solid all along (2). */
    rows?: Uint8Array;
    /** How many places to each pixel there are to draw at, each way (see `Fine`). */
    readonly fine: number;
    constructor(w: number, h: number);
    /** Its pixels, whole (see `ink`). */
    get words(): Uint32Array;
    /** One made of pixels there already. */
    static of(w: number, h: number, data: Uint8ClampedArray<ArrayBuffer>): Px;
    set(x: number, y: number, c: RGB, a?: number): void;
    get(x: number, y: number): RGB | null;
    rect(x: number, y: number, w: number, h: number, c: RGB, a?: number): void;
    /** A vertical gradient from `top` to `bottom`. */
    vgrad(x: number, y: number, w: number, h: number, top: RGB, bottom: RGB, steps?: number): void;
    line(x0: number, y0: number, x1: number, y1: number, c: RGB, a?: number): void;
    /** A filled ellipse (rx = ry for a circle). */
    ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, a?: number): void;
    circle(cx: number, cy: number, r: number, c: RGB, a?: number): void;
    /** Text in the 3×5 font (upper-cased; unknown characters are blank). */
    text(x: number, y: number, s: string, c: RGB, a?: number): void;
    /** Draw another buffer onto this one (transparent pixels skipped). */
    blit(src: Px, x: number, y: number, flip?: boolean): void;
    /** The same pixels, each `k`×`k` (chunkier, never blurred). */
    scaled(k: number): Px;
    /** A 1-px outline around everything drawn (for hover highlights). */
    outline(c: RGB): Px;
}
/**
 * Draw something at (x, y) that reaches no further than `r` from there, finely
 * (see `Fine`). `shows`: only on pixels it says (for what's behind something).
 */
export declare function smoothly(p: Px, x: number, y: number, r: number, draw: (q: Px) => void, shows?: (x: number, y: number) => boolean): void;
/**
 * A picture of the same place as another, with `k`×`k` places for each of its
 * pixels, for small things that move. They're drawn in whole pixels, as sharp as
 * all the rest, and put down between them: as finely as the screen can show. (A
 * blurred edge would be as smooth, but on somebody four pixels tall there's
 * nothing but edges.)
 */
export declare class Crisp {
    readonly k: number;
    readonly px: Px;
    /** How far there's anything on it (left, top, right, bottom). */
    readonly used: number[];
    private words;
    constructor(w: number, h: number, k: number);
    clear(): void;
    /** Put `q` down with its own (0, 0) at (x, y), counted from this picture's corner in the other's pixels. `shows`: by those pixels, too. `of`: how many of `q`'s there are to one of them. */
    put(q: Px, x: number, y: number, shows?: (x: number, y: number) => boolean, of?: number): void;
    /** As `put`, where each of its places is one px of what's put there: only those px there's anything on (`at`, counted along rows `wide` long), as the picture keeps their colours. (x, y): where the first of them is. */
    stamp(at: Int32Array, col: Uint8Array, cols: readonly number[], wide: number, high: number, x: number, y: number): void;
    /** What's on it, on `to` (a picture just big enough; made if there's none that is), and where that is on it. */
    cut(to: (w: number, h: number) => Px): {
        px: Px;
        x: number;
        y: number;
    } | null;
}
/**
 * Draw somebody or something small that glides, standing (or hanging) at
 * (x, y) wherever between pixels that is. `draw` is given somewhere of its own to
 * do it, and where on it: whole numbers, so that it always comes out the same,
 * and no part of it moves without the rest. `reach`: how far it goes to either
 * side, up, and down. `shows`: only on pixels it says (for what's behind something).
 */
export declare function sprite(p: Px, x: number, y: number, reach: readonly [side: number, up: number, down: number], draw: (q: Px, x: number, y: number) => void, shows?: (x: number, y: number) => boolean): void;
/** How much finer than the rest of a room its sharp layer is, and what's drawn with `sharply`. */
export declare const SHARP = 2;
/**
 * As `sprite`, for what's drawn SHARP times as finely as the room: (x, y) and
 * `reach` are in the room's px, but on what `draw` is given they're its own, SHARP to each.
 */
export declare function sharply(p: Px, x: number, y: number, reach: readonly [side: number, up: number, down: number], draw: (q: Px) => void, shows?: (x: number, y: number) => boolean): void;
/** As `sharply`, for something that's always the same and drawn already: `q`, with its own (0, 0) at (x, y). */
export declare function sharplyKept(p: Px, x: number, y: number, q: Px): void;
/** A sharp picture as the room's own px show it. (x, y): where its (0, 0) is, in its own px. */
export declare function blunted(q: Px, x?: number, y?: number): Px;
/**
 * As `sprite`, for something between two layers, that goes by at a `rate` of its
 * own: it has a picture to itself, which the page moves. (x, y): where it is
 * looking straight ahead; `now`: how much further along the layer being painted
 * it is just now, for `shows`, and for a picture that's all one. `light`: what
 * shines round it, under it.
 */
export declare function spriteApart(p: Px, id: string, x: number, y: number, { rate, now }: {
    rate: number;
    now: number;
}, reach: readonly [side: number, up: number, down: number], draw: (q: Px, x: number, y: number) => void, shows?: (x: number, y: number) => boolean, light?: (q: Px, x: number, y: number) => void): void;
/** A speck of something, `w`×`h`, wherever it is: shared by the pixels it's over. */
export declare function drift(p: Px, x: number, y: number, c: RGB, a?: number, w?: number, h?: number): void;
