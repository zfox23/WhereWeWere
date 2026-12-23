/**
 * Band Class — a student's room, painted at each time of day it's needed,
 * and frames of it. Pure: it runs in a worker (room.worker.ts), or on the
 * page where there are none (painter.ts).
 */
import { roomFor } from './art/rooms';
import { TIMES, drawRoom, fade, lightAt, newVisit, touchable } from './art/stage';
/** The times of day a frame at `hour` is made of: two while one fades into the next. */
export const timesAt = (hour) => {
    const { from, to, k } = lightAt(TIMES[0], hour);
    return k > 0 ? [from, to] : [from];
};
export class Scene {
    setting;
    painted = new Map();
    constructor(setting) {
        this.setting = setting;
    }
    room(time) {
        let r = this.painted.get(time);
        if (!r) {
            const s = this.setting;
            this.painted.set(time, (r = roomFor(s.character, s.pal, s.seed, s.world, { ...newVisit(), flipped: s.flipped }, time)));
        }
        return r;
    }
    shoot({ hour, music, poked, who, view }) {
        const { character, pal } = this.setting;
        const m = { ...music, since: (id) => (id in poked ? music.clock - poked[id] : Infinity) };
        const them = { ...who, character, pal };
        const { from, to, k } = lightAt(TIMES[0], hour);
        const px = drawRoom(this.room(from), them, m, hour, view);
        if (k > 0)
            fade(px, drawRoom(this.room(to), them, m, hour, view), k);
        return { px, touch: touchable(this.room(k > 0.5 ? to : from), view?.pan ?? 0) };
    }
}
