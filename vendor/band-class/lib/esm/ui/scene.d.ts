/**
 * Band Class — the pictures that are painted off the page: a student's room,
 * the classroom, a camp. Each is painted once for a setting (and a room, at
 * each time of day it's needed); then come frames of it, whole or in layers.
 * Pure: it runs in a worker (room.worker.ts), or on the page (painter.ts).
 */
import type { Sight } from '../core/camp/sights';
import type { Character } from '../core/state';
import { type Camper } from './art/camp';
import { type BoardSong, type ClassFrame, type ClassStudent, type Seat } from './art/classroom';
import { type Frame, type Music, type Piece, type Time, type Touchable, type View, type Who } from './art/stage';
import type { Palette } from './art/figure';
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
    flipped: Flipped;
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
    seats: Seat[];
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
/** Some of a picture's layers. `slots`: all of those that come and go, there now. */
export interface LayerSet {
    time: string;
    pieces: Piece[];
    slots: string[];
    /** How strongly those that are rays of light show now, 0 to 1. */
    rays?: number;
    /** The layers that stay as they are, which come once. */
    still: boolean;
}
export interface Layerful {
    sets: LayerSet[];
    touch: Touchable[];
    secrets?: (readonly string[])[];
}
/** The times of day a frame at `hour` is made of: two while one fades into the next. */
export declare const timesAt: (hour: number) => Time[];
interface Show {
    /** Paint it for a time of day, ahead of being asked for it. */
    ready: (time: Time) => void;
    shoot: (shot: Shot) => Frameful;
    /** `rays`: with the sun's rays, unless another is seeing to them, or they aren't wanted. `shadows`: with those. */
    layers: (shot: Shot, o: {
        both: boolean;
        close: boolean;
        rays?: boolean;
        shadows?: boolean;
    }) => Layerful;
    /** Only the rays, by one who does nothing else from now on: those that have changed. */
    rays?: (shot: Shot) => {
        time: string;
        pieces: Piece[];
    }[];
    /** Find out what's in the light's way at a time of day, ahead of being asked for its rays. */
    light?: (time: Time) => void;
    /** Send the still layers again: whoever had them hasn't any more. */
    forget: () => void;
}
export type Scene = Show;
export declare const sceneFor: (s: Setting) => Scene;
export {};
