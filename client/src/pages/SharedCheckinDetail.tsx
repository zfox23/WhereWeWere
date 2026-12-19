import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Loader2, Lock } from 'lucide-react';
import type { PluginTimelineEntry } from 'wwp-shared';
import { ApiError, sharing } from '../api/client';
import type { ImmichAsset, TimelineItem } from '../types';
import { BackButton } from '../components/BackButton';
import { PluginTimelineCard } from '../plugins/autoCard';
import { getClientPlugin } from '../plugins/registry';
import { usePageTitle } from '../utils/pageTitle';
import { useIncomingShares } from '../sharing/useIncomingShares';
import { OwnerDot } from '../sharing/OwnerDot';
import { personName } from '../sharing/people';
import { SharedCard } from '../sharing/SharedCard';

/**
 * A check-in someone shared with you, read-only: their card in full and
 * the photos they took around it (when they share photos).
 */
export default function SharedCheckinDetail() {
  const { ownerId = '', type = '', id = '' } = useParams();
  const { shares } = useIncomingShares();
  const share = shares?.find((s) => s.owner.id === ownerId) ?? null;
  const owner = share?.owner ?? null;
  const [item, setItem] = useState<TimelineItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<ImmichAsset[] | null>(null);
  usePageTitle(owner ? `${personName(owner)}'s check-in` : 'Shared check-in');

  const plugin = getClientPlugin(type);
  const SharedPage = plugin?.client.sharedDetailPage ?? null;

  useEffect(() => {
    // Types outside the timeline load their own read-only page.
    if (SharedPage) return;
    let cancelled = false;
    setItem(null);
    setError(null);
    sharing
      .item(ownerId, type, id)
      .then((row) => !cancelled && setItem(row))
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof ApiError && err.status === 404 ? 'This check-in is no longer shared with you.' : 'Could not load this check-in.');
      });
    return () => {
      cancelled = true;
    };
  }, [ownerId, type, id, SharedPage]);

  useEffect(() => {
    if (SharedPage || !share?.share_immich || !owner) return;
    let cancelled = false;
    sharing
      .photosForCheckins(ownerId, [id])
      .then((data) => !cancelled && setPhotos((data[id] ?? []).map((a) => ({ ...a, owner }))))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [SharedPage, share?.share_immich, owner, ownerId, id]);

  return (
    <div className="max-w-2xl space-y-4">
      <BackButton />
      {owner && (
        <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
          <OwnerDot person={owner} size={22} />
          <span>
            Shared by <span className="font-semibold">{personName(owner)}</span>
          </span>
          <span className="ml-auto inline-flex items-center gap-1 text-xs text-gray-400 dark:text-gray-500">
            <Lock size={12} /> Read-only
          </span>
        </div>
      )}
      {SharedPage && <SharedPage ownerId={ownerId} id={id} />}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!SharedPage && !item && !error && <Loader2 className="animate-spin text-primary-600" size={24} />}
      {item && plugin && owner && (
        <SharedCard owner={owner} item={item}>
          <PluginTimelineCard
            item={item as unknown as PluginTimelineEntry}
            plugin={plugin}
            integrations={{ immich_url: null, dawarich_url: null }}
            photos={null}
          />
        </SharedCard>
      )}
      {photos && photos.length > 0 && owner && (
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {personName(owner)}'s photos from around then
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {photos.map((p) => (
              <a
                key={p.id}
                href={sharing.thumbnailUrl(ownerId, p.id, 'preview')}
                target="_blank"
                rel="noopener noreferrer"
                className="block overflow-hidden rounded-xl hover:ring-2 hover:ring-primary-400 transition-all"
              >
                <img
                  src={sharing.thumbnailUrl(ownerId, p.id, 'preview')}
                  alt={p.originalFileName}
                  className="aspect-square w-full object-cover"
                  loading="lazy"
                />
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
