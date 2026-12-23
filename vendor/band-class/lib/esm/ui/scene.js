/**
 * Band Class — the pictures that are painted off the page: a student's room,
 * the classroom, a camp. Each is painted once for a setting (and a room, at
 * each time of day it's needed); then come frames of it, whole or in layers.
 * Pure: it runs in a worker (room.worker.ts), or on the page (painter.ts).
 */
import { buildCamp, campPieces, campTouch, drawCamp, farPieces } from './art/camp';
import { buildClassroom, drawClassroom } from './art/classroom';
import { roomFor } from './art/rooms';
import { Pace, SPARE, TIMES, drawRoom, fade, lightAt, livePieces, newVisit, shadePiece, stillPieces, sunPiece, touchable } from './art/stage';
export const heardOf = ({ since: _, ...m }) => m;
const musicFrom = (m, poked) => ({ ...m, since: (id) => (id in poked ? m.clock - poked[id] : Infinity) });
/** The times of day a frame at `hour` is made of: two while one fades into the next. */
export const timesAt = (hour) => {
    const { from, to, k } = lightAt(TIMES[0], hour);
    return k > 0 ? [from, to] : [from];
};
/** The shadows of what stands still take a while to lay out: while the hour is changing, this often will do (ms). */
const SHADE_EVERY = 80;
class RoomShow {
    setting;
    painted = new Map();
    paces = new Map();
    sent = new Map();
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
    ready(time) {
        this.room(time);
    }
    forget() {
        this.sent.clear();
    }
    shoot(shot) {
        const { hour, music, poked, who, view } = shot;
        const { character, pal } = this.setting;
        const m = musicFrom(music, poked);
        const them = { ...who, character, pal };
        const { from, to, k } = lightAt(TIMES[0], hour);
        const px = drawRoom(this.room(from), them, m, hour, view);
        if (k > 0)
            fade(px, drawRoom(this.room(to), them, m, hour, view), k);
        return { px, touch: touchable(this.room(k > 0.5 ? to : from), view?.pan ?? 0) };
    }
    layers(shot, { both, close }) {
        const { hour, music, poked, who, view } = shot;
        const { character, pal } = this.setting;
        const m = musicFrom(music, poked);
        const them = { ...who, character, pal };
        const times = timesAt(hour);
        const { from, to, k } = lightAt(TIMES[0], hour);
        const main = k > 0.5 ? to : from;
        const v = view ?? { w: 480, h: 300, ox: 0, oy: 0, pan: 0 };
        const sets = [];
        const still = (time) => {
            this.sent.set(time, { sun: '', shade: '', shaded: -Infinity });
            sets.push({ time, still: true, slots: [], pieces: stillPieces(this.room(time)) });
        };
        const live = (time) => {
            let pace = this.paces.get(time);
            if (!pace)
                this.paces.set(time, (pace = new Pace()));
            return livePieces(this.room(time), them, m, hour, v, pace, close);
        };
        // Not both: what moves is painted once, by the light there's more of, and goes on the two of them.
        const once = both || times.length < 2 ? null : live(main);
        for (const time of times) {
            const room = this.room(time);
            if (!this.sent.has(time))
                still(time);
            const sent = this.sent.get(time);
            const now = once ?? live(time);
            const pieces = now.filter((q) => 'px' in q);
            const sun = hour.toFixed(3);
            if (sent.sun !== sun) {
                sent.sun = sun;
                const q = sunPiece(room, hour);
                if (q)
                    pieces.push(q);
            }
            // (Worked out as what moves is drawn; if that was in the other's light, only that one's are up to date.)
            const g = room.c.ground;
            const at = performance.now();
            if (g && g.key !== sent.shade && at - sent.shaded > SHADE_EVERY) {
                [sent.shade, sent.shaded] = [g.key, at];
                const q = shadePiece(room);
                if (q)
                    pieces.push(q);
            }
            sets.push({ time, still: false, slots: now.map((q) => q.slot), pieces });
        }
        // Nothing new to lay down this time: a good moment to send those for an hour to come.
        if (!sets.some((s) => s.still))
            for (const time of this.painted.keys())
                if (!this.sent.has(time)) {
                    still(time);
                    break;
                }
        return { sets, touch: touchable(this.room(main), v.pan) };
    }
}
/** A picture that's painted whole each time. */
class WholeShow {
    ready() { }
    forget() { }
    layers(shot) {
        const { px, touch } = this.shoot(shot);
        return { sets: [{ time: 'all', still: false, slots: ['all'], pieces: [{ slot: 'all', z: 0, x: 0, y: 0, slide: 1, px }] }], touch };
    }
}
class ClassShow extends WholeShow {
    s;
    room;
    constructor(s) {
        super();
        this.s = s;
        this.room = buildClassroom(s.frame, s.hour, s.accents, { ...newVisit(), flipped: s.flipped });
    }
    shoot(shot) {
        const { music, poked, song, hovered, cursor } = shot;
        return { px: drawClassroom(this.room, this.s.title, song, this.s.students, this.s.seats, musicFrom(music, poked), hovered, cursor), touch: this.room.touch };
    }
}
class CampShow {
    camp;
    cast;
    /** How wide a view the far layers were sent for: where they go depends on it. */
    sent = 0;
    constructor(s) {
        this.camp = buildCamp(s.hour, s.h, { ...newVisit(), flipped: s.flipped });
        this.cast = new Map(s.cast.map((c) => [c.key, c]));
    }
    ready() { }
    forget() {
        this.sent = 0;
    }
    campers(shot) {
        return shot.campers.flatMap((k) => {
            const who = this.cast.get(k.key);
            return who ? [{ ...k, character: who.character, palette: who.palette, music: musicFrom(k.music, {}) }] : [];
        });
    }
    shoot(shot) {
        const s = shot;
        const px = drawCamp(this.camp, s.w, s.x0, this.campers(s), musicFrom(s.music, s.poked), s);
        return { px, touch: campTouch(this.camp) };
    }
    layers(shot) {
        const s = shot;
        const pieces = campPieces(this.camp, s.w, s.x0, SPARE, this.campers(s), musicFrom(s.music, s.poked), s);
        const sets = [{ time: 'all', still: false, slots: pieces.map((p) => p.slot), pieces }];
        if (this.sent !== s.w) {
            this.sent = s.w;
            sets.unshift({ time: 'all', still: true, slots: [], pieces: farPieces(this.camp, s.w) });
        }
        return { sets, touch: campTouch(this.camp) };
    }
}
export const sceneFor = (s) => (s.kind === 'room' ? new RoomShow(s) : s.kind === 'class' ? new ClassShow(s) : new CampShow(s));
