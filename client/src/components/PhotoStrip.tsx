import { useState, useEffect, useCallback, useRef } from 'react';
import { ChevronRight } from 'lucide-react';
import { immich as immichApi, sharing } from '../api/client';
import type { ImmichAsset } from '../types';
import { OwnerDot } from '../sharing/OwnerDot';

const THUMB_SIZE = 92;
const THUMB_GAP = 2;

interface PhotoStripProps {
  assets: ImmichAsset[];
  /** Your own Immich at the check-in's time; without it there's no "more" link. */
  moreUrl?: string | null;
  immichUrl?: string | null;
}

/**
 * Where a thumbnail opens: your own photos in your Immich; someone else's
 * (shared with you) as a large preview, since their Immich isn't yours to open.
 */
function photoLinks(asset: ImmichAsset, immichUrl?: string | null): { href: string | null; src: string } {
  if (asset.owner) {
    return {
      href: sharing.thumbnailUrl(asset.owner.id, asset.id, 'preview'),
      src: sharing.thumbnailUrl(asset.owner.id, asset.id),
    };
  }
  // Yours on someone else's card: a large preview (the card has no Immich link).
  if (asset.self) return { href: immichApi.thumbnailUrl(asset.id, 'preview'), src: immichApi.thumbnailUrl(asset.id) };
  return { href: immichUrl ? `${immichUrl}/photos/${asset.id}` : null, src: immichApi.thumbnailUrl(asset.id) };
}

export function PhotoStrip({ assets, moreUrl, immichUrl }: PhotoStripProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [visibleCount, setVisibleCount] = useState(assets.length);

  const measure = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const width = el.clientWidth;
    const moreButtonWidth = 40;
    const maxFit = Math.floor((width + THUMB_GAP) / (THUMB_SIZE + THUMB_GAP));
    const maxFitWithMore = Math.floor((width - moreButtonWidth - THUMB_GAP + THUMB_GAP) / (THUMB_SIZE + THUMB_GAP));

    if (maxFit >= assets.length) {
      setVisibleCount(assets.length);
    } else {
      setVisibleCount(Math.max(1, maxFitWithMore));
    }
  }, [assets.length]);

  useEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [measure]);

  const hasMore = visibleCount < assets.length && Boolean(moreUrl);

  return (
    <div ref={containerRef} className="mt-2 flex items-center gap-1">
      {assets.slice(0, visibleCount).map((asset) => {
        const { href, src } = photoLinks(asset, immichUrl);
        const img = (
          <img
            src={src}
            alt={asset.originalFileName}
            width={THUMB_SIZE}
            height={THUMB_SIZE}
            className="object-cover"
            style={{ width: THUMB_SIZE, height: THUMB_SIZE }}
            loading="lazy"
          />
        );
        return (
          <span key={`${asset.owner?.id ?? ''}:${asset.id}`} className="relative shrink-0" data-shared-photo={asset.owner ? '' : undefined}>
            {href ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-lg overflow-hidden hover:ring-2 hover:ring-primary-400 transition-all"
              >
                {img}
              </a>
            ) : (
              <span className="block rounded-lg overflow-hidden">{img}</span>
            )}
            {asset.owner && <OwnerDot person={asset.owner} size={16} className="absolute bottom-1 right-1 pointer-events-none" />}
            {asset.self && <OwnerDot person={asset.self} self size={16} className="absolute bottom-1 right-1 pointer-events-none" />}
          </span>
        );
      })}
      {hasMore && (
        <a
          href={moreUrl ?? undefined}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 flex items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors text-xs font-medium text-gray-500 dark:text-gray-400"
          style={{ width: 36, height: THUMB_SIZE }}
          title={`${assets.length - visibleCount} more`}
        >
          <ChevronRight size={16} />
        </a>
      )}
    </div>
  );
}
