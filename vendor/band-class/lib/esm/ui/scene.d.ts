/**
 * Band Class — a student's room, painted at each time of day it's needed,
 * and frames of it. Pure: it runs in a worker (room.worker.ts), or on the
 * page where there are none (painter.ts).
 */
import type { Character } from '../core/state';
import { type Frame, type Music, type Room, type Time, type Touchable, type View, type Who } from './art/stage';
import type { Palette } from './art/figure';
import type { Px } from './pixel';
/** What a room is painted for: when any of it changes, it's painted again. */
export interface Setting {
    character: Character;
    pal: Palette;
    seed: number;
    world?: Frame;
    /** What's been switched in it. */
    flipped: Record<string, boolean>;
}
/** One frame. (Music without `since`, a function, which can't be sent: `poked` says the same.) */
export interface Shot {
    hour: number;
    music: Omit<Music, 'since'>;
    poked: Record<string, number>;
    who: Omit<Who, 'character' | 'pal'>;
    view?: View;
}
export interface Frameful {
    px: Px;
    /** What can be touched, each where it is in the room looking from there. */
    touch: Touchable[];
}
/** The times of day a frame at `hour` is made of: two while one fades into the next. */
export declare const timesAt: (hour: number) => Time[];
export declare class Scene {
    readonly setting: Setting;
    private painted;
    constructor(setting: Setting);
    room(time: Time): Room;
    shoot({ hour, music, poked, who, view }: Shot): Frameful;
}
