/**
 * Band Class — has pictures painted without holding up the page. For a room,
 * two workers: `quick` paints a new setting at the hour that's showing, and
 * takes over as soon as it has; then `full` paints it at every hour, and takes
 * over from that. Meanwhile whichever was showing carries on, so the room
 * keeps moving while a lamp that's been touched is painted in. Once `full` is
 * showing, `quick` works out the sun's rays for it, so that they keep up with
 * the hour without holding up what moves. (The classroom
 * and the camp have the one hour: there the two just take turns.) Where there
 * are no workers (a page that's all one file, an old browser), it's all done here;
 * what's needed for that (scene.ts, with every room in it) is only loaded then.
 */
import { type Touchable } from './art/stage';
import { Px } from './pixel';
import type { Sheets } from './room.worker';
import { type Sheet } from './stack';
import { type Frameful, type Setting, type Shot } from './shot';
/** A frame in layers. `turn`: which setting it's of. */
export interface LayerFrame {
    turn: number;
    sets: Sheets[];
    touch: Touchable[];
    secrets?: (readonly string[])[];
    ms: number;
}
/** How much of a frame is wanted (graphics.ts says). */
export interface LayerWants {
    both: boolean;
    close: boolean;
    rays: boolean;
    shadows: boolean;
    /** Nothing's put off to keep up. */
    every?: boolean;
}
/** The sun's rays by themselves, for a Stack that has the rest. */
export interface RayFrame {
    turn: number;
    sets: {
        time: string;
        sheets: Sheet[];
    }[];
}
/** For tests: as if just opened. */
export declare const forgetBrowser: () => undefined;
/** For a page that has to start them some other way (one opened off a disk: wallpaper/). */
export declare const workersFrom: (make: () => Worker) => undefined;
export declare class Painter {
    private quick;
    private full;
    private showing;
    /** The workers went away: it's all done here from now on. */
    private lone;
    /** Painting here, without workers. */
    private here;
    private timer;
    private setting;
    private turn;
    /** Whoever works out the sun's rays, when it isn't who's showing; and what they were last asked for. */
    private lighter;
    private rayed;
    private ended;
    private hands;
    /** The workers can't be had: carry on here. */
    private alone;
    private setHere;
    /** Every time of day, from the one at `hour` on. */
    private from;
    /** Paint this from now on. `hour`: what's showing, in a room. `anew`: a different picture, so nothing of the last is shown meanwhile. */
    set(setting: Setting, hour?: number, anew?: boolean): Promise<void>;
    /** A frame (null: not painted yet). Straight away, when it's painted here. */
    shoot(shot: Shot): Frameful | null | Promise<Frameful | null>;
    /** A frame in layers, for a Stack (null: not painted yet, or there are no workers). */
    layers(shot: Shot, o: LayerWants): Promise<LayerFrame | null> | null;
    /** Whether someone's free to work out the sun's rays by themselves. */
    get lights(): boolean;
    /** The sun's rays, where someone's free to work them out while the rest is painted (null: nobody is, or they're as they were). `t`: ms. */
    rays(shot: Shot, t: number): Promise<RayFrame | null> | null;
    /** A new Stack: it has none of the still layers yet. */
    forget(): void;
    end(): void;
}
/** Paints one still picture after another, off the page where it can: for lists of them. */
export declare class Stills {
    private hand;
    constructor();
    /** (Asked for one at a time.) */
    paint(setting: Setting, shot: Shot): Promise<Px | null>;
    end(): void;
}
/**
 * Paints a room one moment after another, to be saved: each of them whole and
 * in its own time, however long that takes. One worker for the room, and one for the sun's rays.
 */
export declare class Reel {
    private readonly room;
    private readonly sun;
    private lost;
    constructor();
    set(setting: Setting): Promise<void>;
    frame(shot: Shot): Promise<LayerFrame>;
    /** The rays at a moment: of each hour there's any of then, those that have changed since the last that was asked for. (Ask for a frame first.) */
    rays(shot: Shot): Promise<RayFrame>;
    /** Whoever puts them together has nothing any more: send all of it again. */
    anew(): void;
    /** The next rays are another picture's: all of them are wanted, changed or not. */
    afresh(): void;
    private check;
    end(): void;
}
