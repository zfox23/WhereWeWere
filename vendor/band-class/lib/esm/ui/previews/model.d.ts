/**
 * Band Class — previews: pictures and videos of a room to show people, on
 * social media, a store's page, a link. There's one list of them, for every
 * room: what size each is, what's in it, how long it lasts. Where each is
 * framed is kept for each room by itself. All of it in this browser. Pure, but for that.
 */
import { type Frame } from '../art/stage';
export type Pan = 'none' | 'right' | 'left' | 'up' | 'down';
export interface Film {
    /** How long it is (s). */
    seconds: number;
    fps: number;
    /** The hour it starts at (0 dawn, 1 day, 2 dusk, 3 night), and how many days go by. */
    from: number;
    days: number;
    quality: 'good' | 'high' | 'best';
    /** It's to be no larger than this (MB); 0: as large as it comes. */
    most: number;
    /** Which way the camera slowly looks, and how far, in hundredths of what's in the picture. */
    pan: Pan;
    far: number;
    /** It goes round without a seam: see `timingOf`. */
    loop: boolean;
}
export interface Preview {
    id: string;
    name: string;
    /** Its size (px). */
    w: number;
    h: number;
    /** It's among those that are exported. */
    on: boolean;
    photos: boolean;
    /** The hours to take one at. */
    hours: number[];
    format: 'png' | 'jpeg';
    video: boolean;
    film: Film;
}
/** Where one's framed in a room: its middle, in the room's px, and how many of its own px there are to each of those. */
export interface Crop {
    x: number;
    y: number;
    px: number;
}
export interface Previews {
    list: Preview[];
    /** The song they dance to in all the videos: its tempo, and how lively it is (0..1). It isn't heard. */
    bpm: number;
    lively: number;
    /** By room, then by preview. */
    crops: Record<string, Record<string, Crop>>;
}
export declare const FPS: readonly [24, 30, 60];
export declare const SIZES: {
    readonly least: 64;
    readonly most: 3840;
};
export declare const SECONDS: {
    readonly least: 1;
    readonly most: 120;
};
export declare const BPM: {
    readonly least: 40;
    readonly most: 240;
};
export declare const DAYS: {
    readonly most: 3;
    readonly step: 0.25;
};
export declare const FAR: {
    readonly least: 5;
    readonly most: 60;
};
export declare const MOST_PREVIEWS = 24;
/** What there is to start from. (Sizes as of December 2026.) */
export declare const PRESETS: readonly {
    id: string;
    name: string;
    hint: string;
    w: number;
    h: number;
    o?: Partial<Omit<Preview, 'film'>> & {
        film?: Partial<Film>;
    };
}[];
export declare function fromPreset(id: string, there?: readonly Preview[]): Preview;
export declare const freshPreviews: () => Previews;
/** How far a room may be looked along while it's filmed, either way (its px). */
export declare const REACH = 120;
/**
 * How much of a room there is to frame: all of it's painted for every preview,
 * so that what's seen while framing is what's got. `far`: for those that are
 * zoomed out past the usual, as far as every room still looks right. (Not for all
 * of them: whoever stands right in front of us, at a concert, is at the bottom
 * of what's painted, and that would take them out of the others.)
 */
export declare function stageOf(kit: string, far?: boolean): Frame;
export interface Zooms {
    /** So many of its px to one of the room's: from the furthest out, with all there is from top to bottom or side to side, to the closest. */
    steps: number[];
    usual: number;
    /** Less than this, and it's `far` out. */
    near: number;
}
/**
 * How closely one can be framed. By whole numbers, so that every pixel of the
 * art comes out as large as the next; and once by a half, if that's what it takes
 * to have all of it in (that one's painted twice as large, and made smaller: see film.ts).
 */
export declare function zoomsOf({ w, h }: {
    w: number;
    h: number;
}, kit: string): Zooms;
/** The step nearest to so close. */
export declare const stepOf: (z: Zooms, px: number) => number;
/** What's in a preview: its left and top, and how much there is of it, in the room's px; how far it moves while it's filmed, to either side (`panX`) and up and down (`panY`), from one end to the other. */
export interface Framed {
    x: number;
    y: number;
    cols: number;
    rows: number;
    px: number;
    /** It's of all that can be painted of the room (`stageOf`). */
    far: boolean;
    panX: number;
    panY: number;
}
export declare function framedIn(p: Pick<Preview, 'w' | 'h' | 'video' | 'film'>, kit: string, crop?: Crop): Framed;
/** That, as it's kept. */
export declare const cropOf: (f: Framed) => Crop;
/** How far along a slow look about is, `u` of the way through: it sets off gently, and comes to rest; there and back again, in a `loop`. */
export declare function panned(u: number, loop?: boolean): number;
/** Bits a second: enough for pixel art, which is all edges, or as many as fit. */
export declare function bitrateOf({ w, h, film }: Pick<Preview, 'w' | 'h' | 'film'>, bpm: number): number;
/** How a film goes, to the frame. */
export interface Timing {
    frames: number;
    seconds: number;
    /** The song's tempo, and how many bars of four there are, if that's to come out even. */
    bpm: number;
    bars: number | null;
    days: number;
    /** For so many frames at the end, what comes before the beginning is blended in. */
    blend: number;
}
/** The sun's rays are worked out ten times a second (once in so many frames), and blended between. */
export declare const raysEvery: (fps: number) => number;
/**
 * One that loops has a whole number of bars and of days, so that everyone who
 * dances, and the light, are at its end as they were at its beginning; and a pan
 * goes there and back. What goes by a clock of its own (skiers, clouds, water)
 * never comes round again, so the last second turns into what would have come
 * just before the first frame. (The tempo gives, by less than anyone could
 * hear, for the bars to come out at a whole frame.)
 */
export declare function timingOf({ seconds, fps, days, loop }: Pick<Film, 'seconds' | 'fps' | 'days' | 'loop'>, bpm: number): Timing;
/** Frames to paint for it: those that are blended are painted twice. */
export declare const paintedOf: (film: Film, bpm: number) => number;
/** About how long they take to make, for one room (s), going by a desktop of 2026. */
export declare const takes: (list: readonly Preview[], bpm: number) => number;
/** An hour, in a file's name or a list. */
export declare const hourName: (h: number) => string;
/** A name for a file, that any computer will take. */
export declare const fileName: (s: string) => string;
/** Those that'll be exported. */
export declare const wantedOf: (v: Previews) => Preview[];
/** (Video has its colours in twos: an odd size can't be encoded.) */
export declare const evenSize: (v: number) => number;
export declare function cleanPreviews(v: unknown): Previews;
export declare function loadPreviews(): Previews;
export declare function keepPreviews(v: Previews): void;
