/**
 * The 3D timeline: each check-in type on its own glowing lane of a curving
 * track. Scrolling down moves back in time, so the present recedes into the
 * distance. Lives at /timeline-3d beside the Home feed for now.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { CalendarDays, Check, ExternalLink, Glasses, List, Loader2, Minus, Plus, SlidersHorizontal, Users, X } from 'lucide-react';
import { settings as settingsApi, immich as immichApi, sharing as sharingApi, type IncomingShare, type SharePerson } from '../../api/client';
import type { ImmichAsset, TimelineItem } from '../../types';
import { normalizeLaneColors, type LaneColors, type PluginTimelineEntry } from 'wwp-shared';
import { allClientPlugins, getClientPlugin, timelineDetailPath } from '../../plugins/registry';
import { PluginTimelineCard } from '../../plugins/autoCard';
import { plugins as pluginApi } from '../../plugins/api';
import { usePageTitle } from '../../utils/pageTitle';
import { prefersReducedMotion } from '../../appearance';
import { personLaneId, TimelineScene, type LaneSpec, type PickResult, type TrackGroupSpec } from './scene/TimelineScene';
import { toTrackItem, trimMediaOverlaps, type TrackItem } from './items';
import { combineExtras } from './scene/extras';
import { useAuth } from '../../contexts/AuthContext';
import { useIncomingShares } from '../../sharing/useIncomingShares';
import { personColor, personName } from '../../sharing/people';
import { OwnerDot } from '../../sharing/OwnerDot';
import { SharedCard, sharedDetailPath } from '../../sharing/SharedCard';
import { OWN_EXTRAS, sharedExtrasSource, type ExtrasSource } from './extrasSource';
import { useProximity } from './useProximity';
import { ProximityDebug } from './ProximityDebug';
import { depthFor, FAR_GAP, gapFor, SINK_DEPTH } from './proximity';
import type { TrackExtras } from './useTrackExtras';
import { useTimelineWindows } from './useTimelineWindows';
import { useDayEnergy } from './useDayEnergy';
import { useLaneVisibility } from './laneVisibility';
import { FilterPanel, filterParamNames } from './FilterPanel';
import ExpandableFAB from '../../components/ExpandableFAB';
import WeatherModal from '../../../../plugins/location/ui/WeatherModal';
import { describeWeather, formatTemp } from '../../../../plugins/location/ui/weatherFormat';
import { HEART_LANE, PHOTO_LANE, useTrackExtras } from './useTrackExtras';
import { resolveLaneColors, useLaneList, type LegendLane } from './laneColors';
import { PhotoDayGrid } from './PhotoDayGrid';
import { NowPlayingCard } from './NowPlayingCard';
import { AutoplayControls } from './AutoplayControls';
import { useAutoplay } from './autoplay';
import { useSoundtrack } from './useSoundtrack';
import { startOfLocalDay } from './timeScale';
import { DEFAULT_ZOOM } from './zoom';
import { dayParam, parseAt, parseZoom, viewParams, withoutViewParams } from './viewParams';
import { supportedXRModes, type XRMode } from './xr';
import { skyConditionsFrom } from './sky/conditions';

/** True when the browser can draw WebGL. */
export function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** What each headset mode is called. */
const XR_LABEL: Record<XRMode, string> = { 'immersive-vr': 'View in VR', 'immersive-ar': 'View in mixed reality' };

/** Wait this long after the camera settles before writing its place into the URL. */
const VIEW_URL_DELAY_MS = 500;
/** Reload the newest week this often while the page is open. */
const REFRESH_MS = 5 * 60_000;
const PLUGIN_IDS = allClientPlugins().map((p) => p.id);
export type { LegendLane } from './laneColors';

const MODAL_DATE = new Intl.DateTimeFormat(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

/** The day's weather icon and high/low in the top bar (like the list timeline's badge); opens the details. */
function WeatherButton({
  weather,
  unit,
  onClick,
}: {
  weather: import('../../../../plugins/location/ui/weatherFormat').WeatherSummary;
  unit: 'metric' | 'imperial';
  onClick: () => void;
}) {
  const { label, icon: Icon } = describeWeather(weather.code);
  return (
    <button
      type="button"
      onClick={onClick}
      title={`${label} – see weather details`}
      aria-label={`${label}, high ${formatTemp(weather.tmax, unit)}, low ${formatTemp(weather.tmin, unit)}. Show weather details`}
      className="pointer-events-auto ml-2 inline-flex items-center gap-1 align-middle text-xs font-normal text-gray-300 hover:text-white transition-colors"
    >
      <Icon size={15} aria-hidden="true" />
      <span>
        {formatTemp(weather.tmax, unit)}/{formatTemp(weather.tmin, unit)}
      </span>
    </button>
  );
}

const SHORT_DATE = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: '2-digit' });
const HEADER_DATE = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

/** Timeline query params carried over from Home's filters (not the date range). */
function filterParams(searchParams: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of filterParamNames()) {
    const v = searchParams.get(name);
    if (v) out[name] = v;
  }
  return out;
}

/**
 * Someone whose timeline the 3D view can show: you, or a person who shares
 * with you and whose check-ins or photos you chose to show.
 */
