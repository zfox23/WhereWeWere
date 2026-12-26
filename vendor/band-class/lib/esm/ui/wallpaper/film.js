/**
 * Band Class wallpapers — pictures of one, to show people: a screenshot at
 * each time of day, and a film of a whole day going by, with a song on
 * (it's not heard). They're painted a moment at a time, as a wallpaper would
 * be on a 1080p screen, however long each takes; the browser encodes the film.
 */
import { sizeIn } from '../../core/catalog';
import { TIMES, lightAt, musicOf, newVisit } from '../art/stage';
import { presentIn, wallOf } from '../arrange';
import { Crowd } from '../crowd';
import { placesFor } from '../fit';
import { viewOf } from '../look';
import { Reel } from '../painter';
import { heardOf } from '../shot';
import { Flat } from '../stack';
import { folderOf } from './export';
import { mp4 } from './mp4';
import { settingOf, wallFit } from './scene';
export const FILM = { w: 1920, h: 1080, fps: 60, seconds: 30 };
const FRAMES = FILM.fps * FILM.seconds;
/** A whole number of bars, so that it goes round without a hitch. */
const BPM = 120;
/** (Pixel art is all edges: with much less than this they smear.) */
const BITS = 16_000_000;
/** One that can be started from, this often (frames). */
const KEYS = FILM.fps * 2;
/** The sun's rays are worked out this often (frames), and blended from one to the next. */
const RAYS = 6;
/** H.264, the best there is of it first: High, Main and Baseline, each at the level that has 1080p at 60. */
const CODECS = ['avc1.64002a', 'avc1.4d002a', 'avc1.42002a'];
const configOf = (codec) => ({ codec, width: FILM.w, height: FILM.h, framerate: FILM.fps, bitrate: BITS, bitrateMode: 'variable', latencyMode: 'quality', avc: { format: 'avc' } });
/** How this browser can encode the film; null if it can't. (Pages that aren't on https, or on this very computer, aren't let.) */
export async function filmable() {
    if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined')
        return null;
    for (const codec of CODECS) {
        try {
            if ((await VideoEncoder.isConfigSupported(configOf(codec))).supported)
                return configOf(codec);
        }
        catch {
            /* not that one */
        }
    }
    return null;
}
/** How a drum sounds, 1 as it's hit (`f` 0, or 1 for the next): it comes up over a few frames, not in one, or the whole sky would flash with it. */
const hit = (f) => (f > 0.8 ? ((f - 0.8) / 0.2) ** 2 * (3 - (2 * (f - 0.8)) / 0.2) : (1 - f / 0.8) ** 2);
/** The song in the film, `t` seconds in: it swells and dies down, and ends as it began. */
export function songAt(t) {
    const beats = (t * BPM) / 60;
    const round = (times, from = 0) => Math.sin((2 * Math.PI * times * t) / FILM.seconds + from);
    return { phase: beats, bpm: BPM, amount: 1, bass: 0.4 + 0.35 * hit(beats % 1), mids: 0.6 + 0.2 * round(4), highs: 0.4 + 0.25 * hit((beats * 2) % 1), energy: 0.72 + 0.12 * round(2, -1) };
}
/** What there is to photograph: the room as it's to be painted, and how it is at any moment. (What flows in it goes on from one moment to the next: ask for each once, in order.) */
export function sitting(s) {
    const { scale, out } = wallFit(FILM.w, FILM.h, 1, s.frame, wallOf(s.kit));
    const crowd = new Crowd();
    crowd.be(s.kit, s.cast.filter((p) => !p.at).map((p) => p.key), null, sizeIn(s.kit));
    crowd.step(out, 0, 0, true);
    const pinned = s.cast.flatMap((p) => (p.at ? [[p.key, p.at]] : []));
    const visit = newVisit();
    const view = { ...viewOf(out, 0), fine: placesFor(scale) };
    const at = (hour, song, clock) => ({ kind: 'room', hour, music: heardOf(musicOf(song, clock, {}, visit.flow)), poked: {}, who: presentIn(crowd.here, pinned, null), view });
    return {
        setting: settingOf(s, out),
        camera: { ox: out.view.ox, oy: out.view.oy, pan: 0, scale },
        /** At a time of day, in full swing. */
        still: (hour) => at(hour, { phase: 16.05, bpm: BPM, amount: 1, bass: 0.75, mids: 0.7, highs: 0.7, energy: 0.8 }, 40),
        /** At a frame of the film, which starts at the hour the wallpaper does. */
        frame: (i) => at((s.hour + (i / FRAMES) * TIMES.length) % TIMES.length, songAt(i / FILM.fps), 40 + i / FILM.fps),
    };
}
const bytesOf = (b) => (ArrayBuffer.isView(b) ? new Uint8Array(b.buffer, b.byteOffset, b.byteLength) : new Uint8Array(b)).slice();
const PRIMARIES = { bt709: 1, bt470bg: 5, smpte170m: 6 };
const TRANSFER = { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 };
/** (Never 'rgb', whatever an encoder says: H.264 has been turned into something else, and read as that it would come out green.) */
const MATRIX = { bt709: 1, bt470bg: 5, smpte170m: 6 };
/** How a film's colours are to be read, as an MP4 says it; undefined if the encoder doesn't say. */
function colourOf(c) {
    const [primaries, transfer, matrix] = [PRIMARIES[c?.primaries ?? ''], TRANSFER[c?.transfer ?? ''], MATRIX[c?.matrix ?? '']];
    return primaries === undefined || transfer === undefined || matrix === undefined ? undefined : { primaries, transfer, matrix, full: !!c?.fullRange };
}
/** Takes frames one after another, and makes a film of them. */
class Camera {
    encoder;
    samples = [];
    about = null;
    colour;
    failed = null;
    constructor(config) {
        this.encoder = new VideoEncoder({
            output: (chunk, meta) => {
                const data = new Uint8Array(chunk.byteLength);
                chunk.copyTo(data);
                this.samples.push({ data, key: chunk.type === 'key', frame: Math.round((chunk.timestamp * FILM.fps) / 1e6) });
                const c = meta?.decoderConfig;
                if (c?.description && !this.about)
                    [this.about, this.colour] = [bytesOf(c.description), colourOf(c.colorSpace)];
            },
            error: (e) => void (this.failed = e),
        });
        this.encoder.configure(config);
    }
    async take(canvas, i) {
        // (No further ahead of it than a few frames: they're 8 MB each.)
        while (!this.failed && this.encoder.encodeQueueSize > 4)
            await new Promise((r) => {
                const timer = setTimeout(r, 200);
                this.encoder.addEventListener('dequeue', () => (clearTimeout(timer), r()), { once: true });
            });
        if (this.failed)
            throw this.failed;
        const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FILM.fps), duration: Math.round(1e6 / FILM.fps) });
        this.encoder.encode(frame, { keyFrame: i % KEYS === 0 });
        frame.close();
    }
    async develop() {
        await this.encoder.flush();
        if (this.failed)
            throw this.failed;
        if (!this.about || this.samples.length !== FRAMES)
            throw new Error('The video didn’t come out whole');
        return mp4({ w: FILM.w, h: FILM.h, fps: FILM.fps, about: this.about, colour: this.colour, samples: this.samples });
    }
    end() {
        if (this.encoder.state !== 'closed')
            this.encoder.close();
    }
}
/** Where they go: beside the wallpaper, not in it, or they'd be sent along with it to the Workshop. */
export const albumOf = (s) => `${folderOf(s)}-pictures`;
/** Four screenshots, or the film, or both. `progress`: how much of the film is done, 0..1. */
export async function albumFor(s, { screenshots, film: filmed, signal, progress }) {
    const config = filmed ? await filmable() : null;
    if (filmed && !config)
        throw new Error('This browser can’t make the video');
    const { setting, camera: where, still } = sitting(s);
    const reel = new Reel();
    const flat = new Flat();
    let camera = null;
    try {
        // (Whatever's being waited for is let go of, too.)
        signal.addEventListener('abort', () => reel.end(), { once: true });
        signal.throwIfAborted();
        const canvas = document.createElement('canvas');
        [canvas.width, canvas.height] = [FILM.w, FILM.h];
        const g = canvas.getContext('2d', { alpha: false });
        await reel.set(setting);
        /** Ask for a moment, and put it together when it's come. */
        const ask = (shot) => {
            const asked = reel.frame(shot);
            asked.catch(() => { }); // (Whoever waits for it is told.)
            return { shot, asked };
        };
        const show = async ({ shot, asked }, rays) => {
            const { sets } = await asked;
            for (const q of sets)
                flat.take(q.time, q.still, q.sheets, q.slots);
            const { from, to, k } = lightAt(TIMES[0], shot.hour);
            flat.draw(g, { from, to: k > 0 ? to : null, k }, where, rays, sets.find((q) => q.rays !== undefined)?.rays ?? 1);
        };
        const byTime = (f) => new Map(f.sets.map((q) => [q.time, q.sheets]));
        const files = [];
        if (screenshots)
            for (const [hour, time] of TIMES.entries()) {
                const now = ask(still(hour));
                const rays = byTime(await reel.rays(now.shot));
                await show(now, new Map([...rays].map(([t, was]) => [t, { was, next: was, u: 0 }])));
                const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
                if (!blob)
                    throw new Error('A screenshot couldn’t be saved');
                files.push({ path: `${albumOf(s)}/${hour + 1} ${time}.png`, bytes: new Uint8Array(await blob.arrayBuffer()) });
                signal.throwIfAborted();
            }
        if (!config)
            return files;
        camera = new Camera(config);
        /** The rays are worked out ahead of when they're wanted, by a worker of their own. */
        const sun = sitting(s);
        const raysAt = (i) => {
            const asked = reel.rays(sun.frame(i)).then(byTime);
            asked.catch(() => { });
            return asked;
        };
        const film = sitting(s);
        // (A frame first: see `Reel`.)
        let ahead = ask(film.frame(0));
        let was = await raysAt(0);
        let coming = raysAt(RAYS);
        let next = await coming;
        coming = raysAt(RAYS * 2);
        for (let i = 0; i < FRAMES; i++) {
            const now = ahead;
            // (The next one's painted while this one's put together.)
            if (i + 1 < FRAMES)
                ahead = ask(film.frame(i + 1));
            if (i && i % RAYS === 0) {
                [was, next] = [next, await coming];
                coming = raysAt(i + RAYS * 2);
            }
            // (An hour that's only just begun to show, or has all but gone, has them at one end only.)
            const turning = new Map([...new Set([...was.keys(), ...next.keys()])].map((t) => [t, { was: was.get(t) ?? next.get(t), next: next.get(t) ?? was.get(t), u: (i % RAYS) / RAYS }]));
            await show(now, turning);
            await camera.take(canvas, i);
            signal.throwIfAborted();
            progress((i + 1) / FRAMES);
        }
        files.push({ path: `${albumOf(s)}/A whole day.mp4`, bytes: await camera.develop() });
        return files;
    }
    catch (e) {
        signal.throwIfAborted();
        throw e;
    }
    finally {
        camera?.end();
        flat.clear();
        reel.end();
    }
}
