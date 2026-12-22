/**
 * Band Class — how strong a preview's bass, middle and high parts are
 * through time, and how intense each part of the song is (pure: runs in the
 * worker, at export, and in tests). The rooms move to these: speakers to the
 * bass, windows and fires to the middle, sparkle and lights to the highs, and
 * the whole show to the energy.
 */

/** Levels per second. */
export const LEVEL_FPS = 12;

export interface Levels {
  /** Frames × [bass, mids, highs, energy], each 0..1. */
  data: Float32Array;
}

/** A second-order filter (RBJ cookbook). */
function biquad(kind: 'low' | 'high', freq: number, rate: number): (x: number) => number {
  const w = (2 * Math.PI * Math.min(freq, rate * 0.45)) / rate;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / 1.414;
  const a0 = 1 + alpha;
  const b1 = (kind === 'low' ? 1 - cos : -(1 + cos)) / a0;
  const b0 = (kind === 'low' ? (1 - cos) / 2 : (1 + cos) / 2) / a0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return (x) => {
    const y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}

const percentile = (v: Float64Array, q: number) => {
  const s = Float64Array.from(v).sort();
  return s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? 0;
};
const clamp01 = (v: number) => (v > 0 ? (v < 1 ? v : 1) : 0);

export function analyseLevels(samples: Float32Array, rate: number): Levels {
  const hop = rate / LEVEL_FPS;
  const n = Math.max(1, Math.floor(samples.length / hop));
  const low = biquad('low', 160, rate);
  const midLow = biquad('low', 2600, rate);
  const midHigh = biquad('high', 300, rate);
  const high = biquad('high', 4500, rate);
  const bands = [new Float64Array(n), new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  for (let f = 0; f < n; f++) {
    const from = Math.floor(f * hop);
    const to = Math.min(samples.length, Math.floor((f + 1) * hop));
    const sum = [0, 0, 0, 0];
    for (let i = from; i < to; i++) {
      const x = samples[i];
      sum[0] += low(x) ** 2;
      sum[1] += midLow(midHigh(x)) ** 2;
      sum[2] += high(x) ** 2;
      sum[3] += x * x;
    }
    for (let b = 0; b < 4; b++) bands[b][f] = Math.sqrt(sum[b] / Math.max(1, to - from));
  }
  const data = new Float32Array(n * 4);
  const silent = percentile(bands[3], 0.95) < 1e-4;
  if (silent) return { data };
  for (let b = 0; b < 3; b++) {
    const top = percentile(bands[b], 0.95) || 1;
    for (let f = 0; f < n; f++) data[f * 4 + b] = clamp01(bands[b][f] / top) ** 1.2;
  }
  // Energy: loudness over about two seconds, against the song's own range.
  // A song that's loud throughout stays high; one with quiet and loud parts uses the whole scale.
  const half = LEVEL_FPS;
  const slow = new Float64Array(n);
  for (let f = 0; f < n; f++) {
    let s = 0;
    let k = 0;
    for (let i = Math.max(0, f - half); i <= Math.min(n - 1, f + half); i++) {
      s += bands[3][i];
      k++;
    }
    slow[f] = s / k;
  }
  const hi = percentile(slow, 0.95) || 1;
  const lo = percentile(slow, 0.05);
  const range = clamp01(((hi - lo) / hi) * 1.6);
  for (let f = 0; f < n; f++) {
    const flat = clamp01((slow[f] / hi - 0.3) / 0.7) * 0.75;
    const spread = clamp01((slow[f] - lo) / (hi - lo || 1));
    data[f * 4 + 3] = clamp01(flat + (0.1 + 0.9 * spread - flat) * range);
  }
  return { data };
}

/** The levels `seconds` in, between frames smoothly: [bass, mids, highs, energy]. */
export function levelsAt(l: Levels, seconds: number): [number, number, number, number] {
  const n = l.data.length / 4;
  if (n === 0) return [0, 0, 0, 0];
  const x = Math.max(0, Math.min(n - 1, seconds * LEVEL_FPS - 0.5));
  const i = Math.floor(x);
  const j = Math.min(n - 1, i + 1);
  const f = x - i;
  const at = (b: number) => l.data[i * 4 + b] * (1 - f) + l.data[j * 4 + b] * f;
  return [at(0), at(1), at(2), at(3)];
}

// One character per value (64 steps), so a song is about 1.4 kB.
const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export const packLevels = (l: Levels): string => Array.from(l.data, (v) => CHARS[Math.round(clamp01(v) * 63)]).join('');
export function unpackLevels(s: unknown): Levels | null {
  if (typeof s !== 'string' || s.length % 4) return null;
  const data = new Float32Array(s.length);
  for (let i = 0; i < s.length; i++) data[i] = Math.max(0, CHARS.indexOf(s[i])) / 63;
  return { data };
}
