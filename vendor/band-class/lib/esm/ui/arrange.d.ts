/**
 * Band Class — a room arranged by hand, on its debug page: who's there and
 * where they stand, the objects put in it, and the part of it a wallpaper
 * shows (wallpaper/). All in the room's own px. Kept in this browser, for each
 * room; it's nothing to do with anybody's class.
 */
import { type Pt, type Thing } from './art/stage';
import type { Standing } from './crowd';
import { type Outlook } from './look';
import type { Present } from './shot';
/** What can be put in a room: students' props, and some that are only for this. */
export declare const OBJECTS: readonly {
    id: string;
    label: string;
}[];
export interface PutThing extends Thing {
    key: string;
}
export interface Arrangement {
    things: PutThing[];
    /** Where people have been put, by who they are. Whoever hasn't been stands with the others in the middle. */
    pins: Record<string, Pt>;
    /** Where the room's core is in a wallpaper. */
    frame: Pt;
    /** How many whole days go by in an hour, in a wallpaper and on its page: 0, and it stays the hour it is. */
    cycles: number;
}
/** What a wallpaper shows of a room: at 6 screen px to each of these, all of a 4K screen. */
export declare const WALL_W = 640;
export declare const WALL_H = 360;
/** How far the frame can be moved. */
export declare const FRAME_X: readonly [-40, 200];
export declare const FRAME_Y: readonly [10, 60];
/** Where it starts: the core in the middle, but for rooms with their sights elsewhere. */
export declare const FRAME: Pt;
/** How much of a room a wallpaper shows: of one with something to look up at, all of it. */
export declare function wallOf(kit: string): {
    w: number;
    h: number;
};
/** How far the frame can be moved, in a room. */
export declare function frameRange(kit: string): {
    x: readonly [number, number];
    y: readonly [number, number]; /** What the sliders count from. */
    at: Pt;
};
export declare const plainRoom: (kit: string) => Arrangement;
/** The most cycles an hour (a day in half a minute), and how many there are when they're first switched on (four minutes). */
export declare const MOST_CYCLES = 120;
export declare const USUAL_CYCLES = 15;
/** How much further round the day it is, `seconds` on (0 dawn ... 4 dawn again). */
export declare const cycled: (cycles: number, seconds: number) => number;
/** So many seconds, said shortly. */
export declare const spell: (s: number) => string;
export declare const MOST_THINGS = 40;
/** Arrangements as they were kept, without whatever makes no sense. */
export declare function cleanArranged(v: unknown): Record<string, Arrangement>;
export declare function loadArranged(): Record<string, Arrangement>;
export declare function keepArranged(all: Record<string, Arrangement>): void;
/** One more object, somewhere there isn't one yet. */
export declare function newThing(id: string, kit: string, there: readonly Thing[], middle: number): PutThing;
/** Whether an object hangs on the wall here, from (x, y), rather than standing there. */
export declare const hangs: (id: string, kit: string) => boolean;
export interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
}
/** Where an object is, to take hold of. (The lights go right across: take them down from the list.) */
export declare function boxOf({ id, x, y }: Thing, kit: string): Box | null;
export declare function personBox([x, y]: Pt, kit: string): Box;
export declare const inside: (b: Box | null, x: number, y: number) => boolean;
/** Everyone who's there: those in the middle, and those who've been put somewhere. `star`: who a touch of "the student" is of. */
export declare const presentIn: (here: readonly Standing[], pinned: readonly (readonly [string, Pt])[], star: string | null) => Present[];
/** What a wallpaper shows: `w`×`h` of the room, with nowhere to look but ahead. */
export declare const wallOutlook: (w: number, h: number, [ox, oy]: Pt) => Outlook;
