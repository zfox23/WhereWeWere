/**
 * A tiny album cover that opens the album's page. An album without a cover
 * (or whose cover won't load) gets a default one, so rows line up; music that
 * isn't on any album we know of shows nothing.
 */

import { Link } from 'react-router-dom';
import { AlbumCover } from './AlbumCover';
import { albumPath } from './links';

/** `album`: its name, for one that has never been played, which has no page (or ref). */
export function AlbumArt({ artId, albumRef, album, size = 24 }: { artId?: string | null; albumRef?: string | null; album?: string | null; size?: number }) {
  if (!artId && albumRef == null && !album) return null;
  const cover = <AlbumCover artId={artId} albumRef={albumRef} album={album} px={size} className="rounded object-cover" />;
  const box = { width: size, height: size };
  if (!artId && albumRef == null) {
    return (
      <span className="inline-block shrink-0" style={box}>
        {cover}
      </span>
    );
  }
  return (
    <Link
      to={albumPath({ albumRef, artId })}
      aria-label="Show album"
      // Rows and cards around a cover are links or toggles of their own.
      onClick={(e) => e.stopPropagation()}
      className="inline-block shrink-0 rounded hover:ring-2 hover:ring-pink-400 focus-visible:ring-2 focus-visible:ring-pink-400 transition-shadow"
      style={box}
    >
      {cover}
    </Link>
  );
}
