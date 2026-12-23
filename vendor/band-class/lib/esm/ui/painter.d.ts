/**
 * Band Class — has a student's room painted without holding up the page. Two
 * workers: `quick` paints a new setting at the hour that's showing, and takes
 * over as soon as it has; then `full` paints it at every hour, and takes over
 * from that. Meanwhile whichever was showing carries on, so the room keeps
 * moving while a lamp that's been touched is painted in. Where there are no
 * workers (an exported file, an old browser), it's all done here.
 */
import { type Frameful, type Setting, type Shot } from './scene';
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
    /** Paint this from now on. `hour`: what's showing. `anew`: a different room, so nothing of the last is shown meanwhile. */
    set(setting: Setting, hour: number, anew: boolean): Promise<void>;
    /** A frame (null: not painted yet). Straight away, when it's painted here. */
    shoot(shot: Shot): Frameful | null | Promise<Frameful | null>;
    end(): void;
}
