/**
 * Band Class — the people in a room: where each stands, and their coming and
 * going. They stand side by side in the middle, stroll along together as one
 * looks about (look.ts), make space for whoever walks in, and close up when
 * somebody leaves. All in art px, along from the usual place.
 */
import { type Outlook } from './look';
export interface Standing {
    id: string;
    along: number;
    back: number;
    walk: -1 | 0 | 1;
    stride: number;
    leaving: boolean;
}
export declare class Crowd {
    private place;
    private people;
    private order;
    private middle;
    /** Put, but not yet anywhere: there wasn't a picture to be in. */
    private unplaced;
    private entering;
    /** How big they are here (`sizeIn`). */
    private size;
    /** Who's in the room, in the order they stand. In another room than last time they're simply there, but for `walksIn`. */
    be(place: string, ids: readonly string[], walksIn?: string | null, size?: number): void;
    /** On by `dt` seconds, looking `pan` px along. `still`: everyone's at once where they're going. */
    step(o: Outlook, pan: number, dt: number, still?: boolean): void;
    get here(): readonly Standing[];
    /** Whether they're in it, or still on their way out. */
    has(id: string): boolean;
    /** Whoever is at (x, y) of the room; of two, the one in front. */
    at(x: number, y: number): Standing | null;
}
