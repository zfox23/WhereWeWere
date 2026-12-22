/**
 * Band Class — each preview's beats, so the students bounce in time.
 *
 * No source we use gives a song's tempo, so it's heard from the 30-second
 * preview itself (beat.ts), in a worker so the animation doesn't stutter.
 * Results are kept in memory and in localStorage; songs are analysed one at
 * a time, only once someone is listening to them. An exported toy carries
 * the beats of its songs (found at export, see snapshot.ts).
 */

import { previewAudioUrl } from '../api';
import { isToyExport, toyExportExtra } from '../../../../client/src/toyExport/mode';
import { analyseBeats, beatPhase, type BeatGrid } from './beat';
import { analyseLevels, levelsAt, packLevels, unpackLevels, type Levels } from './levels';

export { beatPhase, type BeatGrid };

/** What a sprite needs to dance: whole beats so far, and how strongly (0..1, from how loud it's heard). */
export interface Groove {
  phase: number;
  amount: number;
}

/** A song as it sounds this moment: its beat (null without a steady one), and how strong its parts are, 0..1. */
export interface Hearing {
  phase: number | null;
  amount: number;
  bass: number;
  mids: number;
  highs: number;
  /** How intense this part of the song is, over a couple of seconds. */
  energy: number;
}

// --- the cache -----------------------------------------------------------------

// v2: beat times (v1 kept one tempo and offset, from an earlier analysis).
const STORE_KEY = 'wwp.band.beats.v2';
const KEEP = 300;
/** Stored compactly: BPM, then beat times in milliseconds. */
export type StoredGrids = Record<string, [number, number[]] | null>;
type Stored = StoredGrids;
/** Where an exported toy keeps its songs' beats (toyExportExtra). */
export const EXPORT_BEATS_KEY = 'music.band.beats';

export const packGrid = (g: BeatGrid | null): [number, number[]] | null => (g ? [g.bpm, g.beats.map((s) => Math.round(s * 1000))] : null);
const unpackGrid = (v: [number, number[]] | null): BeatGrid | null => (v ? { bpm: v[0], beats: v[1].map((ms) => ms / 1000) } : null);

const known = new Map<string, BeatGrid | null>(
  (() => {
    try {
      localStorage.removeItem('wwp.band.tempo');
      const stored = JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') as Stored;
      return Object.entries(stored).map(([k, v]) => [k, unpackGrid(v)] as const);
    } catch {
      return [];
    }
  })(),
);

function save() {
  try {
    const entries = [...known].slice(-KEEP).map(([k, g]) => [k, packGrid(g)]);
    localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* private mode or full */
  }
}

/** Each song's levels (levels.ts), kept beside its beats: the packed string, read when first needed. */
const LEVELS_KEY = 'wwp.band.levels.v1';
const KEEP_LEVELS = 200;
/** Where an exported toy keeps its songs' levels. */
export const EXPORT_LEVELS_KEY = 'music.band.levels';
export type StoredLevels = Record<string, string>;

const packed = new Map<string, string>(
  (() => {
    try {
      return Object.entries(JSON.parse(localStorage.getItem(LEVELS_KEY) ?? '{}') as StoredLevels);
    } catch {
      return [];
    }
  })(),
);
const opened = new Map<string, Levels | null>();

function saveLevels() {
  try {
    localStorage.setItem(LEVELS_KEY, JSON.stringify(Object.fromEntries([...packed].slice(-KEEP_LEVELS))));
  } catch {
    /* private mode or full */
  }
}

/** A song's levels, if they're known. */
export function levelsOf(songKey: string): Levels | null {
  seedFromExport();
  if (!opened.has(songKey)) {
    const s = packed.get(songKey);
    if (s === undefined) return null;
    opened.set(songKey, unpackLevels(s));
  }
  return opened.get(songKey)!;
}
export const packedLevelsOf = (songKey: string): string | undefined => packed.get(songKey);

// --- analysis -----------------------------------------------------------------

let worker: Worker | null | undefined;
interface Found {
  grid: BeatGrid | null;
  levels: string | null;
}
const replies = new Map<string, (f: Found) => void>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  // An exported file has no worker script beside it: analyse here.
  if (isToyExport()) return (worker = null);
  try {
    worker = new Worker(new URL('./beat.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<Found & { key: string }>) => {
      replies.get(e.data.key)?.(e.data);
      replies.delete(e.data.key);
    };
    worker.onerror = () => {
      // Can't load it: answer what's waiting, and analyse here from now on.
      for (const reply of replies.values()) reply({ grid: null, levels: null });
      replies.clear();
      worker = null;
    };
  } catch {
    worker = null;
  }
  return worker;
}

