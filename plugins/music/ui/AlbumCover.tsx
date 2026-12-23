/**
 * An album's cover: its own, and until that has loaded (or when there isn't
 * one) a default one, always the same for that album (band-class/covers).
 */

import { useState } from 'react';
import { defaultCover } from 'band-class/covers';
import { albumArtUrl } from './api';

/** The default cover of an album, by its ref ("album|artist"; no album: the artist's unknown one) or, without a ref, its name. */
export function standInCover(albumRef: string | null | undefined, album?: string | null): string {
  if (albumRef == null) return defaultCover(album);
  return defaultCover(albumRef.slice(0, Math.max(0, albumRef.lastIndexOf('|'))), albumRef);
}

interface Props {
  artId: string | null | undefined;
  albumRef?: string | null;
  /** Its name, for an album that has no ref (one never played). */
  album?: string | null;
  size?: 'thumb' | 'large';
  alt?: string;
  /** Px across, when it's a fixed size. */
  px?: number;
  className?: string;
}

export function AlbumCover({ artId, albumRef, album, size = 'thumb', alt = '', px, className = '' }: Props) {
  const [missing, setMissing] = useState<string | null>(null);
  const standIn = standInCover(albumRef, album);
  const own = artId && missing !== artId ? albumArtUrl(artId, size) : null;
  return (
    <img
      src={own ?? standIn}
      alt={alt}
      loading="lazy"
      width={px}
      height={px}
      onError={() => artId && setMissing(artId)}
      className={className}
      style={{ ...(px ? { width: px, height: px } : {}), ...(own ? { background: `center / cover url("${standIn}")` } : {}) }}
    />
  );
}
