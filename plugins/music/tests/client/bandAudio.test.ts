import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SongMix, envelope, mixWeights, setVolume } from '../../ui/band/audio';
import { newVisitSeed, playlistOf } from '../../ui/band/format';
import type { BandMember } from '../../band/types';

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
    ended = false;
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
      if (type === 'ended') this.ended = this.paused = true;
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

  it('keeps a song playing when the list changes around it', () => {
    const mix = new SongMix();
    mix.setSongs(['a|x', 'b|y']);
    mix.start();
    expect(FakeAudio.made).toHaveLength(1);
    // A preview turns up mid-visit: no restart, and it comes after the current song.
    mix.setSongs(['c|z', 'a|x', 'b|y']);
    expect(FakeAudio.made).toHaveLength(1);
    expect(FakeAudio.made[0].paused).toBe(false);
    FakeAudio.made[0].duration = 30;
    FakeAudio.made[0].currentTime = 27;
    vi.advanceTimersByTime(100);
    expect(FakeAudio.made[1].src).toContain('song_key=b%7Cy');
    // A list without it starts afresh.
    mix.setSongs(['d|w']);
    expect(FakeAudio.made.at(-1)!.src).toContain('song_key=d%7Cw');
    mix.stop();
  });

  it('crossfades to a song a play button picks, then carries on in the same order', () => {
    setVolume(1);
    const mix = new SongMix();
    mix.setSongs(['a|x', 'b|y', 'c|z', 'd|w']);
    mix.start();
    const [first] = FakeAudio.made;
    first.duration = 30;
    first.currentTime = 10;
    vi.advanceTimersByTime(100);
    expect(mix.now()).toMatchObject({ key: 'a|x', t: 10, paused: false });
    mix.playNow('c|z');
    const picked = FakeAudio.made[1];
    expect(picked.src).toContain('song_key=c%7Cz');
    expect(mix.now()?.key).toBe('c|z');
    picked.duration = 30;
    // Both heard for a moment, then only the new one.
    picked.currentTime = 0.6;
    first.currentTime = 10.6;
    vi.advanceTimersByTime(600);
    expect(first.volume).toBeGreaterThan(0.2);
    expect(picked.volume).toBeGreaterThan(0.2);
    picked.currentTime = 1.5;
    vi.advanceTimersByTime(1000);
    expect(picked.volume).toBe(1);
    expect(first.paused).toBe(true);
    // As it ends, the next in the list follows it.
    picked.currentTime = 27;
    vi.advanceTimersByTime(100);
    expect(FakeAudio.made[2].src).toContain('song_key=d%7Cw');
    // Paused, the song holds and says so; picking another starts it at once.
    mix.pause();
    expect(mix.now()?.paused).toBe(true);
    mix.playNow('b|y');
    expect(FakeAudio.made.at(-1)!.src).toContain('song_key=b%7Cy');
    expect(FakeAudio.made.at(-1)!.paused).toBe(false);
    expect(mix.playing).toBe(true);
    mix.stop();
    expect(mix.now()).toBeNull();
  });

  it('with the sound off, a picked song is where the mix starts', () => {
    const mix = new SongMix();
    mix.setSongs(['a|x', 'b|y', 'c|z']);
    mix.playNow('b|y');
    expect(FakeAudio.made).toHaveLength(0);
    mix.start();
    expect(FakeAudio.made[0].src).toContain('song_key=b%7Cy');
    mix.stop();
  });

  it('carries a student’s song from the classroom to their page, where it was', async () => {
    vi.resetModules();
    const { ClassAudio, SongMix: Mix, takeHandoff, setVolume: vol } = await import('../../ui/band/audio');
    vol(1);
    const room = new ClassAudio();
    room.setSongs(new Map([['ann', ['a|x', 'b|y', 'c|z']], ['bo', ['d|w']]]));
    room.start();
    room.setTargets(new Map([['ann', 0.5]]));
    vi.advanceTimersByTime(1000);
    const [ann] = FakeAudio.made;
    ann.currentTime = 12;
    ann.duration = 30;
    expect(takeHandoff('ann')).toBeNull();
    room.handOff('bo'); // not heard: nothing to give
    room.handOff('ann');
    room.destroy();
    expect(ann.paused).toBe(false); // the classroom going doesn't stop it
    expect(takeHandoff('bo')).toBeNull();
    const h = takeHandoff('ann')!;
    expect(h).toMatchObject({ key: 'a|x', list: ['a|x', 'b|y', 'c|z'] });
    expect(h.level).toBeCloseTo(0.5);
    const mix = new Mix();
    mix.adopt(h);
    mix.setSongs(['a|x', 'b|y', 'c|z']); // the page's list, the same order: nothing restarts
    mix.start();
    expect(FakeAudio.made).toHaveLength(1);
    expect(mix.now()).toMatchObject({ key: 'a|x', t: 12 });
    // From how loud it was, up to full.
    vi.advanceTimersByTime(100);
    expect(ann.volume).toBeGreaterThan(0.5);
    expect(ann.volume).toBeLessThan(1);
    vi.advanceTimersByTime(1500);
    expect(ann.volume).toBe(1);
    ann.currentTime = 27;
    vi.advanceTimersByTime(100);
    expect(FakeAudio.made[1].src).toContain('song_key=b%7Cy');
    mix.stop();
  });

  it('quiets a handed-over song nobody takes', async () => {
    vi.resetModules();
    const { ClassAudio, takeHandoff } = await import('../../ui/band/audio');
    const room = new ClassAudio();
    room.setSongs(new Map([['ann', ['a|x']]]));
    room.start();
    room.setTargets(new Map([['ann', 1]]));
    vi.advanceTimersByTime(1000);
    room.handOff('ann');
    room.destroy();
    vi.advanceTimersByTime(3500);
    expect(FakeAudio.made[0].paused).toBe(true);
    expect(takeHandoff('ann')).toBeNull();
  });

  it('plays each student’s playlist in the classroom, one song after another', async () => {
    vi.resetModules();
    const { ClassAudio } = await import('../../ui/band/audio');
    const room = new ClassAudio();
    room.setSongs(new Map([['ann', ['a|x', 'b|y']], ['bo', ['c|z']]]));
    room.start();
    room.setTargets(new Map([['ann', 1], ['bo', 1]]));
    vi.advanceTimersByTime(1000);
    const [ann, bo] = FakeAudio.made as (FakeAudio & { loop?: boolean })[];
    expect(ann.src).toContain('song_key=a%7Cx');
    expect(ann.loop).toBe(false);
    expect(bo.loop).toBe(true); // only one song: it loops
    // Its length never known: the next starts when it ends.
    ann.fire('ended');
    const second = FakeAudio.made[2];
    expect(second.src).toContain('song_key=b%7Cy');
    expect(second.paused).toBe(false);
    second.fire('ended');
    expect(FakeAudio.made[3].src).toContain('song_key=a%7Cx'); // round again
    // A preview that won't load is skipped; when none will, the student goes quiet.
    FakeAudio.made[3].fire('error');
    expect(FakeAudio.made[4].src).toContain('song_key=b%7Cy');
    FakeAudio.made[4].fire('error');
    vi.advanceTimersByTime(500);
    expect(FakeAudio.made).toHaveLength(5);
    // A new list gives Ann another go; Bo's song isn't in his, so he starts afresh.
    room.setSongs(new Map([['ann', ['b|y', 'd|w']], ['bo', ['e|v']]]));
    vi.advanceTimersByTime(100);
    expect(FakeAudio.made.slice(5).map((x) => x.src.split('song_key=')[1])).toEqual(['b%7Cy', 'e%7Cv']);
    // Still in a new list: it plays on.
    room.setSongs(new Map([['ann', ['d|w', 'b|y']], ['bo', ['e|v']]]));
    vi.advanceTimersByTime(100);
    expect(FakeAudio.made).toHaveLength(7);
    expect(FakeAudio.made[5].paused).toBe(false);
    room.destroy();
  });

  it('crossfades each student’s songs in the classroom, within how loud they’re heard', async () => {
    vi.resetModules();
    const { ClassAudio, takeHandoff, setVolume: vol } = await import('../../ui/band/audio');
    vol(1);
    const room = new ClassAudio();
    room.setSongs(new Map([['ann', ['a|x', 'b|y', 'c|z']]]));
    room.start();
    room.setTargets(new Map([['ann', 0.8]]));
    vi.advanceTimersByTime(1000);
    const [first] = FakeAudio.made;
    first.duration = 30;
    first.currentTime = 20;
    vi.advanceTimersByTime(50);
    expect(first.volume).toBeCloseTo(0.8);
    expect(FakeAudio.made).toHaveLength(1);
    // Four seconds from its end the next comes in under it; the board and the dance stay with the louder.
    first.currentTime = 27;
    vi.advanceTimersByTime(50);
    const second = FakeAudio.made[1];
    expect(second.src).toContain('song_key=b%7Cy');
    second.duration = 30;
    second.currentTime = 1;
    vi.advanceTimersByTime(50);
    expect(first.paused || second.paused).toBe(false);
    expect(first.volume).toBeCloseTo(0.6);
    expect(second.volume).toBeCloseTo(0.2);
    expect(room.nowPlaying()).toEqual({ id: 'ann', key: 'a|x' });
    first.currentTime = 29;
    second.currentTime = 3;
    vi.advanceTimersByTime(50);
    expect(first.volume).toBeCloseTo(0.2);
    expect(second.volume).toBeCloseTo(0.6);
    expect(room.nowPlaying()).toEqual({ id: 'ann', key: 'b|y' });
    first.fire('ended');
    vi.advanceTimersByTime(50);
    expect(FakeAudio.made).toHaveLength(2); // one follows it, not two
    // Moving away mid-crossfade quiets both; coming back, only the new song plays.
    second.currentTime = 27;
    vi.advanceTimersByTime(50);
    const third = FakeAudio.made[2];
    third.duration = 30;
    third.currentTime = 1;
    room.setTargets(new Map());
    vi.advanceTimersByTime(1500);
    expect(second.paused && third.paused).toBe(true);
    room.setTargets(new Map([['ann', 0.8]]));
    vi.advanceTimersByTime(1000);
    expect(second.paused).toBe(true);
    expect(third.paused).toBe(false);
    // Opening their page mid-crossfade gives it the louder song and leaves nothing playing here.
    third.currentTime = 27;
    vi.advanceTimersByTime(50);
    room.handOff('ann');
    expect(takeHandoff('ann')).toMatchObject({ key: 'c|z' });
    expect(third.paused).toBe(false);
    expect(FakeAudio.made[3].paused).toBe(true);
    room.destroy();
  });

  it('has the whole class dance to the loudest song, changing lead only when another is clearly louder', async () => {
    // Two songs whose beats are already known: 120 and 90 BPM, from 0 s.
    const grid = (bpm: number) => [bpm, Array.from({ length: 40 }, (_, i) => Math.round((i * 60000) / bpm))];
    localStorage.setItem('wwp.band.beats.v2', JSON.stringify({ 'a|x': grid(120), 'b|y': grid(90) }));
    vi.resetModules();
    const { ClassAudio } = await import('../../ui/band/audio');
    const room = new ClassAudio();
    room.setSongs(new Map([['ann', ['a|x']], ['bo', ['b|y']]]));
    expect(room.groove()).toBeNull(); // not listening
    room.start();
    room.setTargets(new Map([['ann', 1]]));
    vi.advanceTimersByTime(1000);
    const [ann, bo] = [FakeAudio.made[0], () => FakeAudio.made[1]];
    ann.currentTime = 1.25; // two and a half beats in, at 120
    let g = room.groove()!;
    expect(g.phase).toBeCloseTo(2.5);
    expect(g.amount).toBeCloseTo(1);

    // Bo comes in a little louder than Ann: Ann keeps the lead.
    room.setTargets(new Map([['ann', 0.5], ['bo', 0.55]]));
    vi.advanceTimersByTime(1000);
    ann.currentTime = 1.75; // three and a half beats in
    bo().currentTime = 2; // three beats in, at 90
    expect(room.groove()!.phase).toBeCloseTo(3.5);
    // Clearly louder: the class follows Bo.
    room.setTargets(new Map([['ann', 0.2], ['bo', 0.8]]));
    vi.advanceTimersByTime(1000);
    bo().currentTime = 2;
    g = room.groove()!;
    expect(g.phase).toBeCloseTo(3);
    expect(g.amount).toBeCloseTo(0.8);

    // The board shows the song the class follows.
    expect(room.nowPlaying()).toEqual({ id: 'bo', key: 'b|y' });

    room.stop();
    expect(room.groove()).toBeNull();
    expect(room.nowPlaying()).toBeNull();
    room.destroy();
    localStorage.removeItem('wwp.band.beats.v2');
  });
});