function inWorker(key: string, samples: Float32Array, sampleRate: number): Promise<Found> {
  const w = getWorker();
  if (!w) return Promise.resolve({ grid: analyseBeats(samples, sampleRate), levels: packLevels(analyseLevels(samples, sampleRate)) });
  return new Promise((resolve) => {
    replies.set(key, resolve);
    w.postMessage({ key, samples, sampleRate }, [samples.buffer]);
  });
}

async function analyse(songKey: string): Promise<Found> {
  const r = await fetch(previewAudioUrl(songKey), { credentials: 'same-origin' });
  if (!r.ok) return { grid: null, levels: null };
  const bytes = await r.arrayBuffer();
  const Ctx = window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!Ctx) return { grid: null, levels: null };
  // Decoding resamples to the context's rate; 22.05 kHz is plenty for beats.
  const buf = await new Ctx(1, 1, 22050).decodeAudioData(bytes);
  const mono = new Float32Array(buf.length);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) mono[i] += d[i] / buf.numberOfChannels;
  }
  return inWorker(songKey, mono, buf.sampleRate);
}

function keep(key: string, f: Found) {
  known.set(key, f.grid);
  save();
  // An empty string: looked for, and there are none (so it isn't asked again).
  packed.set(key, f.levels ?? '');
  opened.delete(key);
  saveLevels();
}

const queue: string[] = [];
const waiting = new Set<string>();
let busy = false;

async function drain() {
  if (busy) return;
  busy = true;
  while (queue.length) {
    const key = queue.shift()!;
    let found: Found = { grid: null, levels: null };
    let failed = false;
    try {
      found = await analyse(key);
    } catch {
      failed = true; // a network blip: ask again another time
    }
    waiting.delete(key);
    if (!failed) keep(key, found);
  }
  busy = false;
}

let seeded = false;
/** An exported toy's beats, found when it was exported. */
function seedFromExport() {
  if (seeded) return;
  seeded = true;
  for (const [k, v] of Object.entries(toyExportExtra<StoredGrids>(EXPORT_BEATS_KEY) ?? {})) known.set(k, unpackGrid(v));
  for (const [k, v] of Object.entries(toyExportExtra<StoredLevels>(EXPORT_LEVELS_KEY) ?? {})) packed.set(k, v);
}

/** A song's beats if they're known; otherwise starts finding them (null until then, and when it has no steady beat). */
export function beatOf(songKey: string): BeatGrid | null {
  seedFromExport();
  const grid = known.get(songKey);
  // Beats found before levels were kept: look once more, for the levels.
  if (grid !== undefined && (packed.has(songKey) || isToyExport())) return grid;
  if (typeof window === 'undefined' || waiting.has(songKey)) return grid ?? null;
  waiting.add(songKey);
  queue.push(songKey);
  void drain();
  return grid ?? null;
}

/** A song's beats, found now if they aren't known (for an export). Undefined when finding them failed. */
export async function findBeats(songKey: string): Promise<BeatGrid | null | undefined> {
  if (known.has(songKey) && packed.has(songKey)) return known.get(songKey)!;
  try {
    const found = await analyse(songKey);
    keep(songKey, found);
    return found.grid;
  } catch {
    return undefined;
  }
}

// --- the audio's clock ---------------------------------------------------------

const clocks = new WeakMap<HTMLMediaElement, { t: number; at: number }>();

/**
 * Where `el` is in its song now. Some browsers move currentTime on in steps
 * of tens of milliseconds; between steps this carries on by the wall clock,
 * so the bounce stays smooth.
 */
export function playhead(el: HTMLMediaElement): number {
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
export function hearingOf(el: HTMLMediaElement, key: string, amount: number): Hearing | null {
  if (el.paused || amount <= 0) return null;
  const grid = beatOf(key);
  const levels = levelsOf(key);
  if (!grid && !levels) return null;
  const at = playhead(el);
  const [bass, mids, highs, energy] = levels?.data.length ? levelsAt(levels, at) : [0.6, 0.6, 0.5, 0.6];
  return { phase: grid ? beatPhase(grid, at) : null, amount, bass, mids, highs, energy };
}
