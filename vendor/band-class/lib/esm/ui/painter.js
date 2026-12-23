/**
 * Band Class — has a student's room painted without holding up the page. Two
 * workers: `quick` paints a new setting at the hour that's showing, and takes
 * over as soon as it has; then `full` paints it at every hour, and takes over
 * from that. Meanwhile whichever was showing carries on, so the room keeps
 * moving while a lamp that's been touched is painted in. Where there are no
 * workers (an exported file, an old browser), it's all done here.
 */
import { TIMES } from './art/stage';
import { isExported } from './host';
import { Px } from './pixel';
import { Scene, timesAt } from './scene';
/** A worker, and what's been asked of it. */
class Hand {
    worker;
    n = 0;
    waiting = new Map();
    constructor(onLost) {
        this.worker = new Worker(new URL('./room.worker.js', import.meta.url), { type: 'module' });
        this.worker.onmessage = ({ data }) => {
            this.waiting.get(data.n)?.(data);
            this.waiting.delete(data.n);
        };
        this.worker.onerror = () => {
            this.end();
            onLost();
        };
    }
    ask(m) {
        return new Promise((resolve) => {
            this.waiting.set(m.n, resolve);
            this.worker.postMessage(m);
        });
    }
    async set(setting, times) {
        return !!(await this.ask({ do: 'set', n: ++this.n, setting, times }));
    }
    async shoot(shot) {
        const r = await this.ask({ do: 'shoot', n: ++this.n, shot });
        return r?.did === 'shoot' ? { px: Px.of(r.w, r.h, r.data), touch: r.touch } : null;
    }
    end() {
        this.worker.terminate();
        for (const answer of this.waiting.values())
            answer(null);
        this.waiting.clear();
    }
}
export class Painter {
    quick = null;
    full = null;
    showing = null;
    /** Painting here, without workers. */
    here = null;
    timer;
    setting = null;
    turn = 0;
    ended = false;
    hands() {
        if (this.quick)
            return true;
        if (this.ended || this.here || isExported() || typeof Worker === 'undefined')
            return false;
        try {
            const lost = () => this.alone();
            this.quick = new Hand(lost);
            this.full = new Hand(lost);
            return true;
        }
        catch {
            return false;
        }
    }
    /** The workers can't be had: carry on here. */
    alone() {
        this.quick?.end();
        this.full?.end();
        this.quick = this.full = this.showing = null;
        if (this.setting && !this.ended)
            this.setHere(this.setting, 0);
    }
    setHere(setting, hour) {
        const scene = (this.here = new Scene(setting));
        // The hours to come are painted ahead, one at a time, so scrolling doesn't wait for them.
        clearTimeout(this.timer);
        const left = this.from(hour);
        const ahead = () => {
            const t = left.shift();
            if (!t || this.here !== scene)
                return;
            scene.room(t);
            this.timer = setTimeout(ahead, 250);
        };
        this.timer = setTimeout(ahead, 250);
    }
    /** Every time of day, from the one at `hour` on. */
    from(hour) {
        const i = Math.floor(hour);
        return TIMES.map((_, k) => TIMES[(i + k) % TIMES.length]);
    }
    /** Paint this from now on. `hour`: what's showing. `anew`: a different room, so nothing of the last is shown meanwhile. */
    async set(setting, hour, anew) {
        this.setting = setting;
        const turn = ++this.turn;
        if (!this.hands())
            return this.setHere(setting, hour);
        if (anew)
            this.showing = null;
        const { quick, full } = this;
        if (!(await quick.set(setting, timesAt(hour))) || turn !== this.turn)
            return;
        this.showing = quick;
        if (!(await full.set(setting, this.from(hour))) || turn !== this.turn)
            return;
        this.showing = full;
    }
    /** A frame (null: not painted yet). Straight away, when it's painted here. */
    shoot(shot) {
        return this.here ? this.here.shoot(shot) : (this.showing?.shoot(shot) ?? null);
    }
    end() {
        this.ended = true;
        this.turn++;
        clearTimeout(this.timer);
        this.here = null;
        this.quick?.end();
        this.full?.end();
        this.quick = this.full = this.showing = null;
    }
}