describe('a visit’s running order', () => {
  const member = (keys: string[], preview = (_k: string) => true) =>
    ({ stats: { top_songs: keys.map((k) => ({ song_key: k, preview: preview(k) })) } }) as unknown as BandMember;
  const keys = Array.from({ length: 15 }, (_, i) => `song ${i}|artist`);

  it('shuffles only songs with previews, the same way all visit long', () => {
    const m = member(keys, (k) => k !== 'song 3|artist');
    const a = playlistOf(m, 1234);
    expect(a).toHaveLength(14);
    expect(new Set(a)).toEqual(new Set(keys.filter((k) => k !== 'song 3|artist')));
    expect(playlistOf(m, 1234)).toEqual(a);
    // The preview turns up: it slots in, and the rest keep their order.
    const b = playlistOf(member(keys), 1234);
    expect(b.filter((k) => k !== 'song 3|artist')).toEqual(a);
  });

  it('gives each visit a different order, any song as likely to lead', () => {
    const m = member(keys);
    const firsts = new Map<string, number>();
    const orders = new Set<string>();
    for (let seed = 0; seed < 3000; seed++) {
      const order = playlistOf(m, seed);
      orders.add(order.join());
      firsts.set(order[0], (firsts.get(order[0]) ?? 0) + 1);
    }
    expect(orders.size).toBe(3000);
    expect(firsts.size).toBe(15);
    for (const n of firsts.values()) expect(n).toBeGreaterThan(120); // 200 each, on average
    expect(newVisitSeed()).not.toBe(newVisitSeed());
  });
});
