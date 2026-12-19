import type { ReactNode } from 'react';
import type { ImmichAsset } from '../../types';
import { buildImmichTimeUrl } from '../../utils/checkin';
import { PhotoStrip } from '../PhotoStrip';

interface PhotoSectionProps {
  immichUrl?: string | null;
  assets?: ImmichAsset[] | null;
  checkedInAt: string;
  fallbackLinkContent?: ReactNode;
}

export function PhotoSection({ immichUrl, assets, checkedInAt, fallbackLinkContent }: PhotoSectionProps) {
  // Photos someone shared with you show even when you have no Immich yourself.
  // So do your own photos on someone else's card.
  const hasShared = Boolean(assets?.some((a) => a.owner || a.self));
  if (!immichUrl && !hasShared) {
    return null;
  }

  const hasPhotos = Boolean(assets && assets.length > 0);

  return (
    <>
      {hasPhotos && (
        <PhotoStrip
          assets={assets!}
          moreUrl={immichUrl ? buildImmichTimeUrl(immichUrl, checkedInAt) : null}
          immichUrl={immichUrl}
        />
      )}
    </>
  );
}