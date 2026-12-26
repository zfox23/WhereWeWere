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
/** How much of a room there is to frame, all of it painted for every preview, so that what's seen while framing is what's got. */
export declare function stageOf(kit: string): Frame;
/** How finely one can be framed: its px to one of the room's, from the furthest out to the closest. */
export declare function zoomsOf({ w, h }: {
    w: number;
    h: number;
}, kit: string): {
    least: number;
    most: number;
    usual: number;
};
/** What's in a preview: its left and top, and how much there is of it, in the room's px; how far it moves while it's filmed, to either side (`panX`) and up and down (`panY`), from one end to the other. */
export interface Framed {
    x: number;
    y: number;
    cols: number;
    rows: number;
    px: number;
    panX: number;
    panY: number;
}
export declare function framedIn(p: Pick<Preview, 'w' | 'h' | 'video' | 'film'>, kit: string, crop?: Crop): Framed;
/** That, as it's kept. */
export declare const cropOf: (f: Framed) => Crop;
/** How far along a slow look about is, `u` of the way through: it sets off gently, and comes to rest. */
export declare function panned(u: number): number;
/** Bits a second: enough for pixel art, which is all edges, or as many as fit. */
export declare function bitrateOf({ w, h, film }: Pick<Preview, 'w' | 'h' | 'film'>): number;
export declare const framesOf: ({ seconds, fps }: Pick<Film, 'seconds' | 'fps'>) => number;
/** About how long they take to make, for one room (s), going by a desktop of 2026. */
export declare const takes: (list: readonly Preview[]) => number;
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
