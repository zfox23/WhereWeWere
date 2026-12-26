/**
 * Band Class — takes the previews (model.ts) of a room as it's been arranged:
 * photos at any hour, and films, in which everyone dances to a song that isn't
 * heard. They're painted a moment at a time, as the room would be on a screen of
 * that size, however long each takes; the browser encodes the films.
 */
import type { Outlook } from '../look';
import { type Shot } from '../shot';
import { type Camera as Aim } from '../stack';
import type { Hearing } from '../tempo';
import { type WallpaperScene } from '../wallpaper/scene';
import { type Crop, type Preview } from './model';
export interface File {
    path: string;
    bytes: Uint8Array<ArrayBuffer>;
}
/** Ways to encode one, the best first: High, Main and Baseline, at the lowest level that has room for it. */
export declare function codecsFor({ w, h, film }: Pick<Preview, 'w' | 'h' | 'film'>): string[];
/** How this browser can encode one; null if it can't. (Pages that aren't on https, or on this very computer, aren't let.) */
export declare function filmable(p: Pick<Preview, 'w' | 'h' | 'film'>, bitrate: number): Promise<VideoEncoderConfig | null>;
export interface Song {
    bpm: number;
    /** 0..1. */
    lively: number;
}
/** The song in a film, `t` seconds in (or, less than nothing, before it): it starts on a beat, and swells and dies down a few times. */
export declare function songAt(t: number, seconds: number, { bpm, lively }: Song): Hearing;
/** The whole of a room there is to frame, for people to stand in the middle of, wherever the camera is. */
export declare function stageLook(kit: string, far?: boolean): Outlook;
/** One moment: what's to be painted, and where the camera is. */
export interface Moment {
    shot: Shot & {
        kind: 'room';
    };
    aim: Aim;
}
/** A preview of a room, and how it is at any moment. (What flows in it goes on from one moment to the next: ask for each once, in order.) */
export declare function sitting(s: WallpaperScene, p: Preview, crop: Crop | undefined, song: Song): {
    /** At an hour, in full swing. */
    still: (hour: number) => Moment;
    /** At a frame of the film; or before it (from -1 down), or after, in one that loops. */
    frame: (i: number) => Moment;
};
export declare const folderFor: (kit: string) => string;
export interface Taken {
    files: File[];
    /** What didn't come out as it was asked for, in words. */
    notes: string[];
}
/** Take all of these of a room. `progress`: how much of it is done, 0..1, and what's being taken. */
export declare function takePreviews(s: WallpaperScene, list: readonly {
    preview: Preview;
    crop?: Crop;
}[], song: Song, { signal, progress }: {
    signal: AbortSignal;
    progress: (done: number, what: string) => void;
}): Promise<Taken>;
