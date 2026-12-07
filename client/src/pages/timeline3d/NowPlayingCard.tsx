/**
 * What the 3D timeline's soundtrack is playing: one card, showing the
 * loudest song in the mix (while crossfading, it changes over halfway),
 * with its cover, name, artist and plays in its period. Tapping it opens
 * the song in Spotify.
 */

import { Music } from 'lucide-react';
import { albumArtUrl, spotify } from '../../../../plugins/music/ui/api';
import type { NowPlaying, Period } from './soundtrack';

function openInSpotify(songKey: string) {
  // Opened straight away (a tap may open a window), then pointed at the song.
  const win = window.open('about:blank', '_blank');
  spotify
    .link({ kind: 'song', songKey })
    .then((link) => {
      if (win) win.location.href = link.url;
      else window.location.href = link.url;
    })
    .catch(() => win?.close());
}

const PERIOD_NAME: Record<Period, string> = { day: 'that day', '3days': 'in those 3 days', week: 'that week', month: 'that month' };

export function NowPlayingCard({ playing, period }: { playing: NowPlaying[]; period: Period }) {
  // The loudest song (the list is loudest first).
  const song = playing[0]?.song;
  if (!song) return null;
  return (
    <button
      type="button"
      onClick={() => openInSpotify(song.songKey)}
      className="absolute z-40 left-3 bottom-3 flex max-w-[min(20rem,calc(100%-6rem))] items-center gap-2.5 rounded-xl bg-gray-900/80 backdrop-blur px-2 py-1.5 text-left shadow-lg ring-1 ring-white/10"
      aria-live="polite"
      aria-label={`Now playing: ${song.title} by ${song.artists.join(', ')}. Open in Spotify`}
    >
      {song.artId ? (
        <img key={song.artId} src={albumArtUrl(song.artId)} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />
      ) : (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-gray-800 text-gray-400">
          <Music size={18} />
        </span>
      )}
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-white">{song.title}</span>
        <span className="block truncate text-xs text-gray-300">{song.artists.join(', ')}</span>
        <span className="block text-[11px] text-gray-400">
          {song.plays} {song.plays === 1 ? 'play' : 'plays'} {PERIOD_NAME[period]}
        </span>
      </span>
    </button>
  );
}
