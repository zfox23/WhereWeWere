/**
 * Band Class art — a ski resort high over Lake Tahoe. It isn't any one of the
 * real ones: it's put together from the user's photographs of several.
 *
 * It's about the far peak, on the right, where the gondola comes in from the
 * near one and skiers with lamps wind down at night under the northern
 * lights. The run and its chairlift come down toward us on the left
 * (riders.ts has who's on it); the lodge, and the party on its deck, are at
 * our side on the right. People are half as big here as in other rooms.
 */
import { type Ctx } from './stage';
/** The cable that goes up, with people on it (-1: the left one); the other comes back down empty. */
export declare const GOES_UP = -1;
/** How far down the slope chair `k` of a cable is. */
export declare const chairAt: (cable: number, k: number, clock: number) => number;
export declare function tahoe(c: Ctx): void;
