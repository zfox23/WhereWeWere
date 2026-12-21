/**
 * Music plugin — client half.
 *
 * Most plays arrive from multi-scrobbler or an import, but a song heard out in
 * the world can be written down by hand (the check-in form). There is no detail
 * page: the timeline shows listening sessions, the Profile tab shows period
 * stats, a library and lists. Data › Connections holds multi-scrobbler and
 * Spotify, Data › Import › Music the history imports, and Settings the
 * session, metadata and timezone preferences.
 */

import type {
  CheckinTypeClientPlugin,
  CheckinCardProps,
  PluginProfileTabProps,
} from 'wwp-shared';
import { Music, Radio } from 'lucide-react';
import { manifest } from './manifest';
import { spanFromData } from 'wwp-shared';
import { MusicCard } from './ui/MusicCard';
import { MusicTab } from './ui/MusicTab';
import { LastfmImport, MalojaImport, MultiScrobblerConnection, MusicSettings, SpotifyHistoryImport } from './ui/MusicSettings';
import { SpotifySettings } from './ui/SpotifySettings';
import { music, spotify } from './ui/api';
import MusicCheckInForm from './ui/MusicCheckInForm';
import { toys } from './toys';

export const client: CheckinTypeClientPlugin = {
  icon: Music,
  iconColor: 'text-pink-500',
  hotkey: 'p',
  fabOrder: 25,
  checkInPath: '/music-check-in',
  checkInForm: MusicCheckInForm,

  timelineCard: (props: CheckinCardProps) => <MusicCard {...props} />,
  timelineSpan: spanFromData,
  profileTab: (props: PluginProfileTabProps) => <MusicTab {...props} />,

  settings: MusicSettings,
  connections: [
    {
      id: 'multi-scrobbler',
      title: 'Multi-scrobbler',
      icon: Radio,
      keywords: ['Maloja', 'Scrobbler key', 'Scrobbles', 'MALOJA_API_KEY'],
      component: MultiScrobblerConnection,
      status: async () => ((await music.settings()).last_scrobbled_at ? 'connected' : 'off'),
    },
    {
      id: 'spotify',
      title: 'Spotify',
      icon: Music,
      keywords: ['Playlists', 'Client ID', 'Sign in', 'Sync'],
      component: SpotifySettings,
      status: async () => {
        const s = await spotify.status();
        if (!s.connected) return 'off';
        return s.last_error ? 'error' : 'connected';
      },
    },
  ],
  importers: [
    {
      id: 'spotify-history',
      title: 'Spotify streaming history',
      keywords: ['Spotify', 'Extended streaming history', 'Streaming_History', 'my_spotify_data', 'zip', 'json'],
      component: SpotifyHistoryImport,
    },
    {
      id: 'lastfm',
      title: 'Last.fm history',
      keywords: ['Last.fm', 'Scrobbles', 'csv'],
      component: LastfmImport,
    },
    {
      id: 'maloja',
      title: 'Maloja export',
      keywords: ['Maloja', 'Scrobbles', 'json'],
      component: MalojaImport,
    },
  ],

  toys,
};

export { manifest };
