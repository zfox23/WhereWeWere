/**
 * What the 3D timeline's soundtrack is playing: each song in the mix (two
 * while crossfading between weeks, each as strong as it sounds), with its
 * cover, name, artist and plays that week. Tapping one opens it in Spotify.
 */

import { Music } from 'lucide-react';
import { albumArtUrl, spotify } from '../../../../plugins/music/ui/api';
import type { NowPlaying } from './soundtrack';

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

export function NowPlayingCard({ playing }: { playing: NowPlaying[] }) {
  if (playing.length === 0) return null;
  return (
    <div className="absolute z-40 left-3 bottom-3 flex flex-col gap-1.5 max-w-[min(20rem,calc(100%-6rem))]" aria-live="polite">
      {playing.map(({ song, weight }) => (
        <button
          key={song.songKey}
          type="button"
          onClick={() => openInSpotify(song.songKey)}
          style={{ opacity: Math.max(0.25, weight) }}
          className="flex items-center gap-2.5 rounded-xl bg-gray-900/80 backdrop-blur px-2 py-1.5 text-left shadow-lg ring-1 ring-white/10 transition-opacity"
          aria-label={`Now playing: ${song.title} by ${song.artists.join(', ')}. Open in Spotify`}
        >
          {song.artId ? (
            <img src={albumArtUrl(song.artId)} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-gray-800 text-gray-400">
              <Music size={18} />
            </span>
          )}
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-white">{song.title}</span>
            <span className="block truncate text-xs text-gray-300">{song.artists.join(', ')}</span>
            <span className="block text-[11px] text-gray-400">
              {song.plays} {song.plays === 1 ? 'play' : 'plays'} this week
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}
