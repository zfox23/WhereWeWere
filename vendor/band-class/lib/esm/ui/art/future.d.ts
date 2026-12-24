/**
 * Band Class art — what the science fiction rooms are made of: deep space,
 * worlds seen from outside, decks hung over nothing, towers without end,
 * traffic in the air, and holograms.
 *
 * A deck needn't be big (four can stand on one), but whoever comes to visit
 * walks in from the edge of the picture, so it has a gangway to either side.
 */
import { type Px, type RGB } from '../pixel';
import { type Shape } from './canvas';
import type { Tones } from './land';
import { type Ctx, type Music, type Pt } from './stage';
export interface Deep {
    base: RGB;
    /** Gas, thin and thick. */
    gas: readonly [RGB, RGB];
    /** How much of it, 0..1. */
    a: number;
    /** Stars for each 1000 px. */
    stars: number;
    seed: number;
    /** A river of stars from one side to the other: its height at x, and how wide. */
    band?: {
        y: (x: number) => number;
        wide: number;
    };
    to?: number;
}
/** Black with gas drifting in it, and stars of every size. In a room with no sky, end its layer with `distance(c, 0.02)`. */
export declare function deep(c: Ctx, o: Deep): void;
/** Stars that answer the highs, here and there, over what's painted. */
export declare function twinkle(p: Px, m: Music, o: {
    from: number;
    to: number;
    y0: number;
    y1: number;
    n: number;
    seed: number;
    span: readonly [number, number];
    at?: (x: number, y: number) => boolean;
}): void;
export interface Globe {
    x: number;
    y: number;
    r: number;
    /** Which way the light comes from: right, down, toward us. */
    sun: readonly [number, number, number];
    /** Its face at (u, v): along and down it, -1..1 where it's flat to us. */
    face: (u: number, v: number, x: number, y: number) => RGB;
    /** On its dark side (lights, mostly). */
    after?: (u: number, v: number, x: number, y: number) => RGB | null;
    /** What it fades to in the dark. */
    dark: RGB;
    /** Air, that glows round the edge where the sun's on it. */
    air?: RGB;
    /** How far out the air glows (px). */
    halo?: number;
    /** Only here. */
    at?: (x: number, y: number) => boolean;
}
/** A world from outside, or as much of it as is in the picture. */
export declare function globe(p: Px, c: Ctx, o: Globe): void;
export interface Deck {
    /** Its back edge, and its front one. */
    y0: number;
    y1: number;
    /** Half its width, at the front. */
    half: number;
    /** Where its lines meet. */
    hz: number;
    cols: Tones;
    /** Its edges. */
    trim: RGB;
    /** Colour at a point on it, in place of plating (null: plating). */
    plate?: (u: number, v: number, x: number, y: number) => RGB | null;
    /** See-through where there's no beam under it: how solid the glass is. */
    glass?: number;
    /** The gangways, from the back to the front. */
    way?: readonly [number, number];
    /** How thick it is at the front. */
    thick?: number;
    middle?: number;
    seed: number;
}
/** Whether (x, y) is on a deck. */
export declare const onDeck: (o: Deck) => (x: number, y: number) => boolean;
/** A deck hung in the air, with a gangway off to either side: plating, beams under the glass, a lit edge, and what holds it up. */
export declare function deck(c: Ctx, o: Deck): (x: number, y: number) => boolean;
/** The light along a deck's front edge: it runs out from the middle with the beat. */
export declare function edgeLight(c: Ctx, o: Deck, col: RGB, k?: number): (p: Px, m: Music) => void;
/** A railing along the back of a deck, from `x0` to `x1`, its foot at `y`: posts, a bar, and glass between them. */
export declare function railing(p: Px, x0: number, x1: number, y: number, h: number, metal: RGB, glass: RGB, every?: number): void;
/** A lamp on a deck: a slim post with a bar of light up it. Returns where its light is. */
export declare function mast(c: Ctx, x: number, y: number, h: number, metal: RGB, col: RGB, on: boolean): Pt;
/** A flying car, side on: `s` is half its length, `d` which way it's going. Far off, only its lights. */
export declare function flyer(p: Px, x: number, y: number, s: number, d: number, col: RGB, light: (v: RGB) => RGB, dark: boolean): void;
export interface Lane {
    /** Where it goes: from, by way of, to. */
    way: readonly [Pt, Pt, Pt];
    n: number;
    /** Of the whole way, each second. */
    speed: number;
    /** How big they are at either end. */
    size: readonly [number, number];
    seed: number;
    /** Closer together at the far end (1: evenly). */
    bunch?: number;
}
/** Traffic along a lane in the sky. It goes by the clock, never the music. */
export declare function traffic(p: Px, c: Ctx, m: Music, lanes: readonly Lane[], light: (v: RGB) => RGB, dark: boolean): void;
/** A shape as a hologram: lines of light, brighter at its edge, with a band that climbs it. */
export declare function hologram(p: Px, s: Shape, col: RGB, a: number, clock: number): void;
export interface Spire {
    x: number;
    /** Half its width at its foot, and at its top. */
    w: number;
    w1?: number;
    top: number;
    base: number;
    walls: Tones;
    on: RGB;
    lit: number;
    /** What it stands in, thicker toward its foot, and how much. */
    haze: RGB;
    mist: number;
    side: number;
    seed: number;
    /** How its top ends. */
    crown?: 'flat' | 'needle' | 'dome' | 'slant' | 'fork' | 'ring';
    /** Light down its edges. */
    trim?: RGB;
    /** Gardens on its ledges. */
    green?: Tones;
}
/** A tower that goes on up, and down into the haze: floors of windows, bands, ledges, buttresses. */
export declare function spire(p: Px, o: Spire): void;
