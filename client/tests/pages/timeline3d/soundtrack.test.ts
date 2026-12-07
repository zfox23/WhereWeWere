import { afterEach, describe, expect, it, vi } from 'vitest';
import { FADE_MS, loopEnvelope, SoundtrackPlayer, weekMix, weekStartOf } from '../../../src/pages/timeline3d/soundtrack';
import type { WeekSong } from '../../../../plugins/music/ui/api';

const HOUR = 3_600_000;
/** Monday 2 March 2026, local midnight. */
const MONDAY = new Date(2026, 2, 2).getTime();
const NEXT_MONDAY = new Date(2026, 2, 9).getTime();

describe('weeks and the mix', () => {
  it('weeks start on Monday at local midnight', () => {
    expect(weekStartOf(MONDAY)).toBe(MONDAY);
    expect(weekStartOf(new Date(2026, 2, 8, 23, 59).getTime())).toBe(MONDAY); // Sunday night
    expect(weekStartOf(NEXT_MONDAY)).toBe(NEXT_MONDAY);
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
    for (let t = NEXT_MONDAY - FADE_MS; t < NEXT_MONDAY + FADE_MS; t += HOUR) {
      const mix = weekMix(t);
      expect(mix.reduce((s, m) => s + m.weight * m.weight, 0)).toBeCloseTo(1);
      const next = mix.find((m) => m.week === NEXT_MONDAY)?.weight ?? 0;
      expect(next).toBeGreaterThanOrEqual(last);
      last = next;
    }
    expect(weekMix(NEXT_MONDAY - FADE_MS - HOUR)).toEqual([{ week: MONDAY, weight: 1 }]);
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

const song = (key: string): WeekSong => ({ songKey: key, title: key, artists: ['Band'], album: null, plays: 5, artId: null, preview: true });
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('SoundtrackPlayer', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function playerWith(songs: Record<number, WeekSong | null>) {
    const ctx = new FakeContext();
    vi.stubGlobal('AudioContext', function AudioContext() {
      return ctx;
    });
    const player = new SoundtrackPlayer(
      async (from) => songs[from] ?? null,
      async () => new ArrayBuffer(8),
    );
    player.unlock();
    return { ctx, player };
  }

  it("plays the week's song once loaded, and both weeks' songs across a boundary, each as loud as the mix", async () => {
    const { ctx, player } = await playerWith({ [MONDAY]: song('a'), [NEXT_MONDAY]: song('b') });
    const midWeek = MONDAY + 3 * 24 * HOUR;
    player.tick(midWeek); // starts loading
    await flush();
    player.tick(NEXT_MONDAY); // songs known: start loading previews
    await flush();
    await flush();
    player.tick(NEXT_MONDAY); // the previews start, fading in from the top of the loop
    ctx.currentTime = 10; // well inside the loop: no loop fade
    player.tick(NEXT_MONDAY);
    expect(ctx.sources.filter((s) => s.started)).toHaveLength(2);
    expect(player.nowPlaying().map((p) => p.song.songKey).sort()).toEqual(['a', 'b']);
    for (const s of ctx.sources) expect(s.gain.gain.value).toBeCloseTo(Math.SQRT1_2);
    // Into the middle of the next week: only its song.
    player.tick(NEXT_MONDAY + 3 * 24 * HOUR);
    expect(player.nowPlaying().map((p) => p.song.songKey)).toEqual(['b']);
    // The silent one is stopped a moment later.
    ctx.currentTime = 12;
    player.tick(NEXT_MONDAY + 3 * 24 * HOUR);
    expect(ctx.sources.filter((s) => s.stopped)).toHaveLength(1);
    expect(ctx.sources.find((s) => !s.stopped)!.gain.gain.value).toBeCloseTo(1);
  });

  it('keeps one song playing through a boundary when both weeks share it', async () => {
    const { ctx, player } = await playerWith({ [MONDAY]: song('same'), [NEXT_MONDAY]: song('same') });
    player.tick(NEXT_MONDAY);
    await flush();
    player.tick(NEXT_MONDAY);
    await flush();
    await flush();
    player.tick(NEXT_MONDAY);
    ctx.currentTime = 10;
    player.tick(NEXT_MONDAY);
    expect(ctx.sources).toHaveLength(1);
    expect(ctx.sources[0].gain.gain.value).toBeCloseTo(1);
  });

  it('plays nothing for a week without plays or a preview', async () => {
    const { ctx, player } = await playerWith({ [MONDAY]: { ...song('a'), preview: false } });
    const midWeek = MONDAY + 3 * 24 * HOUR;
    player.tick(midWeek);
    await flush();
    player.tick(midWeek);
    await flush();
    player.tick(midWeek);
    expect(ctx.sources).toHaveLength(0);
    expect(player.nowPlaying()).toEqual([]);
  });
});
