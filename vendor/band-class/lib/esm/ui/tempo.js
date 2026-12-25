/**
 * Band Class — each preview's beats, so the students bounce in time.
 *
 * No source we use gives a song's tempo, so it's heard from the 30-second
 * preview itself (beat.ts), in a worker so the animation doesn't stutter.
 * Results are kept in memory and in localStorage; songs are analysed one at
 * a time, only once someone is listening to them. An exported toy carries
 * the beats of its songs (found at export, see snapshot.ts).
 */
import { previewAudioUrl } from './media';
import { bandHost, hasWorkers, isExported } from './host';
import { analyseBeats, beatPhase } from './beat';
import { analyseLevels, levelsAt, packLevels, unpackLevels } from './levels';
export { beatPhase };
// --- the cache -----------------------------------------------------------------
// v3: beats that keep closer to the tempo (v2 slipped off the beat in more songs).
const STORE_KEY = 'wwp.band.beats.v3';
const KEEP = 300;
/** Where an exported toy keeps its songs' beats (host.exported). */
export const EXPORT_BEATS_KEY = 'music.band.beats';
export const packGrid = (g) => (g ? [g.bpm, g.beats.map((s) => Math.round(s * 1000))] : null);
const unpackGrid = (v) => (v ? { bpm: v[0], beats: v[1].map((ms) => ms / 1000) } : null);
const known = new Map((() => {
    try {
        for (const old of ['wwp.band.tempo', 'wwp.band.beats.v2'])
            localStorage.removeItem(old);
        const stored = JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}');
        return Object.entries(stored).map(([k, v]) => [k, unpackGrid(v)]);
    }
    catch {
        return [];
    }
})());
function save() {
    try {
        const entries = [...known].slice(-KEEP).map(([k, g]) => [k, packGrid(g)]);
        localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(entries)));
    }
    catch {
        /* private mode or full */
    }
}
/** Each song's levels (levels.ts), kept beside its beats: the packed string, read when first needed. */
const LEVELS_KEY = 'wwp.band.levels.v1';
const KEEP_LEVELS = 200;
/** Where an exported toy keeps its songs' levels. */
export const EXPORT_LEVELS_KEY = 'music.band.levels';
const packed = new Map((() => {
    try {
        return Object.entries(JSON.parse(localStorage.getItem(LEVELS_KEY) ?? '{}'));
    }
    catch {
        return [];
    }
})());
const opened = new Map();
function saveLevels() {
    try {
        localStorage.setItem(LEVELS_KEY, JSON.stringify(Object.fromEntries([...packed].slice(-KEEP_LEVELS))));
    }
    catch {
        /* private mode or full */
    }
}
/** A song's levels, if they're known. */
export function levelsOf(songKey) {
    seedFromExport();
    if (!opened.has(songKey)) {
        const s = packed.get(songKey);
        if (s === undefined)
            return null;
        opened.set(songKey, unpackLevels(s));
    }
    return opened.get(songKey);
}
export const packedLevelsOf = (songKey) => packed.get(songKey);
/** How loud each song's recording is (RMS over all of it; 0: couldn't be found), to even them out. */
const LOUD_KEY = 'wwp.band.loudness.v1';
const loudness = new Map((() => {
    try {
        return Object.entries(JSON.parse(localStorage.getItem(LOUD_KEY) ?? '{}'));
    }
    catch {
        return [];
    }
})());
/** Where an exported toy keeps them. */
export const EXPORT_LOUDNESS_KEY = 'music.band.loudness';
/** Null: not known (yet). */
export function loudnessOf(songKey) {
    seedFromExport();
    return loudness.get(songKey) ?? null;
}
function keepLoudness(key, rms) {
    loudness.set(key, Math.round(rms * 1e4) / 1e4);
    try {
        localStorage.setItem(LOUD_KEY, JSON.stringify(Object.fromEntries([...loudness].slice(-KEEP))));
    }
    catch {
        /* private mode or full */
    }
}
// --- analysis -----------------------------------------------------------------
let worker;
const replies = new Map();
function getWorker() {
    if (worker !== undefined)
        return worker;
    // A page that's all one file has no worker script beside it: analyse here.
    if (!hasWorkers())
        return (worker = null);
    try {
        worker = new Worker(new URL('./beat.worker.js', import.meta.url), { type: 'module' });
        worker.onmessage = (e) => {
            replies.get(e.data.key)?.(e.data);
            replies.delete(e.data.key);
        };
        worker.onerror = () => {
            // Can't load it: answer what's waiting, and analyse here from now on.
            for (const reply of replies.values())
                reply({ grid: null, levels: null });
            replies.clear();
            worker = null;
        };
    }
    catch {
        worker = null;
    }
    return worker;
}
function inWorker(key, samples, sampleRate) {
    const w = getWorker();
    if (!w)
        return Promise.resolve({ grid: analyseBeats(samples, sampleRate), levels: packLevels(analyseLevels(samples, sampleRate)) });
    return new Promise((resolve) => {
        replies.set(key, resolve);
        w.postMessage({ key, samples, sampleRate }, [samples.buffer]);
    });
}
async function analyse(songKey) {
    const r = await fetch(previewAudioUrl(songKey), { credentials: 'same-origin' });
    if (!r.ok)
        return { grid: null, levels: null };
    const bytes = await r.arrayBuffer();
    const Ctx = window.OfflineAudioContext ?? window.webkitOfflineAudioContext;
    if (!Ctx)
        return { grid: null, levels: null };
    // Decoding resamples to the context's rate; 22.05 kHz is plenty for beats.
    const buf = await new Ctx(1, 1, 22050).decodeAudioData(bytes);
    const mono = new Float32Array(buf.length);
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
        const d = buf.getChannelData(ch);
        for (let i = 0; i < d.length; i++)
            mono[i] += d[i] / buf.numberOfChannels;
    }
    let sum = 0;
    for (const x of mono)
        sum += x * x;
    // (Before the samples are handed to the worker.)
    const loud = Math.sqrt(sum / Math.max(1, mono.length));
    return { ...(await inWorker(songKey, mono, buf.sampleRate)), loud };
}
function keep(key, f) {
    known.set(key, f.grid);
    save();
    // An empty string: looked for, and there are none (so it isn't asked again).
    packed.set(key, f.levels ?? '');
    opened.delete(key);
    saveLevels();
    keepLoudness(key, f.loud ?? 0);
}
const queue = [];
const waiting = new Set();
let busy = false;
async function drain() {
    if (busy)
        return;
    busy = true;
    while (queue.length) {
        const key = queue.shift();
        let found = { grid: null, levels: null };
        let failed = false;
        try {
            found = await analyse(key);
        }
        catch {
            failed = true; // a network blip: ask again another time
        }
        waiting.delete(key);
        if (!failed)
            keep(key, found);
    }
    busy = false;
}
let seeded = false;
/** An exported toy's beats, found when it was exported. */
function seedFromExport() {
    if (seeded || !isExported())
        return;
    seeded = true;
    for (const [k, v] of Object.entries(bandHost().exported()?.extra(EXPORT_BEATS_KEY) ?? {}))
        known.set(k, unpackGrid(v));
    for (const [k, v] of Object.entries(bandHost().exported()?.extra(EXPORT_LEVELS_KEY) ?? {}))
        packed.set(k, v);
    for (const [k, v] of Object.entries(bandHost().exported()?.extra(EXPORT_LOUDNESS_KEY) ?? {}))
        loudness.set(k, v);
}
/** A song's beats if they're known; otherwise starts finding them (null until then, and when it has no steady beat). */
export function beatOf(songKey) {
    seedFromExport();
    const grid = known.get(songKey);
    // Beats found before levels (or loudness) were kept: look once more, for those.
    if (grid !== undefined && ((packed.has(songKey) && loudness.has(songKey)) || isExported()))
        return grid;
    if (typeof window === 'undefined' || waiting.has(songKey))
        return grid ?? null;
    waiting.add(songKey);
    queue.push(songKey);
    void drain();
    return grid ?? null;
}
/** A song's beats if they happen to be known (it isn't looked into). */
export const knownBeat = (songKey) => known.get(songKey) ?? null;
/** A song's beats, found now if they aren't known (for an export). Undefined when finding them failed. */
export async function findBeats(songKey) {
    if (known.has(songKey) && packed.has(songKey) && loudness.has(songKey))
        return known.get(songKey);
    try {
        const found = await analyse(songKey);
        keep(songKey, found);
        return found.grid;
    }
    catch {
        return undefined;
    }
}
// --- the audio's clock ---------------------------------------------------------
const clocks = new WeakMap();
/**
 * Where `el` is in its song now. Some browsers move currentTime on in steps
 * of tens of milliseconds; between steps this carries on by the wall clock,
 * so the bounce stays smooth.
 */
export function playhead(el) {
    const now = performance.now() / 1000;
    const t = el.currentTime;
    const c = clocks.get(el);
    if (!c || c.t !== t || el.paused) {
        clocks.set(el, { t, at: now });
        return t;
    }
    return t + Math.min(0.25, (now - c.at) * (el.playbackRate || 1));
}
/** Song `key` as it sounds at `el`'s playhead, heard at `amount`. */
export function hearingOf(el, key, amount) {
    if (el.paused || amount <= 0)
        return null;
    const grid = beatOf(key);
    const levels = levelsOf(key);
    if (!grid && !levels)
        return null;
    const at = playhead(el);
    const [bass, mids, highs, energy] = levels?.data.length ? levelsAt(levels, at) : [0.6, 0.6, 0.5, 0.6];
    return { phase: grid ? beatPhase(grid, at) : null, bpm: grid?.bpm, amount, bass, mids, highs, energy };
}
