/**
 * Band Class — what a picture is asked for with, and what comes back: all a
 * page needs to know of scene.ts, which has every room in it and is only
 * loaded where the painting's done.
 */
import type { Sight } from '../core/camp/sights';
import type { Character } from '../core/state';
import type { Camper } from './art/camp';
import type { BoardSong, ClassFrame, ClassStudent, Seat } from './art/classroom';
import type { Palette } from './art/figure';
import { type Frame, type Music, type Thing, type Time, type Touchable, type View, type Who } from './art/stage';
import type { Px, RGB } from './pixel';
type Flipped = Record<string, boolean>;
/** What a picture is painted for: when any of it changes, it's painted again. */
export type Setting = 
/** `character`: whose room it is, and whoever's in it unless `cast` is asked for by name. */
{
    kind: 'room';
    character: Character;
    pal: Palette;
    seed: number;
    world?: Frame;
    flipped: Flipped; /** Objects put in it by hand. */
    things?: Thing[];
    cast?: {
        key: string;
        character: Character;
        pal: Palette;
    }[];
} | {
    kind: 'class';
    frame: ClassFrame;
    hour: Time;
    accents: RGB[];
    flipped: Flipped;
    title: string;
    students: ClassStudent[];
    seats: Seat[]; /** Whether there's a camp to go to (there is, if it's not said). */
    camp?: boolean;
} | {
    kind: 'camp';
    hour: Time;
    h: number;
    flipped: Flipped;
    cast: {
        key: string;
        character: Character;
        palette: Palette;
    }[];
};
/** What's heard, without the function in it, which can't be sent: `poked` says the same. */
export type Heard = Omit<Music, 'since'>;
export declare const heardOf: ({ since: _, ...m }: Music) => Heard;
/** Somebody in a room: where they are, and who (`key`, in the setting's cast; without, whose room it is). */
export type Present = Omit<Who, 'character' | 'pal'> & {
    key?: string;
};
/** One frame. */
export type Shot = {
    kind: 'room';
    hour: number;
    music: Heard;
    poked: Record<string, number>;
    who: Present | Present[];
    view?: View;
} | {
    kind: 'class';
    music: Heard;
    poked: Record<string, number>;
    song: BoardSong | null;
    hovered: string | null;
    cursor: {
        x: number;
        y: number;
    } | null;
} | {
    kind: 'camp';
    sights: Sight[];
    music: Heard;
    poked: Record<string, number>;
    x0: number;
    w: number;
    campers: (Omit<Camper, 'character' | 'palette' | 'music'> & {
        music: Heard;
    })[];
    hovered: string | null;
    mine: string | null;
};
export interface Frameful {
    px: Px;
    /** What can be touched, each where it is in the picture's own coordinates, looking from there. */
    touch: Touchable[];
    /** What's hidden in a room: things to touch one after another (`secret` in stage.ts). */
    secrets?: (readonly string[])[];
}
/** The times of day a frame at `hour` is made of: two while one fades into the next. */
export declare const timesAt: (hour: number) => Time[];
export {};
