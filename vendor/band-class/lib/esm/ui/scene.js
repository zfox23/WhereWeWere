/**
 * Band Class — the pictures that are painted off the page: a student's room,
 * the classroom, a camp. Each is painted once for a setting (and a room, at
 * each time of day it's needed); then come frames of it, whole or in layers.
 * Pure: it runs in a worker (room.worker.ts), or on the page (painter.ts).
 */
import { buildCamp, campPieces, campTouch, drawCamp, farPieces } from './art/camp';
import { buildClassroom, drawClassroom } from './art/bandroom';
import { roomFor } from './art/rooms';
import { Pace, SPARE, TIMES, airOf, bluntPiece, drawRoom, fade, glimmer, lightAt, livePieces, newVisit, onlyAir, rayPieces, raysKey, shadePiece, stillPieces, sunPiece, touchable } from './art/stage';
import { timesAt } from './shot';
export * from './shot';
const musicFrom = (m, poked) => ({ ...m, since: (id) => (id in poked ? m.clock - poked[id] : Infinity) });
/** The shadows of what stands still take a while to lay out: while the hour is changing, this often will do (ms). */
const SHADE_EVERY = 80;
/** Rays of light, too: at least this long between (ms), and longer where they take long (so many times as long as they take). */
const RAYS_EVERY = 90;
const RAYS_REST = 5;
/**
 * While one hour fades into the next, what moves is painted in the light of both,
 * the fainter of them only every other time: unless that would leave it longer
 * than this (ms), as where frames are few. With less than FAINT of it showing, that long.
 */
