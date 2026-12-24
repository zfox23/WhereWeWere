/**
 * Band Class — looking about the Search Constellation: where one's looking
 * and how closely, and what's under a finger. Pure.
 */
/** The point of the sky in the middle of the picture, and how many CSS px a unit of the sky takes up. */
export interface Cam {
    x: number;
    y: number;
    z: number;
}
export interface Box {
    w: number;
    h: number;
}
/** The closest one can look, against the whole sky. */
export declare const CLOSEST = 48;
/** The whole sky, or as much as covers the picture: the top of it at the top. */
export declare function homeCam(box: Box, x?: number): Cam;
/** How far past the sky's ends one can look (in its units): the land goes on that far, too. */
export declare const BEYOND = 90;
/** Not past the ends of the sky, nor under the land; with that out of the way, down to what it hid. */
export declare function held(c: Cam, box: Box): Cam;
export declare const toSky: (c: Cam, box: Box, px: number, py: number) => [number, number];
export declare const toScreen: (c: Cam, box: Box, x: number, y: number) => [number, number];
/** `by` times as close, with what's at (px, py) staying there. */
export declare function zoomed(c: Cam, box: Box, by: number, px: number, py: number): Cam;
/** How far the hill has sunk out of the way, 0 to 1. */
export declare function sunk(c: Cam, box: Box): number;
/** Some of the way from one view to another, `u` 0 to 1: closing in (or drawing back) evenly. */
export declare function between(a: Cam, b: Cam, u: number): Cam;
export declare const DAY = 86400000;
/** The stretch of time whose stars are lit (ms). */
export interface Span {
    from: number;
    to: number;
}
export declare const LEAST_SPAN: number;
/** A stretch that's within `all`, and at least a week. */
export declare function fitSpan(s: Span, all: Span): Span;
/** Moving one end past the other, or too near it, stops short of it. */
export declare function pullSpan(s: Span, end: 'from' | 'to', at: number, all: Span): Span;
