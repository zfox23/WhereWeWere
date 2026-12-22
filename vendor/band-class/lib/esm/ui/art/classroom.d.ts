/**
 * Band Class art — the band room, with everyone in it: chalkboard,
 * instrument lockers, shelves, posters and amps, lit by the hour it really is
 * where the viewer is (touch a window to move it on). The wall fills up with
 * more of the room as it widens; the students stand on the floor in rows,
 * guests at the front.
 *
 * A ceiling band (`top`) sits above the wall, under the page's floating
 * header. Seats come back in canvas coordinates, so the page can put names
 * under them and know what the cursor is over.
 */
import type { Character } from '../../core/state';
import { Px, type RGB } from '../pixel';
import { type FigureLight, type Palette } from './figure';
import { type Music, type Time, type Touchable, type Visit } from './stage';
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
/** The chalkboard's frame, in canvas coordinates (so a page can tell when it's out of view). */
export declare function boardRect(f: ClassFrame): {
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
/** The room's still layers, painted once for a size, an hour, and what's been switched. */
export interface ClassRoom {
    still: Px;
    frame: ClassFrame;
    time: Time;
    lamps: {
        x: number;
        on: boolean;
    }[];
    windows: number[];
    board: {
        x: number;
        w: number;
    };
    /** Things to touch (canvas coordinates). */
    touch: Touchable[];
    live: ((p: Px, m: Music) => void)[];
    figure: FigureLight;
}
export declare function buildClassroom(f: ClassFrame, hour: Time, accents: RGB[], visit?: Visit): ClassRoom;
export interface ClassStudent {
    id: string;
    character: Character;
    palette: Palette;
}
/** A figure's outline, for one that's pointed at (kept with it). */
export declare function outlineOf(p: Px): Px;
/** One frame of the classroom: everyone dances together to `m`, and the board shows `song`. */
export declare function drawClassroom(r: ClassRoom, title: string, song: BoardSong | null, students: ClassStudent[], seats: Seat[], m: Music, hovered?: string | null, 
/** Where the cursor is (canvas px): they glance at it. */
cursor?: {
    x: number;
    y: number;
} | null): Px;
