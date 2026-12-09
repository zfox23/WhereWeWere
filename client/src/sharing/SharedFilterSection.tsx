import { CalendarCheck, Image as ImageIcon } from 'lucide-react';
import { OwnerDot } from './OwnerDot';
import { personName } from './people';
import { useIncomingShares } from './useIncomingShares';

const CHIP_BASE =
  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors';
const CHIP_ON =
  'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300';
const CHIP_OFF =
  'border-gray-200 dark:border-gray-700 bg-white/60 dark:bg-gray-800/60 text-gray-600 dark:text-gray-300 hover:border-primary-400 dark:hover:border-primary-600';
const SECTION_LABEL = 'text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400';

/**
 * "Shared with me" in the timeline filters: for each person who shares
 * with you, whether their check-ins and their photos show. Saved to your
 * account (the same switches as Settings > Sharing). Nothing when nobody
 * shares with you.
 */
export function SharedFilterSection() {
  const { shares, setView } = useIncomingShares();
  if (!shares || shares.length === 0) return null;

  const chip = (active: boolean) => `${CHIP_BASE} ${active ? CHIP_ON : CHIP_OFF}`;

  return (
    <section className="space-y-2" aria-label="Shared with me">
      <h3 className={SECTION_LABEL}>Shared with me</h3>
      <ul className="space-y-2">
        {shares.map((share) => {
          const name = personName(share.owner);
          const hasCheckins = share.all_types || share.checkin_types.length > 0;
          return (
            <li key={share.id} className="flex flex-wrap items-center gap-2">
              <span className="flex min-w-0 items-center gap-2 mr-1">
                <OwnerDot person={share.owner} size={20} />
                <span className="truncate text-sm text-gray-700 dark:text-gray-200">{name}</span>
              </span>
              {hasCheckins && (
                <button
                  type="button"
                  aria-pressed={share.show_checkins}
                  aria-label={`${name}'s check-ins`}
                  onClick={() => setView(share.id, { show_checkins: !share.show_checkins }).catch(() => {})}
                  className={chip(share.show_checkins)}
                >
                  <CalendarCheck size={14} />
                  Check-ins
                </button>
              )}
              {share.share_immich && (
                <button
                  type="button"
                  aria-pressed={share.show_photos}
                  aria-label={`${name}'s photos`}
                  onClick={() => setView(share.id, { show_photos: !share.show_photos }).catch(() => {})}
                  className={chip(share.show_photos)}
                >
                  <ImageIcon size={14} />
                  Photos
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
