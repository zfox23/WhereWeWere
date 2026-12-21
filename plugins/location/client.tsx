/**
 * Location check-in type — client half.
 *
 * Ships full custom UIs for every integration point: check-in page, detail
 * page, timeline card, Home filter section, Profile tab, and the reflection
 * card. The existing components (pages/CheckIn, CheckInDetail, CheckInCard,
 * filters/LocationFilter, PlacesTab) were adapted to the plugin prop
 * contracts and now live in this plugin's `ui/` folder.
 */

import { useEffect, useState } from 'react';
import type {
  CheckinCardProps,
  CheckinTypeClientPlugin,
  PluginFilterSectionProps,
  PluginProfileTabProps,
  PluginReflectionCardProps,
} from 'wwp-shared';
import { CloudSun, FerrisWheel, MapPin } from 'lucide-react';
import { manifest } from './manifest';

export { manifest };
import LocationCheckIn from './ui/LocationCheckIn';
import LocationCheckInDetail from './ui/LocationCheckInDetail';
import LocationCard from './ui/LocationCard';
import LocationFilter from './ui/LocationFilter';
import { PlacesTab } from './ui/PlacesTab';
import { SwarmImportSection } from './ui/SwarmImportSection';
import { GoogleTimelineImportSection } from './ui/GoogleTimelineImportSection';
import CoasterpediaSettings from './ui/CoasterpediaSettings';
import WeatherSettings from './ui/WeatherSettings';
import { plugins as pluginApi } from '../../client/src/plugins/api';

const CARD = 'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6';

function locationSetting(key: string): Promise<unknown> {
  return pluginApi.settings.get('location').then((s) => s[key]);
}
import { LocationProvider } from './ui/LocationContext';
import { LocationReflectionCard } from './ui/LocationReflectionCard';
import { CategoryIcon } from './ui/categoryIcon';
import { stats } from '../../client/src/api/client';
import type { CheckIn, ImmichAsset } from '../../client/src/types';
import { csvHeader, hasColumns, trimmedText } from '../../client/src/plugins/fileSample';

/**
 * The location timeline branch emits legacy typed columns
 * (venue_name, venue_timezone, ...) alongside the standard envelope. The
 * card expects the legacy `CheckIn` shape, so lift the extra columns into it.
 */
function toLegacyCheckin(props: CheckinCardProps): CheckIn {
  const item = props.item as CheckinCardProps['item'] & {
    venue_id?: string;
    venue_name?: string;
    venue_category?: string;
    venue_latitude?: number;
    venue_longitude?: number;
    venue_timezone?: string | null;
    parent_venue_id?: string;
    parent_venue_name?: string;
  };
  const data = (item.data ?? {}) as Record<string, unknown>;
  const rating = typeof data.rating === 'number' ? data.rating : null;
  const companions = Array.isArray(data.companions)
    ? data.companions.filter((c): c is string => typeof c === 'string')
    : [];
  return {
    id: item.id,
    user_id: item.user_id,
    venue_id: item.venue_id ?? '',
    venue_name: item.venue_name ?? undefined,
    venue_category: item.venue_category,
    venue_latitude: item.venue_latitude,
    venue_longitude: item.venue_longitude,
    venue_timezone: item.venue_timezone ?? item.timezone,
    parent_venue_id: item.parent_venue_id,
    parent_venue_name: item.parent_venue_name,
    notes: item.notes,
    rating,
    companions,
    checked_in_at: item.checked_in_at,
    created_at: item.created_at,
  } as CheckIn;
}

function LocationCardAdapter(props: CheckinCardProps) {
  return (
    <LocationCard
      checkin={toLegacyCheckin(props)}
      immichUrl={props.integrations.immich_url ?? null}
      photos={(props.photos as ImmichAsset[] | null) ?? null}
      dawarichUrl={props.integrations.dawarich_url ?? null}
      compact={props.compact}
    />
  );
}

