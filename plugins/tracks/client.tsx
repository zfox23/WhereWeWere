/**
 * Tracks check-in type — client half.
 *
 * Ships full custom UIs for every integration point: check-in (upload) page,
 * detail page (map + graph + stats), timeline card, Home filter section,
 * the Profile tab, and the Settings activity-types pane. The components under `ui/` were adapted from the former
 * core components (pages/TrackCheckIn, pages/TrackDetail,
 * components/TrackCard, components/TrackGraph, components/TracksTab,
 * filters/TrackFilter) to the plugin prop contracts.
 */

import type {
  CheckinTypeClientPlugin,
  CheckinCardProps,
  CheckInDetailProps,
  CheckInFormProps,
  PluginFilterSectionProps,
  PluginProfileTabProps,
  PluginReflectionCardProps,
} from 'wwp-shared';
import { Activity, Route } from 'lucide-react';
import { manifest } from './manifest';
import TrackCheckInPage from './ui/TrackCheckIn';
import TrackDetailPage from './ui/TrackDetail';
import { TrackCard } from './ui/TrackCard';
import { TrackFilter } from './ui/TrackFilter';
import { TracksSettings } from './ui/TracksSettings';
import { StravaSettings } from './ui/StravaSettings';
import { strava } from './ui/api';
import { TRACK_FILE_ACCEPT, TrackFilesImport } from './ui/TrackFilesImport';
import { TracksTab } from './ui/TracksTab';
import { TrackReflectionCard } from './ui/TrackReflectionCard';

/** Settings → Tracks: the activity types. */
function TracksSettingsPane() {
  return (
    <div className="space-y-4">
      <TracksSettings />
    </div>
  );
}

export const client: CheckinTypeClientPlugin = {
  icon: Route,
  iconColor: 'text-rose-500',
  hotkey: 't',
  fabOrder: 40,
  checkInPath: '/track-check-in',
  detailPath: '/tracks/:id',

  checkInForm: (props: CheckInFormProps) => <TrackCheckInPage {...props} />,
  detailPage: (props: CheckInDetailProps) => <TrackDetailPage {...props} />,

  timelineCard: (props: CheckinCardProps) => <TrackCard {...props} />,
  timelineSpan: (item) => {
    const row = item as unknown as { track_started_at?: string | null; track_ended_at?: string | null };
    const start = row.track_started_at || item.checked_in_at;
    return start ? { start, end: row.track_ended_at ?? start } : null;
  },
  timelineLabel: (item) => {
    const name = (item as unknown as { track_name?: string | null }).track_name;
    return name || null;
  },
  filterSection: (props: PluginFilterSectionProps) => <TrackFilter {...props} />,
  profileTab: (props: PluginProfileTabProps) => <TracksTab {...props} />,
  settings: TracksSettingsPane,
  importers: [
    {
      id: 'gpx',
      title: 'GPX / TCX files',
      keywords: ['GPX', 'TCX', 'Garmin', 'Watch', 'Route', 'Workout'],
      component: TrackFilesImport,
      accept: TRACK_FILE_ACCEPT,
      formats: 'Routes as .gpx or .tcx (a watch, Garmin Connect, Strava\'s bulk export), one track check-in each.',
      detect: (f) => /^(gpx|tcx)$/.test(f.extension) && /<gpx[\s>]|TrainingCenterDatabase/.test(f.text),
      multiple: true,
    },
  ],
  connections: [
    {
      id: 'strava',
      title: 'Strava',
      icon: Activity,
      keywords: ['Activities', 'Workouts', 'GPS', 'Sync', 'Client ID'],
      component: StravaSettings,
      status: async () => {
        const s = await strava.status();
        if (!s.connected) return 'off';
        return s.last_error ? 'error' : 'connected';
      },
    },
  ],
  reflectionCard: (props: PluginReflectionCardProps) => <TrackReflectionCard {...props} />,
};

export { manifest };
