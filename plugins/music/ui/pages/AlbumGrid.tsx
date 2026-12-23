/**
 * Albums as covers with their names and play counts, each opening its page.
 * One without a cover (or whose cover won't load) gets a default one, always
 * the same for that album.
 */

import { Link } from 'react-router-dom';
import { AlbumCover } from '../AlbumCover';
import { albumPath } from '../links';
import type { ArtistAlbum } from '../types';

export function AlbumGrid({ albums, wide = false }: { albums: ArtistAlbum[]; wide?: boolean }) {
  return (
    <ul className={`grid grid-cols-3 gap-3 sm:grid-cols-4 ${wide ? 'md:grid-cols-6 lg:grid-cols-8' : ''}`} aria-label="Albums">
      {albums.map((a) => (
        <li key={a.album_ref} className="min-w-0">
          <Link to={albumPath({ albumRef: a.album_ref })} className="group block" title={a.name}>
            <AlbumCover
              artId={a.art_id}
              albumRef={a.album_ref}
              className="aspect-square w-full rounded-lg object-cover shadow-sm group-hover:ring-2 group-hover:ring-pink-400"
            />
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
