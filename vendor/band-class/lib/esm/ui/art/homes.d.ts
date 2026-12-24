/** Band Class art — rooms to stay in: the bedroom studio, the café, the library, the recording studio and the diner. */
import { type Px, type RGB } from '../pixel';
import { type Ctx, type Music } from './stage';
/** The highs as light: small glints at these places, each coming and going in its own time, as bright as the highs are strong. None at all when there are none. */
export declare function glints(p: Px, m: Music, at: readonly (readonly [number, number])[], col?: RGB, k?: number): void;
/** What's in a glass or a cup, `w` wide with its top at (x, y): the bass sets it trembling. */
export declare function drink(p: Px, m: Music, x: number, y: number, w: number, col: RGB): void;
/** A lamp on a long cord, that the bass sets swinging (`lamp` hangs one that keeps still). `sway`: how far, at most; `turn`: beats apart from the next one. */
export declare function pendant(c: Ctx, id: string, x: number, y: number, shade: RGB, o: {
    on: boolean;
    a: number;
    rx: number;
    ry: number;
    sway?: number;
    turn?: number;
}): void;
export declare function bedroom(c: Ctx): void;
export declare function cafe(c: Ctx): void;
export declare function library(c: Ctx): void;
export declare function studio(c: Ctx): void;
export declare function diner(c: Ctx): void;
