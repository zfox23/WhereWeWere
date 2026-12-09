/**
 * The 3D timeline's soundtrack: each period's (calendar day's, week's or
 * month's) most-played song (a 30-second preview, looped) plays while the
 * camera is in that period.
 *
 * - Periods are local: days from midnight, 3-day stretches from midnight
 *   (counted from a fixed date, so they don't move), weeks from Monday,
 *   months from the 1st.
 * - Mixing follows the camera's position: near a period boundary (see
 *   FADE_MS), the two periods' songs crossfade (equal power), so halfway
 *   across the boundary both play equally, and stopping holds the blend.
 * - Each preview loops, fading in at its start and out at its end.
 *
 * Played through Web Audio (gain per song), which works on phones too
 * (iOS ignores an audio element's volume). Previews come from this server,
 * so they're same-origin and can be decoded.
 *
 * Songs are only asked for once the camera has stayed in a period a moment
 * (SETTLE_MS), so flying past periods (a jump to a far date) asks for
 * nothing on the way; the periods either side only once the camera's own
 * is answered. The server rations its preview searches (queueing the
 * rest); a song whose preview it hasn't looked up yet is asked for again
 * a few seconds later.
 */

import { music, previewAudioUrl, type TopSong } from '../../../../plugins/music/ui/api';

export type Period = 'day' | '3days' | 'week' | 'month';
export const PERIODS: Period[] = ['day', '3days', 'week', 'month'];

const HOUR_MS = 3_600_000;
/** How far either side of a boundary the crossfade reaches, by period. */
export const FADE_MS: Record<Period, number> = { day: 3 * HOUR_MS, '3days': 6 * HOUR_MS, week: 12 * HOUR_MS, month: 48 * HOUR_MS };

/** The local calendar date as a day count (whole days; DST doesn't matter). */
const dayNumber = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / (24 * HOUR_MS));
/** A preview's fade in at its start and out at its end (seconds). */
const LOOP_FADE_IN = 1;
const LOOP_FADE_OUT = 1.5;
/** How quickly gains follow their targets (seconds; smooths the per-frame steps). */
const GAIN_SMOOTHING = 0.05;
/** Decoded previews kept at once. */
const MAX_BUFFERS = 8;
/** How long the camera stays in a period before its song (and its neighbours') is asked for (ms). */
export const SETTLE_MS = 400;
/**
 * How long before asking again for a song whose preview the server hadn't
 * looked up yet (ms). Cheap: the server queues the search and answers from
 * what it knows.
 */
export const RETRY_PENDING_MS = 4_000;

/** The start (local) of the period holding `ms`. */
export function periodStart(ms: number, period: Period): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  if (period === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (period === '3days') d.setDate(d.getDate() - (((dayNumber(d) % 3) + 3) % 3));
  if (period === 'month') d.setDate(1);
  return d.getTime();
}

/** The start of the period `steps` periods after (or before) the one starting at `start` (local, so DST is right). */
export function shiftPeriod(start: number, period: Period, steps: number): number {
  const d = new Date(start);
  if (period === 'day') d.setDate(d.getDate() + steps);
  else if (period === '3days') d.setDate(d.getDate() + 3 * steps);
  else if (period === 'week') d.setDate(d.getDate() + 7 * steps);
  else d.setMonth(d.getMonth() + steps);
  return d.getTime();
}

export interface PeriodWeight {
  /** The period's start. */
  start: number;
  weight: number;
}

/**
 * How loud each period's song is with the camera at `ms`: just its own
 * period's away from boundaries; near one, both sides', crossfading with
 * the position.
 */
export function periodMix(ms: number, period: Period): PeriodWeight[] {
  const start = periodStart(ms, period);
  const next = shiftPeriod(start, period, 1);
  const reach = FADE_MS[period];
  const fade = (boundary: number, before: number, after: number): PeriodWeight[] => {
    const x = (ms - (boundary - reach)) / (2 * reach);
    return [
      { start: before, weight: Math.cos((x * Math.PI) / 2) },
      { start: after, weight: Math.sin((x * Math.PI) / 2) },
    ];
  };
  if (ms - start < reach) return fade(start, shiftPeriod(start, period, -1), start);
  if (next - ms < reach) return fade(next, start, next);
  return [{ start, weight: 1 }];
}

/** A looping preview's loudness at `position` seconds into its `duration`: fading in at the start, out at the end. */
export function loopEnvelope(position: number, duration: number): number {
  const t = Math.max(0, Math.min(1, position / LOOP_FADE_IN, (duration - position) / LOOP_FADE_OUT));
  return t * t * (3 - 2 * t);
}

