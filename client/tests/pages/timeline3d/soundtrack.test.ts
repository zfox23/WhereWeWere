import { afterEach, describe, expect, it, vi } from 'vitest';
import { FADE_MS, loopEnvelope, periodMix, periodStart, RETRY_PENDING_MS, SETTLE_MS, shiftPeriod, SoundtrackPlayer } from '../../../src/pages/timeline3d/soundtrack';
import type { TopSong } from '../../../../plugins/music/ui/api';

const HOUR = 3_600_000;
/** Monday 2 March 2026, local midnight. */
const MONDAY = new Date(2026, 2, 2).getTime();
const NEXT_MONDAY = new Date(2026, 2, 9).getTime();

const weekMix = (ms: number) => periodMix(ms, 'week').map((m) => ({ week: m.start, weight: m.weight }));

describe('periods and the mix', () => {
  it('days start at midnight, weeks on Monday, months on the 1st (all local)', () => {
    const t = new Date(2026, 2, 4, 15, 30).getTime(); // a Wednesday afternoon
    expect(periodStart(t, 'day')).toBe(new Date(2026, 2, 4).getTime());
    expect(periodStart(t, 'week')).toBe(MONDAY);
    expect(periodStart(new Date(2026, 2, 8, 23, 59).getTime(), 'week')).toBe(MONDAY); // Sunday night
    expect(periodStart(NEXT_MONDAY, 'week')).toBe(NEXT_MONDAY);
    expect(periodStart(t, 'month')).toBe(new Date(2026, 2, 1).getTime());
    expect(shiftPeriod(new Date(2026, 0, 1).getTime(), 'month', 1)).toBe(new Date(2026, 1, 1).getTime());
    expect(shiftPeriod(MONDAY, 'week', -1)).toBe(new Date(2026, 1, 23).getTime());
  });

  it('cuts time into fixed 3-day stretches from midnight, the same wherever you are in one', () => {
    const days = Array.from({ length: 9 }, (_, i) => new Date(2026, 2, 1 + i, 13).getTime());
    const starts = days.map((d) => periodStart(d, '3days'));
    for (const [i, s] of starts.entries()) {
      // A midnight within the last three days.
      expect(new Date(s).getHours()).toBe(0);
      expect(days[i] - s).toBeGreaterThan(0);
      expect(days[i] - s).toBeLessThan(3 * 24 * HOUR);
      // Its own start, and the next one three days on.
      expect(periodStart(s, '3days')).toBe(s);
      if (i > 0 && s !== starts[i - 1]) expect(s).toBe(shiftPeriod(starts[i - 1], '3days', 1));
    }
    // Every block is three days long: each start is followed by exactly two more days in it.
    const counts = [...new Set(starts)].map((s) => starts.filter((x) => x === s).length);
    expect(counts.slice(1, -1).every((c) => c === 3)).toBe(true);
  });

  it("plays just the week's song away from boundaries, and crossfades with the camera across one", () => {
    expect(weekMix(MONDAY + 3 * 24 * HOUR)).toEqual([{ week: MONDAY, weight: 1 }]);
    // Right on the boundary: both equally.
    const mid = weekMix(NEXT_MONDAY);
    expect(mid.map((m) => m.week)).toEqual([MONDAY, NEXT_MONDAY]);
    expect(mid[0].weight).toBeCloseTo(Math.SQRT1_2);
    expect(mid[1].weight).toBeCloseTo(Math.SQRT1_2);
    // Equal power, and moving smoothly from one week to the next.
    let last = 0;
    for (let t = NEXT_MONDAY - FADE_MS.week; t < NEXT_MONDAY + FADE_MS.week; t += HOUR) {
      const mix = weekMix(t);
      expect(mix.reduce((s, m) => s + m.weight * m.weight, 0)).toBeCloseTo(1);
      const next = mix.find((m) => m.week === NEXT_MONDAY)?.weight ?? 0;
      expect(next).toBeGreaterThanOrEqual(last);
      last = next;
    }
    expect(weekMix(NEXT_MONDAY - FADE_MS.week - HOUR)).toEqual([{ week: MONDAY, weight: 1 }]);
  });

  it('crossfades over less time for shorter periods', () => {
    // Four hours before midnight: a day is still all its own; a week is already fading.
    const t = NEXT_MONDAY - 4 * HOUR;
    expect(periodMix(t, 'day')).toHaveLength(1);
    expect(periodMix(t, 'week')).toHaveLength(2);
  });

  it('fades each loop of a preview in at its start and out at its end', () => {
    expect(loopEnvelope(0, 30)).toBe(0);
    expect(loopEnvelope(15, 30)).toBe(1);
    expect(loopEnvelope(30, 30)).toBe(0);
    expect(loopEnvelope(0.5, 30)).toBeGreaterThan(0);
    expect(loopEnvelope(0.5, 30)).toBeLessThan(1);
  });
});

