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
import { baseName, hasColumns, trimmedText } from '../../client/src/plugins/fileSample';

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
      accept: '.zip,application/zip,.json,application/json',
      formats: 'Spotify streaming history (Account › Privacy on spotify.com): the .zip Spotify emails you, or a Streaming_History .json from it.',
      detect: (f) => {
        if (f.entries) {
          return f.extension === 'zip' && f.entries.some((e) => /^(streaming_history_(audio|video)_.*|endsong_\d+|streaminghistory(_music_|_podcast_)?\d+)\.json$/i.test(baseName(e)));
        }
        if (f.extension !== 'json' || !trimmedText(f).startsWith('[')) return false;
        return (/"ms_played"/.test(f.text) && /"master_metadata_track_name"/.test(f.text))
          || (/"msPlayed"/.test(f.text) && /"trackName"/.test(f.text) && /"artistName"/.test(f.text));
      },
    },
    {
      id: 'lastfm',
      title: 'Last.fm history',
      keywords: ['Last.fm', 'Scrobbles', 'csv'],
      component: LastfmImport,
      accept: '.csv,text/csv',
      formats: 'A Last.fm history export as CSV (columns uts, artist, album, track).',
      detect: (f) => f.extension === 'csv' && hasColumns(f, 'uts', 'artist', 'track'),
    },
    {
      id: 'maloja',
      title: 'Maloja export',
      keywords: ['Maloja', 'Scrobbles', 'json'],
      component: MalojaImport,
      accept: '.json,application/json',
      formats: 'A Maloja export (maloja_export_<date>.json).',
      detect: (f) => {
        if (f.extension !== 'json') return false;
        const t = trimmedText(f);
        if (/"maloja"\s*:/.test(t) || (/"scrobbles"\s*:\s*\[/.test(t) && /"track"\s*:\s*\{/.test(t))) return true;
        return t.startsWith('[') && /"time"\s*:\s*\d/.test(t) && /"track"\s*:\s*\{/.test(t) && /"artists"\s*:/.test(t);
      },
    },
  ],

  toys,
};

export { manifest };
