/**
 * Band Class — takes the previews (model.ts) of a room as it's been arranged:
 * photos at any hour, and films, in which everyone dances to a song that isn't
 * heard. They're painted a moment at a time, as the room would be on a screen of
 * that size, however long each takes; the browser encodes the films.
 */
import { sizeIn } from '../../core/catalog';
import { TIMES, lightAt, musicOf, newVisit } from '../art/stage';
import { presentIn } from '../arrange';
import { Crowd } from '../crowd';
import { placesFor } from '../fit';
import { Reel } from '../painter';
import { heardOf } from '../shot';
import { Flat } from '../stack';
import { settingOf } from '../wallpaper/scene';
import { bitrateOf, fileName, framedIn, hourName, paintedOf, panned, raysEvery, stageOf, timingOf } from './model';
import { mp4 } from './mp4';
/** H.264's levels: the most there can be in a frame, and in a second, in blocks of 16×16. */
const LEVELS = [[40, 8192, 245_760], [42, 8704, 522_240], [51, 36_864, 983_040], [52, 36_864, 2_073_600], [60, 139_264, 4_177_920], [62, 139_264, 16_711_680]];
/** Ways to encode one, the best first: High, Main and Baseline, at the lowest level that has room for it. */
export function codecsFor({ w, h, film }) {
    const blocks = Math.ceil(w / 16) * Math.ceil(h / 16);
    const [level] = LEVELS.find(([, frame, second]) => blocks <= frame && blocks * film.fps <= second) ?? LEVELS[LEVELS.length - 1];
    return ['6400', '4d00', '4200'].map((profile) => `avc1.${profile}${level.toString(16)}`);
}
/** How this browser can encode one; null if it can't. (Pages that aren't on https, or on this very computer, aren't let.) */
export async function filmable(p, bitrate) {
    if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined')
        return null;
    for (const codec of codecsFor(p)) {
        // (With a size to keep to, evenly: bursts are what would go over it.)
        const config = { codec, width: p.w, height: p.h, framerate: p.film.fps, bitrate, bitrateMode: p.film.most ? 'constant' : 'variable', latencyMode: 'quality', avc: { format: 'avc' } };
        try {
            if ((await VideoEncoder.isConfigSupported(config)).supported)
                return config;
        }
        catch {
            /* not that one */
        }
    }
    return null;
}
/** How a drum sounds, 1 as it's hit (`f` 0, or 1 for the next): it comes up over a few frames, not in one, or the whole sky would flash with it. */
const hit = (f) => (f > 0.8 ? ((f - 0.8) / 0.2) ** 2 * (3 - (2 * (f - 0.8)) / 0.2) : (1 - f / 0.8) ** 2);
/** The song in a film, `t` seconds in (or, less than nothing, before it): it starts on a beat, and swells and dies down a few times. */
export function songAt(t, seconds, { bpm, lively }) {
    // (A few bars in already, so that there's something before the first.)
    const beats = 16 + (t * bpm) / 60;
    // (About every seven seconds and every fifteen, so that it ends as it began.)
    const round = (every, from = 0) => Math.sin((2 * Math.PI * Math.max(1, Math.round(seconds / every)) * t) / seconds + from);
    const k = 0.25 + lively * 0.94;
    return { phase: beats, bpm, amount: 1, bass: k * (0.4 + 0.35 * hit(beats % 1)), mids: k * (0.6 + 0.2 * round(7.5)), highs: k * (0.4 + 0.25 * hit((beats * 2) % 1)), energy: k * (0.72 + 0.12 * round(15, -1)) };
}
/** The whole of a room there is to frame, for people to stand in the middle of, wherever the camera is. */
export function stageLook(kit, far = false) {
    const [s, near] = [stageOf(kit, far), stageOf(kit)];
    return { view: { w: s.w, h: s.h, ox: s.ox, oy: s.oy }, world: s, free: { from: -near.ox, to: near.w - near.ox }, reach: 0 };
}
/** How many times as large it's put together, and then made smaller: where there isn't a whole number of px to one of the room's, or some of those would come out larger than others. */
const finerOf = (px) => (Number.isInteger(px) ? 1 : 2);
/** A little more than is seen is painted, so that there's none missing at the edges between one of the room's px and the next. */
const SPARE = 4;
/** A preview of a room, and how it is at any moment. (What flows in it goes on from one moment to the next: ask for each once, in order.) */
export function sitting(s, p, crop, song) {
    const f = framedIn(p, s.kit, crop);
    const crowd = new Crowd();
    crowd.be(s.kit, s.cast.filter((q) => !q.at).map((q) => q.key), null, sizeIn(s.kit));
    crowd.step(stageLook(s.kit), 0, 0, true);
    const who = presentIn(crowd.here, s.cast.flatMap((q) => (q.at ? [[q.key, q.at]] : [])), null);
    const visit = newVisit();
    const fine = placesFor(f.px * finerOf(f.px));
    const at = (hour, heard, clock, pan = 0, y = f.y) => ({
        shot: { kind: 'room', hour, music: heardOf(musicOf(heard, clock, {}, visit.flow)), poked: {}, who, view: { w: f.cols + SPARE * 2, h: f.rows + SPARE * 2, ox: SPARE - f.x, oy: SPARE - Math.round(y), pan: Math.round(pan), fine } },
        aim: { ox: -f.x, oy: -y, pan, scale: f.px },
    });
    const { film } = p;
    const { frames: n, seconds, days, bpm } = timingOf(film, song.bpm);
    const tune = { ...song, bpm };
    return {
        /** At an hour, in full swing. */
        still: (hour) => at(hour, { phase: 16.05, bpm: 120, amount: 1, bass: 0.75, mids: 0.7, highs: 0.7, energy: 0.8 }, 40),
        /** At a frame of the film; or before it (from -1 down), or after, in one that loops. */
        frame: (i) => {
            const u = film.loop ? i / n : n > 1 ? i / (n - 1) : 0.5;
            const along = (panned(u, film.loop) - 0.5) * (film.pan === 'left' || film.pan === 'up' ? -1 : 1);
            const hour = (film.from + (i / n) * days * TIMES.length) % TIMES.length;
            return at((hour + TIMES.length) % TIMES.length, songAt(i / film.fps, seconds, tune), 40 + i / film.fps, along * f.panX || 0, f.y + along * f.panY);
        },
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
    config;
    fps;
    encoder;
    samples = [];
    about = null;
    colour;
    failed = null;
    constructor(config, fps) {
        this.config = config;
        this.fps = fps;
        this.encoder = new VideoEncoder({
            output: (chunk, meta) => {
                const data = new Uint8Array(chunk.byteLength);
                chunk.copyTo(data);
                this.samples.push({ data, key: chunk.type === 'key', frame: Math.round((chunk.timestamp * fps) / 1e6) });
                const c = meta?.decoderConfig;
                if (c?.description && !this.about)
                    [this.about, this.colour] = [bytesOf(c.description), colourOf(c.colorSpace)];
            },
            error: (e) => void (this.failed = e),
        });
        this.encoder.configure(config);
    }
    async take(canvas, i) {
        // (No further ahead of it than a few frames: they're 8 MB each, or 33.)
        while (!this.failed && this.encoder.encodeQueueSize > 4)
            await new Promise((r) => {
                const timer = setTimeout(r, 200);
                this.encoder.addEventListener('dequeue', () => (clearTimeout(timer), r()), { once: true });
            });
        if (this.failed)
            throw this.failed;
        const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / this.fps), duration: Math.round(1e6 / this.fps) });
        // (One that can be started from every two seconds.)
        this.encoder.encode(frame, { keyFrame: i % (this.fps * 2) === 0 });
        frame.close();
    }
    async develop(n) {
        await this.encoder.flush();
        if (this.failed)
            throw this.failed;
        if (!this.about || this.samples.length !== n)
            throw new Error('The video didn’t come out whole');
        return mp4({ w: this.config.width, h: this.config.height, fps: this.fps, about: this.about, colour: this.colour, samples: this.samples });
    }
    end() {
        if (this.encoder.state !== 'closed')
            this.encoder.close();
    }
}
export const folderFor = (kit) => `band-class-${kit}-previews`;
/** The files of each preview, by name: a room, what it is, and the hour. (Two of the same name are numbered.) */
function namer(kit) {
    const used = new Set();
    return (name, end) => {
        let n = 1;
        const path = () => `${folderFor(kit)}/${fileName(`${kit} ${name}`)}${n > 1 ? ` ${n}` : ''}.${end}`;
        while (used.has(path()))
            n++;
        used.add(path());
        return path();
    };
}
/** Take all of these of a room. `progress`: how much of it is done, 0..1, and what's being taken. */
export async function takePreviews(s, list, song, { signal, progress }) {
    // (One of the photos counts as 30 frames of film.)
    const PHOTO = 30;
    const all = list.reduce((n, { preview: p }) => n + (p.photos ? p.hours.length * PHOTO : 0) + (p.video ? paintedOf(p.film, song.bpm) : 0), 0);
    let done = 0;
    const files = [];
    const notes = [];
    const nameOf = namer(s.kit);
    const reel = new Reel();
    let flat = new Flat();
    /** Without the graphics chip: once it has failed. */
    let soft = false;
    let camera = null;
    try {
        // (Whatever's being waited for is let go of, too.)
        signal.addEventListener('abort', () => reel.end(), { once: true });
        signal.throwIfAborted();
        /** It's painted once for all of them, they're of the one room; and again for those that are further out than that. */
        let painted = null;
        const paint = async (far) => {
            if (painted === far)
                return;
            painted = far;
            flat.clear();
            await reel.set(settingOf(s, stageLook(s.kit, far)));
        };
        const ordered = list.map((q) => ({ ...q, framed: framedIn(q.preview, s.kit, q.crop) })).sort((a, b) => Number(a.framed.far) - Number(b.framed.far));
        /** Something to put a picture together on. */
        const easel = (w, h) => {
            const el = document.createElement('canvas');
            [el.width, el.height] = [w, h];
            return [el, el.getContext('2d', { alpha: false, willReadFrequently: soft })];
        };
        /** One that's `finer`. */
        let large = null;
        /** Ask for a moment, and put it together when it's come. */
        const ask = (m) => {
            const asked = reel.frame(m.shot);
            asked.catch(() => { }); // (Whoever waits for it is told.)
            return { ...m, asked };
        };
        const show = async (g, { shot, aim, asked }, rays, later = []) => {
            const { sets } = await asked;
            for (const q of sets)
                flat.take(q.time, q.still, q.sheets, q.slots);
            const { from, to, k } = lightAt(TIMES[0], shot.hour);
            const finer = finerOf(aim.scale);
            const { width, height } = g.canvas;
            if (finer > 1 && (large?.canvas.width !== width * finer || large.canvas.height !== height * finer))
                [, large] = easel(width * finer, height * finer);
            const on = finer > 1 ? large : g;
            flat.draw(on, { from, to: k > 0 ? to : null, k }, { ...aim, scale: aim.scale * finer }, rays, sets.find((q) => q.rays !== undefined)?.rays ?? 1, later);
            if (on === g)
                return;
            // (Each px of it is the mean of four.)
            g.imageSmoothingEnabled = true;
            g.drawImage(on.canvas, 0, 0, width, height);
        };
        /** The rays at a moment, in place of those before it: only those that have changed come. */
        const raysAt = async (m, before) => {
            const asked = reel.rays(m.shot);
            return new Map([...(await before), ...(await asked).sets.map((q) => [q.time, q.sheets])]);
        };
        for (const { preview: p, crop, framed } of ordered) {
            await paint(framed.far);
            let [canvas, g] = easel(p.w, p.h);
            if (p.photos)
                for (const hour of p.hours) {
                    progress(done / all, `${p.name}, ${hourName(hour)}`);
                    reel.afresh();
                    const now = ask(sitting(s, p, crop, song).still(hour));
                    const rays = await raysAt(now, new Map());
                    await show(g, now, new Map([...rays].map(([t, was]) => [t, { was, next: was, u: 0 }])));
                    const blob = await new Promise((r) => canvas.toBlob(r, `image/${p.format}`, 0.94));
                    if (!blob)
                        throw new Error('A photo couldn’t be saved');
                    files.push({ path: nameOf(`${p.name} ${hourName(hour)}`, p.format === 'jpeg' ? 'jpg' : 'png'), bytes: new Uint8Array(await blob.arrayBuffer()) });
                    signal.throwIfAborted();
                    done += PHOTO;
                }
            if (!p.video)
                continue;
            const { frames: n, blend } = timingOf(p.film, song.bpm);
            const every = raysEvery(p.film.fps);
            /** The film from a frame on (`from`), one after another: each asked for, then shown. */
            const running = (from) => {
                // The rays are worked out ten times a second, ahead of when they're wanted, by a worker of their own, and blended between.
                const [film, sun] = [sitting(s, p, crop, song), sitting(s, p, crop, song)];
                const asked = new Map();
                const light = (i, before) => {
                    // (All of them each time: what's changed is counted from the last that were asked for, and those may have been another's.)
                    reel.afresh();
                    const got = raysAt(sun.frame(i), before);
                    got.catch(() => { });
                    return got;
                };
                let was = new Map();
                let next = new Map();
                let coming = null;
                const it = {
                    /** What it has of rays just now, for whoever else draws meanwhile to leave be. */
                    turning: [],
                    /** It went by, but isn't to be painted. */
                    skip(i) {
                        film.frame(i);
                        if (i % every === 0)
                            sun.frame(i);
                    },
                    ask(i) {
                        if (!asked.has(i))
                            asked.set(i, ask(film.frame(i)));
                    },
                    async show(g, i, others = []) {
                        const at = i - from;
                        const now = asked.get(i);
                        asked.delete(i);
                        if (!coming) {
                            was = await light(i, was);
                            next = await light(i + every, was);
                            coming = light(i + every * 2, next);
                        }
                        else if (at % every === 0) {
                            [was, next] = [next, await coming];
                            coming = light(i + every * 2, next);
                        }
                        // (An hour that's only just begun to show has them at one end only.)
                        const turning = new Map([...next].map(([t, l]) => [t, { was: was.get(t) ?? l, next: l, u: (at % every) / every }]));
                        it.turning = [...turning.values()];
                        await show(g, now, turning, others);
                    },
                };
                return it;
            };
            const roll = async (config) => {
                camera = new Camera(config, p.film.fps);
                const film = running(0);
                // In one that loops, what comes before the beginning is filmed as well, while the end is, to end up as.
                const lead = blend ? running(-blend) : null;
                // (What flows had been flowing for as long, by the first frame.)
                for (let i = -blend; i < 0; i++)
                    film.skip(i);
                const [under, b] = blend ? easel(p.w, p.h) : [null, null];
                for (let i = 0; i < n; i++) {
                    const j = i - n;
                    // (In the order they'll be drawn in; and the next one's painted while these are put together.)
                    film.ask(i);
                    if (j >= -blend)
                        lead?.ask(j);
                    if (i + 1 < n)
                        film.ask(i + 1);
                    await film.show(g, i, lead?.turning);
                    if (lead && b && under && j >= -blend) {
                        await lead.show(b, j, film.turning);
                        const k = (j + blend + 1) / (blend + 1);
                        g.globalAlpha = k * k * (3 - 2 * k);
                        g.drawImage(under, 0, 0);
                        g.globalAlpha = 1;
                    }
                    await camera.take(canvas, i);
                    signal.throwIfAborted();
                    progress((done + i + Math.max(0, j + blend)) / all, `${p.name}, the video`);
                }
                const bytes = await camera.develop(n);
                camera.end();
                return bytes;
            };
            const bitrate = bitrateOf(p, song.bpm);
            const config = await filmable(p, bitrate);
            if (!config) {
                notes.push(`This browser can’t make a video of ${p.w}×${p.h} at ${p.film.fps} frames a second (${p.name}).`);
                done += n + blend;
                continue;
            }
            let bytes;
            try {
                bytes = await roll(config);
            }
            catch (e) {
                // A graphics chip with a lot to do now and then can't hand a frame over. Once more, from its beginning, without it.
                signal.throwIfAborted();
                if (soft)
                    throw e;
                soft = true;
                camera?.end();
                flat.clear();
                flat = new Flat(document, soft);
                reel.anew();
                [canvas, g] = easel(p.w, p.h);
                large = null;
                bytes = await roll({ ...config, hardwareAcceleration: 'prefer-software' });
            }
            const most = p.film.most * 1e6;
            if (most && bytes.length > most) {
                // Encoders don't keep to what they're told exactly: once more, with that much less.
                const again = await filmable(p, Math.round(bitrate * (most / bytes.length) * 0.93));
                if (again)
                    bytes = await roll(again);
                if (bytes.length > most)
                    notes.push(`${p.name}’s video came out at ${(bytes.length / 1e6).toFixed(1)} MB, over the ${p.film.most} MB you asked for. A shorter or smaller one would fit.`);
            }
            files.push({ path: nameOf(p.name, 'mp4'), bytes });
            done += n + blend;
        }
        return { files, notes };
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
