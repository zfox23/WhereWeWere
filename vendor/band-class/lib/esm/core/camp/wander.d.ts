/**
 * Band Camp — where everyone is at a moment.
 *
 * Characters nobody is walking wander from spot to spot by themselves. That
 * isn't simulated anywhere: it's worked out from the camp's seed, who's
 * there and the time, so every browser sees the same camp, and so does the
 * server when it wonders who is standing together. Only what people do (a
 * walk, a chat) has to be sent, as a `Steer`.
 */
import { type Point } from './ground';
/** A character at camp, everywhere: whose it is, and which of theirs. */
export declare const charKey: (personId: string, memberId: string) => string;
/** How fast they walk, px a second. */
export declare const SPEED = 38;
/** How long they stay at a spot before most of them move on, and over how long they set off (ms). */
export declare const STAY_MS = 210000;
/** Someone being walked, or held in a chat, instead of wandering. */
export interface Steer {
    /** The way they were sent; one point to stand still at. */
    way: Point[];
    /** When they set off (server clock, ms). */
    at: number;
    /** When they go back to wandering; null while they're still being walked. */
    until: number | null;
}
export interface Where {
    x: number;
    y: number;
    /** Which way they're walking; 0 standing. */
    dir: -1 | 0 | 1;
}
/** Where someone wandering is at time `t` (ms). */
export declare function wanderAt(seed: number, keys: readonly string[], key: string, t: number): Where;
/** Where a character is at time `t`: where they've been sent, or wandering. */
export declare function whereIs(seed: number, keys: readonly string[], key: string, t: number, steer?: Steer | null): Where;
/** Everyone's place at time `t`. */
export declare function everyoneAt(seed: number, keys: readonly string[], t: number, steers?: ReadonlyMap<string, Steer>): Map<string, Where>;
/** Who's standing at each spot (walkers aren't there yet). In a steady order. */
export declare function gatherings(everyone: ReadonlyMap<string, Where>): Map<string, string[]>;
/** Near enough to talk. */
export declare const TALK_REACH = 80;
export declare const canTalk: (a: Where, b: Where) => boolean;
/** Where to stand to talk to someone: beside them, on the side one comes from. */
export declare const besides: (them: Where, from: {
    x: number;
}) => Point;
