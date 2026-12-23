/**
 * Band Class — where everyone is. A student has a room of their own (home) and
 * a few others they go to, each at its usual hours; those tied to each other in
 * their stories look each other up. Nothing is simulated or stored: a day's
 * comings and goings are worked out from who's in the class and the date, so
 * every browser sees the same, by the clock on its own wall.
 *
 * A day runs from five in the morning to the next. Nobody is out over that, so
 * each day can be worked out by itself.
 */
import type { Rounds } from './state';
/** Somebody who goes about. In class order: where two have the same room at home, visitors find the first. */
export interface Mover {
    id: string;
    /** The kit of their own room. */
    home: string;
    rounds: Rounds;
}
/** How many a room holds. */
export declare const ROOMFUL = 4;
/** Where somebody is, and since and until when (wall minutes). */
export interface Whereabouts {
    kit: string;
    /** Which room it is: two students can have the same kind of room, each their own. Same place, same room. */
    place: string;
    from: number;
    to: number;
    /** home; one of their usual rooms; to see somebody; sent there for now; kept there. */
    how: 'home' | 'haunt' | 'visit' | 'sent' | 'locked';
    /** Whom they came to see. */
    host?: string;
    /** What brings them here, for one of their usual rooms. */
    why: string;
}
/** Minutes on the clock on the wall, counted from long ago: 11 pm is 11 pm, wherever one is. */
export declare const wallMinutes: (d: Date) => number;
/** Whose home a place is, if anyone's. */
export declare const residentOf: (place: string) => string | null;
/** Where everyone is. */
export declare function whereEveryoneIs(movers: readonly Mover[], now: Date): Map<string, Whereabouts>;
/** Who's in a room: whoever lives there first, then as they came. Never more than it holds, and `sure` before anyone. */
export declare function whoIsIn(where: ReadonlyMap<string, Whereabouts>, place: string, sure?: string): string[];
/** Who's in the room somebody is in, them included. */
export declare const togetherWith: (where: ReadonlyMap<string, Whereabouts>, id: string) => string[];
/** Whether there's no more space in a room, for somebody who isn't in it. Whoever lives there can always come home. */
export declare function isFull(movers: readonly Mover[], id: string, kit: string, now: Date): boolean;
/** When somebody sent off now goes back to their own ways: the next time they'd have moved anyway (ms). */
export declare function sentUntil(movers: readonly Mover[], id: string, now: Date): number;
