import { Link } from 'react-router-dom';
import { Clock, Users } from 'lucide-react';
import type { TimelineItem } from '../../../client/src/types';
import { CompanionName } from '../../../client/src/components/CompanionName';
import { CardShell } from '../../../client/src/components/checkin-card/CardShell';
import Stars from '../../../client/src/components/Stars';
import { MarkdownNote } from '../../../client/src/components/checkin-card/MarkdownNote';
import { TimestampLink } from '../../../client/src/components/checkin-card/TimestampLink';
import { MEDIA_SUBTYPES, CHECKIN_TYPE_LABELS } from '../utils/media';
import { slugify } from '../../../client/src/utils/slugify';

interface MediaCardProps {
  item: TimelineItem;
  compact?: boolean;
}

export default function MediaCard({ item, compact = false }: MediaCardProps) {
  const subtype = item.media_type || 'movie';
  const config = MEDIA_SUBTYPES[subtype] || MEDIA_SUBTYPES.movie;
  const isTv = subtype === 'tv_show';
  const epLabel = isTv && item.media_season_number != null
    ? `S${item.media_season_number}E${item.media_episode_number ?? '?'}${item.media_episode_title ? ` · ${item.media_episode_title}` : ''}`
    : null;

  // A game session's playtime (Steam logs one when a session ends, or typed
  // in by hand), as "2h 10m".
  const playedMinutes = subtype === 'game'
    ? Number((item.data as { time_played_minutes?: number | null } | null | undefined)?.time_played_minutes) || 0
    : 0;
  const playedLabel = playedMinutes > 0 ? formatPlayed(playedMinutes) : null;

  // Slug is derived client-side (single source of truth: slugify).
  const detailHref = item.media_item_id
    ? `${config.detailBase}/${item.media_item_id}/${slugify(item.media_title || '')}`
    : config.searchPath;

  // For media timeline items, item.id is the media_checkins row id, so we can
  // deep-link directly to the specific check-in on the detail page.
  const checkinHref = item.media_item_id ? `${detailHref}#checkin-${item.id}` : detailHref;

  const badge =
    item.media_checkin_type === 'completed'
      ? { label: CHECKIN_TYPE_LABELS.completed, cls: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' }
      : item.media_checkin_type === 'dropped'
        ? { label: CHECKIN_TYPE_LABELS.dropped, cls: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' }
        : item.media_checkin_type === 'started'
          ? { label: CHECKIN_TYPE_LABELS.started, cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' }
          : { label: CHECKIN_TYPE_LABELS.in_progress, cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' };

  if (compact) {
    return (
      <CardShell compact>
        <div className="flex items-center gap-2 min-w-0">
          <Link to={detailHref} className="shrink-0 group">
            {item.media_image_url ? (
              <img
                src={item.media_image_url}
                alt=""
                className="w-8 h-11 object-cover rounded-md shadow-sm group-hover:ring-2 group-hover:ring-primary-400 transition-shadow"
                loading="lazy"
              />
            ) : (
              <div className="w-8 h-11 rounded-md bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-sm">
                {config.icon}
              </div>
            )}
          </Link>
          <div className="min-w-0 flex-1">
            <Link
              to={detailHref}
              className="block text-sm font-semibold text-gray-900 dark:text-gray-100 truncate hover:text-primary-600 dark:hover:text-primary-400"
            >
              {item.media_title || 'Untitled'}
            </Link>
            <span className="text-[11px] text-gray-500 dark:text-gray-400">
              {config.label}
              {epLabel ? ` · ${epLabel}` : ''}
              {playedLabel ? ` · ${playedLabel}` : ''}
            </span>
          </div>
          {item.media_rating != null && item.media_rating > 0 && (
            <Stars value={item.media_rating} size={10} />
          )}
          <TimestampLink
            to={checkinHref}
            checkedInAt={item.checked_in_at}
            timezone={item.media_timezone}
            mode="time"
            classNameOverride="mt-0 shrink-0"
          />
        </div>
      </CardShell>
    );
  }

  return (
    <CardShell>
      <div className="flex gap-3">
        <Link to={detailHref} className="shrink-0 group">
          {item.media_image_url ? (
            <img
              src={item.media_image_url}
              alt=""
              className="w-22 h-32 object-cover rounded-lg shadow-sm group-hover:ring-2 group-hover:ring-primary-400 transition-shadow"
              loading="lazy"
            />
          ) : (
            <div className="w-12 h-16 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-xl">
              {config.icon}
            </div>
          )}
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-medium text-violet-600 dark:text-violet-400 uppercase tracking-wide">
                  {config.label}
                </span>
                <span className={`inline-block px-1.5 py-0.5 rounded-full text-[10px] font-medium ${badge.cls}`}>
                  {badge.label}
                </span>
              </div>
              <Link
                to={detailHref}
                className="block font-semibold text-gray-900 dark:text-gray-100 truncate hover:text-primary-600 dark:hover:text-primary-400"
              >
                {item.media_title || 'Untitled'}
              </Link>
              {item.media_author && (
                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{item.media_author}</p>
              )}
              {epLabel && (
                <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{epLabel}</p>
              )}
              {playedLabel && (
                <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400" title="Time played">
                  <Clock size={12} className="shrink-0" />
                  {playedLabel}
                </p>
              )}
            </div>
            {item.media_rating != null && item.media_rating > 0 && (
              <Stars value={item.media_rating} />
            )}
          </div>
          {item.companions && item.companions.length > 0 && (
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-600 dark:text-gray-300">
              <Users size={13} className="text-gray-400 shrink-0" />
              {item.companions.map((name) => (
                <CompanionName key={name} name={name} />
              ))}
            </p>
          )}
          {item.notes && (
            <div className="mt-1">
              <MarkdownNote note={item.notes} collapsible />
            </div>
          )}
        </div>
      </div>
      <TimestampLink
        to={checkinHref}
        checkedInAt={item.checked_in_at}
        timezone={item.media_timezone}
        mode="time"
      />
    </CardShell>
  );
}

/** "2h 10m", "45m", "3h" for a number of minutes. */
function formatPlayed(totalMinutes: number): string {
  const minutes = Math.round(totalMinutes);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
