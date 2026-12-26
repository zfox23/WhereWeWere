/**
 * Band Class — sizing pixel art to fill a box. The art has a core
 * composition (`coreW`×`coreH` art pixels) that must show whole inside a
 * free part of the box; the scale is the largest that fits it there, and the
 * art then grows (more wall, floor, sky...) to cover the whole box at that
 * scale. Each art pixel is a whole number of device pixels where it can be,
 * so the pixels stay crisp.
 */
export interface Free {
    /** The free part of the box, in CSS px from its top-left. */
    x: number;
    y: number;
    w: number;
    h: number;
}
export interface ArtFrame {
    /** Art size in art pixels. */
    w: number;
    h: number;
    /** CSS px per art pixel. */
    scale: number;
    /** Where the core's top-left sits in the art (art px). */
    ox: number;
    oy: number;
}
/**
 * The frame for a `boxW`×`boxH` box. `free` (default: the whole box) is
 * where the core must fit; the core is centred across it, and set a little
 * low in it (`lift` of the spare height above, the rest below).
 */
export declare function fitArt(coreW: number, coreH: number, boxW: number, boxH: number, free?: Free, dpr?: number, lift?: number): ArtFrame;
/**
 * The size of an element's box, kept up to date. Returns a callback ref to
 * put on the element (it may mount after the page first renders).
 */
export declare function useBoxSize(): [(el: HTMLElement | null) => void, {
    w: number;
    h: number;
} | null];
/** How many places to put something that glides, for each pixel of art that's `d` of the screen's own: as many as come out even, and no more than do any good. */
export declare function placesFor(d: number): number;
export declare const devicePixelRatio: () => number;
