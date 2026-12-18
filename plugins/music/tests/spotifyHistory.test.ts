import { describe, expect, it } from 'vitest';
import { isHistoryFile, NOT_SPOTIFY_EXPORT, parseSpotifyHistory, parseSpotifyTime } from '../services/spotifyHistory';

const extended = (over: Record<string, unknown> = {}) => ({
  ts: '2014-09-21T16:50:54Z',
  platform: 'android',
  ms_played: 302800,
  conn_country: 'US',
  master_metadata_track_name: 'Secret Crowds',
  master_metadata_album_artist_name: 'Angels & Airwaves',
  master_metadata_album_album_name: 'I-Empire',
  spotify_track_uri: 'spotify:track:0MhXc0ygpGgg9wFUkC9k6T',
  episode_name: null,
  episode_show_name: null,
  spotify_episode_uri: null,
  skipped: false,
  incognito_mode: false,
  ...over,
});

const file = (name: string, rows: unknown[]) => ({ name, text: JSON.stringify(rows) });

describe('parseSpotifyTime', () => {
  it('reads the extended and basic formats as UTC', () => {
    expect(parseSpotifyTime('2014-09-21T16:45:52Z')?.toISOString()).toBe('2014-09-21T16:45:52.000Z');
    expect(parseSpotifyTime('2019-02-01 09:36')?.toISOString()).toBe('2019-02-01T09:36:00.000Z');
  });
  it('refuses impossible dates and other text', () => {
    expect(parseSpotifyTime('2014-02-30T10:00:00Z')).toBeNull();
    expect(parseSpotifyTime('2014-09-21T24:00:00Z')).toBeNull();
    expect(parseSpotifyTime('yesterday')).toBeNull();
    expect(parseSpotifyTime(1700000000)).toBeNull();
  });
});

describe('isHistoryFile', () => {
  it('knows the history files and ignores the rest of the archive', () => {
    for (const n of ['Streaming_History_Audio_2014.json', 'Streaming_History_Audio_2019-2020_3.json', 'Streaming_History_Video_2026.json', 'endsong_0.json', 'StreamingHistory0.json', 'StreamingHistory_music_2.json']) {
      expect(isHistoryFile(n)).toBe(true);
    }
    for (const n of ['ReadMeFirst_ExtendedStreamingHistory.pdf', 'Userdata.json', 'Playlist1.json']) expect(isHistoryFile(n)).toBe(false);
  });
});

describe('parseSpotifyHistory', () => {
  it('turns a stream into a play that started ms_played before ts', () => {
    const out = parseSpotifyHistory([file('Streaming_History_Audio_2014.json', [extended()])]);
    expect(out.scrobbles).toEqual([
      {
        playedAt: new Date('2014-09-21T16:45:51.000Z'), // 16:50:54 − 302.8s, rounded
        title: 'Secret Crowds',
        artists: ['Angels & Airwaves'],
        album: 'I-Empire',
        albumArtists: ['Angels & Airwaves'],
        listenedFor: 303,
        source: 'spotify',
      },
    ]);
    expect(out.links).toEqual([{ title: 'Secret Crowds', artist: 'Angels & Airwaves', trackId: '0MhXc0ygpGgg9wFUkC9k6T' }]);
  });

  it('leaves out streams under 30 seconds and podcasts, keeps private-session plays and music videos', () => {
    const out = parseSpotifyHistory([
      file('Streaming_History_Audio_2026.json', [
        extended({ ms_played: 21747, skipped: true }),
        extended({ ms_played: 30000, incognito_mode: true }),
        extended({ master_metadata_track_name: null, master_metadata_album_artist_name: null, spotify_track_uri: null, episode_name: 'Ep 1', episode_show_name: 'Show' }),
        extended({ ts: 'garbage' }),
        null,
      ]),
      file('Streaming_History_Video_2026.json', [extended({ master_metadata_track_name: 'Video Song' })]),
    ]);
    expect(out.scrobbles.map((s) => s.title)).toEqual(['Secret Crowds', 'Video Song']);
    expect(out).toMatchObject({ short: 1, other: 1, skipped: 2 });
  });

  it('reads files in name order whatever the archive order, and ignores other files', () => {
    const out = parseSpotifyHistory([
      file('Streaming_History_Audio_2026.json', [extended({ ts: '2026-01-02T15:53:04Z', master_metadata_track_name: 'B' })]),
      { name: 'Userdata.json', text: '{}' },
      file('Streaming_History_Audio_2014.json', [extended({ master_metadata_track_name: 'A' })]),
    ]);
    expect(out.scrobbles.map((s) => s.title)).toEqual(['A', 'B']);
    expect(out.files).toEqual(['Streaming_History_Audio_2014.json', 'Streaming_History_Audio_2026.json']);
  });

  it('reads the basic account-data history and leaves its podcasts out', () => {
    const out = parseSpotifyHistory([
      file('StreamingHistory_music_0.json', [{ endTime: '2019-02-01 09:36', artistName: 'Ratatat', trackName: 'Loud Pipes', msPlayed: 60000 }]),
      file('StreamingHistory_podcast_0.json', [{ endTime: '2019-02-01 10:00', podcastName: 'Show', episodeName: 'Ep', msPlayed: 600000 }]),
    ]);
    expect(out.scrobbles).toEqual([
      { playedAt: new Date('2019-02-01T09:35:00Z'), title: 'Loud Pipes', artists: ['Ratatat'], album: null, albumArtists: [], listenedFor: 60, source: 'spotify' },
    ]);
    expect(out.other).toBe(1);
    expect(out.links).toEqual([]);
  });

  it('records one link per song and ignores non-track URIs', () => {
    const out = parseSpotifyHistory([
      file('Streaming_History_Audio_2014.json', [extended(), extended({ ts: '2014-09-22T10:00:00Z' }), extended({ master_metadata_track_name: 'Other', spotify_track_uri: 'spotify:local:x' })]),
    ]);
    expect(out.scrobbles).toHaveLength(3);
    expect(out.links).toHaveLength(1);
  });

  it('refuses archives without history and broken history files', () => {
    expect(() => parseSpotifyHistory([{ name: 'Userdata.json', text: '{}' }])).toThrow(NOT_SPOTIFY_EXPORT);
    expect(() => parseSpotifyHistory([{ name: 'endsong_0.json', text: '{' }])).toThrow('endsong_0.json is not valid JSON');
    expect(() => parseSpotifyHistory([{ name: 'endsong_0.json', text: '{}' }])).toThrow('not a Spotify streaming history file');
  });
});
