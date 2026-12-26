/**
 * Band Class — for trying the rooms out, from Settings: all of them on one
 * page; and any one by itself, as a student's page shows it (the same painter,
 * layers and people), but with its song, hour and people worked by hand.
 * What's set stays set from one room to the next. People and objects can be
 * put anywhere in it (arrange.ts), which this browser keeps for each room; and
 * a room can be saved as a wallpaper (wallpaper/). Nothing here touches
 * anybody's class.
 */
import type { Hearing } from './tempo';
export declare function DebugRooms(): import("react").JSX.Element;
type Part = 'bass' | 'mids' | 'highs' | 'energy';
/** A song; one with no beat to be found in it; or nothing playing. */
type Song = 'beat' | 'loose' | 'off';
export interface Knobs extends Record<Part, number> {
    song: Song;
    bpm: number;
    /** The levels rise and fall by themselves, up to where they're set. */
    sways: boolean;
    /** 0 dawn, 1 day, 2 dusk, 3 night. */
    hour: number;
    /** The day goes by itself. */
    runs: boolean;
    /** Who's there (CAST, and one's own students). */
    people: string[];
    zones: boolean;
    /** Shown as a wallpaper would be: all that would be in it, and no looking about. */
    framed: boolean;
    /** Pictures of it are wanted too, with a wallpaper (wallpaper/film.ts): screenshots; a video. */
    screenshots: boolean;
    film: boolean;
}
/** What a song set like this sounds like, `beats` into it. */
export declare function hearingOf(k: Knobs, beats: number): Hearing | null;
export declare function DebugRoom(): import("react").JSX.Element;
/** For tests: as if just opened. */
export declare const forgetKnobs: () => undefined;
export {};
