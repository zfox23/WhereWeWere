/**
 * Band Class — the Search Constellation's stars made ready to draw and to
 * point at: where each is, how bright and what colour, and the lines and
 * clouds of their groups. Pure.
 */
import { type Sky, type SkyStars } from '../../core';
import { type CloudShape, type StarField } from './picture';
import { type Box, type Cam, type Span } from './view';
export interface Field {
    stars: SkyStars;
    /** x, y of each. */
    at: Float32Array;
    /** 0..1 */
    bright: Float32Array;
    /** An index in `sky.groups`, or -1. */
    group: Int16Array;
    drawn: StarField;
    clouds: CloudShape[];
    /** How many stars each group has. */
    sizes: number[];
    span: Span;
}
export declare function fieldOf(sky: Sky, stars: SkyStars): Field;
/** The stars of a stretch of time: from one index to before another. */
export declare const within: (f: Field, s: Span) => [number, number];
/** The star nearest to a point in the picture, if it's within `reach` px; a bright one a little sooner. `found`: only those. */
export declare function starUnder(f: Field, cam: Cam, box: Box, px: number, py: number, reach: number, when: Span, found: Float32Array | null): number;
/** The group a point in the picture is in (an index), or -1. */
export declare function groupUnder(sky: Sky, cam: Cam, box: Box, px: number, py: number): number;
/** How each cloud glows: the more of what was looked for in this time is its, the brighter. */
export declare function glowOf(f: Field, when: Span): number[];
/** The stars whose words have all of these in them (each the beginning of a word), or null when nothing's asked. */
export declare function finding(f: Field, ask: string): {
    found: Float32Array<ArrayBuffer>;
    list: number[];
} | null;
/** Which stars get their words beside them: the brightest in the picture, none over another. */
export declare function captions(f: Field, cam: Cam, box: Box, when: Span, found: Float32Array | null, most: number, top?: number, bottom?: number): number[];
/** Stars in each month, for the strip along the bottom: `n` bars over the whole of it. */
export declare function tally(f: Field, bars: number): number[];
/** Where to look to see all of these. */
export declare function around(f: Field, list: readonly number[], box: Box): Cam;
