/**
 * The 3D timeline's soundtrack: each calendar week's most-played song (a
 * 30-second preview, looped) plays while the camera is in that week.
 *
 * - Weeks run Monday to Sunday, local time.
 * - Mixing follows the camera's position: within FADE_MS either side of a
 *   week boundary, the two weeks' songs crossfade (equal power), so halfway
 *   across the boundary both play equally, and stopping holds the blend.
 * - Each preview loops, fading in at its start and out at its end.
 *
 * Played through Web Audio (gain per song), which works on phones too
 * (iOS ignores an audio element's volume). Previews come from this server,
 * so they're same-origin and can be decoded.
 */

import { music, previewAudioUrl, type WeekSong } from '../../../../plugins/music/ui/api';

/** How far either side of a week boundary the crossfade reaches. */
export const FADE_MS = 12 * 3_600_000;
/** A preview's fade in at its start and out at its end (seconds). */
const LOOP_FADE_IN = 1;
const LOOP_FADE_OUT = 1.5;
/** How quickly gains follow their targets (seconds; smooths the per-frame steps). */
const GAIN_SMOOTHING = 0.05;
/** Decoded previews kept at once. */
const MAX_BUFFERS = 8;

/** Local Monday 00:00 at or before `ms`. */
export function weekStartOf(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** The Monday a week after `weekStart` (local, so DST weeks are right). */
export function nextWeekStart(weekStart: number): number {
  const d = new Date(weekStart);
  d.setDate(d.getDate() + 7);
  return d.getTime();
}

/** The Monday a week before `weekStart`. */
export function previousWeekStart(weekStart: number): number {
  const d = new Date(weekStart);
  d.setDate(d.getDate() - 7);
  return d.getTime();
}

export interface WeekWeight {
  week: number;
  weight: number;
}

/**
 * How loud each week's song is with the camera at `ms`: just its own week's
 * away from boundaries; near one, both sides', crossfading with the position.
 */
export function weekMix(ms: number): WeekWeight[] {
  const week = weekStartOf(ms);
  const next = nextWeekStart(week);
  const fade = (boundary: number, before: number, after: number): WeekWeight[] => {
    const x = (ms - (boundary - FADE_MS)) / (2 * FADE_MS);
    return [
      { week: before, weight: Math.cos((x * Math.PI) / 2) },
      { week: after, weight: Math.sin((x * Math.PI) / 2) },
    ];
  };
  if (ms - week < FADE_MS) return fade(week, previousWeekStart(week), week);
  if (next - ms < FADE_MS) return fade(next, week, next);
  return [{ week, weight: 1 }];
}

/** A looping preview's loudness at `position` seconds into its `duration`: fading in at the start, out at the end. */
export function loopEnvelope(position: number, duration: number): number {
  const t = Math.max(0, Math.min(1, position / LOOP_FADE_IN, (duration - position) / LOOP_FADE_OUT));
  return t * t * (3 - 2 * t);
}

export interface NowPlaying {
  song: WeekSong;
  /** How loud it is in the mix (0..1). */
  weight: number;
}

interface Deck {
  source: AudioBufferSourceNode;
  gain: GainNode;
  startedAt: number;
  duration: number;
  /** When it last had a part in the mix (context seconds), to stop it once silent a while. */
  heardAt: number;
}

/**
 * Plays the weeks' songs for wherever the camera is (see the top of this
 * file). Call `unlock` from a tap (browsers only start audio in response to
 * one), then `tick` every frame with the camera's moment.
 */
export class SoundtrackPlayer {
  private ctx: AudioContext | null = null;
  private songs = new Map<number, WeekSong | null | 'loading'>();
  private buffers = new Map<string, AudioBuffer | null | 'loading'>();
  private decks = new Map<string, Deck>();
  private playing: NowPlaying[] = [];

  constructor(
    private loadSong: (from: number, to: number) => Promise<WeekSong | null> = music.weekSong,
    private loadAudio: (songKey: string) => Promise<ArrayBuffer> = (key) => fetch(previewAudioUrl(key)).then((r) => {
      if (!r.ok) throw new Error(`Preview ${r.status}`);
      return r.arrayBuffer();
    }),
  ) {}

  /** Start (or resume) audio: must run inside a tap's handler. */
  unlock() {
    if (!this.ctx) this.ctx = new AudioContext();
    void this.ctx.resume().catch(() => {});
  }

  get running(): boolean {
    return this.ctx?.state === 'running';
  }

  /** Fade everything out and pause the audio. */
  pause() {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const deck of this.decks.values()) deck.gain.gain.setTargetAtTime(0, ctx.currentTime, GAIN_SMOOTHING);
    this.playing = [];
    setTimeout(() => {
      if (this.playing.length === 0) void ctx.suspend().catch(() => {});
    }, 400);
  }

  /** The songs in the mix now, loudest first. */
  nowPlaying(): NowPlaying[] {
    return this.playing;
  }

  /** Mix for the camera at `camTime`, loading what's needed (and the weeks either side). */
  tick(camTime: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const week = weekStartOf(camTime);
    for (const w of [week, previousWeekStart(week), nextWeekStart(week)]) this.song(w);

    // How loud each song should be: weeks with the same song add up.
    const loudness = new Map<string, { song: WeekSong; weight: number }>();
    for (const { week: w, weight } of weekMix(camTime)) {
      const song = this.song(w);
      if (!song?.preview || weight <= 0) continue;
      const held = loudness.get(song.songKey);
      loudness.set(song.songKey, { song, weight: Math.min(1, (held?.weight ?? 0) + weight) });
    }

    const now = ctx.currentTime;
    const playing: NowPlaying[] = [];
    for (const [key, { song, weight }] of loudness) {
      const buffer = this.buffer(key);
      if (!buffer) continue;
      const deck = this.decks.get(key) ?? this.startDeck(ctx, key, buffer);
      const position = (now - deck.startedAt) % deck.duration;
      deck.gain.gain.setTargetAtTime(weight * loopEnvelope(position, deck.duration), now, GAIN_SMOOTHING);
      deck.heardAt = now;
      if (weight > 0.02) playing.push({ song, weight });
    }
    for (const [key, deck] of this.decks) {
      if (loudness.has(key) && this.buffers.get(key)) continue;
      deck.gain.gain.setTargetAtTime(0, now, GAIN_SMOOTHING);
      if (now - deck.heardAt > 1) this.stopDeck(key, deck);
    }
    this.playing = playing.sort((a, b) => b.weight - a.weight);
  }

  /** Stop and free everything. */
  dispose() {
    for (const [key, deck] of this.decks) this.stopDeck(key, deck);
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  /** A week's song, once loaded (starting the load the first time it's asked for). */
  private song(week: number): WeekSong | null {
    const held = this.songs.get(week);
    if (held === undefined) {
      this.songs.set(week, 'loading');
      this.loadSong(week, nextWeekStart(week))
        .then((song) => this.songs.set(week, song))
        .catch(() => this.songs.delete(week));
      return null;
    }
    return held === 'loading' ? null : held;
  }

  /** A song's decoded preview, once loaded (starting the load the first time). */
  private buffer(songKey: string): AudioBuffer | null {
    const held = this.buffers.get(songKey);
    if (held !== undefined) {
      // Most recently used last, so the oldest is dropped first.
      this.buffers.delete(songKey);
      this.buffers.set(songKey, held);
      return held === 'loading' ? null : held;
    }
    const ctx = this.ctx;
    if (!ctx) return null;
    this.buffers.set(songKey, 'loading');
    this.loadAudio(songKey)
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => this.buffers.set(songKey, buffer))
      .catch(() => this.buffers.set(songKey, null));
    for (const key of this.buffers.keys()) {
      if (this.buffers.size <= MAX_BUFFERS) break;
      if (!this.decks.has(key)) this.buffers.delete(key);
    }
    return null;
  }

  private startDeck(ctx: AudioContext, key: string, buffer: AudioBuffer): Deck {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(ctx.destination);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    source.start();
    const deck = { source, gain, startedAt: ctx.currentTime, duration: buffer.duration, heardAt: ctx.currentTime };
    this.decks.set(key, deck);
    return deck;
  }

  private stopDeck(key: string, deck: Deck) {
    try {
      deck.source.stop();
    } catch {
      // Already stopped.
    }
    deck.source.disconnect();
    deck.gain.disconnect();
    this.decks.delete(key);
  }
}
