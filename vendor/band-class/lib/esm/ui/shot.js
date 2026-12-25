/**
 * Band Class — what a picture is asked for with, and what comes back: all a
 * page needs to know of scene.ts, which has every room in it and is only
 * loaded where the painting's done.
 */
import { TIMES, lightAt } from './art/stage';
export const heardOf = ({ since: _, ...m }) => m;
/** The times of day a frame at `hour` is made of: two while one fades into the next. */
export const timesAt = (hour) => {
    const { from, to, k } = lightAt(TIMES[0], hour);
    return k > 0 ? [from, to] : [from];
};
