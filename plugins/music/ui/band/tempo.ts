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

export { beatPhase, type BeatGrid };

/** What a sprite needs to dance: whole beats so far, and how strongly (0..1, from how loud it's heard). */
export interface Groove {
  phase: number;
  amount: number;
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

// --- analysis -----------------------------------------------------------------

let worker: Worker | null | undefined;
const replies = new Map<string, (g: BeatGrid | null) => void>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  // An exported file has no worker script beside it: analyse here.
  if (isToyExport()) return (worker = null);
  try {
    worker = new Worker(new URL('./beat.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ key: string; grid: BeatGrid | null }>) => {
      replies.get(e.data.key)?.(e.data.grid);
      replies.delete(e.data.key);
    };
    worker.onerror = () => {
      // Can't load it: answer what's waiting, and analyse here from now on.
      for (const reply of replies.values()) reply(null);
      replies.clear();
      worker = null;
    };
  } catch {
    worker = null;
  }
  return worker;
}

function inWorker(key: string, samples: Float32Array, sampleRate: number): Promise<BeatGrid | null> {
  const w = getWorker();
  if (!w) return Promise.resolve(analyseBeats(samples, sampleRate));
  return new Promise((resolve) => {
    replies.set(key, resolve);
    w.postMessage({ key, samples, sampleRate }, [samples.buffer]);
  });
}

async function analyse(songKey: string): Promise<BeatGrid | null> {
  const r = await fetch(previewAudioUrl(songKey), { credentials: 'same-origin' });
  if (!r.ok) return null;
  const bytes = await r.arrayBuffer();
  const Ctx = window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!Ctx) return null;
  // Decoding resamples to the context's rate; 22.05 kHz is plenty for beats.
  const buf = await new Ctx(1, 1, 22050).decodeAudioData(bytes);
  const mono = new Float32Array(buf.length);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) mono[i] += d[i] / buf.numberOfChannels;
  }
  return inWorker(songKey, mono, buf.sampleRate);
}

const queue: string[] = [];
const waiting = new Set<string>();
let busy = false;

async function drain() {
  if (busy) return;
  busy = true;
  while (queue.length) {
    const key = queue.shift()!;
    let grid: BeatGrid | null = null;
    let failed = false;
    try {
      grid = await analyse(key);
    } catch {
      failed = true; // a network blip: ask again another time
    }
    waiting.delete(key);
    if (!failed) {
      known.set(key, grid);
      save();
    }
  }
  busy = false;
}

let seeded = false;
/** An exported toy's beats, found when it was exported. */
function seedFromExport() {
  if (seeded) return;
  seeded = true;
  for (const [k, v] of Object.entries(toyExportExtra<StoredGrids>(EXPORT_BEATS_KEY) ?? {})) known.set(k, unpackGrid(v));
}

/** A song's beats if they're known; otherwise starts finding them (null until then, and when it has no steady beat). */
export function beatOf(songKey: string): BeatGrid | null {
  seedFromExport();
  if (known.has(songKey)) return known.get(songKey)!;
  if (typeof window === 'undefined' || waiting.has(songKey)) return null;
  waiting.add(songKey);
  queue.push(songKey);
  void drain();
  return null;
}

/** A song's beats, found now if they aren't known (for an export). Undefined when finding them failed. */
export async function findBeats(songKey: string): Promise<BeatGrid | null | undefined> {
  if (known.has(songKey)) return known.get(songKey)!;
  try {
    const grid = await analyse(songKey);
    known.set(songKey, grid);
    save();
    return grid;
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