export interface NowPlaying {
  song: TopSong;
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
 * Plays the periods' songs for wherever the camera is (see the top of this
 * file). Call `unlock` from a tap (browsers only start audio in response to
 * one), then `tick` every frame with the camera's moment and the period.
 */
export class SoundtrackPlayer {
  private ctx: AudioContext | null = null;
  /** Every song's gain feeds this; its gain is the listener's volume. */
  private master: GainNode | null = null;
  private volume = 1;
  /** Whether audio should be running (on, and not paused by us). */
  private wanted = false;
  /** Songs by period and its start ("week:1772409600000"), and when each arrived. */
  private songs = new Map<string, { song: TopSong | null; at: number } | 'loading'>();
  /** The period the camera is in, and since when (see SETTLE_MS). */
  private settled = { key: '', since: 0 };
  private buffers = new Map<string, AudioBuffer | null | 'loading'>();
  private decks = new Map<string, Deck>();
  private playing: NowPlaying[] = [];

  constructor(
    private loadSong: (from: number, to: number) => Promise<TopSong | null> = music.topSong,
    private loadAudio: (songKey: string) => Promise<ArrayBuffer> = (key) => fetch(previewAudioUrl(key)).then((r) => {
      if (!r.ok) throw new Error(`Preview ${r.status}`);
      return r.arrayBuffer();
    }),
    private clock: () => number = () => performance.now(),
  ) {}

  /**
   * Start (or resume) audio: must run inside a tap's handler (or another
   * gesture), at least the first time.
   */
  unlock() {
    this.wanted = true;
    if (!this.ctx) {
      const ctx = new AudioContext();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(ctx.destination);
      // The system can pause audio under us (a phone's date picker, a call,
      // another app): when it lets go, carry on if we're still wanted.
      ctx.onstatechange = () => {
        if (this.wanted && ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => {});
      };
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
  }

  /** Overall volume, 0..1 (eased, so dragging doesn't click). */
  setVolume(volume: number) {
    this.volume = Math.min(1, Math.max(0, Number.isFinite(volume) ? volume : 1));
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
  }

  get running(): boolean {
    return this.ctx?.state === 'running';
  }

  /** Fade everything out and pause the audio. */
  pause() {
    this.wanted = false;
    const ctx = this.ctx;
    if (!ctx) return;
    for (const deck of this.decks.values()) deck.gain.gain.setTargetAtTime(0, ctx.currentTime, GAIN_SMOOTHING);
    this.playing = [];
    setTimeout(() => {
      if (!this.wanted) void ctx.suspend().catch(() => {});
    }, 400);
  }

  /** The songs in the mix now, loudest first. */
  nowPlaying(): NowPlaying[] {
    return this.playing;
  }

  /** Mix for the camera at `camTime`, loading what's needed (and the periods either side). */
  tick(camTime: number, period: Period) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const start = periodStart(camTime, period);
    // Ask for songs only once the camera has stayed in this period a moment.
    const here = `${period}:${start}`;
    const clock = this.clock();
    if (here !== this.settled.key) this.settled = { key: here, since: clock };
    if (clock - this.settled.since >= SETTLE_MS) {
      this.load(start, period, clock);
      // The neighbours (for the crossfade) once this one has something to play (or never will), so they don't hold it up.
      const own = this.songs.get(here);
      if (own && own !== 'loading' && (own.song?.preview || !own.song?.previewPending)) {
        for (const step of [-1, 1]) this.load(shiftPeriod(start, period, step), period, clock);
      }
    }

    // How loud each song should be: periods with the same song add up.
    const loudness = new Map<string, { song: TopSong; weight: number }>();
    for (const { start: s, weight } of periodMix(camTime, period)) {
      const song = this.song(s, period);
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
    this.wanted = false;
    for (const [key, deck] of this.decks) this.stopDeck(key, deck);
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  /** A period's song, if it has been loaded. */
  private song(start: number, period: Period): TopSong | null {
    const held = this.songs.get(`${period}:${start}`);
    return held && held !== 'loading' ? held.song : null;
  }

  /** Load a period's song if it isn't (or its preview was still to be looked up a while ago). */
  private load(start: number, period: Period, clock: number) {
    const key = `${period}:${start}`;
    const held = this.songs.get(key);
    if (held === 'loading') return;
    if (held && !(held.song?.previewPending && clock - held.at >= RETRY_PENDING_MS)) return;
    // Marked as asked now, so the next frames don't ask again while this one's out.
    if (held) held.at = clock;
    else this.songs.set(key, 'loading');
    this.loadSong(start, shiftPeriod(start, period, 1))
      .then((song) => this.songs.set(key, { song, at: this.clock() }))
      .catch(() => {
        if (this.songs.get(key) === 'loading') this.songs.delete(key);
      });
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
    gain.connect(this.master ?? ctx.destination);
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
