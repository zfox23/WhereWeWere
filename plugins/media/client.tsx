/**
 * Media check-in type — client half.
 *
 * Media is a custom-storage plugin: check-ins live in `media_checkins` and
 * the timeline carries the legacy `media_*` columns on the shared envelope,
 * so the existing MediaCard renders straight from the timeline row (no
 * `data` object to unpack). The check-in flow is a multi-step search-first
 * experience (search for the item, then create the check-in against it)
 * with per-subtype routes, so the app's router registers the plugin's page
 * components directly — see `checkInForm`/`detailPage` notes below.
 */

import type {
  CheckinTypeClientPlugin,
  CheckinCardProps,
  CheckInFormProps,
  PluginFilterSectionProps,
  PluginProfileTabProps,
  PluginReflectionCardProps,
} from 'wwp-shared';
import { BookOpen, Clapperboard, Film, Gamepad2, Tv } from 'lucide-react';
import { manifest } from './manifest';
import MediaCheckInLanding from './ui/pages/MediaCheckInLanding';
import { MediaReflectionCard } from './ui/MediaReflectionCard';
import MediaCard from './ui/MediaCard';
import MediaFilter from './ui/MediaFilter';
import { MediaTab } from './ui/MediaTab';
import { HardcoverConnection, IgdbConnection, PlexConnection, TmdbConnection, mediaKeysStatus } from './ui/MediaSettings';
import { SteamSettings } from './ui/SteamSettings';
import { YamtrackImportSection } from './ui/YamtrackImportSection';
import { plexWebhook, steam } from './ui/api';

const CARD = 'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6';
import type { TimelineItem } from '../../client/src/types';
import { hasColumns } from '../../client/src/plugins/fileSample';

/**
 * Timeline card adapter. The media branch of the unified timeline emits the
 * legacy `media_*` columns on the envelope row, which is exactly the shape
 * the pre-plugin MediaCard consumed as a `TimelineItem`.
 */
function MediaCardAdapter(props: CheckinCardProps) {
  return <MediaCard item={props.item as unknown as TimelineItem} compact={props.compact} />;
}

function MediaFilterSection(props: PluginFilterSectionProps) {
  return (
    <MediaFilter
      included={props.included}
      filtersDisabled={props.filtersDisabled}
      sectionDisabled={props.sectionDisabled}
      typeToggleDisabled={props.typeToggleDisabled}
      mediaSubtypes={props.params.media_subtype ?? ''}
      onToggleIncluded={props.onToggleIncluded}
      onSetMediaSubtypes={(value) => props.onSetParam('media_subtype', value)}
    />
  );
}

function MediaProfileTab(_props: PluginProfileTabProps) {
  return <MediaTab />;
}

/**
 * Check-in landing page. The media check-in flow is search-first with
 * per-subtype routes (`/media-check-in/movie/:id/:slug`, ...), which the app
 * router registers directly from this plugin's page components; the
 * framework's `checkInPath` route renders the landing page.
 */
function MediaCheckInPage(_props: CheckInFormProps) {
  return <MediaCheckInLanding />;
}

export const client: CheckinTypeClientPlugin = {
  icon: Clapperboard,
  iconColor: 'text-violet-500',
  hotkey: 'm',
  fabOrder: 20,
  checkInPath: '/media-check-in',
  // No `detailPath`/`detailPage`: media detail URLs are item-scoped
  // (`/media/<segment>/<itemId>/<slug>`) and are reached from the timeline
  // card, the Profile tab, and the media library rather than by check-in id.
  checkInForm: MediaCheckInPage,

  timelineCard: MediaCardAdapter,
  // A session with playtime (Steam logs these when a session ends), or a
  // watch of a film or episode with a known runtime, is a bar ending at
  // the check-in.
  timelineSpan: (entry) => {
    const item = entry as unknown as TimelineItem;
    const data = (entry.data ?? {}) as { time_played_minutes?: number | null; runtime_minutes?: number | null };
    let minutes = Number(data.time_played_minutes) || 0;
    if (minutes <= 0 && (item.media_type === 'movie' || item.media_type === 'tv_show')) {
      minutes = Number(data.runtime_minutes) || 0;
    }
    const end = Date.parse(item.checked_in_at);
    if (minutes <= 0 || !Number.isFinite(end)) return null;
    return { start: new Date(end - minutes * 60_000).toISOString(), end: item.checked_in_at };
  },
  timelineImage: (entry) => {
    const item = entry as unknown as TimelineItem;
    if (!item.media_image_url) return null;
    // Our own uploads are already same-origin; outside covers go through
    // the server so WebGL can use them as textures.
    if (item.media_image_url.startsWith('/')) return item.media_image_url;
    return item.media_item_id ? `/api/v1/media/items/${item.media_item_id}/image` : null;
  },
  filterSection: MediaFilterSection,
  profileTab: MediaProfileTab,
  reflectionCard: (props: PluginReflectionCardProps) => <MediaReflectionCard {...props} />,

  connections: [
    {
      id: 'plex',
      title: 'Plex',
      icon: Tv,
      keywords: ['Webhook', 'Movies', 'TV', 'Plex Pass'],
      component: PlexConnection,
      status: async () => ((await plexWebhook.stats()).count > 0 ? 'connected' : 'off'),
    },
    {
      id: 'steam',
      title: 'Steam',
      icon: Gamepad2,
      keywords: ['Games', 'Playtime', 'Time played', 'Sync'],
      component: () => <div className={CARD}><SteamSettings /></div>,
      status: async () => {
        const s = await steam.status();
        if (!s.configured) return 'off';
        return s.last_error ? 'error' : 'connected';
      },
    },
    {
      id: 'tmdb',
      title: 'TMDB',
      icon: Film,
      keywords: ['The Movie Database', 'Movies', 'TV', 'API key', 'Media databases'],
      component: TmdbConnection,
      status: () => mediaKeysStatus('tmdb_api_key'),
    },
    {
      id: 'igdb',
      title: 'IGDB',
      icon: Gamepad2,
      keywords: ['Games', 'Twitch', 'Client ID', 'Media databases'],
      component: IgdbConnection,
      status: () => mediaKeysStatus('igdb_client_id', 'igdb_client_secret'),
    },
    {
      id: 'hardcover',
      title: 'Hardcover',
      icon: BookOpen,
      keywords: ['Books', 'API key', 'Media databases'],
      component: HardcoverConnection,
      status: () => mediaKeysStatus('hardcover_api_key'),
    },
  ],
  importers: [
    {
      id: 'yamtrack',
      title: 'Yamtrack',
      keywords: ['Yamtrack', 'Movies', 'TV', 'Books', 'Games', 'csv'],
      component: ({ files, onImported }) => <YamtrackImportSection files={files} onImportComplete={onImported} />,
      accept: '.csv,text/csv',
      formats: 'A Yamtrack CSV export (movies, TV, games and books), with media_type and title columns.',
      detect: (f) => f.extension === 'csv' && hasColumns(f, 'media_type', 'title', 'source'),
    },
  ],
};

export { manifest };
