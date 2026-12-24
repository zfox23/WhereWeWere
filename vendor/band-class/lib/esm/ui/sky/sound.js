/**
 * Band Class — what's heard on the hill: a companion's song, quietly, and
 * the night: crickets, a little wind, an owl now and then.
 */
import { SongMix, getVolume } from '../audio';
import { RATE, crickets, owl, wind } from '../campNoise';
/** How much of the volume the song gets, and the night. */
const SONG = 0.42;
const NIGHT = 0.5;
export class HillSound {
    song = new SongMix(SONG);
    ctx = null;
    out = null;
    hoot = null;
    nextHoot = 0;
    timer = null;
    start() {
        this.song.start();
        try {
            this.night();
            void this.ctx?.resume();
        }
        catch {
            // The song will do.
        }
        this.timer ??= setInterval(() => this.step(), 250);
    }
    stop() {
        this.song.stop();
        if (this.timer)
            clearInterval(this.timer);
        this.timer = null;
        void this.ctx?.suspend().catch(() => { });
    }
    destroy() {
        this.stop();
        void this.ctx?.close().catch(() => { });
        this.ctx = null;
    }
    night() {
        if (this.ctx)
            return;
        const Ctx = window.AudioContext ?? window.webkitAudioContext;
        if (!Ctx)
            return;
        const ctx = (this.ctx = new Ctx({ latencyHint: 'playback' }));
        const out = (this.out = new GainNode(ctx, { gain: 0 }));
        out.connect(ctx.destination);
        const buffer = (d) => {
            const b = ctx.createBuffer(1, d.length, RATE);
            b.getChannelData(0).set(d);
            return b;
        };
        for (const [d, gain, pan] of [[crickets(0), 0.5, -0.5], [crickets(1), 0.3, 0.6], [wind(), 0.35, 0]]) {
            const source = new AudioBufferSourceNode(ctx, { buffer: buffer(d), loop: true });
            source.connect(new GainNode(ctx, { gain })).connect(new StereoPannerNode(ctx, { pan })).connect(out);
            source.start();
        }
        this.hoot = buffer(owl());
        this.nextHoot = ctx.currentTime + 20 + Math.random() * 40;
    }
    step() {
        const { ctx, out } = this;
        if (!ctx || !out || ctx.state !== 'running')
            return;
        out.gain.setTargetAtTime(getVolume() * NIGHT, ctx.currentTime, 0.6);
        if (this.hoot && ctx.currentTime > this.nextHoot) {
            this.nextHoot = ctx.currentTime + 50 + Math.random() * 90;
            const source = new AudioBufferSourceNode(ctx, { buffer: this.hoot });
            source.connect(new GainNode(ctx, { gain: 0.25 })).connect(new StereoPannerNode(ctx, { pan: Math.random() * 1.4 - 0.7 })).connect(out);
            source.start();
        }
    }
}
