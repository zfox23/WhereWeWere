/**
 * Band Class — the classroom's sound. Each student plays their top song's
 * preview; where the cursor is sets the mix: the nearest few students, louder
 * the closer they are, and only one student when the cursor is right on them.
 * Volumes glide, so moving around crossfades.
 *
 * Browsers only play sound after a click, so it starts from a button; whether
 * the user wants sound is remembered.
 */

import { previewAudioUrl } from '../api';

const SOUND_KEY = 'wwp.band.sound';

export const soundWanted = (): boolean => {
  try {
    return localStorage.getItem(SOUND_KEY) === 'on';
  } catch {
    return false;
  }
};
export const rememberSound = (on: boolean) => {
  try {
    localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
  } catch {
    /* private mode */
  }
};

export interface Point {
  id: string;
  x: number;
  y: number;
}

/**
 * How loud each student is with the cursor at `cursor` (null: off the room).
 * `solo`: the student right under the cursor, heard alone. `radius`: how far
 * a student carries (same units as the points).
 */
export function mixWeights(points: Point[], cursor: { x: number; y: number } | null, solo: string | null, radius: number, voices = 3): Map<string, number> {
  const out = new Map<string, number>();
  if (solo) {
    out.set(solo, 1);
    return out;
  }
  if (!cursor || points.length === 0) return out;
  const near = points
    .map((p) => ({ id: p.id, d: Math.hypot(p.x - cursor.x, p.y - cursor.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, voices);
  const raw = near.map((n) => ({ id: n.id, w: 1 / (1 + (n.d / radius) ** 2) }));
  const sum = raw.reduce((s, r) => s + r.w, 0);
  // The loudest is at most full volume; together they never clip past 1.
  const scale = sum > 1 ? 1 / sum : 1;
  for (const r of raw) if (r.w * scale > 0.02) out.set(r.id, Math.min(1, r.w * scale));
  return out;
}

export class ClassAudio {
  private els = new Map<string, HTMLAudioElement>();
  private target = new Map<string, number>();
  private level = new Map<string, number>();
  private songs = new Map<string, string>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private on = false;

  /** Which song each student plays (song_key; students without one stay silent). */
  setSongs(songs: Map<string, string>) {
    this.songs = songs;
    for (const [id, el] of this.els) {
      const key = songs.get(id);
      if (!key || !el.src.endsWith(previewAudioUrl(key))) {
        el.pause();
        this.els.delete(id);
        this.level.delete(id);
      }
    }
  }

  get playing() {
    return this.on;
  }

  start() {
    this.on = true;
    if (!this.timer) this.timer = setInterval(() => this.step(), 50);
  }

  stop() {
    this.on = false;
    for (const el of this.els.values()) el.pause();
    this.level.clear();
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  setTargets(weights: Map<string, number>) {
    this.target = weights;
  }

  destroy() {
    this.stop();
    for (const el of this.els.values()) el.src = '';
    this.els.clear();
  }

  private element(id: string): HTMLAudioElement | null {
    let el = this.els.get(id);
    if (el) return el;
    const key = this.songs.get(id);
    if (!key) return null;
    el = new Audio(previewAudioUrl(key));
    el.loop = true;
    el.preload = 'auto';
    el.volume = 0;
    this.els.set(id, el);
    return el;
  }

  private step() {
    if (!this.on) return;
    const ids = new Set([...this.target.keys(), ...this.level.keys()]);
    for (const id of ids) {
      const goal = this.target.get(id) ?? 0;
      const now = this.level.get(id) ?? 0;
      const next = now + Math.sign(goal - now) * Math.min(Math.abs(goal - now), 0.06);
      const el = next > 0.001 ? this.element(id) : this.els.get(id);
      if (!el) continue;
      el.volume = Math.max(0, Math.min(1, next));
      if (next > 0.001) {
        this.level.set(id, next);
        if (el.paused) el.play().catch(() => {});
      } else {
        this.level.delete(id);
        if (!el.paused) el.pause();
      }
    }
  }
}

/** One preview at a time, for play buttons. */
let single: { el: HTMLAudioElement; key: string; onEnd: () => void } | null = null;

export function playPreview(songKey: string, onEnd: () => void): void {
  stopPreview();
  const el = new Audio(previewAudioUrl(songKey));
  el.addEventListener('ended', () => {
    if (single?.el === el) single = null;
    onEnd();
  });
  single = { el, key: songKey, onEnd };
  el.play().catch(() => {
    if (single?.el === el) single = null;
    onEnd();
  });
}

export function stopPreview(): void {
  if (!single) return;
  const { el, onEnd } = single;
  single = null;
  el.pause();
  el.src = '';
  onEnd();
}

export const previewPlaying = () => single?.key ?? null;
