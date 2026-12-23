/**
 * Band Camp — what else there is to hear besides the music, each from where
 * it is: the fire, the lake, the woods, birds and crickets by the hour, a few
 * people clapping, whoever's talking, and the steps of whoever's being
 * walked. It keeps under the song, and comes up a little when there isn't one.
 */
import { FIRE, JETTY, SHORE, SPOTS, STAGE } from '../core/camp/ground';
import { RATE, applause, birds, crickets, fire, owl, step, water, wind } from './campNoise';
import { fromEar } from './speakers';
/** How much of it is left under a song. */
const UNDER = 0.6;
/** All of it, against the music. */
const LOUD = 0.75;
/** They put a foot down about this often (px). */
const STRIDE = 12.5;
const spot = (id) => {
    const [x, y] = SPOTS.find((s) => s.id === id).at;
    return { x, y };
};
/** Where birds sit: the trees by the cabins, and the woods. */
const TREES = [{ x: 12, y: 150 }, { x: 252, y: 150 }, { x: 1130, y: 150 }, { x: 1190, y: 140 }, { x: 1250, y: 150 }];
/** What's underfoot. */
export function footing(x, y) {
    if (y < SHORE + 6 && x > JETTY.x && x < JETTY.x + JETTY.w)
        return 'wood';
    if (y > STAGE.y - 3 && y < STAGE.y + STAGE.h && x > STAGE.x && x < STAGE.x + STAGE.w)
        return 'wood';
    return y < SHORE + 10 ? 'sand' : 'grass';
}
/** Someone's voice: always the same one. Its pitch (Hz), and how big they sound. */
export function voiceOf(key) {
    let h = 7;
    for (const c of key)
        h = Math.imul(h, 31) + c.charCodeAt(0);
    const u = ((h ^ (h >>> 15)) >>> 0) % 1000;
    return { hz: 115 * 2 ** (u / 700), size: 0.88 + ((u * 7) % 100) / 330 };
}
/** Vowels: the two hums that make each. */
const VOWELS = [[730, 1090], [530, 1840], [390, 1990], [570, 840], [440, 1020], [640, 1190]];
/** How a line would be said, without its words: for each syllable when (s), how long, which vowel, and how high (1: as usual). */
export function babble(text) {
    const out = [];
    const asks = text.trimEnd().endsWith('?');
    const words = text.split(/\s+/).filter((w) => /\p{L}/u.test(w)).slice(0, 14);
    let at = 0.05;
    words.forEach((w, i) => {
        const n = Math.max(1, Math.min(4, (w.match(/[aeiouy]+/gi) ?? [w]).length));
        for (let k = 0; k < n; k++) {
            const c = w.charCodeAt((k * 2) % w.length) + k;
            const lasts = 0.09 + (c % 5) * 0.014;
            // It falls along the line; a question goes up at the end.
            const u = i / Math.max(1, words.length - 1);
            out.push({ at, lasts, vowel: c % VOWELS.length, high: 1.12 - 0.2 * u + ((c % 7) - 3) * 0.022 + (asks && i === words.length - 1 ? 0.35 : 0) });
            at += lasts + 0.025;
        }
        at += /[,.;:!?…—]$/.test(w) ? 0.2 : 0.045;
    });
    return out;
}
export class Soundscape {
    ctx;
    out;
    loops = new Map();
    kept = new Map();
    /** What's still to be made: one at a time, so that nothing stutters. */
    toMake;
    songs = [];
    nextBird = 0;
    nextOwl = 0;
    said = '';
    hush = null;
    walked = null;
    steps = 0;
    constructor(ctx) {
        this.ctx = ctx;
        this.out = new GainNode(ctx, { gain: 0 });
        this.out.connect(ctx.destination);
        this.toMake = [
            () => this.loop('water', water(), 7),
            () => this.loop('fire', fire(), 1.6, 'HRTF'),
            () => this.loop('wind', wind(), 5),
            () => this.loop('crickets0', crickets(0), 4),
            () => this.loop('crickets1', crickets(1), 4),
            () => void (this.songs = birds().map((d) => this.buffer(d))),
            () => this.keep('owl', owl()),
            ...['grass', 'sand', 'wood'].map((on) => () => [0, 1, 2].forEach((n) => this.keep(`${on}${n}`, step(on, n)))),
            () => this.keep('few', applause(5)),
            () => this.keep('some', applause(11)),
            () => this.keep('many', applause(22)),
        ];
    }
    buffer(d) {
        const b = this.ctx.createBuffer(1, d.length, RATE);
        b.getChannelData(0).set(d);
        return b;
    }
    keep(name, d) {
        this.kept.set(name, this.buffer(d));
    }
    /** `near`: as loud as it gets this near (m). */
    at(near, model = 'equalpower', falls = 1) {
        const p = new PannerNode(this.ctx, { panningModel: model, distanceModel: 'inverse', refDistance: near, rolloffFactor: falls });
        p.connect(this.out);
        return p;
    }
    loop(name, d, near, model) {
        const source = new AudioBufferSourceNode(this.ctx, { buffer: this.buffer(d), loop: true });
        const gain = new GainNode(this.ctx, { gain: 0 });
        const panner = this.at(near, model);
        source.connect(gain).connect(panner);
        source.start();
        this.loops.set(name, { gain, panner });
    }
    put(p, at, ear, now = false) {
        const t = this.ctx.currentTime;
        fromEar(at, ear).forEach((v, i) => {
            const param = [p.positionX, p.positionY, p.positionZ][i];
            if (now)
                param.setValueAtTime(v, t);
            else
                param.setTargetAtTime(v, t, 0.12);
        });
    }
    play(b, at, ear, loud, near, rate = 1) {
        if (!b)
            return;
        const source = new AudioBufferSourceNode(this.ctx, { buffer: b, playbackRate: rate });
        const gain = new GainNode(this.ctx, { gain: loud });
        const panner = this.at(near);
        this.put(panner, at, ear, true);
        source.connect(gain).connect(panner);
        source.onended = () => panner.disconnect();
        source.start();
    }
    /** As things are now. `level`: the volume, 0–1; `music`: how strongly a song is playing, 0–1. */
    tick(s, ear, level, music) {
        if (this.ctx.state !== 'running')
            return;
        this.toMake.shift()?.();
        const t = this.ctx.currentTime;
        this.out.gain.setTargetAtTime(level * LOUD * (1 - (1 - UNDER) * music), t, 0.3);
        const set = (name, at, gain) => {
            const l = this.loops.get(name);
            if (!l)
                return;
            l.gain.gain.setTargetAtTime(gain, t, 0.4);
            this.put(l.panner, at, ear);
        };
        const near = (id, over) => Math.max(0, 1 - Math.abs(ear.x - spot(id).x) / over);
        // The lake's all along the back; there's more to hear of it on the jetty, and among the canoes.
        set('water', { x: ear.x, y: SHORE - 20 }, 0.22 + 0.4 * Math.max(near('jetty', 260), near('canoes', 220)));
        set('fire', { x: FIRE[0], y: FIRE[1] }, s.fire ? 0.8 : 0);
        set('wind', { x: 1200, y: 170 }, 0.6);
        const chirp = { dawn: 0.12, day: 0, dusk: 0.6, night: 0.9 }[s.time];
        set('crickets0', { x: 210, y: 282 }, chirp);
        set('crickets1', { x: 880, y: 285 }, chirp * 0.8);
        this.wildlife(s.time, ear, t);
        this.speak(s, ear, t);
        this.walk(s, ear);
    }
    wildlife(time, ear, t) {
        const tree = () => TREES[Math.floor(Math.random() * TREES.length)];
        const wait = { dawn: 2.2, day: 6, dusk: 14, night: Infinity }[time];
        if (t >= this.nextBird && this.songs.length) {
            if (this.nextBird && Number.isFinite(wait))
                this.play(this.songs[Math.floor(Math.random() * this.songs.length)], tree(), ear, 0.35, 6, 0.92 + Math.random() * 0.16);
            this.nextBird = t + (Number.isFinite(wait) ? wait * (0.4 + Math.random() * 1.3) : 5);
        }
        if (t >= this.nextOwl) {
            if (this.nextOwl && (time === 'night' || time === 'dusk'))
                this.play(this.kept.get('owl'), TREES[2 + Math.floor(Math.random() * 3)], ear, 0.5, 8);
            this.nextOwl = t + 25 + Math.random() * 50;
        }
    }
    /** The song's over: those by the stage clap. */
    applaud(crowd, ear) {
        if (this.ctx.state !== 'running')
            return;
        this.play(this.kept.get(crowd < 2 ? 'few' : crowd < 5 ? 'some' : 'many'), { x: STAGE.x + STAGE.w / 2, y: 262 }, ear, crowd ? 0.8 : 0.5, 4);
    }
    speak(s, ear, t) {
        const id = s.talking && s.talking.text !== '…' ? `${s.talking.key}|${s.talking.text}` : '';
        if (id === this.said)
            return;
        this.said = id;
        this.hush?.();
        this.hush = null;
        if (!id || !s.talking)
            return;
        const { hz, size } = voiceOf(s.talking.key);
        const said = babble(s.talking.text);
        if (!said.length)
            return;
        const last = said[said.length - 1];
        const voice = new OscillatorNode(this.ctx, { type: 'sawtooth', frequency: hz });
        const mouth = new GainNode(this.ctx, { gain: 0 });
        const hums = [0, 1].map(() => new BiquadFilterNode(this.ctx, { type: 'bandpass', Q: 6 }));
        const loud = new GainNode(this.ctx, { gain: 0.42 });
        const panner = this.at(2.5, 'HRTF');
        this.put(panner, s.talking, ear, true);
        for (const h of hums)
            voice.connect(h).connect(mouth);
        mouth.connect(loud).connect(panner);
        for (const { at, lasts, vowel, high } of said) {
            const from = t + at;
            voice.frequency.setTargetAtTime(hz * high, from, 0.03);
            hums.forEach((h, i) => h.frequency.setTargetAtTime(VOWELS[vowel][i] * size, from, 0.018));
            mouth.gain.setTargetAtTime(1, from, 0.014);
            mouth.gain.setTargetAtTime(0, from + lasts * 0.7, 0.022);
        }
        voice.onended = () => panner.disconnect();
        voice.start(t);
        voice.stop(t + last.at + last.lasts + 0.2);
        this.hush = () => {
            const at = this.ctx.currentTime;
            loud.gain.setTargetAtTime(0, at, 0.03);
            voice.stop(at + 0.2);
        };
    }
    walk({ walker }, ear) {
        const was = this.walked;
        if (!walker)
            return void (this.walked = null);
        const moved = was ? Math.hypot(walker.x - was.x, walker.y - was.y) : 0;
        // (Someone else is being walked now, or they've been put elsewhere.)
        const since = was && moved < 40 && walker.walking ? was.since + moved : STRIDE * 0.6;
        this.walked = { x: walker.x, y: walker.y, since };
        if (since < STRIDE)
            return;
        this.walked.since = since % STRIDE;
        this.play(this.kept.get(`${footing(walker.x, walker.y)}${this.steps++ % 3}`), walker, ear, 0.4, 3, 0.94 + Math.random() * 0.12);
    }
    close() {
        this.hush?.();
        this.out.disconnect();
    }
}
