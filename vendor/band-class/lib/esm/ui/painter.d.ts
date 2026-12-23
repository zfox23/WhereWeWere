/**
 * Band Class — has pictures painted without holding up the page. For a room,
 * two workers: `quick` paints a new setting at the hour that's showing, and
 * takes over as soon as it has; then `full` paints it at every hour, and takes
 * over from that. Meanwhile whichever was showing carries on, so the room
 * keeps moving while a lamp that's been touched is painted in. (The classroom
 * and the camp have the one hour: there the two just take turns.) Where there
 * are no workers (an exported file, an old browser), it's all done here.
 */
import { type Touchable } from './art/stage';
import type { Sheets } from './room.worker';
import { type Frameful, type Setting, type Shot } from './scene';
/** A frame in layers. `turn`: which setting it's of. */
export interface LayerFrame {
    turn: number;
    sets: Sheets[];
    touch: Touchable[];
    ms: number;
}
/** For tests: as if just opened. */
export declare const forgetBrowser: () => undefined;
export declare class Painter {
    private quick;
    private full;
    private showing;
    /** Painting here, without workers. */
    private here;
    private timer;
    private setting;
    private turn;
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
    layers(shot: Shot, o: {
        both: boolean;
        close: boolean;
    }): Promise<LayerFrame | null> | null;
    /** A new Stack: it has none of the still layers yet. */
    forget(): void;
    end(): void;
}
