/**
 * Band Class — a picture in layers, put together by the browser: each piece
 * of it is a small canvas, blown up and slid along with a transform, which the
 * graphics chip does without painting anything. So looking around is as smooth
 * as the screen, however long what moves in the room takes to paint.
 */
/** A piece of a picture as it comes from the worker (art/stage.ts, `Piece`): its pixels, as a bitmap or as they are; null when there's nothing on it. */
export interface Sheet {
    slot: string;
    z: number;
    /** Its top-left, in the room. */
    x: number;
    y: number;
    /** How much of our looking along it slides. */
    slide: number;
    w: number;
    h: number;
    /** So many of its pixels to one of the picture's (1, if not said). */
    k?: number;
    /** How much its right edge slides, if not the same as its left. */
    to?: number;
    image: ImageBitmap | Uint8ClampedArray<ArrayBuffer> | null;
}
/** A see-through pixel, and what it has to look like over black. */
export declare const PROBE: number[];
/** Whether a see-through bitmap is shown as it should be here: tried, on the very kind of canvas it would be shown on. */
export declare function shownRight(bmp: ImageBitmap | null, doc?: Document): boolean;
/** Let go of a sheet that won't be shown. */
export declare const drop: ({ image }: Sheet) => void;
export interface Camera {
    /** Where the room's core is in the picture, looking straight ahead, and how far along we look (all art px; `pan` needn't be whole). */
    ox: number;
    oy: number;
    pan: number;
    /** How far up we look (art px). */
    lift?: number;
    /** CSS px for each art px. */
    scale: number;
}
/** Which of the layers that can be done without are shown. */
export interface Wanted {
    close: boolean;
    rays: boolean;
    shadows: boolean;
}
/** What a frame is made of: one group, and another fading in over it. */
export interface Showing {
    from: string;
    to: string | null;
    /** How far in `to` is (0..1). */
    k: number;
}
export declare class Stack {
    private readonly host;
    private groups;
    private stills;
    constructor(host: HTMLElement);
    has: (key: string) => boolean;
    private group;
    /** The pieces that stay as they are. */
    still(key: string, sheets: Sheet[]): void;
    /** What moves, as it is now. `slots`: all there are; those without a new sheet stay as they were. */
    live(key: string, sheets: Sheet[], slots: string[], rays?: number, t?: number): void;
    /** The sun's rays, as they are now. */
    rays(key: string, sheets: Sheet[], t?: number): void;
    /** Lay it all out for this moment. */
    show(s: Showing, c: Camera, dpr: number, wanted: Wanted, t?: number): void;
    /** Forget the groups that aren't wanted any more. */
    only(wanted: (key: string) => boolean): void;
    clear(): void;
}
/** The sun's rays at one time of day, on their way from what they were to what they'll be: `u` of the way there. */
export interface Turning {
    was: Sheet[];
    next: Sheet[];
    u: number;
}
/**
 * The same picture as a Stack shows, but on a canvas, to be saved: every
 * layer drawn where it goes, at a whole number of px to each of the art's.
 */
export declare class Flat {
    private readonly doc;
    private groups;
    private stills;
    private rays;
    private spare;
    private blend;
    private readonly look;
    /** `soft`: without the graphics chip, where it can't be relied on. */
    constructor(doc?: Document, soft?: boolean);
    /** Some of an hour's layers, as they come from the worker. `still`: they stay. `slots`: all there are of the others. */
    take(key: string, still: boolean, sheets: Sheet[], slots: string[]): void;
    /** Draw it, all over `g`'s canvas. `rays`: by the time of day, and `glow`: how strongly they show. `later`: others that will be wanted again. */
    draw(g: CanvasRenderingContext2D, s: Showing, c: Camera, rays: ReadonlyMap<string, Turning>, glow: number, later?: Iterable<Turning>): void;
    private group;
    private lay;
    /** Rays, so much of what they were and the rest of what they'll be, mixed before they're laid over anything (see `Shaft`). */
    private shine;
    clear(): void;
}
