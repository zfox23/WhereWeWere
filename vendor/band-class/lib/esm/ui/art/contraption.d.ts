/**
 * Band Class art — the ball machine as it's seen: after George Rhoads's in
 * Boston, and the wooden ones people build at home. It's painted twice as finely
 * as the hall it stands in, in half px (`sharpen` in stage.ts, `sharply` in
 * pixel.ts); where its balls are is worked out in `rolling.ts`.
 */
import { type RGB } from '../pixel';
import { type Ctx, type Music } from './stage';
/** Its front corners, at its foot and at its top (half px). */
export declare const FRAME: {
    foot: number;
    top: number;
    l0: number;
    l1: number;
    r0: number;
    r1: number;
};
export interface Look {
    /** What the light in the hall does to a colour. */
    light: RGB;
    haze: RGB;
    /** Its own lights are on; it's dark enough for them to matter. */
    on: boolean;
    late: boolean;
    /** How far the walls are open, 0 to 1: everything's blue then. */
    open: (m: Music) => number;
}
export declare function contraption(c: Ctx, o: Look): void;
