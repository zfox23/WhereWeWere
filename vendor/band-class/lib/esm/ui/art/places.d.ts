/**
 * Band Class art — cities by name, each from where its photograph was taken:
 * Cape Town from Signal Hill, Taipei from Elephant Mountain.
 */
import { type RGB } from '../pixel';
import type { Px } from '../pixel';
import { type CityLook, type Tones } from './land';
import { type Ctx, type Music, type Pt } from './stage';
export interface Sprawl {
    /** From how far down the picture it starts, to where it stops; and from side to side. */
    y0: number;
    y1: number;
    x0: number;
    x1: number;
    walls: readonly Tones[];
    roofs: readonly RGB[];
    trees: Tones;
    /** How much of it is trees, 0..1. */
    green: (x: number, y: number) => number;
    /** How tall it stands there: 1 is houses. */
    high: (x: number, y: number) => number;
    look: CityLook;
    side: number;
    seed: number;
    /** Not here. */
    not?: (x: number, y: number) => boolean;
}
/** Streets and streets of it, row in front of row, bigger as they come. Returns where windows are lit. */
export declare function sprawl(p: Px, o: Sprawl): Pt[];
/** The city's lights answer the beat: a ring of them brightening, out from (x, y). */
export declare function rippleOut(p: Px, m: Music, lit: readonly Pt[], x: number, y: number, cols: readonly RGB[]): void;
export declare function capetown(c: Ctx): void;
export declare function taipei(c: Ctx): void;
