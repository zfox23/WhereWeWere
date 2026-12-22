"use strict";
/**
 * Band Camp — who has a camp open now, who's being walked where, and telling
 * everyone there what happens (server-sent events: it goes through any proxy
 * and signs in like every other request).
 *
 * Kept in this process: a second server would need the hub to be shared.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.CampHub = void 0;
/** Proxies drop a connection that says nothing for about a minute. */
const HEARTBEAT_MS = 25_000;
/** A reload isn't leaving. */
const GRACE_MS = 12_000;
/** Then the browser connects again, and so is asked who it is again. */
const LONGEST_MS = 60 * 60_000;
/** Long enough for anyone let go to have walked back into their wandering. */
const FORGET_MS = 120_000;
/** (One that's just gone, or been shown out, mustn't be written to: that would throw.) */
const say = (res, text) => {
    if (!res.writableEnded && !res.destroyed)
        res.write(text);
};
const write = (l, e) => say(l.res, `data: ${JSON.stringify(e)}\n\n`);
class CampHub {
    rooms = new Map();
    room(campId) {
        let r = this.rooms.get(campId);
        if (!r)
            this.rooms.set(campId, (r = { listeners: new Set(), steers: new Map(), leaving: new Map() }));
        return r;
    }
    here(campId) {
        return [...new Set([...(this.rooms.get(campId)?.listeners ?? [])].map((l) => l.personId))].sort();
    }
    steers(campId) {
        const r = this.rooms.get(campId);
        if (!r)
            return new Map();
        const now = Date.now();
        for (const [k, s] of r.steers)
            if (s.until !== null && s.until + FORGET_MS < now)
                r.steers.delete(k);
        return r.steers;
    }
    send(campId, e) {
        for (const l of this.rooms.get(campId)?.listeners ?? [])
            write(l, e);
    }
    join(campId, personId, res) {
        const r = this.room(campId);
        const l = { personId, res };
        res.status(200).set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
        res.flushHeaders();
        const back = r.leaving.get(personId);
        if (back)
            clearTimeout(back);
        r.leaving.delete(personId);
        const known = this.here(campId).includes(personId);
        r.listeners.add(l);
        write(l, { type: 'hello', now: Date.now(), here: this.here(campId), steers: Object.fromEntries(this.steers(campId)) });
        if (!known)
            this.send(campId, { type: 'here', here: this.here(campId) });
        const beat = setInterval(() => say(res, ': still here\n\n'), HEARTBEAT_MS);
        res.on('error', () => { });
        const enough = setTimeout(() => res.end(), LONGEST_MS);
        enough.unref?.();
        res.on('close', () => {
            clearInterval(beat);
            clearTimeout(enough);
            if (!r.listeners.delete(l) || this.here(campId).includes(personId))
                return;
            this.send(campId, { type: 'here', here: this.here(campId) });
            const timer = setTimeout(() => {
                r.leaving.delete(personId);
                this.letGo(campId, personId);
                this.tidy(campId);
            }, GRACE_MS);
            timer.unref?.();
            r.leaving.set(personId, timer);
        });
    }
    steer(campId, key, steer) {
        this.room(campId).steers.set(key, steer);
        this.send(campId, { type: 'steer', key, steer });
    }
    /** The characters someone was walking (all but `except`) go back to wandering. */
    letGo(campId, personId, except) {
        for (const [key, s] of this.steers(campId)) {
            if (s.until !== null || key === except || !key.startsWith(`${personId}:`))
                continue;
            this.steer(campId, key, { ...s, until: Date.now() });
        }
    }
    /** Close the camp for someone (or everyone). */
    dismiss(campId, personId) {
        const r = this.rooms.get(campId);
        if (!r)
            return;
        for (const l of [...r.listeners]) {
            if (personId && l.personId !== personId)
                continue;
            r.listeners.delete(l);
            write(l, { type: 'bye' });
            l.res.end();
        }
        if (personId)
            this.send(campId, { type: 'here', here: this.here(campId) });
        else
            this.rooms.delete(campId);
    }
    tidy(campId) {
        const r = this.rooms.get(campId);
        if (!r || r.listeners.size || r.leaving.size)
            return;
        if (this.steers(campId).size)
            setTimeout(() => this.tidy(campId), FORGET_MS).unref?.();
        else
            this.rooms.delete(campId);
    }
}
exports.CampHub = CampHub;