function LocationFilterSection(props: PluginFilterSectionProps) {
  const [categoryOptions, setCategoryOptions] = useState<string[]>([]);
  const [countryOptions, setCountryOptions] = useState<string[]>([]);

  // The filter section fetches its own option lists (the core previously
  // fetched these in Home for the hard-coded location filter panel).
  useEffect(() => {
    stats
      .categoryBreakdown()
      .then((categories) => {
        setCategoryOptions(
          Array.from(
            new Set(
              (categories || [])
                .map((c: any) => String(c.category_name || '').trim())
                .filter(Boolean)
            )
          ).sort((a, b) => a.localeCompare(b))
        );
      })
      .catch(() => setCategoryOptions([]));
    stats
      .countries()
      .then((countries) => {
        setCountryOptions(
          Array.from(
            new Set(
              (countries || [])
                .map((c: any) => String(c.country || '').trim())
                .filter(Boolean)
            )
          ).sort((a, b) => a.localeCompare(b))
        );
      })
      .catch(() => setCountryOptions([]));
  }, []);

  return (
    <LocationFilter
      included={props.included}
      filtersDisabled={props.filtersDisabled}
      sectionDisabled={props.sectionDisabled}
      typeToggleDisabled={props.typeToggleDisabled}
      category={props.params.category ?? ''}
      country={props.params.country ?? ''}
      categoryOptions={categoryOptions}
      countryOptions={countryOptions}
      onToggleIncluded={props.onToggleIncluded}
      onSetCategory={(value: string) => props.onSetParam('category', value)}
      onSetCountry={(value: string) => props.onSetParam('country', value)}
    />
  );
}

function LocationProfileTab(_props: PluginProfileTabProps) {
  return <PlacesTab />;
}

export const client: CheckinTypeClientPlugin = {
  icon: MapPin,
  iconColor: 'text-primary-500',
  hotkey: 'l',
  fabOrder: 10,
  checkInPath: '/location-check-in',
  detailPath: '/location-checkins/:id',
  checkInForm: (props) => (
    <LocationProvider>
      <LocationCheckIn {...props} />
    </LocationProvider>
  ),
  detailPage: (props) => <LocationCheckInDetail {...props} />,
  timelineCard: LocationCardAdapter,
  // On the 3D timeline: a round badge with the venue category's icon, lying flat on the lane.
  timelineIcon: ({ item, size }) => (
    <CategoryIcon icon={(item.data as { category_icon?: string | null } | null)?.category_icon} size={size} />
  ),
  timelineIconStyle: 'pin',
  filterSection: LocationFilterSection,
  profileTab: LocationProfileTab,
  reflectionCard: LocationReflectionCard,
  connections: [
    {
      id: 'coasterpedia',
      title: 'Coasterpedia',
      icon: FerrisWheel,
      keywords: ['Amusement rides', 'Roller coasters', 'Venues', 'API key'],
      component: () => <div className={CARD}><CoasterpediaSettings /></div>,
      status: async () => {
        const key = await locationSetting('coasterpedia_api_key');
        return typeof key === 'string' && key.trim() ? 'connected' : 'off';
      },
    },
    {
      id: 'weather',
      title: 'Weather',
      icon: CloudSun,
      keywords: ['Open-Meteo', 'Daily weather', 'Temperature'],
      component: () => <div className={CARD}><WeatherSettings /></div>,
      status: async () => ((await locationSetting('weather_enabled')) === true ? 'connected' : 'off'),
    },
  ],
  importers: [
    {
      id: 'swarm',
      title: 'Swarm check-ins',
      keywords: ['Foursquare', 'Swarm', 'csv'],
      component: ({ files, onImported }) => <SwarmImportSection files={files} onImportComplete={onImported} />,
      accept: '.csv,text/csv',
      formats: 'Swarm (Foursquare) check-ins as CSV, with id, venue.name, lat, lng and createdAt columns.',
      detect: (f) => f.extension === 'csv' && csvHeader(f)[0] === 'id' && hasColumns(f, 'venue.name', 'lat', 'lng', 'createdAt'),
      multiple: true,
    },
    {
      id: 'google-timeline',
      title: 'Google Timeline',
      keywords: ['Google Takeout', 'Location History', 'Semantic Location History', 'Timeline.json', 'Google Maps', 'zip', 'json'],
      component: GoogleTimelineImportSection,
      accept: '.zip,.json,application/zip,application/json',
      formats: 'Google Timeline: the Takeout .zip (Records.json, Semantic Location History) or the Timeline.json / location-history.json the Google Maps app exports.',
      detect: (f) => {
        if (f.entries) {
          return f.extension === 'zip' && f.entries.some((e) => /\.json$/i.test(e)
            && !/(^|\/)(settings|timeline edits)\.json$/i.test(e)
            && /(location[ _-]?history|timeline|semantic|records\.json$)/i.test(e));
        }
        if (f.extension !== 'json') return false;
        const t = trimmedText(f);
        if (/^\{\s*"(locations|timelineObjects|semanticSegments|rawSignals)"\s*:/.test(t)) return true;
        if (/"(timelineObjects|semanticSegments|rawSignals)"\s*:\s*\[/.test(t)) return true;
        if (/"locations"\s*:\s*\[/.test(t) && /latitudeE7/.test(t)) return true;
        return t.startsWith('[') && /"startTime"/.test(t) && /"(visit|activity|timelinePath)"\s*:/.test(t);
      },
    },
  ],
};
