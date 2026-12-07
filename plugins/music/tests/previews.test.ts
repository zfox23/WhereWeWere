import { describe, expect, it } from 'vitest';
import { itunesCandidates, LookupLimiter } from '../services/previews';
import { pickTrack } from '../services/spotifyMatch';

const song = (trackName: string, artistName: string, previewUrl: string | undefined, kind = 'song') => ({
  kind,
  trackName,
  artistName,
  collectionName: 'Album',
  previewUrl,
});

describe('matching an iTunes preview', () => {
  it('picks the preview of the same song by the same artist, through joint credits and remaster tags', () => {
    const results = [
      song('Known You Before (Live)', 'Jason Ross', 'https://audio.itunes.apple.com/live.m4a'),
      song('Other Song', 'Jason Ross', 'https://audio.itunes.apple.com/other.m4a'),
      song('Known You Before', 'Jason Ross & Seven Lions', 'https://audio.itunes.apple.com/right.m4a'),
    ];
    expect(pickTrack(itunesCandidates(results), { title: 'Known You Before - 2020 Remaster', artist: 'Seven Lions' })).toBe(
      'https://audio.itunes.apple.com/right.m4a',
    );
  });

  it('skips results without a preview, music videos, and other artists', () => {
    const results = [
      song('Hello', 'Adele', undefined),
      song('Hello', 'Adele', 'https://video.itunes.apple.com/v.m4v', 'music-video'),
      song('Hello', 'Lionel Richie', 'https://audio.itunes.apple.com/lionel.m4a'),
    ];
    expect(pickTrack(itunesCandidates(results), { title: 'Hello', artist: 'Adele' })).toBeNull();
  });
});

describe('rationing iTunes searches', () => {
  it('allows so many a minute, then none until the minute has passed', () => {
    let now = 0;
    const limiter = new LookupLimiter(3, 120_000, () => now);
    expect([limiter.take(), limiter.take(), limiter.take(), limiter.take()]).toEqual([true, true, true, false]);
    now = 30_000;
    expect(limiter.take()).toBe(false);
    now = 60_001;
    expect(limiter.take()).toBe(true);
  });

  it('pauses for a while once Apple turns one away', () => {
    let now = 0;
    const limiter = new LookupLimiter(15, 120_000, () => now);
    limiter.pause();
    expect(limiter.take()).toBe(false);
    now = 119_999;
    expect(limiter.take()).toBe(false);
    now = 120_000;
    expect(limiter.take()).toBe(true);
  });
});