interface Person {
  id: string;
  person: SharePerson;
  isMe: boolean;
  /** Check-in types of theirs that show (null: all of them, yours). */
  types: Set<string> | null;
  /** Their photos show (when Immich is set up / shared). */
  photos: boolean;
  source: ExtrasSource;
  /** Their lane colours (Settings > Display > 3D Timeline); null: yours, loaded separately. */
  laneColors: LaneColors | null;
}

function personFromShare(share: IncomingShare): Person {
  return {
    id: share.owner.id,
    person: share.owner,
    isMe: false,
    types: new Set(share.show_checkins ? share.checkin_types : []),
    photos: share.show_photos && share.share_immich,
    source: sharedExtrasSource(share.owner.id),
    laneColors: share.lane_colors ?? null,
  };
}

/**
 * Loads one other person's extras (heart rate, sleep stages, covers,
 * photos) and hands them up whenever more arrive. Renders nothing: it's a
 * component so the page can run the hook once per person.
 */
function PersonExtrasLoader({
  person,
  range,
  items,
  showHeart,
  showPhotos,
  distanceUnit,
  onUpdate,
}: {
  person: Person;
  range: { from: number; to: number } | null;
  items: TrackItem[];
  showHeart: boolean;
  showPhotos: boolean;
  distanceUnit: 'metric' | 'imperial';
  onUpdate: (personId: string, extras: TrackExtras) => void;
}) {
  const sleepItems = useMemo(() => items.filter((t) => t.item.type === 'sleep'), [items]);
  const musicItems = useMemo(() => items.filter((t) => t.item.type === 'music'), [items]);
  const extras = useTrackExtras({
    range,
    sleepItems,
    musicItems,
    showHeart: showHeart && Boolean(person.types?.has('health')),
    showPhotos: showPhotos && person.photos,
    distanceUnit,
    source: person.source,
  });
  const latest = useRef(extras);
  latest.current = extras;
  useEffect(() => {
    onUpdate(person.id, latest.current);
  }, [person.id, extras.version, onUpdate]);
  return null;
}

const toolbarButton =
  'flex items-center justify-center gap-1.5 h-9 min-w-9 px-2.5 rounded-xl border border-white/15 bg-white/10 text-sm font-medium text-gray-100 backdrop-blur-sm hover:bg-white/20 transition-colors';

