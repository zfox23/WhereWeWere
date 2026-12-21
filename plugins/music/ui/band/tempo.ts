/**
 * Band Class — each preview's tempo, so the students bounce in time.
 *
 * No source we use gives a song's BPM, so it is heard from the 30-second
 * preview itself: an onset envelope (rises in loudness, overall and in the
 * low end where the kick is), its autocorrelation for the beat period (leaning
 * toward ~120 BPM, as people tap), then the period and offset whose beats
 * land on the most onsets. Fast songs come out half-time (a bounce, not a
 * blur). Results are kept in memory and in localStorage; songs are analysed
 * one at a time, only once someone is listening to them.
 */

import { previewAudioUrl } from '../api';

export interface Beat {
  bpm: number;
  /** Seconds from the start of the preview to a beat. */
  offset: number;
}

/** Onset envelope frames per second. */
const RATE = 100;

/** Tempo and beat offset of mono `samples` at `sampleRate` (null: no steady beat to find). */
export function estimateBeat(samples: Float32Array, sampleRate: number, minBpm = 60, maxBpm = 170): Beat | null {
  const hop = Math.max(1, Math.round(sampleRate / RATE));
  const rate = sampleRate / hop; // frames per second, exactly
  const frames = Math.floor(samples.length / hop);
  if (frames < rate * 4) return null;
  // A one-pole low-pass (~150 Hz) for the kick, beside the full band.
  const a = Math.exp((-2 * Math.PI * 150) / sampleRate);
  let lp = 0;
  const full = new Float32Array(frames);
  const low = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let e = 0;
    let el = 0;
    for (let i = f * hop, end = i + hop; i < end; i++) {
      const s = samples[i];
      lp = a * lp + (1 - a) * s;
      e += s * s;
      el += lp * lp;
    }
    full[f] = Math.log1p(1000 * (e / hop));
    low[f] = Math.log1p(1000 * (el / hop));
  }
  const onset = new Float32Array(frames);
  for (let f = 1; f < frames; f++) onset[f] = Math.max(0, full[f] - full[f - 1]) + Math.max(0, low[f] - low[f - 1]);
  // Remove the local mean so steady loudness doesn't look like a beat.
  const win = 16;
  const env = new Float32Array(frames);
  let run = 0;
  for (let f = 0; f < frames; f++) {
    run += onset[f];
    if (f >= win) run -= onset[f - win];
    env[f] = Math.max(0, onset[f] - run / Math.min(f + 1, win));
  }
  let energy = 0;
  for (let f = 0; f < frames; f++) energy += env[f] * env[f];
  if (energy <= 1e-9) return null;

  const minLag = Math.floor((60 * rate) / maxBpm);
  const maxLag = Math.ceil((60 * rate) / minBpm);
  const ac = new Float32Array(maxLag * 2 + 2);
  for (let lag = 1; lag < ac.length && lag < frames; lag++) {
    let s = 0;
    for (let f = lag; f < frames; f++) s += env[f] * env[f - lag];
    ac[lag] = s / (frames - lag);
  }
  let best = -1;
  let bestScore = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = (60 * rate) / lag;
    // Twice the period should also line up; a gentle lean toward 120 BPM.
    const prior = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
    const score = (ac[lag] + 0.5 * (ac[lag * 2] ?? 0)) * prior;
    if (score > bestScore) {
      bestScore = score;
      best = lag;
    }
  }
  if (best < 0 || ac[best] <= 0) return null;
  // Then the period (to a fiftieth of a frame) and offset whose beats land
  // on the most onsets: a period a little off drifts across 30 seconds.
  const comb = (period: number, o: number) => {
    let s = 0;
    for (let t = o; t < frames; t += period) {
      const i = Math.round(t);
      s += (env[i] ?? 0) + 0.5 * ((env[i - 1] ?? 0) + (env[i + 1] ?? 0));
    }
    return s;
  };
  let period = best;
  let bestOffset = 0;
  let bestSum = -Infinity;
  for (let k = -50; k <= 50; k++) {
    const per = best + k / 50;
    for (let o = 0; o < Math.ceil(per); o++) {
      const s = comb(per, o);
      if (s > bestSum) {
        bestSum = s;
        period = per;
        bestOffset = o;
      }
    }
  }
  return { bpm: Math.round(((60 * rate) / period) * 100) / 100, offset: bestOffset / rate };
}

/** Where in the beat a song is: whole beats since its first, at `seconds` into the preview. */
export const beatPhase = (beat: Beat, seconds: number) => ((seconds - beat.offset) * beat.bpm) / 60;

// --- the cache -----------------------------------------------------------------

const STORE_KEY = 'wwp.band.tempo';
const KEEP = 400;
type Stored = Record<string, Beat | null>;

const known = new Map<string, Beat | null>(
  (() => {
    try {
      return Object.entries(JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') as Stored);
    } catch {
      return [];
    }
  })(),
);

function save() {
  try {
    const entries = [...known].slice(-KEEP);
    localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* private mode or full */
  }
}

const queue: string[] = [];
const waiting = new Set<string>();
let busy = false;

async function analyse(songKey: string): Promise<Beat | null> {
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
  return estimateBeat(mono, buf.sampleRate);
}

async function drain() {
  if (busy) return;
  busy = true;
  while (queue.length) {
    const key = queue.shift()!;
    let beat: Beat | null = null;
    let failed = false;
    try {
      beat = await analyse(key);
    } catch {
      failed = true; // a network blip: ask again another time
    }
    waiting.delete(key);
    if (!failed) {
      known.set(key, beat);
      save();
    }
    // Let the page breathe between songs.
    await new Promise((r) => setTimeout(r, 50));
  }
  busy = false;
}

/** A song's beat if it's known; otherwise starts finding it (null until then, and when it has none). */
export function beatOf(songKey: string): Beat | null {
  if (known.has(songKey)) return known.get(songKey)!;
  if (typeof window === 'undefined' || waiting.has(songKey)) return null;
  waiting.add(songKey);
  queue.push(songKey);
  void drain();
  return null;
}

/** What a sprite needs to dance: whole beats so far, and how strongly (0..1, from how loud they're heard). */
export interface Groove {
  phase: number;
  amount: number;
}
