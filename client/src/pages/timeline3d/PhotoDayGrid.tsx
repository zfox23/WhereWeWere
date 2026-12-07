/**
 * Tapping a photo in the 3D timeline's photo cloud opens the whole day's
 * photos in a grid, with the tapped one highlighted and scrolled into view.
 * Each photo opens in Immich.
 */

/**
 * The grid opens as the finger lifts, and the browser then sends a click
 * to whatever is under it: often a photo in the grid that has just
 * appeared there. Clicks this soon after opening are ignored.
 */
export const GHOST_CLICK_MS = 500;

import { useEffect, useRef, type MouseEvent } from 'react';
import { X } from 'lucide-react';
import { immich as immichApi, type DayPhoto } from '../../api/client';

export function PhotoDayGrid({
  dateLabel,
  photos,
  highlight,
  immichUrl,
  onClose,
}: {
  dateLabel: string;
  photos: DayPhoto[];
  /** The tapped photo's id. */
  highlight: string;
  immichUrl: string | null;
  onClose: () => void;
}) {
  const highlighted = useRef<HTMLElement | null>(null);
  const openedAt = useRef(performance.now());
  useEffect(() => {
    openedAt.current = performance.now();
    highlighted.current?.scrollIntoView?.({ block: 'center' });
  }, [highlight]);
  const ignoreGhostClick = (e: MouseEvent) => {
    if (performance.now() - openedAt.current < GHOST_CLICK_MS) e.preventDefault();
  };

  return (
    <div
      role="dialog"
      aria-label={`Photos from ${dateLabel}`}
      className="absolute z-50 inset-x-2 bottom-2 md:inset-x-auto md:right-4 md:top-16 md:bottom-4 md:w-[30rem] max-h-[75%] md:max-h-none flex flex-col rounded-2xl border border-white/15 bg-white/95 dark:bg-gray-900/95 shadow-2xl"
    >
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200/70 dark:border-gray-700/70">
        <span className="text-sm font-semibold text-gray-700 dark:text-gray-200">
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
              src={immichApi.thumbnailUrl(photo.id)}
              alt={photo.originalFileName}
              loading="lazy"
              className="w-full aspect-square object-cover rounded-lg bg-gray-100 dark:bg-gray-800"
            />
          );
          const ring = isHighlight ? 'ring-4 ring-primary-500 ring-offset-2 ring-offset-white dark:ring-offset-gray-900' : '';
          const ref = (el: HTMLElement | null) => {
            if (isHighlight) highlighted.current = el;
          };
          return immichUrl ? (
            <a
              key={photo.id}
              ref={ref}
              href={`${immichUrl}/photos/${photo.id}`}
              target="_blank"
              rel="noreferrer"
              onClick={ignoreGhostClick}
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