/** A stand-in for Web Audio: gains and sources that record what they're told. */
class FakeContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  sources: { buffer: unknown; started: boolean; stopped: boolean; gain: { gain: { value: number } } }[] = [];
  resume = vi.fn(async () => {});
  suspend = vi.fn(async () => {});
  close = vi.fn(async () => {});
  decodeAudioData = vi.fn(async (data: ArrayBuffer) => ({ duration: 30, data }));
  createGain() {
    const gain = { gain: { value: 0, setTargetAtTime: (v: number) => (gain.gain.value = v) }, connect() {}, disconnect() {} };
    return gain;
  }
  createBufferSource() {
    const ctx = this;
    const source = {
      buffer: null as unknown,
      loop: false,
      started: false,
      stopped: false,
      gain: null as unknown as { gain: { value: number } },
      connect(g: { gain: { value: number } }) {
        source.gain = g;
      },
      disconnect() {},
      start() {
        source.started = true;
      },
      stop() {
        source.stopped = true;
      },
    };
    ctx.sources.push(source);
    return source;
  }
}

const song = (key: string): TopSong => ({ songKey: key, title: key, artists: ['Band'], album: null, plays: 5, artId: null, preview: true, previewPending: false });
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('SoundtrackPlayer', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('plays every song through one master volume, set before or after starting', () => {
    const ctx = new FakeContext();
    const gains: { gain: { value: number }; connect: ReturnType<typeof vi.fn> }[] = [];
    const make = ctx.createGain.bind(ctx);
    ctx.createGain = () => {
      const g = Object.assign(make(), { connect: vi.fn() });
      gains.push(g);
      return g;
    };
    vi.stubGlobal('AudioContext', function AudioContext() {
      return ctx;
    });
    const p = new SoundtrackPlayer(async () => null, async () => new ArrayBuffer(8), () => 0);
    p.setVolume(0.4);
    p.unlock();
    expect(gains[0].gain.value).toBe(0.4);
    expect(gains[0].connect).toHaveBeenCalledWith(ctx.destination);
    p.setVolume(2);
    expect(gains[0].gain.value).toBe(1);
    p.setVolume(0);
    expect(gains[0].gain.value).toBe(0);
  });

  /**
   * A player on a fake audio context and clock. Each tick is the camera
   * arriving somewhere and staying `step` ms (by default long enough to settle).
   */
  async function playerWith(songs: Record<number, TopSong | null>, step = SETTLE_MS + 1) {
    const ctx = new FakeContext();
    vi.stubGlobal('AudioContext', function AudioContext() {
      return ctx;
    });
    const asked: number[] = [];
    let clock = 0;
    const inner = new SoundtrackPlayer(
      async (from) => {
        asked.push(from);
        return songs[from] ?? null;
      },
      async () => new ArrayBuffer(8),
      () => clock,
    );
    inner.unlock();
    const player = {
      // The camera arrives at `t` and is still there `step` ms later.
      tick: (t: number, period: 'week' = 'week') => {
        inner.tick(t, period);
        clock += step;
        inner.tick(t, period);
      },
      nowPlaying: () => inner.nowPlaying(),
      wait: (ms: number) => (clock += ms),
    };
    return { ctx, player, asked };
  }

  it("plays the week's song once loaded, and both weeks' songs across a boundary, each as loud as the mix", async () => {
    const { ctx, player } = await playerWith({ [MONDAY]: song('a'), [NEXT_MONDAY]: song('b') });
    const midWeek = MONDAY + 3 * 24 * HOUR;
    player.tick(midWeek, 'week'); // starts loading
    await flush();
    player.tick(NEXT_MONDAY, 'week'); // its own week's song...
    await flush();
    player.tick(NEXT_MONDAY, 'week'); // ...then its neighbours', and the previews
    await flush();
    player.tick(NEXT_MONDAY, 'week');
    await flush();
    await flush();
    player.tick(NEXT_MONDAY, 'week'); // the previews start, fading in from the top of the loop
    ctx.currentTime = 10; // well inside the loop: no loop fade
    player.tick(NEXT_MONDAY, 'week');
    expect(ctx.sources.filter((s) => s.started)).toHaveLength(2);
    expect(player.nowPlaying().map((p) => p.song.songKey).sort()).toEqual(['a', 'b']);
    for (const s of ctx.sources) expect(s.gain.gain.value).toBeCloseTo(Math.SQRT1_2);
    // Into the middle of the next week: only its song.
    player.tick(NEXT_MONDAY + 3 * 24 * HOUR, 'week');
    expect(player.nowPlaying().map((p) => p.song.songKey)).toEqual(['b']);
    // The silent one is stopped a moment later.
    ctx.currentTime = 12;
    player.tick(NEXT_MONDAY + 3 * 24 * HOUR, 'week');
    expect(ctx.sources.filter((s) => s.stopped)).toHaveLength(1);
    expect(ctx.sources.find((s) => !s.stopped)!.gain.gain.value).toBeCloseTo(1);
  });

  it('keeps one song playing through a boundary when both weeks share it', async () => {
    const { ctx, player } = await playerWith({ [MONDAY]: song('same'), [NEXT_MONDAY]: song('same') });
    player.tick(NEXT_MONDAY, 'week');
    await flush();
    player.tick(NEXT_MONDAY, 'week');
    await flush();
    await flush();
    player.tick(NEXT_MONDAY, 'week');
    ctx.currentTime = 10;
    player.tick(NEXT_MONDAY, 'week');
    expect(ctx.sources).toHaveLength(1);
    expect(ctx.sources[0].gain.gain.value).toBeCloseTo(1);
  });

  it('plays nothing for a week without plays or a preview', async () => {
    const { ctx, player } = await playerWith({ [MONDAY]: { ...song('a'), preview: false } });
    const midWeek = MONDAY + 3 * 24 * HOUR;
    player.tick(midWeek, 'week');
    await flush();
    player.tick(midWeek, 'week');
    await flush();
    player.tick(midWeek, 'week');
    expect(ctx.sources).toHaveLength(0);
    expect(player.nowPlaying()).toEqual([]);
  });

  it('asks for nothing while flying past periods, only once the camera settles', async () => {
    const { player, asked } = await playerWith({}, 16); // a frame at a time
    // Ten weeks in ten frames (a jump to a far date).
    for (let i = 0; i < 10; i++) player.tick(MONDAY + i * 7 * 24 * HOUR + 3 * 24 * HOUR);
    expect(asked).toEqual([]);
    // Then it stays: its own week first, then those either side, each once.
    const there = MONDAY + 9 * 7 * 24 * HOUR + 3 * 24 * HOUR;
    for (let i = 0; i < 40; i++) player.tick(there);
    expect(asked).toEqual([periodStart(there, 'week')]);
    await flush();
    for (let i = 0; i < 40; i++) player.tick(there);
    await flush();
    expect(asked).toHaveLength(3);
  });

  it('asks again, once, a while after the server had yet to look a preview up', async () => {
    const pending = { ...song('a'), preview: false, previewPending: true };
    const { player, asked } = await playerWith({ [MONDAY]: pending });
    const midWeek = MONDAY + 3 * 24 * HOUR;
    player.tick(midWeek);
    await flush();
    const first = asked.filter((w) => w === MONDAY).length;
    player.tick(midWeek);
    await flush();
    expect(asked.filter((w) => w === MONDAY).length).toBe(first);
    player.wait(RETRY_PENDING_MS);
    for (let i = 0; i < 5; i++) player.tick(midWeek);
    await flush();
    expect(asked.filter((w) => w === MONDAY).length).toBe(first + 1);
  });

  it('carries on when the system lets go of the audio (e.g. after a date picker), unless paused', () => {
    const ctx = new FakeContext() as FakeContext & { onstatechange: (() => void) | null };
    vi.stubGlobal('AudioContext', function AudioContext() {
      return ctx;
    });
    const player = new SoundtrackPlayer(async () => null, async () => new ArrayBuffer(8));
    player.unlock();
    ctx.resume.mockClear();
    // Interrupted by the system: it asks to resume.
    ctx.state = 'interrupted';
    ctx.onstatechange?.();
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    // Paused by us: it stays paused.
    player.pause();
    ctx.state = 'suspended';
    ctx.onstatechange?.();
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    // Turned on again (from a tap): resumes.
    player.unlock();
    expect(ctx.resume).toHaveBeenCalledTimes(2);
  });
});
