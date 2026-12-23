/**
 * Band Camp — the two speakers on the stage, as they sound from where one
 * stands. A song's left side comes from the left speaker and its right side
 * from the right one, each placed in 3D (ears.ts), with the distance and a little of the lake's
 * echo in it. One is always facing the lake, as the picture is.
 *
 * What's near stays put: the listener is the middle of the world, and the
 * speakers are moved around them (not every browser can move a listener
 * smoothly).
 */
import { SPEAKERS } from '../core/camp/ground';
import { Placed } from './ears';
/** Art px to a metre: people are about 72 px tall. */
const PX_PER_M = 42;
/** The picture squashes the ground's depth: a step away from the lake counts for more than one along it. */
const DEEP = 2.2;
/** The cones are about at one's chest (m, from the ears). */
const LOW = -0.4;
/** As loud as it gets this near (m), and how fast it falls away: never so far that it's lost. */
const NEAR_M = 4;
const FALLS = 0.55;
/** Crisp up to here (m); by the far end of the camp, there's hardly any top left. */
const CRISP_M = 4.5;
const FAR_M = 20;
const OPEN_HZ = 18_000;
const FAR_HZ = 1_100;
/** How quickly it follows whoever's walking (s). */
const GLIDE = 0.12;
/** Both speakers reach both ears, near enough together to add up: so each is turned down. */
const EACH = 0.72;
/** A browser's limiter makes everything louder by itself; this takes that back. */
const UNDO = 0.68;
/** Nothing comes out louder than this (1: as loud as can be, past which it crackles). */
export const CEILING = 0.97;
/** Where a speaker is from someone at `ear`, in metres: right, up, and behind them. */
export const fromEar = (speaker, ear) => [
    (speaker.x - ear.x) / PX_PER_M,
    LOW,
    // Never quite level with one's ears, or on top of them.
    Math.min(-0.8, ((speaker.y - ear.y) * DEEP) / PX_PER_M),
];
/**
 * How music sounds `m` metres from the stage: the air and the trees take the
 * top off it (`cut`: what's above this, Hz), so the bass seems to carry
 * (`bass`: how much is given to it, dB), and more of it comes by way of the
 * far shore (`echo`).
 */
export function fromAfar(m) {
    const u = Math.max(0, Math.min(1, (m - CRISP_M) / (FAR_M - CRISP_M)));
    return { cut: OPEN_HZ * (FAR_HZ / OPEN_HZ) ** u, bass: 3.5 * u, echo: 0.05 + 0.33 * u };
}
export class Speakers {
    ctx;
    /** Everything heard at the camp goes out by here. */
    out;
    bus;
    air;
    bass;
    wet;
    placedAt;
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
        // Both speakers reach both ears, and there's clapping and the rest on top: hold the peaks down, so that a drum hit by the
        // stage never goes past full. (A limiter first; what's too quick for it is rounded off.)
        this.out = new GainNode(ctx, { gain: 1 });
        const limit = new DynamicsCompressorNode(ctx, { threshold: -7, knee: 5, ratio: 20, attack: 0.002, release: 0.16 });
        const cap = new WaveShaperNode(ctx, { curve: rounded() });
        this.out.connect(limit).connect(new GainNode(ctx, { gain: UNDO })).connect(cap).connect(ctx.destination);
        // Always two channels in: a mono recording comes from both speakers, not the left alone.
        this.bus = new GainNode(ctx, { gain: EACH, channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers' });
        this.air = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: OPEN_HZ, Q: 0.5 });
        this.bass = new BiquadFilterNode(ctx, { type: 'lowshelf', frequency: 140, gain: 0 });
        this.wet = new GainNode(ctx, { gain: 0.1 });
        const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
        this.bus.connect(this.air).connect(this.bass).connect(split);
        this.placedAt = SPEAKERS.map((_, i) => {
            const p = new Placed(ctx, this.out, NEAR_M, FALLS);
            split.connect(p.input, i);
            return p;
        });
        this.bass.connect(this.wet).connect(new ConvolverNode(ctx, { buffer: echo(ctx) })).connect(this.out);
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
            const place = fromEar(s, ear);
            const [x, , z] = place;
            this.placedAt[i].at(place, GLIDE);
            far = Math.min(far, Math.hypot(x, z));
        });
        const { cut, bass, echo: wet } = fromAfar(far);
        go(this.air.frequency, cut);
        go(this.bass.gain, bass);
        go(this.wet.gain, wet);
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
/** Leaves sound as it is up to seven tenths of full, and bends what's over that in under the ceiling. */
export function rounded(n = 2049) {
    const c = new Float32Array(n);
    const straight = 0.7;
    for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1;
        const a = Math.abs(x);
        // (Its ends are what anything past full comes out as.)
        const over = (a - straight) / (1 - straight);
        c[i] = Math.sign(x) * (a <= straight ? a : straight + (CEILING - straight) * (over - over ** 3 / 3) * 1.5);
    }
    return c;
}
/** The far shore and the hills answering: soft noise, different in each ear, after the time it takes to get there and back; and once more, fainter. */
function echo(ctx) {
    const n = Math.round(ctx.sampleRate * 1.5);
    const wait = Math.round(ctx.sampleRate * 0.09);
    const again = Math.round(ctx.sampleRate * 0.42);
    const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
        const d = b.getChannelData(ch);
        let soft = 0;
        for (let i = wait; i < n; i++) {
            soft += ((Math.random() * 2 - 1) - soft) * 0.35;
            d[i] = soft * ((1 - (i - wait) / (n - wait)) ** 5 + (i > again ? 0.4 * (1 - (i - again) / (n - again)) ** 4 : 0));
        }
    }
    return b;
}