export default function Timeline3D() {
  usePageTitle('Timeline');
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  // Where to open: the place kept in the URL (coming back, or a permalink).
  const initialView = useRef({ at: parseAt(searchParams.get('at')), zoom: parseZoom(searchParams.get('zoom')) });
  const [zoomLevel, setZoomLevel] = useState<number>(initialView.current.zoom ?? DEFAULT_ZOOM);
  // Headsets: which modes this device offers, the mode picker, and errors.
  const [xrModes, setXrModes] = useState<XRMode[]>([]);
  const [xrMenu, setXrMenu] = useState(false);
  const [xrNote, setXrNote] = useState<string | null>(null);
  const filters = useMemo(() => filterParams(searchParams), [searchParams]);
  const hostRef = useRef<HTMLDivElement>(null);
  /** Thumbnails for the main track's photo cloud (whoever is in focus). */
  const mainPhotoUrl = useRef<(id: string) => string>((id) => immichApi.thumbnailUrl(id));
  const sceneRef = useRef<TimelineScene | null>(null);
  /** The Milky Way is in view: its photo's credit shows (ESO asks for it). */
  const [starsCredit, setStarsCredit] = useState(false);
  const soundtrack = useSoundtrack(
    useCallback(() => sceneRef.current?.cameraTime ?? null, []),
    PLUGIN_IDS.includes('music'),
  );
  // Autoplay: drift forward through time (controls hidden until switched on in the filters).
  const autoplay = useAutoplay(useCallback((msPerSecond: number) => sceneRef.current?.setDrift(msPerSecond), []));
  const autoplayEnded = useRef(autoplay.ended);
  autoplayEnded.current = autoplay.ended;
  // Privacy mode, for showing the timeline to others (not remembered): no
  // check-in or people's names, photos blurred, and taps open nothing.
  const [privacy, setPrivacy] = useState(false);
  const privacyRef = useRef(privacy);
  privacyRef.current = privacy;
  const [supported] = useState(webglAvailable);
  const [cameraTime, setCameraTime] = useState<number | null>(null);
  const [picked, setPicked] = useState<PickResult | null>(null);
  const [integrations, setIntegrations] = useState<Record<string, string | null>>({});
  const [pluginSettings, setPluginSettings] = useState<Record<string, Record<string, unknown>>>({});
  const [photosMap, setPhotosMap] = useState<Record<string, ImmichAsset[]>>({});
  const [distanceUnit, setDistanceUnit] = useState<'metric' | 'imperial'>('metric');
  const [range, setRange] = useState<{ from: number; to: number } | null>(null);

  const { user } = useAuth();
  const meId = user?.id ?? 'me';
  const { shares } = useIncomingShares();

  // Others' check-ins come through the same timeline query as yours.
  const usersParam = useMemo(() => {
    const ids = (shares ?? []).filter((sh) => sh.show_checkins).map((sh) => sh.owner.id).sort();
    return ids.length ? ['me', ...ids].join(',') : '';
  }, [shares]);
  const windowFilters = useMemo(() => (usersParam ? { ...filters, users: usersParam } : filters), [filters, usersParam]);
  const windows = useTimelineWindows(windowFilters);
  const setCameraRef = useRef(windows.setCamera);
  setCameraRef.current = windows.setCamera;

  const [showFilters, setShowFilters] = useState(false);
  /** The day whose weather details are open (its local midnight). */
  const [weatherModalDay, setWeatherModalDay] = useState<number | null>(null);
  const dateInputRef = useRef<HTMLInputElement>(null);

  const photosEnabled = Boolean(integrations.immich_url);
  // Left to right: the rarer types at the edge (their occasional widening
  // doesn't shove the busy ones), location and music in the middle where
  // the camera looks, related lanes side by side (tracks by location, media
  // by music), and the wellbeing lanes at the right: mood, sleep, then the
  // heart rate line. (Photos float in a cloud; listed only for the toggle.)
  // Coloured by your choice in Settings > Display > 3D Timeline.
  const laneList = useLaneList();
  const [myLaneColors, setMyLaneColors] = useState<LaneColors | null>(null);
  const legendLanes: LegendLane[] = useMemo(() => {
    const mine = resolveLaneColors(laneList, myLaneColors);
    return laneList.filter((l) => photosEnabled || l.id !== PHOTO_LANE).map((l) => ({ ...l, color: mine[l.id] }));
  }, [laneList, myLaneColors, photosEnabled]);
  /** A person's colour for each lane: yours, or the one they chose on their account. */
  const laneColorsOf = useCallback(
    (p: Person) => (p.isMe ? null : resolveLaneColors(laneList, p.laneColors)),
    [laneList],
  );
  const allLaneIds = useMemo(() => legendLanes.map((l) => l.id), [legendLanes]);
  const laneVisibility = useLaneVisibility(allLaneIds, PLUGIN_IDS);
  const lanes: LaneSpec[] = useMemo(
    () =>
      legendLanes
        // Photos aren't a lane: they float in a cloud around the track.
        .filter((l) => !laneVisibility.hidden.has(l.id) && l.id !== PHOTO_LANE)
        // The heart rate line needs no lane surface under it.
        .map((l) => ({ id: l.id, color: l.color, title: l.title, bare: l.id === HEART_LANE })),
    [legendLanes, laneVisibility.hidden],
  );
  const activeFilterCount =
    Object.keys(filters).length + PLUGIN_IDS.filter((id) => laneVisibility.hidden.has(id)).length;

  // Whose timelines show: you, and each person who shares with you whose
  // check-ins or photos you chose to show. One of them is in focus: the
  // track the camera follows; the others run beside it, closer when you
  // were near each other.
  const people: Person[] = useMemo(() => {
    const me: Person = {
      id: meId,
      person: { id: meId, username: user?.username ?? 'me', display_name: 'You' },
      isMe: true,
      types: null,
      photos: photosEnabled,
      source: OWN_EXTRAS,
      laneColors: null,
    };
    const others = (shares ?? [])
      .filter((sh) => sh.show_checkins || (sh.show_photos && sh.share_immich))
      .map(personFromShare)
      .sort((a, b) => personName(a.person).localeCompare(personName(b.person)));
    return [me, ...others];
  }, [meId, user?.username, photosEnabled, shares]);
  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const trackParam = searchParams.get('track');
  const focus = peopleById.get(trackParam ?? '') ?? people[0];
  const focusId = focus.id;
  const prefixOf = useCallback((personId: string) => (personId === focusId ? '' : `@${personId}/`), [focusId]);
  const ownerOf = useCallback(
    (item: TimelineItem) => (item.user_id && item.user_id !== meId && peopleById.has(item.user_id) ? item.user_id : meId),
    [meId, peopleById],
  );
  const setFocus = useCallback(
    (personId: string) => {
      setPicked(null);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (personId === meId) next.delete('track');
          else next.set('track', personId);
          return next;
        },
        { replace: true },
      );
    },
    [meId, setSearchParams],
  );
  const [peopleMenu, setPeopleMenu] = useState(false);

  // Create the scene once.
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !supported) return;
    const scene = new TimelineScene(host, {
      reducedMotion: prefersReducedMotion(),
      photoUrl: (id) => mainPhotoUrl.current(id),
      initialTime: initialView.current.at ?? undefined,
      initialZoom: initialView.current.zoom ?? undefined,
      onZoom: setZoomLevel,
      onXRChange: () => setXrMenu(false),
      onPick: (pick) => setPicked(privacyRef.current ? null : pick),
      onDriftEnd: () => autoplayEnded.current(),
      onStarsCredit: setStarsCredit,
      onCameraTime: (ms) => {
        setCameraTime(ms);
        const { aheadMs, behindMs } = scene.visibleRange();
        setCameraRef.current(ms, aheadMs, behindMs);
        setRange({ from: ms - behindMs, to: ms + aheadMs });
      },
    });
    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, [supported]);

  useEffect(() => {
    sceneRef.current?.setPrivate(privacy);
    if (privacy) {
      setPicked(null);
      setPeopleMenu(false);
    }
  }, [privacy, supported]);


  const byKey = useMemo(() => {
    const map = new Map<string, TimelineItem>();
    for (const item of windows.items) map.set(`${item.type}:${item.id}`, item);
    return map;
  }, [windows.items]);

  // Each person's items, on their own lanes (prefixed for everyone but the
  // person in focus, see personLaneId).
  const itemsByPerson = useMemo(() => {
    const now = Date.now();
    const out = new Map<string, TrackItem[]>(people.map((p) => [p.id, []]));
    for (const it of windows.items) {
      const owner = ownerOf(it);
      const person = peopleById.get(owner);
      if (!person || (person.types && !person.types.has(it.type))) continue;
      const t = toTrackItem(it, now, pluginSettings[it.type]);
      if (t) out.get(owner)!.push(t);
    }
    for (const [id, list] of out) out.set(id, trimMediaOverlaps(list));
    return out;
  }, [windows.items, pluginSettings, people, peopleById, ownerOf]);
  const trackItems = useMemo(() => {
    const out: TrackItem[] = [];
    for (const [id, list] of itemsByPerson) {
      const prefix = prefixOf(id);
      for (const t of list) out.push(prefix ? { ...t, type: prefix + t.type } : t);
    }
    return out;
  }, [itemsByPerson, prefixOf]);

  const myItems = itemsByPerson.get(meId) ?? [];
  const sleepItems = useMemo(() => myItems.filter((t) => t.item.type === 'sleep'), [myItems]);
  const musicItems = useMemo(() => myItems.filter((t) => t.item.type === 'music'), [myItems]);
  const showPhotoLane = !laneVisibility.hidden.has(PHOTO_LANE);
  const extras = useTrackExtras({
    range,
    sleepItems,
    musicItems,
    showHeart: !laneVisibility.hidden.has(HEART_LANE),
    showPhotos: photosEnabled && showPhotoLane,
    distanceUnit,
  });
  // Everyone else's extras, as their loaders report them.
  const [otherExtras, setOtherExtras] = useState<Record<string, TrackExtras>>({});
  const onOtherExtras = useCallback((personId: string, got: TrackExtras) => {
    setOtherExtras((prev) => (prev[personId] === got ? prev : { ...prev, [personId]: got }));
  }, []);
  const others = useMemo(() => people.filter((p) => !p.isMe), [people]);
  const extrasOf = useCallback((personId: string) => (personId === meId ? extras : otherExtras[personId]), [meId, extras, otherExtras]);
  const otherVersions = others.map((p) => otherExtras[p.id]?.version ?? 0).join(',');
  const otherSceneVersions = others.map((p) => otherExtras[p.id]?.sceneVersion ?? 0).join(',');
  /** Whose extras have arrived (their drawing functions never change after that). */
  const otherReady = others.map((p) => (otherExtras[p.id] ? 1 : 0)).join('');

  // How close the person in focus was to each of the others.
  const proximity = useProximity(
    others.length ? focusId : null,
    people.filter((p) => p.id !== focusId).map((p) => p.id),
    range,
  );

  // Lanes: the focused person's in the middle, everyone else's beside them,
  // alternating right and left.
  const pairOf = proximity.pair;
  const { allLanes, groups } = useMemo(() => {
    const lanesOf = (p: Person) => {
      const theirs = laneColorsOf(p);
      return lanes
        .filter((l) => (l.id === HEART_LANE ? p.isMe || Boolean(p.types?.has('health')) : !p.types || p.types.has(l.id)))
        .map((l) => (theirs ? { ...l, color: theirs[l.id] ?? l.color } : l));
    };
    const main = lanesOf(focus);
    const besides = people.filter((p) => p.id !== focusId);
    const perSide = { 1: 0, [-1]: 0 } as Record<1 | -1, number>;
    besides.forEach((_, i) => perSide[i % 2 === 0 ? 1 : -1]++);
    const groupLanes: LaneSpec[] = [];
    const specs: TrackGroupSpec[] = besides.map((p, i) => {
      const side: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const name = p.isMe ? 'You' : personName(p.person);
      let own: LaneSpec[] = lanesOf(p).map((l) => ({ ...l, id: personLaneId(p.id, l.id), title: `${name}: ${l.title}` }));
      // Photos only: a thin spine to float them around and name it by.
      if (own.length === 0) own = [{ id: personLaneId(p.id, '_track'), color: personColor(p.id), title: name, bare: true }];
      groupLanes.push(...own);
      const pair = pairOf(p.id);
      const far = FAR_GAP / Math.max(1, perSide[side]);
      return {
        id: p.id,
        name,
        color: p.isMe ? '#e5e7eb' : personColor(p.id),
        laneIds: own.map((l) => l.id),
        side,
        gap: gapFor(pair, far),
        maxGap: far,
        // Below yours while you were apart, so your photos float clear of it.
        depth: depthFor(pair),
        maxDepth: SINK_DEPTH,
      };
    });
    return { allLanes: [...main, ...groupLanes], groups: specs };
  }, [lanes, people, focus, focusId, pairOf, laneColorsOf]);
  useEffect(() => {
    sceneRef.current?.setLanes(allLanes, groups);
  }, [allLanes, groups]);
  useEffect(() => {
    sceneRef.current?.setItems(trackItems);
  }, [trackItems]);

  const sceneExtras = useMemo(
    () =>
      combineExtras(
        people.map((p) => ({ prefix: prefixOf(p.id), extras: p.isMe ? extras.extras : otherExtras[p.id]?.extras })),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [people, prefixOf, extras.extras, otherReady],
  );
  useEffect(() => {
    sceneRef.current?.setExtras(sceneExtras);
  }, [sceneExtras]);
  // The sky follows where you were and the weather each hour (see sky/).
  useEffect(() => {
    sceneRef.current?.setSkyConditions(skyConditionsFrom(extras.weather));
  }, [extras.weather, extras.weatherVersion]);
  const energy = useDayEnergy(range);
  useEffect(() => {
    if (energy) sceneRef.current?.setEnergy(energy);
  }, [energy]);
  // Photos someone shares with you whose own copies are shown on their
  // track (their photos may also come back in your own Immich searches,
  // e.g. through Immich partner sharing): yours leave those out.
  const othersPhotoIds = useMemo(() => {
    const ids = new Set<string>();
    for (const p of people) {
      if (p.isMe || !p.photos) continue;
      for (const ph of otherExtras[p.id]?.allPhotos() ?? []) ids.add(ph.id);
    }
    return ids;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people, otherVersions]);
  const myAllPhotos = extras.allPhotos;
  const photosOf = useCallback(
    (personId: string) => {
      if (personId === meId) return myAllPhotos().filter((ph) => !othersPhotoIds.has(ph.id));
      return otherExtras[personId]?.allPhotos() ?? [];
    },
    [meId, myAllPhotos, otherExtras, othersPhotoIds],
  );

  // Photo clouds: the focused person's round the main track, everyone
  // else's round their own.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const focusExtras = extrasOf(focusId);
    mainPhotoUrl.current = (id) => focus.source.photoUrl(id);
    scene.setPhotos(focus.photos && focusExtras ? photosOf(focusId) : []);
    // Frames: white for your photos, their colour for anyone else's.
    scene.setPhotoBorderColor(focus.isMe ? '#ffffff' : personColor(focus.id));
    scene.setPhotosVisible(focus.photos && showPhotoLane);
    for (const p of people) {
      if (p.id === focusId) continue;
      const theirs = extrasOf(p.id);
      scene.setGroupPhotos(p.id, p.photos && theirs ? photosOf(p.id) : null, (id) => p.source.photoUrl(id), p.isMe ? '#ffffff' : personColor(p.id));
    }
    scene.setGroupPhotosVisible(showPhotoLane);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extras.version, otherVersions, focusId, people, showPhotoLane, groups, photosOf]);
  // Only the days where something drawn changed are built again (new
  // photos float apart from the track: they never need it).
  useEffect(() => {
    if (!extras.sceneVersion && !/[1-9]/.test(otherSceneVersions)) return;
    const changed = [...extras.takeChanges(), ...others.flatMap((p) => otherExtras[p.id]?.takeChanges() ?? [])];
    if (changed.length) sceneRef.current?.refreshExtras(changed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extras.sceneVersion, otherSceneVersions]);

  // Integration URLs and plugin settings, for the detail cards.
  useEffect(() => {
    settingsApi
      .get()
      .then((s) => {
        setIntegrations({
          immich_url: s.immich_url ? s.immich_url.replace(/\/+$/, '') : null,
          dawarich_url: s.dawarich_url ? s.dawarich_url.replace(/\/+$/, '') : null,
        });
        if (s.distance_unit === 'imperial') setDistanceUnit('imperial');
        setMyLaneColors(normalizeLaneColors(s.lane_colors));
      })
      .catch(() => {});
    Promise.all(
      allClientPlugins().map(async (plugin) => {
        try {
          return [plugin.id, await pluginApi.settings.get(plugin.id)] as const;
        } catch {
          return [plugin.id, {}] as const;
        }
      }),
    ).then((entries) => setPluginSettings(Object.fromEntries(entries)));
  }, []);

  // A tapped photo: `photo:<id>` round the main track, `photo:<personId>:<id>` round someone's beside it.
  const pickedPhoto = useMemo(() => {
    const key = (picked?.keys ?? []).find((k) => k.startsWith('photo:'));
    if (!key) return null;
    const rest = key.slice('photo:'.length);
    const colon = rest.indexOf(':');
    return colon >= 0 ? { owner: rest.slice(0, colon), id: rest.slice(colon + 1) } : { owner: focusId, id: rest };
  }, [picked, focusId]);
  const pickedPhotos = pickedPhoto ? [pickedPhoto.id] : [];
  const photoOwner = pickedPhoto ? peopleById.get(pickedPhoto.owner) ?? null : null;
  const photoExtras = pickedPhoto ? extrasOf(pickedPhoto.owner) : undefined;
  // The day of the tapped photo (its grid shows the whole day).
  const pickedDay = pickedPhoto ? photoExtras?.photo(pickedPhoto.id)?.localDateTime.slice(0, 10) ?? null : null;
  const pickedItems = useMemo(
    () => (picked?.keys ?? []).map((k) => byKey.get(k)).filter((it): it is TimelineItem => Boolean(it)),
    [picked, byKey],
  );

  // Photos for the check-ins in the open card: yours from your Immich,
  // someone else's from theirs (when you show their photos).
  useEffect(() => {
    const fresh = pickedItems.filter((it) => !(it.id in photosMap));
    const byOwner = new Map<string, string[]>();
    for (const it of fresh) {
      const owner = ownerOf(it);
      byOwner.set(owner, [...(byOwner.get(owner) ?? []), it.id]);
    }
    for (const [owner, ids] of byOwner) {
      const person = peopleById.get(owner);
      if (!person) continue;
      if (person.isMe) {
        if (!integrations.immich_url) continue;
        immichApi
          .photosForCheckins(ids)
          .then((data) => setPhotosMap((prev) => ({ ...prev, ...Object.fromEntries(ids.map((id) => [id, data[id] ?? []])) })))
          .catch(() => {});
      } else if (person.photos) {
        sharingApi
          .photosForCheckins(owner, ids)
          .then((data) =>
            setPhotosMap((prev) => ({
              ...prev,
              ...Object.fromEntries(ids.map((id) => [id, (data[id] ?? []).map((a) => ({ ...a, owner: person.person }))])),
            })),
          )
          .catch(() => {});
      }
    }
  }, [pickedItems, integrations.immich_url, photosMap, ownerOf, peopleById]);

  // Keyboard: Escape closes the card or the filters; arrows and Page keys
  // move through time, Home goes back to now, +/- zoom, M mutes and unmutes,
  // P plays and pauses autoplay (when its controls are shown).
  const toggleSoundtrack = soundtrack.toggle;
  const toggleAutoplay = autoplay.shown ? autoplay.toggle : null;
  const soundtrackAvailable = PLUGIN_IDS.includes('music');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (target && (target.closest('input, textarea, select, [contenteditable="true"]') || e.metaKey || e.ctrlKey || e.altKey)) return;
      // The weather details handle their own keys (Escape closes them).
      if (weatherModalDay !== null) return;
      if (e.key === 'Escape') {
        if (picked) setPicked(null);
        else if (showFilters) setShowFilters(false);
        return;
      }
      // Space on a focused button presses it.
      if (e.key === ' ' && target?.closest('button, a')) return;
      if ((e.key === 'm' || e.key === 'M') && soundtrackAvailable) {
        toggleSoundtrack();
        return;
      }
      if ((e.key === 'p' || e.key === 'P') && toggleAutoplay) {
        toggleAutoplay();
        return;
      }
      const scene = sceneRef.current;
      if (!scene) return;
      const step: Record<string, number> = { ArrowDown: 0.15, ArrowUp: -0.15, PageDown: 0.9, PageUp: -0.9, ' ': e.shiftKey ? -0.9 : 0.9 };
      if (e.key in step) {
        e.preventDefault();
        scene.scrollBy(step[e.key]);
      } else if (e.key === 'Home') {
        e.preventDefault();
        scene.goNow();
      } else if (e.key === '+' || e.key === '=') {
        scene.zoomBy(1.5);
      } else if (e.key === '-' || e.key === '_') {
        scene.zoomBy(1 / 1.5);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picked, showFilters, weatherModalDay, toggleSoundtrack, soundtrackAvailable, toggleAutoplay]);

  // Keep the present up to date: reload the newest week when the tab comes
  // back into view, and every few minutes while it is open.
  const refreshNewest = windows.refreshNewest;
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshNewest();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    const timer = window.setInterval(onVisible, REFRESH_MS);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.clearInterval(timer);
    };
  }, [refreshNewest]);

  const jumpToDate = useCallback((value: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!m) return;
    // Midday puts the whole day on the near stretch of track.
    sceneRef.current?.goTo(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12).getTime());
  }, []);

  const openDatePicker = useCallback(() => {
    const input = dateInputRef.current;
    if (!input) return;
    if (cameraTime !== null) {
      const d = new Date(cameraTime);
      input.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    try {
      input.showPicker();
    } catch {
      input.focus();
    }
  }, [cameraTime]);

  const zoomBy = useCallback((f: number) => sceneRef.current?.zoomBy(f), []);

  useEffect(() => {
    if (!supported) return;
    let live = true;
    supportedXRModes().then((modes) => {
      if (live) setXrModes(modes);
    });
    return () => {
      live = false;
    };
  }, [supported]);

  // Starting a session has to happen inside the click.
  const enterXR = useCallback((mode: XRMode) => {
    setXrMenu(false);
    sceneRef.current?.enterXR(mode).catch((err: unknown) => {
      setXrNote(err instanceof Error && err.message ? `Couldn't start: ${err.message}` : "Couldn't start the headset view");
    });
  }, []);
  useEffect(() => {
    if (!xrNote) return;
    const timer = window.setTimeout(() => setXrNote(null), 4000);
    return () => window.clearTimeout(timer);
  }, [xrNote]);

  // Keep the place in the URL (replacing, not adding history), once the
  // camera settles: the back button then returns here, and the address is
  // a permalink to this view.
  useEffect(() => {
    if (cameraTime === null) return;
    const timer = window.setTimeout(() => {
      const { at, zoom } = viewParams(cameraTime, zoomLevel);
      setSearchParams(
        (prev) => {
          if (prev.get('at') === at && prev.get('zoom') === zoom) return prev;
          const next = new URLSearchParams(prev);
          next.set('at', at);
          if (zoom) next.set('zoom', zoom);
          else next.delete('zoom');
          return next;
        },
        { replace: true },
      );
    }, VIEW_URL_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [cameraTime, zoomLevel, setSearchParams]);
  // The weather for the day at the camera, beside the date in the top bar
  // (extras.weatherVersion re-renders this when weather arrives). Tapping it
  // opens the same weather details as the list timeline.
  const cameraDay = cameraTime !== null ? startOfLocalDay(cameraTime) : null;
  const dayWeather = cameraDay !== null ? extras.weather(cameraDay) : undefined;
  const goNow = useCallback(() => sceneRef.current?.goNow(), []);

  if (!supported) {
    return (
      <div className="py-16 text-center space-y-3">
        <p className="text-sm text-gray-600 dark:text-gray-400">This browser can't show the 3D timeline (WebGL is off or unavailable).</p>
        <Link to={{ pathname: '/', search: withoutViewParams(location.search) }} className="text-sm font-medium text-primary-600 dark:text-primary-400">
          Back to the timeline
        </Link>
      </div>
    );
  }

  // Portalled to <body>: the page wrapper animates with a transform, which
  // would pin a fixed element to the wrapper instead of the viewport.
  return createPortal(
    <div className="fixed inset-x-0 top-14 bottom-16 md:bottom-0 z-50 bg-[#05060f] overflow-hidden">
      <div ref={hostRef} className="absolute inset-0" data-testid="timeline3d-canvas" />

      {/* Top bar */}
      <div className="absolute top-3 inset-x-3 flex items-center gap-2 pointer-events-none">
        <Link
          to={{ pathname: '/', search: withoutViewParams(location.search) }}
          className={`${toolbarButton} pointer-events-auto`}
          aria-label="Switch to the list timeline"
          title="List timeline"
        >
          <List size={16} />
          <span className="hidden sm:inline">2D</span>
        </Link>
        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          className={`${toolbarButton} pointer-events-auto relative`}
          aria-label={activeFilterCount > 0 ? `Filters (${activeFilterCount} active)` : 'Filters'}
          aria-expanded={showFilters}
        >
          <SlidersHorizontal size={16} />
          {activeFilterCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-primary-600 text-white text-[10px] font-semibold leading-4 text-center tabular-nums">
              {activeFilterCount}
            </span>
          )}
        </button>
        {people.length > 1 && (
          <div className="relative pointer-events-auto">
            <button
              type="button"
              onClick={() => setPeopleMenu((v) => !v)}
              className={toolbarButton}
              aria-label={`Whose timeline: ${focus.isMe ? 'yours' : privacy ? 'someone else' : personName(focus.person)}`}
              aria-expanded={peopleMenu}
              title="Whose timeline"
            >
              {focus.isMe ? <Users size={16} /> : <OwnerDot person={focus.person} size={18} anonymous={privacy} />}
              <span className="hidden sm:inline">{focus.isMe ? 'Mine' : privacy ? 'Theirs' : personName(focus.person)}</span>
            </button>
            {peopleMenu && (
              <div role="menu" className="absolute left-0 mt-1 w-52 rounded-xl border border-white/15 bg-gray-900/95 py-1 shadow-xl">
                {people.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={p.id === focusId}
                    onClick={() => {
                      setPeopleMenu(false);
                      setFocus(p.id);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-100 hover:bg-white/10"
                  >
                    {p.isMe ? <Users size={16} className="shrink-0" /> : <OwnerDot person={p.person} size={18} anonymous={privacy} />}
                    <span className="flex-1 truncate">
                      {p.isMe ? 'My timeline' : privacy ? 'Shared timeline' : `${personName(p.person)}'s timeline`}
                    </span>
                    {p.id === focusId && <Check size={14} className="shrink-0" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="flex-1 text-center text-sm font-semibold text-gray-100 drop-shadow tabular-nums" aria-live="polite">
          {cameraTime !== null && (
            <>
              <Link
                to={`/summary/${dayParam(cameraTime)}`}
                className="pointer-events-auto hover:underline underline-offset-4"
                title="This day's summary"
              >
                <span className="sm:hidden">{SHORT_DATE.format(cameraTime)}</span>
                <span className="max-sm:hidden">{HEADER_DATE.format(cameraTime)}</span>
              </Link>
              {dayWeather && cameraDay !== null && (dayWeather.code != null || dayWeather.tmax != null) && (
                <WeatherButton weather={dayWeather} unit={distanceUnit} onClick={() => setWeatherModalDay(cameraDay)} />
              )}
            </>
          )}
          {windows.loading && <Loader2 size={14} className="inline ml-2 animate-spin text-gray-400" aria-label="Loading" />}
        </div>
        <div className="flex items-center gap-1.5 pointer-events-auto">
          {xrModes.length > 0 && (
            <div className="relative">
              <button
                type="button"
                className={toolbarButton}
                onClick={() => (xrModes.length === 1 ? enterXR(xrModes[0]) : setXrMenu((v) => !v))}
                aria-label={xrModes.length === 1 ? XR_LABEL[xrModes[0]] : 'View in a headset'}
                aria-expanded={xrModes.length > 1 ? xrMenu : undefined}
                title="View in a headset"
              >
                <Glasses size={16} />
              </button>
              {xrMenu && (
                <div role="menu" className="absolute right-0 mt-1 w-44 rounded-xl border border-white/15 bg-gray-900/95 py-1 shadow-xl">
                  {xrModes.map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      role="menuitem"
                      onClick={() => enterXR(mode)}
                      className="w-full px-3 py-2 text-left text-sm text-gray-100 hover:bg-white/10"
                    >
                      {XR_LABEL[mode]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <button type="button" className={`${toolbarButton} relative`} onClick={openDatePicker} aria-label="Jump to a date">
            <CalendarDays size={16} />
            <input
              ref={dateInputRef}
              type="date"
              tabIndex={-1}
              aria-hidden="true"
              className="absolute inset-0 opacity-0 pointer-events-none"
              onChange={(e) => jumpToDate(e.target.value)}
            />
          </button>
          <button type="button" className={`${toolbarButton} max-sm:hidden`} onClick={() => zoomBy(1 / 1.5)} aria-label="Zoom out">
            <Minus size={16} />
          </button>
          <button type="button" className={`${toolbarButton} max-sm:hidden`} onClick={() => zoomBy(1.5)} aria-label="Zoom in">
            <Plus size={16} />
          </button>
          <button type="button" className={toolbarButton} onClick={goNow}>
            Now
          </button>
        </div>
      </div>

      {xrNote && (
        <div role="alert" className="absolute top-14 left-1/2 -translate-x-1/2 rounded-xl bg-red-900/80 px-3 py-2 text-xs text-red-100">
          {xrNote}
        </div>
      )}

      {windows.error && (
        <div role="alert" className="absolute top-14 left-1/2 -translate-x-1/2 rounded-xl bg-red-900/80 px-3 py-2 text-xs text-red-100">
          {windows.error}
        </div>
      )}

      <NowPlayingCard
        playing={soundtrack.playing}
        period={soundtrack.period}
        volume={soundtrack.volume}
        onVolume={soundtrack.setVolume}
      />
      {autoplay.shown && <AutoplayControls autoplay={autoplay} />}
      {searchParams.get('debug') === 'proximity' && (
        <ProximityDebug
          cameraTime={cameraTime}
          focusName={focus.isMe ? 'You' : personName(focus.person)}
          groups={groups}
          proximity={proximity}
        />
      )}
      <ExpandableFAB />
      {others.map((p) => (
        <PersonExtrasLoader
          key={p.id}
          person={p}
          range={range}
          items={itemsByPerson.get(p.id) ?? []}
          showHeart={!laneVisibility.hidden.has(HEART_LANE)}
          showPhotos={showPhotoLane}
          distanceUnit={distanceUnit}
          onUpdate={onOtherExtras}
        />
      ))}

      {starsCredit && (
        <a
          href="https://www.eso.org/public/images/eso0932a/"
          target="_blank"
          rel="noreferrer"
          className="absolute left-3 bottom-2 text-[10px] text-white/45 hover:text-white/80"
        >
          Milky Way: ESO/S. Brunier
        </a>
      )}

      {weatherModalDay !== null && (
        <WeatherModal
          date={dayParam(weatherModalDay)}
          dateLabel={MODAL_DATE.format(weatherModalDay)}
          unit={distanceUnit}
          onClose={() => setWeatherModalDay(null)}
        />
      )}

      {showFilters && (
        <FilterPanel
          lanes={laneVisibility}
          extraLanes={legendLanes.filter((l) => !PLUGIN_IDS.includes(l.id))}
          soundtrack={PLUGIN_IDS.includes('music') ? soundtrack : undefined}
          autoplay={autoplay}
          privacy={{ on: privacy, toggle: () => setPrivacy((v) => !v) }}
          onClose={() => setShowFilters(false)}
        />
      )}

      {/* Detail card */}
      {picked && pickedPhotos.length > 0 && pickedDay && photoExtras && (
        <PhotoDayGrid
          dateLabel={MODAL_DATE.format(parseAt(pickedDay) ?? Date.now())}
          photos={
            pickedPhoto?.owner === meId
              ? photoExtras.photosForDay(pickedDay).filter((ph) => !othersPhotoIds.has(ph.id))
              : photoExtras.photosForDay(pickedDay)
          }
          highlight={pickedPhotos[0]}
          immichUrl={integrations.immich_url ?? null}
          owner={photoOwner && !photoOwner.isMe ? photoOwner.person : null}
          thumbUrl={photoOwner?.source.photoUrl}
          onClose={() => setPicked(null)}
        />
      )}

      {picked && pickedItems.length > 0 && (
        <div
          role="dialog"
          aria-label="Check-in details"
          className="absolute z-50 inset-x-2 bottom-2 md:inset-x-auto md:right-4 md:top-16 md:bottom-4 md:w-[26rem] max-h-[70%] md:max-h-none flex flex-col rounded-2xl border border-white/15 bg-white/95 dark:bg-gray-900/95 shadow-2xl"
        >
          <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200/70 dark:border-gray-700/70">
            <span className="text-sm font-semibold text-gray-700 dark:text-gray-200">
              {pickedItems.length > 1 ? `${pickedItems.length} check-ins` : getClientPlugin(pickedItems[0].type)?.strings.title}
            </span>
            <button
              type="button"
              onClick={() => setPicked(null)}
              className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>
          <div className="overflow-y-auto p-2 space-y-2">
            {pickedItems.map((item) => {
              const plugin = getClientPlugin(item.type);
              if (!plugin) return null;
              const owner = peopleById.get(ownerOf(item));
              const card = (
                <PluginTimelineCard
                  item={item as unknown as PluginTimelineEntry}
                  plugin={plugin}
                  integrations={owner && !owner.isMe ? { immich_url: null, dawarich_url: null } : integrations}
                  photos={photosMap[item.id] ?? null}
                  settings={pluginSettings[item.type]}
                />
              );
              const shared = owner && !owner.isMe;
              return (
                <div key={`${item.type}:${item.id}`} className="space-y-1">
                  {shared ? (
                    <SharedCard owner={owner.person} item={item}>
                      {card}
                    </SharedCard>
                  ) : (
                    card
                  )}
                  <Link
                    to={shared ? sharedDetailPath(item) : timelineDetailPath(item)}
                    className="flex items-center gap-1 px-2 text-xs font-medium text-primary-600 dark:text-primary-400"
                  >
                    <ExternalLink size={12} /> Open
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
