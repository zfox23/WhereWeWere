/**
 * Albums as covers with their names and play counts, each opening its page.
 * One without a cover (or whose cover won't load) gets a default one, always
 * the same for that album.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { defaultCover } from 'band-class/covers';
import { albumArtUrl } from '../api';
import { albumPath } from '../links';
import type { ArtistAlbum } from '../types';

function GridCover({ artId, album }: { artId: string | null; album: string }) {
  const [missing, setMissing] = useState(false);
  const stand = defaultCover(album);
  const own = artId && !missing;
  return (
    <img
      src={own ? albumArtUrl(artId) : stand}
      alt=""
      loading="lazy"
      onError={() => setMissing(true)}
      style={own ? { background: `center / cover url("${stand}")` } : undefined}
      className="aspect-square w-full rounded-lg object-cover shadow-sm group-hover:ring-2 group-hover:ring-pink-400"
    />
  );
}

export function AlbumGrid({ albums, wide = false }: { albums: ArtistAlbum[]; wide?: boolean }) {
  return (
    <ul className={`grid grid-cols-3 gap-3 sm:grid-cols-4 ${wide ? 'md:grid-cols-6 lg:grid-cols-8' : ''}`} aria-label="Albums">
      {albums.map((a) => (
        <li key={a.album_ref} className="min-w-0">
          <Link to={albumPath({ albumRef: a.album_ref })} className="group block" title={a.name}>
            <GridCover artId={a.art_id} album={a.name} />
            <span className="mt-1 block truncate text-xs font-medium text-gray-900 group-hover:underline dark:text-gray-100">{a.name}</span>
          </Link>
          <span className="block text-[11px] tabular-nums text-gray-500 dark:text-gray-400">
            {a.plays.toLocaleString()} play{a.plays === 1 ? '' : 's'} · {a.unique_tracks} track{a.unique_tracks === 1 ? '' : 's'}
          </span>
        </li>
      ))}
    </ul>
  );
}
