import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SongMix, envelope, mixWeights, setVolume } from '../../ui/band/audio';

const pts = [
  { id: 'a', x: 0, y: 0 },
  { id: 'b', x: 100, y: 0 },
  { id: 'c', x: 200, y: 0 },
  { id: 'd', x: 300, y: 0 },
];

describe('band class mix', () => {
  it('plays only the student under the cursor', () => {
    expect([...mixWeights(pts, { x: 3, y: 0 }, 'a', 50)]).toEqual([['a', 1]]);
  });

  it('crossfades the nearest students by distance, never past full volume', () => {
    const near = mixWeights(pts, { x: 30, y: 0 }, null, 50);
    expect(near.get('a')!).toBeGreaterThan(near.get('b')!);
    expect(near.has('d')).toBe(false);
    const total = [...near.values()].reduce((s, v) => s + v, 0);
    expect(total).toBeLessThanOrEqual(1.0001);
    const between = mixWeights(pts, { x: 150, y: 0 }, null, 50);
    expect(between.get('b')).toBeCloseTo(between.get('c')!, 5);
  });

  it('is silent off the room', () => {
    expect(mixWeights(pts, null, null, 50).size).toBe(0);
  });
});

describe('band class volume', () => {
  it('starts at half loudness, and remembers a pick', async () => {
    localStorage.removeItem('wwp.band.volume');
    vi.resetModules();
    const a = await import('../../ui/band/audio');
    expect(a.getVolume()).toBe(0.5);
    const heard: number[] = [];
    const off = a.onVolume((v) => heard.push(v));
    a.setVolume(0.8);
    off();
    a.setVolume(1.4);
    expect(heard).toEqual([0.8]);
    expect(a.getVolume()).toBe(1);
    vi.resetModules();
    expect((await import('../../ui/band/audio')).getVolume()).toBe(1);
    localStorage.removeItem('wwp.band.volume');
  });
});

describe('a student’s mix', () => {
  /** A stand-in <audio>: time moves only when the test says so. */
  class FakeAudio {
    static made: FakeAudio[] = [];
    src: string;
    volume = 1;
    paused = true;
    currentTime = 0;
    duration = NaN;
    preload = '';
    private listeners = new Map<string, (() => void)[]>();
    constructor(src: string) {
      this.src = src;
      FakeAudio.made.push(this);
    }
    play() {
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
    addEventListener(type: string, f: () => void) {
      this.listeners.set(type, [...(this.listeners.get(type) ?? []), f]);
    }
    fire(type: string) {
      for (const f of this.listeners.get(type) ?? []) f();
    }
  }

  beforeEach(() => {
    FakeAudio.made = [];
    vi.stubGlobal('Audio', FakeAudio);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('fades each song in and out', () => {
    expect(envelope(0, 30)).toBe(0);
    expect(envelope(2, 30)).toBeCloseTo(0.5);
    expect(envelope(15, 30)).toBe(1);
    expect(envelope(28, 30)).toBeCloseTo(0.5);
    expect(envelope(10, NaN)).toBe(1);
  });

  it('starts the next song as one fades out, round and round, and holds for a play button', () => {
    setVolume(0.5);
    const mix = new SongMix();
    mix.setSongs(['a|x', 'b|y']);
    mix.start();
    expect(FakeAudio.made).toHaveLength(1);
    const [first] = FakeAudio.made;
    expect(first.src).toContain('song_key=a%7Cx');
    first.duration = 30;
    first.currentTime = 15;
    vi.advanceTimersByTime(100);
    expect(first.volume).toBeCloseTo(0.5); // full, at half loudness
    first.currentTime = 27;
    vi.advanceTimersByTime(100);
    expect(FakeAudio.made).toHaveLength(2);
    const second = FakeAudio.made[1];
    expect(second.src).toContain('song_key=b%7Cy');
    expect(first.volume).toBeCloseTo(0.375);

    mix.pause();
    expect(first.paused && second.paused).toBe(true);
    mix.resume();
    expect(first.paused || second.paused).toBe(false);

    first.fire('ended');
    second.duration = 30;
    second.currentTime = 27;
    vi.advanceTimersByTime(100);
    expect(FakeAudio.made[2].src).toContain('song_key=a%7Cx'); // back to the first
    mix.stop();
    expect(FakeAudio.made.every((a) => a.paused)).toBe(true);
  });

  it('skips a song whose preview won’t load, and gives up when none will', () => {
    const mix = new SongMix();
    mix.setSongs(['a|x', 'b|y']);
    mix.start();
    FakeAudio.made[0].fire('error');
    expect(FakeAudio.made[1].src).toContain('song_key=b%7Cy');
    FakeAudio.made[1].fire('error');
    expect(FakeAudio.made).toHaveLength(2);
    mix.stop();
  });
});
