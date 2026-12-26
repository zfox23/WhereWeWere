/**
 * Band Class wallpapers — hearing whatever's playing on the desktop, from the
 * little that Wallpaper Engine tells a wallpaper: how loud each of 64 bands is
 * on the left and on the right, low to high, about 30 times a second (and
 * nothing at all while it isn't listening). Pure: it's told the time.
 *
 * Nobody says how loud the desktop is turned up, so each part is measured
 * against the most there's been of it lately. The beat is found as it is in a
 * song's preview (beat.ts), but over the last ten seconds, again and again;
 * the beat that's danced to is nudged toward it, never back, so nobody jerks.
 */
import { estimateTempo } from '../beat';
export const BANDS = 64;
/** Where the middle begins, and the highs. */
const MIDS = 8;
const HIGHS = 34;
/** Rises are noted on a grid this fine (a second), this many seconds of it. */
const FPS = 30;
const SPAN = 10;
const N = FPS * SPAN;
/** How often the beat is looked for again (s), and how much there has to be to look in. */
const LOOK = 0.5;
const ENOUGH = 4;
/** Below this the desktop's silent; after so long of that (s), the room settles down. */
const HUSH = 0.0008;
const SETTLES = 1.2;
/** Not told anything for this long (s), it's as good as silence. */
const DEAF = 0.5;
/** Until a beat's been found, they dance to this. */
const GUESS = 112;
/** No steadier than this isn't a beat worth following. */
const STEADY = 0.1;
/** How far ahead of the beat to be (s): painting takes a frame or two. (Measured on previews, noting it when it's heard puts it 10 ms early by itself.) */
const LATE = 0.015;
const clamp01 = (v) => (v > 0 ? (v < 1 ? v : 1) : 0);
const wrap = (v) => v - Math.round(v);
export class DesktopEar {
    /** How strongly the room answers (1: as it does to a song of the class). */
    strength = 1;
    /** Dance this much sooner (s), for sound that comes early or late (less than none: later). */
    lead = 0;
    told = -Infinity;
    loudAt = -Infinity;
    was = new Float64Array(BANDS);
    /** Bass, middle and highs: as last told, as shown, and the most there's been lately. */
    parts = [0, 0, 0];
    /** The same, without the jitter from one time it's told to the next. */
    steady = [0, 0, 0];
    shown = [0, 0, 0];
    tops = [0, 0, 0];
    topAll = 0;
    slow = 0;
    hi = 0;
    lo = 0;
    energy = 0;
    amount = 0;
    /** How much came on at each moment: in all, and what marks the beat. */
    env = new Float64Array(N);
    marks = new Float64Array(N);
    /** The number of the newest moment, and of the first since there was quiet. */
    head = 0;
    first = 0;
    looked = -Infinity;
    bpm = GUESS;
    found = false;
    phase = 0;
    /** A moment there was a beat, by the best guess so far (s). */
    beatAt = 0;
    rival = { bpm: 0, times: 0 };
    last = -Infinity;
    get tempo() {
        return this.found ? this.bpm : null;
    }
    /** What Wallpaper Engine says, at `t` (s): left's bands, then right's. */
    hear(heard, t) {
        const gap = t - this.told;
        this.told = t;
        const side = heard.length >= BANDS * 2 ? BANDS : 0;
        const now = new Float64Array(BANDS);
        let all = 0;
        for (let i = 0; i < BANDS; i++) {
            const v = ((heard[i] || 0) + (heard[i + side] || 0)) / 2;
            now[i] = Number.isFinite(v) && v > 0 ? v : 0;
            all += now[i];
        }
        all /= BANDS;
        if (gap > 1 || gap < 0)
            this.forget(t);
        const dt = Math.min(0.2, Math.max(0.001, Number.isFinite(gap) ? gap : 1 / FPS));
        if (all > HUSH) {
            if (t - this.loudAt > SETTLES)
                this.forget(t);
            this.loudAt = t;
        }
        // Each part against the most there's been of it, which is let go of slowly.
        const mean = (a, b) => {
            let s = 0;
            for (let i = a; i < b; i++)
                s += now[i];
            return s / (b - a);
        };
        this.parts = [mean(0, MIDS), mean(MIDS, HIGHS), mean(HIGHS, BANDS)].map((v, k) => {
            this.tops[k] = Math.max(v, this.tops[k] * Math.exp(-dt / 14), HUSH);
            return clamp01(v / (0.85 * this.tops[k])) ** 1.2;
        });
        this.topAll = Math.max(all, this.topAll * Math.exp(-dt / 14), HUSH);
        // The energy: loudness over a couple of seconds, against the song's own range (as in levels.ts).
        this.slow += (all - this.slow) * (1 - Math.exp(-dt / 1.1));
        this.hi = Math.max(this.slow, this.hi * Math.exp(-dt / 40), HUSH);
        this.lo = Math.min(this.slow, this.lo + (this.hi - this.lo) * (1 - Math.exp(-dt / 40)));
        const range = clamp01(((this.hi - this.lo) / this.hi) * 1.6);
        const flat = clamp01((this.slow / this.hi - 0.3) / 0.7) * 0.75;
        this.energy = clamp01(flat + (0.1 + 0.9 * clamp01((this.slow - this.lo) / (this.hi - this.lo || 1)) - flat) * range);
        // What's come on since last time, band by band.
        let env = 0;
        let marks = 0;
        for (let i = 0; i < BANDS; i++) {
            const v = Math.log1p((40 * now[i]) / this.topAll);
            const up = Math.max(0, v - this.was[i]);
            this.was[i] = v;
            env += up;
            // (Low, middle and high count alike: off-beat hats are many bands, a kick few.)
            marks += up / (i < MIDS ? MIDS : i < HIGHS ? HIGHS - MIDS : BANDS - HIGHS);
        }
        this.note(t, env / BANDS, marks);
        if (t - this.looked >= LOOK)
            this.look(t);
    }
    forget(t) {
        this.env.fill(0);
        this.marks.fill(0);
        this.head = this.first = Math.floor(t * FPS);
        this.was.fill(0);
        this.slow = this.lo = this.hi = 0;
        this.rival = { bpm: 0, times: 0 };
    }
    /** (They don't come evenly: each is shared by the two moments it's between.) */
    note(t, env, marks) {
        const at = t * FPS;
        const i = Math.floor(at);
        for (; this.head < i + 1;) {
            this.head++;
            this.env[this.head % N] = this.marks[this.head % N] = 0;
        }
        const f = at - i;
        for (const [k, a] of [[i, 1 - f], [i + 1, f]]) {
            this.env[k % N] += env * a;
            this.marks[k % N] += marks * a;
        }
    }
    /** The last seconds, oldest first, smoothed a little; it ends at moment `head - 1`. */
    lately(ring) {
        const n = Math.min(N - 2, this.head - this.first);
        const from = this.head - n;
        const v = (k) => (k < from || k >= this.head ? 0 : ring[((k % N) + N) % N]);
        return Float64Array.from({ length: n }, (_, k) => 0.25 * v(from + k - 1) + 0.5 * v(from + k) + 0.25 * v(from + k + 1));
    }
    look(t) {
        this.looked = t;
        if (this.head - this.first < ENOUGH * FPS)
            return;
        const env = this.lately(this.env);
        const tempo = estimateTempo({ env, beatEnv: env, fps: FPS });
        if (!tempo || tempo.strength < STEADY)
            return;
        if (!this.found) {
            this.bpm = tempo.bpm;
            this.found = true;
        }
        else if (Math.abs(tempo.bpm / this.bpm - 1) < 0.04) {
            this.bpm += (tempo.bpm - this.bpm) * 0.3;
            this.rival.times = 0;
        }
        else {
            // Another tempo has to be heard a few times over; twice or half as fast, for longer: that's the same song.
            const same = Math.abs(tempo.bpm / (this.rival.bpm || 1) - 1) < 0.04;
            this.rival = { bpm: tempo.bpm, times: same ? this.rival.times + 1 : 1 };
            const oct = Math.abs(Math.log2(tempo.bpm / this.bpm));
            if (this.rival.times >= (Math.abs(oct - 1) < 0.06 ? 12 : 4)) {
                this.bpm = tempo.bpm;
                this.rival.times = 0;
            }
        }
        // Where the beats fall, going back from now: where the most has come on, the latest counting most.
        const marks = this.lately(this.marks);
        const n = marks.length;
        const period = (60 * FPS) / this.bpm;
        let best = -Infinity;
        let at = 0;
        const score = (off) => {
            let s = 0;
            for (let k = 0;; k++) {
                const x = n - 1 - off - k * period;
                if (x < 0)
                    return s;
                const i = Math.floor(x);
                s += (marks[i] + ((marks[i + 1] ?? marks[i]) - marks[i]) * (x - i)) * Math.exp((-k * period) / (FPS * 5));
            }
        };
        for (let off = 0; off < period; off += 0.25) {
            const s = score(off);
            if (s > best)
                [best, at] = [s, off];
        }
        this.beatAt = (this.head - 1 - at) / FPS;
    }
    /** What's heard at `t` (s), to be asked each frame. Null: nothing's playing. */
    now(t) {
        const dt = Math.min(0.25, Math.max(0, t - this.last));
        this.last = t;
        const near = 1 - Math.exp(-dt / 0.045);
        this.steady = this.steady.map((v, k) => v + (this.parts[k] - v) * near);
        const on = t - this.told < DEAF && t - this.loudAt < SETTLES;
        this.amount += ((on ? 1 : 0) - this.amount) * (1 - Math.exp(-dt / (on ? 0.15 : 0.5)));
        // Quick to come up, slower to fall; the bass kicks, the rest flows. (Light that followed every note would only flicker.)
        this.shown = this.shown.map((v, k) => {
            const to = on ? this.steady[k] : 0;
            const [up, down] = k ? [0.07, 0.32] : [0.025, 0.19];
            return v + (to - v) * (1 - Math.exp(-dt / (to > v ? up : down)));
        });
        // On with the beat: a little fast or slow until it's where it's been found to be.
        const rate = this.bpm / 60;
        const off = this.found ? wrap((t + LATE + this.lead - this.beatAt) * rate - this.phase) : 0;
        this.phase += dt * rate * (1 + Math.max(-0.3, Math.min(0.3, off * 1.6)));
        if (!on && this.amount < 0.02) {
            this.amount = 0;
            return null;
        }
        const as = (v) => clamp01(v * this.strength);
        return { phase: this.phase, bpm: this.bpm, amount: this.amount, bass: as(this.shown[0]), mids: as(this.shown[1]), highs: as(this.shown[2]), energy: as(this.energy) };
    }
}
