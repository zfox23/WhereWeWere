/**
 * Band Class art — people on skis and snowboards, coming down a run toward us.
 *
 * Nobody ever runs into anybody, because nobody decides anything: each way
 * down is worked out beforehand (where they are and how they lean, every tenth
 * of a second), and given a time to set off when it keeps clear of all the
 * others the whole way. Then it all repeats. `tests/riders.test.ts` checks it.
 * They go by the clock, never the music.
 *
 * Out on the slope a metre is a metre: `u` is across it (-1 to 1, edge to
 * edge), `d` down it, both in halves of its width (HALF metres).
 */
import { Px, type RGB } from '../pixel';
export declare const FAR: number;
/** How far down it goes: on past where our own bit of snow hides it. */
export declare const LONG: number;
/** Px to the unit, `d` down. */
export declare const unit: (d: number) => number;
/** Where (u, d) is in the picture; `up`: that many units over the snow. */
export declare function onSlope(u: number, d: number, up?: number): readonly [number, number];
/** What's at (x, y) of the picture: across, and down. */
export declare function slopeAt(x: number, y: number): readonly [number, number];
/** How tall somebody is, `d` down (px). */
export declare const tallAt: (d: number) => number;
export type Style = 'plough' | 'school' | 'parallel' | 'short' | 'carve' | 'leaf' | 'tuck';
export declare const onBoard: (s: Style) => s is "carve" | "leaf";
export interface At {
    u: number;
    d: number;
    /** Into the turn, -1 (the viewer's left) to 1. */
    lean: number;
    /** Which way they're pointed: across for each unit down. */
    way: number;
    /** Sitting in the snow, 0..1. */
    sat: number;
}
export interface Rider {
    style: Style;
    /** When they set off, in seconds of the round. */
    from: number;
    path: At[];
    k: number;
}
/** After this long everybody comes down again, the same way (seconds). */
export declare const ROUND = 96;
/** Where one is at `t` seconds, or null when they're not on it. */
export declare function riding(r: Rider, t: number): At | null;
/**
 * How clear two are of each other: under 1, they're too close. On the snow
 * they need a few metres; and close enough to be seen well, they mustn't look
 * as if they touched either.
 */
export declare function clearance(a: At, b: At): number;
/** Everybody who comes down in a round, each with a time to set off when their way's clear. */
export declare function riders(): Rider[];
/** What somebody has on. */
export declare const coloursOf: ({ k, style }: Pick<Rider, 'style' | 'k'>) => {
    jacket: RGB;
    legs: RGB;
    hat: RGB;
    plank: RGB;
};
/**
 * Somebody `h` tall, gliding by at (x, y): in one of a few poses, and a whole
 * number of pixels high, so that they change all at once and seldom. Which pose
 * goes by how far they are into their turn: straight on, half way, or right over.
 */
export declare function glideBy(p: Px, x: number, y: number, h: number, r: Pick<Rider, 'style' | 'k'>, a: At, lit: (c: RGB) => RGB, clock: number, spray: number, shows?: (x: number, y: number) => boolean): void;
/** Somebody coming down, `h` px tall, their feet at (x, y). `lit`: what the light makes of a colour. */
export declare function drawRider(p: Px, x: number, y: number, h: number, r: Pick<Rider, 'style' | 'k'>, a: At, lit: (c: RGB) => RGB): void;
