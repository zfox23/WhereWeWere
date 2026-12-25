/**
 * Band Class art — the classroom, as far as a page needs to know it: how big
 * the room is, what's where along its wall, where everybody stands, and the
 * lettering on the board. The room itself is painted in bandroom.ts.
 *
 * A ceiling band (`top`) sits above the wall, under the page's floating
 * header. Seats come back in canvas coordinates, so the page can put names
 * under them and know what the cursor is over.
 */
import type { Character } from '../../core/state';
import { Px, type RGB } from '../pixel';
import { type Palette } from './figure';
import type { Time } from './stage';
/** The canvas: `w`×`h` art px, the room's wall starting `top` px down (a ceiling above it). */
export interface ClassFrame {
    w: number;
    h: number;
    top: number;
}
/** The least room the scene is drawn for. */
export declare const ROOM_W = 290;
export declare const ROOM_H = 290;
export declare const CORE_FRAME: ClassFrame;
export interface Seat {
    id: string;
    /** Centre of the student (canvas px). */
    cx: number;
    cy: number;
    /** Hit box. */
    x: number;
    y: number;
    w: number;
    h: number;
    /** Where their feet are. */
    feet: number;
    /** Top of the label under their feet. */
    labelY: number;
    /** Each of their art pixels is `k`×`k` room pixels. */
    k: number;
    /** A guest performer (at the front). */
    guest?: boolean;
}
/** The hour outside, by the viewer's own clock. */
export declare function hourOf(d: Date): Time;
/** What's where along the wall, by how wide the room is. */
export interface ClassPlan {
    /** Too narrow for windows: the board, and a doorway either side of it. */
    tight: boolean;
    board: {
        x: number;
        w: number;
    };
    /** The way out to Band Camp, and the stairs up to the stars. */
    camp: {
        x: number;
        w: number;
    };
    stars: {
        x: number;
        w: number;
    };
    windows: number[];
    /** On top of the board's frame. */
    clock: number;
    bell: number;
}
export declare const WINDOW_W = 70;
export declare function planOf(W: number): ClassPlan;
/** The chalkboard's frame, in canvas coordinates (so a page can tell when it's out of view). */
export declare function boardRect(f: ClassFrame): {
    x: number;
    y: number;
    w: number;
    h: number;
};
/** The doorways, by the id each is touched by; and as much of them as shows over people's heads. */
export declare const DOORS: {
    readonly camp: 'door-camp';
    readonly stars: 'door-stars';
};
export declare function doorRect(f: ClassFrame, which: keyof typeof DOORS): {
    x: number;
    y: number;
    w: number;
    h: number;
};
/** Where the wall meets the floor (from the top of the wall): higher up in a short room, so there's floor to stand on. */
export declare const wallHeight: (f: ClassFrame) => number;
/**
 * Where everyone stands: guests at the front, then the students in order,
 * in rows on the floor, each whole and as big as lets everyone fit with
 * `label` (art px) of room under them for their name.
 */
export declare function layoutClass(studentIds: string[], guestIds?: string[], f?: ClassFrame, label?: {
    w: number;
    h: number;
}, maxK?: number): Seat[];
/**
 * How to fill a window with the room: whole device pixels per art pixel, as
 * many as leave everyone room to stand; `header` CSS px of it is under the
 * page's header.
 */
export declare function fitClass(boxW: number, boxH: number, header: number, n: number, dpr: number, label: {
    w: number;
    h: number;
}): {
    frame: ClassFrame;
    scale: number;
    label: {
        w: number;
        h: number;
    };
    maxK: number;
};
/** What's on the board under the room's name: the song the class is dancing to. */
export interface BoardSong {
    title: string;
    artist: string;
}
/** `s` in the chalk font's letters, cut to `max` characters. */
export declare function chalkLine(s: string, max: number): string;
/** `s` in the chalk font's letters (upper case, no accents). */
export declare function chalkText(s: string): string;
/**
 * One line of chalk in a `w`-wide slot at (x, y): centred when it fits,
 * otherwise sliding past like a marquee, one pixel per tick, after a rest.
 */
export declare function chalkMarquee(p: Px, x: number, y: number, w: number, s: string, c: RGB, a: number, tick: number, k?: number): void;
/** The slim strip a phone shows under its header once the board has scrolled away. */
export declare const STRIP_H = 9;
export declare function drawSongStrip(song: BoardSong | null, w: number, tick: number): Px;
export interface ClassStudent {
    id: string;
    character: Character;
    palette: Palette;
}
/** A figure's outline, for one that's pointed at (kept with it). */
export declare function outlineOf(p: Px): Px;
