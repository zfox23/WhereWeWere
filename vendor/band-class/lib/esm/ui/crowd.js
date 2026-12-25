/**
 * Band Class — the people in a room: where each stands, and their coming and
 * going. They stand side by side in the middle, stroll along together as one
 * looks about (look.ts), make space for whoever walks in, and close up when
 * somebody leaves. All in art px, along from the usual place.
 */
import { STAND } from './art/stage';
import { ELBOW } from './look';
/** From one to the next, where there's space for it; and how far back every other one stands. */
const APART = 54;
const BEHIND = 7;
/** Walking in, out, or over (px a second). */
const PACE = 58;
/** How far out of the picture is out of it. */
const OUT = 56;
export class Crowd {
    place = null;
    people = [];
    order = [];
    middle = null;
    /** Put, but not yet anywhere: there wasn't a picture to be in. */
    unplaced = new Set();
    entering = new Set();
    /** How big they are here (`sizeIn`). */
    size = 1;
    /** Who's in the room, in the order they stand. In another room than last time they're simply there, but for `walksIn`. */
    be(place, ids, walksIn = null, size = 1) {
        this.size = size;
        const there = place === this.place ? this.people : [];
        if (place !== this.place) {
            this.middle = null;
            this.unplaced.clear();
            this.entering.clear();
        }
        const known = new Map(there.map((p) => [p.id, p]));
        this.order = [...ids];
        const now = ids.map((id) => {
            const was = known.get(id);
            if (was)
                return Object.assign(was, { leaving: false });
            (place === this.place || id === walksIn ? this.entering : this.unplaced).add(id);
            return { id, along: 0, back: 0, walk: 0, stride: 0, leaving: false };
        });
        this.people = [...now, ...there.filter((p) => !ids.includes(p.id)).map((p) => Object.assign(p, { leaving: true }))];
        this.place = place;
    }
    /** On by `dt` seconds, looking `pan` px along. `still`: everyone's at once where they're going. */
    step(o, pan, dt, still = false) {
        const n = this.order.length;
        const clear = o.free.to - o.free.from;
        const z = this.size;
        const elbow = ELBOW * z;
        const apart = n > 1 ? Math.min(APART * z, Math.max(26 * z, (clear - elbow * 2) / (n - 1))) : 0;
        const half = (apart * (n - 1)) / 2;
        const [from, to] = [o.free.from + pan + elbow + half, o.free.to + pan - elbow - half];
        const middle = (from > to ? (from + to) / 2 : Math.max(from, Math.min(to, STAND[0]))) - STAND[0];
        // They keep up with the view, and walk besides.
        // (Small, they've further to go: not much slower.)
        const most = still ? Infinity : PACE * Math.sqrt(z) * dt + Math.abs(middle - (this.middle ?? middle));
        this.middle = middle;
        const edge = (side) => (side < 0 ? o.free.from - OUT : o.free.to + OUT) + pan - STAND[0];
        const gone = new Set();
        for (const p of this.people) {
            const i = this.order.indexOf(p.id);
            const spot = middle + (i - (n - 1) / 2) * apart;
            const aim = p.leaving ? edge(p.along < middle ? -1 : 1) : spot;
            if (this.unplaced.delete(p.id) || still)
                p.along = aim;
            else if (this.entering.has(p.id))
                p.along = edge(i < (n - 1) / 2 ? -1 : 1);
            this.entering.delete(p.id);
            if (!p.leaving)
                p.back = n > 1 && i % 2 ? Math.round(BEHIND * z) : 0;
            const d = Math.max(-most, Math.min(most, aim - p.along)) || 0;
            p.along += d;
            const far = Math.abs(aim - p.along) > 1.5;
            p.walk = still || (!far && Math.abs(d) < 0.35) ? 0 : d > 0 ? 1 : d < 0 ? -1 : 0;
            p.stride = Math.floor((Math.abs(STAND[0] + p.along) * 0.32) / z);
            if (p.leaving && !far)
                gone.add(p);
        }
        if (gone.size)
            this.people = this.people.filter((p) => !gone.has(p));
    }
    get here() {
        return this.people;
    }
    /** Whether they're in it, or still on their way out. */
    has(id) {
        return this.people.some((p) => p.id === id);
    }
    /** Whoever is at (x, y) of the room; of two, the one in front. */
    at(x, y) {
        const z = this.size;
        const hit = this.people.filter((p) => Math.abs(x - STAND[0] - p.along) < 26 * z && y > STAND[1] - p.back - 78 * z && y < STAND[1] - p.back + 2);
        return hit.sort((a, b) => a.back - b.back || Math.abs(x - STAND[0] - a.along) - Math.abs(x - STAND[0] - b.along))[0] ?? null;
    }
}