const FAINTER_WAITS = 60;
const FAINT = 0.08;
const FAINT_WAITS = 110;
class RoomShow {
    setting;
    painted = new Map();
    paces = new Map();
    last = new Map();
    sent = new Map();
    /** When it's time to work out rays again: for one time of day in a frame, never both. */
    rayed = 0;
    litLast = null;
    /** Rays sent by themselves, by the time of day. */
    alone = new Map();
    cast;
    constructor(setting) {
        this.setting = setting;
        this.cast = new Map(setting.cast?.map((c) => [c.key, c]));
    }
    people(who) {
        return (Array.isArray(who) ? who : [who]).flatMap(({ key, ...w }) => {
            const them = key === undefined ? this.setting : this.cast.get(key);
            return them ? [{ ...w, character: them.character, pal: them.pal }] : [];
        });
    }
    room(time) {
        let r = this.painted.get(time);
        if (!r) {
            const s = this.setting;
            this.painted.set(time, (r = roomFor(s.character, s.pal, s.seed, s.world, { ...newVisit(), flipped: s.flipped }, time, s.things)));
            airOf(r);
        }
        return r;
    }
    ready(time) {
        this.room(time);
    }
    forget() {
        this.sent.clear();
        this.alone.clear();
        this.last.clear();
    }
    /** Whether the fainter of two hours can stay as it was painted last, in a frame at `now` (ms). `share`: how much of it shows. */
    rests(time, share, v, now) {
        const was = this.last.get(time);
        if (!was)
            return false;
        // (Looked too far along for what there is of it; or it's another picture altogether.)
        const { view } = was;
        if (Math.max(Math.abs(v.pan - view.pan), Math.abs((v.lift ?? 0) - (view.lift ?? 0))) > SPARE - 8)
            return false;
        if (['w', 'h', 'ox', 'oy', 'fine'].some((k) => v[k] !== view[k]))
            return false;
        // The next chance is the next frame, about as long in coming as this one was.
        const wait = now + (now - was.asked) - was.at;
        const rests = share < FAINT ? wait <= FAINT_WAITS : !was.rested && wait <= FAINTER_WAITS;
        if (rests)
            [was.asked, was.rested] = [now, true];
        return rests;
    }
    /** No sun gets into it that way: indoors, or under the sea. */
    rayless = false;
    light(time) {
        if (!this.rayless)
            this.rayless = !onlyAir(this.room(time));
    }
    rays(shot) {
        const { hour, music, poked, view } = shot;
        const m = musicFrom(music, poked);
        if (!view)
            return [];
        return timesAt(hour).flatMap((time) => {
            this.light(time);
            if (this.rayless)
                return [];
            const room = this.room(time);
            const key = raysKey(room, hour, view, m);
            if (this.alone.get(time) === key)
                return [];
            this.alone.set(time, key);
            return [{ time, pieces: rayPieces(room, hour, view, m) }];
        });
    }
    shoot(shot) {
        const { hour, music, poked, who, view } = shot;
        const m = musicFrom(music, poked);
        const them = this.people(who);
        const { from, to, k } = lightAt(TIMES[0], hour);
        const began = performance.now();
        const hold = began < this.rayed;
        const rooms = k > 0 ? [this.room(from), this.room(to)] : [this.room(from)];
        const were = rooms.map((r) => r.rays);
        const [px, next] = rooms.map((r) => drawRoom(r, them, m, hour, view, hold));
        if (next)
            fade(px, next, k);
        if (rooms.some((r, i) => r.rays !== were[i]))
            this.rayed = performance.now() + Math.max(RAYS_EVERY, (performance.now() - began) * RAYS_REST);
        const main = this.room(k > 0.5 ? to : from);
        return { px, touch: touchable(main, view?.pan ?? 0, view?.lift ?? 0), secrets: main.c.secrets };
    }
    layers(shot, { both, close, rays: lit = true, shadows = true, every = false }) {
        const { hour, music, poked, who, view } = shot;
        const m = musicFrom(music, poked);
        const them = this.people(who);
        const began = performance.now();
        const times = timesAt(hour);
        const { from, to, k } = lightAt(TIMES[0], hour);
        const main = k > 0.5 ? to : from;
        const v = view ?? { w: 480, h: 300, ox: 0, oy: 0, pan: 0 };
        const sets = [];
        const still = (time) => {
            this.sent.set(time, { sun: '', shade: '', shaded: -Infinity, rays: '' });
            const blunt = bluntPiece(this.room(time));
            sets.push({ time, still: true, slots: [], pieces: [...stillPieces(this.room(time)), ...(blunt ? [blunt] : [])] });
        };
        const live = (time) => {
            let pace = this.paces.get(time);
            if (!pace)
                this.paces.set(time, (pace = new Pace(undefined, every ? Infinity : undefined)));
            const pieces = livePieces(this.room(time), them, m, hour, v, pace, close, shadows);
            this.last.set(time, { at: began, asked: began, rested: false, view: v, slots: pieces.map((q) => q.slot) });
            return pieces;
        };
        // Not both: what moves is painted once, by the light there's more of, and goes on the two of them.
        const once = both || times.length < 2 ? null : live(main);
        for (const time of times) {
            const room = this.room(time);
            if (!this.sent.has(time))
                still(time);
            const sent = this.sent.get(time);
            const rests = !every && !once && time !== main && this.rests(time, Math.min(k, 1 - k), v, began);
            const now = once ?? (rests ? this.last.get(time).slots.map((slot) => ({ slot, kept: true })) : live(time));
            const pieces = now.filter((q) => 'px' in q);
            // (Finely: a day may take an hour to go by, and the sun shouldn't move in steps.)
            const sun = String(Math.round(hour * 3000));
            if (sent.sun !== sun) {
                sent.sun = sun;
                const q = sunPiece(room, hour);
                if (q)
                    pieces.push(q);
            }
            // (Worked out as what moves is drawn; if that was in the other's light, only that one's are up to date.)
            const g = room.c.ground;
            const at = performance.now();
            if (shadows && g && g.key !== sent.shade && (every || at - sent.shaded > SHADE_EVERY)) {
                [sent.shade, sent.shaded] = [g.key, at];
                const q = shadePiece(room);
                if (q)
                    pieces.push(q);
            }
            const rays = raysKey(room, hour, v, m);
            // (Those there are none of yet can't wait; else they take turns.)
            if (lit && rays !== sent.rays && (every || !sent.rays || (at >= this.rayed && (times.length < 2 || time !== this.litLast)))) {
                const start = performance.now();
                pieces.push(...rayPieces(room, hour, v, m));
                const took = performance.now() - start;
                sent.rays = rays;
                this.litLast = time;
                this.rayed = at + Math.max(RAYS_EVERY / times.length, took * RAYS_REST);
            }
            sets.push({ time, still: false, slots: now.map((q) => q.slot), rays: glimmer(m), pieces });
        }
        // Nothing new to lay down this time: a good moment to send those for an hour to come.
        if (!sets.some((s) => s.still))
            for (const time of this.painted.keys())
                if (!this.sent.has(time)) {
                    still(time);
                    break;
                }
        return { sets, touch: touchable(this.room(main), v.pan, v.lift ?? 0), secrets: this.room(main).c.secrets };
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
        this.room = buildClassroom(s.frame, s.hour, s.accents, { ...newVisit(), flipped: s.flipped }, { camp: s.camp });
    }
    shoot(shot) {
        const { music, poked, song, hovered, cursor } = shot;
        return { px: drawClassroom(this.room, this.s.title, song, this.s.students, this.s.seats, musicFrom(music, poked), hovered, cursor), touch: this.room.touch, secrets: this.room.secrets };
    }
}
class CampShow {
    camp;
    cast;
    /** How wide a view the far layers were sent for: where they go depends on it. */
    sent = 0;
    /** The rays that were sent last, and when it's time to work out others. */
    lit = new Map();
    rayed = 0;
    constructor(s) {
        this.camp = buildCamp(s.hour, s.h, { ...newVisit(), flipped: s.flipped });
        this.cast = new Map(s.cast.map((c) => [c.key, c]));
    }
    ready() { }
    forget() {
        this.sent = 0;
        this.lit.clear();
    }
    /** Draw, with the rays as they are if they've only just been worked out. */
    resting(draw) {
        const [at, was] = [performance.now(), this.camp.rays];
        const got = draw(at < this.rayed);
        if (this.camp.rays !== was)
            this.rayed = performance.now() + Math.max(RAYS_EVERY, (performance.now() - at) * RAYS_REST);
        return got;
    }
    campers(shot) {
        return shot.campers.flatMap((k) => {
            const who = this.cast.get(k.key);
            return who ? [{ ...k, character: who.character, palette: who.palette, music: musicFrom(k.music, {}) }] : [];
        });
    }
    shoot(shot) {
        const s = shot;
        const px = this.resting((hold) => drawCamp(this.camp, s.w, s.x0, this.campers(s), musicFrom(s.music, s.poked), { ...s, hold }));
        return { px, touch: campTouch(this.camp) };
    }
    layers(shot, { rays = true } = {}) {
        const s = shot;
        const m = musicFrom(s.music, s.poked);
        const all = this.resting((hold) => campPieces(this.camp, s.w, s.x0, SPARE, this.campers(s), m, { ...s, hold: hold || !rays })).filter((p) => rays || !p.slot.startsWith('ray-'));
        // (Rays that are as they were have been sent.)
        const pieces = all.filter((p) => this.lit.get(p.slot) !== p.px);
        for (const p of pieces)
            if (p.slot.startsWith('ray-'))
                this.lit.set(p.slot, p.px);
        const sets = [{ time: 'all', still: false, slots: all.map((p) => p.slot), rays: glimmer(m), pieces }];
        if (this.sent !== s.w) {
            this.sent = s.w;
            sets.unshift({ time: 'all', still: true, slots: [], pieces: farPieces(this.camp, s.w) });
        }
        return { sets, touch: campTouch(this.camp) };
    }
}
export const sceneFor = (s) => (s.kind === 'room' ? new RoomShow(s) : s.kind === 'class' ? new ClassShow(s) : new CampShow(s));
