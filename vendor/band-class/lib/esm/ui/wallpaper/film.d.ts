/**
 * Band Class wallpapers — pictures of one, to show people: a screenshot at
 * each time of day, and a film of a whole day going by, with a song on
 * (it's not heard). They're painted a moment at a time, as a wallpaper would
 * be on a 1080p screen, however long each takes; the browser encodes the film.
 */
import { type Shot } from '../shot';
import type { Hearing } from '../tempo';
import { type WallpaperFile } from './export';
import { type WallpaperScene } from './scene';
export declare const FILM: {
    w: number;
    h: number;
    fps: number;
    seconds: number;
};
/** How this browser can encode the film; null if it can't. (Pages that aren't on https, or on this very computer, aren't let.) */
export declare function filmable(): Promise<VideoEncoderConfig | null>;
/** The song in the film, `t` seconds in: it swells and dies down, and ends as it began. */
export declare function songAt(t: number): Hearing;
/** What there is to photograph: the room as it's to be painted, and how it is at any moment. (What flows in it goes on from one moment to the next: ask for each once, in order.) */
export declare function sitting(s: WallpaperScene): {
    setting: import("../shot").Setting;
    camera: {
        ox: number;
        oy: number;
        pan: number;
        scale: number;
    };
    /** At a time of day, in full swing. */
    still: (hour: number) => Shot;
    /** At a frame of the film, which starts at the hour the wallpaper does. */
    frame: (i: number) => Shot;
};
/** Where they go: beside the wallpaper, not in it, or they'd be sent along with it to the Workshop. */
export declare const albumOf: (s: WallpaperScene) => string;
/** What's wanted of them. */
export interface Wanted {
    screenshots: boolean;
    film: boolean;
}
/** Four screenshots, or the film, or both. `progress`: how much of the film is done, 0..1. */
export declare function albumFor(s: WallpaperScene, { screenshots, film: filmed, signal, progress }: Wanted & {
    signal: AbortSignal;
    progress: (done: number) => void;
}): Promise<WallpaperFile[]>;
