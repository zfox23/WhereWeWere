/**
 * Band Camp — the two speakers on the stage, as they sound from where one
 * stands. A song's left side comes from the left speaker and its right side
 * from the right one, each placed in 3D (HRTF: through headphones they're out
 * there, not in one's head), with the distance and a little of the lake's
 * echo in it. One is always facing the lake, as the picture is.
 *
 * What's near stays put: the listener is the middle of the world, and the
 * speakers are moved around them (not every browser can move a listener
 * smoothly).
 */
import { SPEAKERS } from '../core/camp/ground';
/** Art px to a metre: people are about 72 px tall. */
const PX_PER_M = 42;
/** The picture squashes the ground's depth: a step away from the lake counts for more than one along it. */
const DEEP = 2.2;
/** The cones are about at one's chest (m, from the ears). */
const LOW = -0.4;
/** As loud as it gets this near (m), and how fast it falls away: never so far that it's lost. */
const NEAR_M = 4;
const FALLS = 0.4;
/** How quickly it follows whoever's walking (s). */
const GLIDE = 0.12;
/** What two speakers a little way off lose, given back. */
const MAKEUP = 1.5;
/** Where a speaker is from someone at `ear`, in metres: right, up, and behind them. */
export const fromEar = (speaker, ear) => [
    (speaker.x - ear.x) / PX_PER_M,
    LOW,
    // Never quite level with one's ears, or on top of them.
    Math.min(-0.8, ((speaker.y - ear.y) * DEEP) / PX_PER_M),
];
export class Speakers {
    ctx;
    bus;
    air;
    wet;
    panners;
    placed = false;
    /** Null where the browser can't do it: songs then play as they are. */
    static make() {
        const Ctx = window.AudioContext ?? window.webkitAudioContext;
        if (!Ctx)
            return null;
        try {
            return new Speakers(new Ctx({ latencyHint: 'playback' }));
        }
        catch {
            return null;
        }
    }
    constructor(ctx) {
        this.ctx = ctx;
        // Always two channels in: a mono recording comes from both speakers, not the left alone.
        this.bus = new GainNode(ctx, { gain: MAKEUP, channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers' });
        // The far end of the camp loses a little of the top.
        this.air = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 18_000, Q: 0.5 });
        this.wet = new GainNode(ctx, { gain: 0.1 });
        const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
        this.bus.connect(this.air).connect(split);
        this.panners = SPEAKERS.map((_, i) => {
            const p = new PannerNode(ctx, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: NEAR_M, rolloffFactor: FALLS });
            split.connect(p, i);
            p.connect(ctx.destination);
            return p;
        });
        this.air.connect(this.wet).connect(new ConvolverNode(ctx, { buffer: echo(ctx) })).connect(ctx.destination);
    }
    /** Browsers hold sound back until something's been pressed. */
    wake() {
        if (this.ctx.state !== 'running' && this.ctx.state !== 'closed')
            void this.ctx.resume().catch(() => { });
    }
    rest() {
        if (this.ctx.state === 'running')
            void this.ctx.suspend().catch(() => { });
    }
    close() {
        if (this.ctx.state !== 'closed')
            void this.ctx.close().catch(() => { });
    }
    /** Someone listens from here. */
    hear(ear) {
        const t = this.ctx.currentTime;
        const go = (p, v) => (this.placed ? p.setTargetAtTime(v, t, GLIDE) : p.setValueAtTime(v, t));
        let far = Infinity;
        SPEAKERS.forEach((s, i) => {
            const [x, y, z] = fromEar(s, ear);
            go(this.panners[i].positionX, x);
            go(this.panners[i].positionY, y);
            go(this.panners[i].positionZ, z);
            far = Math.min(far, Math.hypot(x, z));
        });
        const u = Math.min(1, far / 26);
        go(this.air.frequency, 18_000 - 11_000 * u);
        go(this.wet.gain, 0.05 + 0.13 * u);
        this.placed = true;
    }
    /** Play this through them, quiet until it's told otherwise. */
    plug(el) {
        const source = this.ctx.createMediaElementSource(el);
        const gain = new GainNode(this.ctx, { gain: 0 });
        source.connect(gain).connect(this.bus);
        return {
            volume: (v) => void gain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02),
            end: () => {
                source.disconnect();
                gain.disconnect();
            },
        };
    }
}
/** The far shore answering: a third of a second of soft noise, different in each ear, after a short wait. */
function echo(ctx) {
    const n = Math.round(ctx.sampleRate * 0.34);
    const wait = Math.round(ctx.sampleRate * 0.018);
    const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
        const d = b.getChannelData(ch);
        let soft = 0;
        for (let i = wait; i < n; i++) {
            soft += ((Math.random() * 2 - 1) - soft) * 0.35;
            d[i] = soft * (1 - (i - wait) / (n - wait)) ** 3;
        }
    }
    return b;
}
