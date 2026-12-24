/**
 * Band Class art — other worlds, from the ground: a city in the wall of a
 * canyon on Mars, and a forest where everything makes its own light. (Titan is
 * in titan.ts.)
 */
import { type Px, type RGB } from '../pixel';
import { type Tones } from './land';
import { type Ctx } from './stage';
/** Heaps of cloud seen from above, heap in front of heap, bigger as they come. */
export declare function billows(p: Px, c: Ctx, o: {
    y0: number;
    y1: number;
    size: readonly [number, number];
    cols: Tones;
    side: number;
    seed: number;
    top?: (x: number) => number;
    haze: RGB;
    mist: number;
}): void;
export declare function marscity(c: Ctx): void;
export declare function glowjungle(c: Ctx): void;
