/**
 * Tapping a photo in the 3D timeline's photo cloud opens the whole day's
 * photos in a grid, with the tapped one highlighted and scrolled into view.
 * Each photo opens in Immich.
 */

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { immich as immichApi, type DayPhoto, type SharePerson } from '../../api/client';
import { OwnerDot } from '../../sharing/OwnerDot';

export function PhotoDayGrid({
  dateLabel,
  photos,
  highlight,
  immichUrl,
  owner,
  thumbUrl,
  onClose,
}: {
  dateLabel: string;
  photos: DayPhoto[];
  /** The tapped photo's id. */
  highlight: string;
  immichUrl: string | null;
  /** Set for someone else's photos (shared with you): they open as a large preview. */
  owner?: SharePerson | null;
  /** Thumbnail URL (default: your own Immich's). */
  thumbUrl?: (id: string, size?: 'thumbnail' | 'preview') => string;
  onClose: () => void;
}) {
  const thumb = thumbUrl ?? ((id: string, size?: 'thumbnail' | 'preview') => immichApi.thumbnailUrl(id, size));
  const highlighted = useRef<HTMLElement | null>(null);
  useEffect(() => {
    highlighted.current?.scrollIntoView?.({ block: 'center' });
  }, [highlight]);

  return (
    <div
      role="dialog"
      aria-label={`Photos from ${dateLabel}`}
      className="absolute z-50 inset-x-2 bottom-2 md:inset-x-auto md:right-4 md:top-16 md:bottom-4 md:w-[30rem] max-h-[75%] md:max-h-none flex flex-col rounded-2xl border border-white/15 bg-white/95 dark:bg-gray-900/95 shadow-2xl"
    >
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200/70 dark:border-gray-700/70">
        <span className="flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-200">
          {owner && <OwnerDot person={owner} size={18} />}
          {dateLabel} · {photos.length} {photos.length === 1 ? 'photo' : 'photos'}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
          aria-label="Close"
        >
          <X size={16} />
        </button>
      </div>
      <div className="overflow-y-auto p-2 grid grid-cols-3 gap-1.5">
        {photos.map((photo) => {
          const isHighlight = photo.id === highlight;
          const img = (
            <img
              src={thumb(photo.id)}
              alt={photo.originalFileName}
              loading="lazy"
              className="w-full aspect-square object-cover rounded-lg bg-gray-100 dark:bg-gray-800"
            />
          );
          const ring = isHighlight ? 'ring-4 ring-primary-500 ring-offset-2 ring-offset-white dark:ring-offset-gray-900' : '';
          const ref = (el: HTMLElement | null) => {
            if (isHighlight) highlighted.current = el;
          };
          const href = owner ? thumb(photo.id, 'preview') : immichUrl ? `${immichUrl}/photos/${photo.id}` : null;
          return href ? (
            <a
              key={photo.id}
              ref={ref}
              href={href}
              target="_blank"
              rel="noreferrer"
              aria-current={isHighlight ? 'true' : undefined}
              className={`block rounded-lg ${ring}`}
            >
              {img}
            </a>
          ) : (
            <div key={photo.id} ref={ref} aria-current={isHighlight ? 'true' : undefined} className={`rounded-lg ${ring}`}>
              {img}
            </div>
          );
        })}
      </div>
    </div>
  );
}
