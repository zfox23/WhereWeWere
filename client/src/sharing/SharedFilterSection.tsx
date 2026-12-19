import { CalendarCheck, Image as ImageIcon } from 'lucide-react';
import { OwnerDot } from './OwnerDot';
import { personName } from './people';
import { useIncomingShares } from './useIncomingShares';
import { useAuth } from '../contexts/AuthContext';
import type { IncomingShare } from '../api/client';
import type { PeopleKind, PeopleSource } from './peopleView';

const CHIP_BASE =
  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors';
const CHIP_ON =
  'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300';
const CHIP_OFF =
  'border-gray-200 dark:border-gray-700 bg-white/60 dark:bg-gray-800/60 text-gray-600 dark:text-gray-300 hover:border-primary-400 dark:hover:border-primary-600';
const SECTION_LABEL = 'text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400';

/** A temporary view (Home): switches read and write URL overrides, and you get a row too. */
export interface PeopleViewControl {
  isShown: (source: PeopleSource, kind: PeopleKind) => boolean;
  toggle: (source: PeopleSource, kind: PeopleKind) => void;
}

/**
 * "Shared with me" in the timeline filters: for each person who shares
 * with you, whether their check-ins and their photos show. Without `view`
 * the switches are saved to your account (the same switches as Settings >
 * Sharing); with it (2D Home) they are a temporary view in the URL, and
 * there's a "You" row for your own. Nothing when nobody shares with you.
 */
export function SharedFilterSection({ view }: { view?: PeopleViewControl } = {}) {
  const { shares, setView } = useIncomingShares();
  const { user } = useAuth();
  if (!shares || shares.length === 0) return null;

  const chip = (active: boolean) => `${CHIP_BASE} ${active ? CHIP_ON : CHIP_OFF}`;
  const shown = (share: IncomingShare, kind: PeopleKind) =>
    view ? view.isShown(share.owner.id, kind) : kind === 'checkins' ? share.show_checkins : share.show_photos;
  const toggle = (share: IncomingShare, kind: PeopleKind) => {
    if (view) return view.toggle(share.owner.id, kind);
    const prefs = kind === 'checkins' ? { show_checkins: !share.show_checkins } : { show_photos: !share.show_photos };
    setView(share.id, prefs).catch(() => {});
  };

  const switches = (name: string, onCheckins: boolean | null, onPhotos: boolean | null, flip: (kind: PeopleKind) => void) => (
    <>
      {onCheckins !== null && (
        <button
          type="button"
          aria-pressed={onCheckins}
          aria-label={`${name} check-ins`}
          onClick={() => flip('checkins')}
          className={chip(onCheckins)}
        >
          <CalendarCheck size={14} />
          Check-ins
        </button>
      )}
      {onPhotos !== null && (
        <button
          type="button"
          aria-pressed={onPhotos}
          aria-label={`${name} photos`}
          onClick={() => flip('photos')}
          className={chip(onPhotos)}
        >
          <ImageIcon size={14} />
          Photos
        </button>
      )}
    </>
  );

  return (
    <section className="space-y-2" aria-label={view ? 'People' : 'Shared with me'}>
      <h3 className={SECTION_LABEL}>{view ? 'People' : 'Shared with me'}</h3>
      <ul className="space-y-2">
        {view && (
          <li className="flex flex-wrap items-center gap-2">
            <span className="flex min-w-0 items-center gap-2 mr-1">
              {user && <OwnerDot person={user} self size={20} />}
              <span className="truncate text-sm text-gray-700 dark:text-gray-200">You</span>
            </span>
            {switches('Your', view.isShown('me', 'checkins'), view.isShown('me', 'photos'), (kind) => view.toggle('me', kind))}
          </li>
        )}
        {shares.map((share) => {
          const name = personName(share.owner);
          const hasCheckins = share.all_types || share.checkin_types.length > 0;
          return (
            <li key={share.id} className="flex flex-wrap items-center gap-2">
              <span className="flex min-w-0 items-center gap-2 mr-1">
                <OwnerDot person={share.owner} size={20} />
                <span className="truncate text-sm text-gray-700 dark:text-gray-200">{name}</span>
              </span>
              {switches(
                `${name}'s`,
                hasCheckins ? shown(share, 'checkins') : null,
                share.share_immich ? shown(share, 'photos') : null,
                (kind) => toggle(share, kind),
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
