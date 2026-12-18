/**
 * Music plugin — Spotify streaming-history import.
 *
 * Reads the archive Spotify sends from Account > Privacy:
 *  - Extended streaming history: `Streaming_History_Audio_<years>.json`,
 *    `Streaming_History_Video_<years>.json` (older exports: `endsong_<n>.json`).
 *    One entry per stream: `ts` (UTC, when the stream *stopped*), `ms_played`,
 *    `master_metadata_track_name`, `master_metadata_album_artist_name` (the
 *    track's main artist), `master_metadata_album_album_name`,
 *    `spotify_track_uri`; podcast and audiobook streams carry `episode_*` /
 *    `audiobook_*` fields instead of a track.
 *  - The basic "account data" history: `StreamingHistory_music_<n>.json`
 *    (older: `StreamingHistory<n>.json`) with `endTime` ("2019-02-01 09:36",
 *    UTC), `artistName`, `trackName`, `msPlayed`.
 *
 * A play starts `ms_played` before it stopped. Streams shorter than 30 seconds
 * (Spotify's own rule for counting a stream, and Last.fm's minimum) and
 * podcasts/audiobooks are counted and left out. Private-session plays are kept.
 */

import { ArchiveError, decodeArchiveText, listArchive } from '../../../server/src/services/importArchive';
import type { ScrobbleInput } from './scrobbles';

export const MIN_PLAY_MS = 30_000;
export const SPOTIFY_SOURCE = 'spotify';

export interface SpotifyHistoryFile {
  name: string;
  text: string;
}

export interface SpotifyTrackLink {
  title: string;
  artist: string;
  trackId: string;
}

export interface ParsedSpotifyHistory {
  scrobbles: ScrobbleInput[];
  /** Entries that couldn't be read (no valid time, broken entry). */
  skipped: number;
  /** Music streams under 30 seconds. */
  short: number;
  /** Podcast episodes, audiobook chapters and other non-track streams. */
  other: number;
  /** Track ids by song, from the extended history's URIs. */
  links: SpotifyTrackLink[];
  /** The history files read, in order. */
  files: string[];
}

export const NOT_SPOTIFY_EXPORT = 'No Spotify streaming history found (expected Streaming_History_Audio_*.json files)';

/** History files we read, by base name. Everything else (the ReadMe PDF, Userdata.json...) is ignored. */
export function isHistoryFile(name: string): boolean {
  return /^(streaming_history_(audio|video)_.*|endsong_\d+|streaminghistory(_music_|_podcast_)?\d+)\.json$/i.test(name);
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/** "2014-09-21T16:45:52Z" (extended) or "2019-02-01 09:36" (basic, UTC); null when not a real instant. */
export function parseSpotifyTime(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?Z?$/.exec(value.trim());
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map((v) => Number(v ?? 0));
  const date = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
  if (
    date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d ||
    h > 23 || mi > 59 || s > 59
  ) {
    return null;
  }
  return date;
}

const TRACK_URI = /^spotify:track:([A-Za-z0-9]{1,64})$/;

/** Parse the history files (any order in; read in a fixed order) into plays. */
export function parseSpotifyHistory(files: SpotifyHistoryFile[]): ParsedSpotifyHistory {
  const history = files
    .filter((f) => isHistoryFile(f.name))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  if (history.length === 0) throw new Error(NOT_SPOTIFY_EXPORT);

  const out: ParsedSpotifyHistory = { scrobbles: [], skipped: 0, short: 0, other: 0, links: [], files: [] };
  const linked = new Set<string>();
  for (const file of history) {
    let data: unknown;
    try {
      data = JSON.parse(file.text);
    } catch {
      throw new Error(`${file.name} is not valid JSON`);
    }
    if (!Array.isArray(data)) throw new Error(`${file.name} is not a Spotify streaming history file`);
    out.files.push(file.name);
    for (const entry of data) {
      const e = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
      const extended = 'ts' in e || 'ms_played' in e;
      const title = str(extended ? e.master_metadata_track_name : e.trackName);
      const artist = str(extended ? e.master_metadata_album_artist_name : e.artistName);
      const end = parseSpotifyTime(extended ? e.ts : e.endTime);
      const ms = Number(extended ? e.ms_played : e.msPlayed);
      if (!end || !Number.isFinite(ms) || ms < 0) {
        out.skipped++;
        continue;
      }
      if (!title || !artist || (!extended && ('podcastName' in e || 'episodeName' in e))) {
        out.other++;
        continue;
      }
      if (ms < MIN_PLAY_MS) {
        out.short++;
        continue;
      }
      const album = extended ? str(e.master_metadata_album_album_name) : null;
      out.scrobbles.push({
        playedAt: new Date(Math.round((end.getTime() - ms) / 1000) * 1000),
        title,
        artists: [artist],
        album,
        // The export names one artist per track; like Last.fm, it's the closest album artist there is.
        albumArtists: album ? [artist] : [],
        listenedFor: Math.round(ms / 1000),
        source: SPOTIFY_SOURCE,
      });
      const uri = extended && typeof e.spotify_track_uri === 'string' ? TRACK_URI.exec(e.spotify_track_uri) : null;
      if (uri) {
        const key = `${title.toLowerCase()}\u0000${artist.toLowerCase()}`;
        if (!linked.has(key)) {
          linked.add(key);
          out.links.push({ title, artist, trackId: uri[1] });
        }
      }
    }
  }
  return out;
}

/** Read an uploaded .zip (the whole archive) or a single history .json. */
export async function readSpotifyUpload(path: string, originalName: string, read: (p: string) => Buffer): Promise<SpotifyHistoryFile[]> {
  if (/\.json$/i.test(originalName)) {
    return [{ name: originalName.split(/[\\/]/).pop() ?? originalName, text: decodeArchiveText(read(path)) }];
  }
  const entries = (await listArchive(path)).filter((e) => isHistoryFile(e.name));
  if (entries.length === 0) throw new ArchiveError(NOT_SPOTIFY_EXPORT);
  const files: SpotifyHistoryFile[] = [];
  for (const entry of entries) files.push({ name: entry.name, text: decodeArchiveText(await entry.read()) });
  return files;
}
