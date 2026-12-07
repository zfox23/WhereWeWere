/**
 * The 3D timeline: each check-in type on its own glowing lane of a curving
 * track. Scrolling down moves back in time, so the present recedes into the
 * distance. Lives at /timeline-3d beside the Home feed for now.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Activity, CalendarDays, ExternalLink, Glasses, Image as ImageIcon, List, Loader2, Minus, Plus, SlidersHorizontal, X } from 'lucide-react';
import { settings as settingsApi, immich as immichApi } from '../../api/client';
import type { ImmichAsset, TimelineItem } from '../../types';
import type { PluginTimelineEntry } from 'wwp-shared';
import { allClientPlugins, getClientPlugin, timelineDetailPath } from '../../plugins/registry';
import { PluginTimelineCard } from '../../plugins/autoCard';
import { plugins as pluginApi } from '../../plugins/api';
import { usePluginColors } from '../../components/daySummary/usePluginColors';
import { usePageTitle } from '../../utils/pageTitle';
import { prefersReducedMotion } from '../../appearance';
import { TimelineScene, type LaneSpec, type PickResult } from './scene/TimelineScene';
import { toTrackItem, trimMediaOverlaps } from './items';
import { useTimelineWindows } from './useTimelineWindows';
import { useDayEnergy } from './useDayEnergy';
import { useLaneVisibility } from './laneVisibility';
import type { ComponentType, CSSProperties } from 'react';
import { FilterPanel, filterParamNames } from './FilterPanel';
import ExpandableFAB from '../../components/ExpandableFAB';
import WeatherModal from '../../../../plugins/location/ui/WeatherModal';
import { describeWeather, formatTemp } from '../../../../plugins/location/ui/weatherFormat';
import { HEART_LANE, PHOTO_LANE, useTrackExtras } from './useTrackExtras';
import { PhotoDayGrid } from './PhotoDayGrid';
import { NowPlayingCard } from './NowPlayingCard';
import { useSoundtrack } from './useSoundtrack';
import { startOfLocalDay } from './timeScale';
import { DEFAULT_ZOOM } from './zoom';
import { dayParam, parseAt, parseZoom, viewParams, withoutViewParams } from './viewParams';
import { supportedXRModes, type XRMode } from './xr';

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
/** The 3D view's lanes, left to right (the heart rate line comes last; see legendLanes). */
const LANE_ORDER = ['notes', 'food', 'scuba', 'health', 'tracks', 'location', 'music', 'media', 'mood', 'sleep'];
const HEART_COLOR = '#ef4444';

/** A lane: a check-in type, or the heart rate line or the photos. */
export interface LegendLane {
  id: string;
  title: string;
  color: string;
  icon: ComponentType<{ size?: number; className?: string; style?: CSSProperties }>;
}
const PHOTO_COLOR = '#a3e635';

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
  const sceneRef = useRef<TimelineScene | null>(null);
  const soundtrack = useSoundtrack(
    useCallback(() => sceneRef.current?.cameraTime ?? null, []),
    PLUGIN_IDS.includes('music'),
  );
  const [supported] = useState(webglAvailable);
  const [cameraTime, setCameraTime] = useState<number | null>(null);
  const [picked, setPicked] = useState<PickResult | null>(null);
  const [integrations, setIntegrations] = useState<Record<string, string | null>>({});
  const [pluginSettings, setPluginSettings] = useState<Record<string, Record<string, unknown>>>({});
  const [photosMap, setPhotosMap] = useState<Record<string, ImmichAsset[]>>({});
  const [distanceUnit, setDistanceUnit] = useState<'metric' | 'imperial'>('metric');
  const [range, setRange] = useState<{ from: number; to: number } | null>(null);

  const windows = useTimelineWindows(filters);
  const setCameraRef = useRef(windows.setCamera);
  setCameraRef.current = windows.setCamera;

  const [showFilters, setShowFilters] = useState(false);
  /** The day whose weather details are open (its local midnight). */
  const [weatherModalDay, setWeatherModalDay] = useState<number | null>(null);
  const dateInputRef = useRef<HTMLInputElement>(null);

  const colors = usePluginColors(PLUGIN_IDS, '#9ca3af');
  const photosEnabled = Boolean(integrations.immich_url);
  // Left to right: the rarer types at the edge (their occasional widening
  // doesn't shove the busy ones), location and music in the middle where
  // the camera looks, related lanes side by side (tracks by location, media
  // by music), and the wellbeing lanes at the right: mood, sleep, then the
  // heart rate line. (Photos float in a cloud; listed only for the toggle.)
  const legendLanes: LegendLane[] = useMemo(() => {
    const plugin = (p: ReturnType<typeof allClientPlugins>[number]): LegendLane => ({
      id: p.id,
      title: p.strings.title,
      color: colors[p.id] ?? '#9ca3af',
      icon: p.client.icon as LegendLane['icon'],
    });
    // Types not in LANE_ORDER (added later) go at the far left.
    const rank = (id: string) => LANE_ORDER.indexOf(id);
    const plugins = [...allClientPlugins()].sort((a, b) => rank(a.id) - rank(b.id));
    return [
      ...(photosEnabled ? [{ id: PHOTO_LANE, title: 'Photos', color: PHOTO_COLOR, icon: ImageIcon }] : []),
      ...plugins.map(plugin),
      { id: HEART_LANE, title: 'Heart rate', color: HEART_COLOR, icon: Activity },
    ];
  }, [colors, photosEnabled]);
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

  // Create the scene once.
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !supported) return;
    const scene = new TimelineScene(host, {
      reducedMotion: prefersReducedMotion(),
      photoUrl: (id) => immichApi.thumbnailUrl(id),
      initialTime: initialView.current.at ?? undefined,
      initialZoom: initialView.current.zoom ?? undefined,
      onZoom: setZoomLevel,
      onXRChange: () => setXrMenu(false),
      onPick: setPicked,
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
    sceneRef.current?.setLanes(lanes);
  }, [lanes]);

  const byKey = useMemo(() => {
    const map = new Map<string, TimelineItem>();
    for (const item of windows.items) map.set(`${item.type}:${item.id}`, item);
    return map;
  }, [windows.items]);

  const trackItems = useMemo(() => {
    const now = Date.now();
    return trimMediaOverlaps(windows.items.map((it) => toTrackItem(it, now, pluginSettings[it.type])).filter((t) => t !== null));
  }, [windows.items, pluginSettings]);
  useEffect(() => {
    sceneRef.current?.setItems(trackItems);
  }, [trackItems]);

  const sleepItems = useMemo(() => trackItems.filter((t) => t.type === 'sleep'), [trackItems]);
  const musicItems = useMemo(() => trackItems.filter((t) => t.type === 'music'), [trackItems]);
  const extras = useTrackExtras({
    range,
    sleepItems,
    musicItems,
    showHeart: !laneVisibility.hidden.has(HEART_LANE),
    showPhotos: photosEnabled && !laneVisibility.hidden.has(PHOTO_LANE),
    distanceUnit,
  });
  useEffect(() => {
    sceneRef.current?.setExtras(extras.extras);
  }, [extras.extras]);
  const energy = useDayEnergy(range);
  useEffect(() => {
    if (energy) sceneRef.current?.setEnergy(energy);
  }, [energy]);
  useEffect(() => {
    if (extras.version) sceneRef.current?.setPhotos(extras.allPhotos());
  }, [extras.version, extras.allPhotos]);
  useEffect(() => {
    sceneRef.current?.setPhotosVisible(photosEnabled && !laneVisibility.hidden.has(PHOTO_LANE));
  }, [photosEnabled, laneVisibility.hidden]);
  useEffect(() => {
    if (extras.version) sceneRef.current?.refreshExtras();
  }, [extras.version]);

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

  const pickedPhotos = useMemo(
    () => (picked?.keys ?? []).filter((k) => k.startsWith('photo:')).map((k) => k.slice('photo:'.length)),
    [picked],
  );
  // The day of the tapped photo (its grid shows the whole day).
  const pickedDay = pickedPhotos.length ? extras.photo(pickedPhotos[0])?.localDateTime.slice(0, 10) ?? null : null;
  const pickedItems = useMemo(
    () => (picked?.keys ?? []).map((k) => byKey.get(k)).filter((it): it is TimelineItem => Boolean(it)),
    [picked, byKey],
  );

  // Photos for the check-ins in the open card.
  useEffect(() => {
    if (!integrations.immich_url) return;
    const ids = pickedItems.map((it) => it.id).filter((id) => !(id in photosMap));
    if (ids.length === 0) return;
    immichApi
      .photosForCheckins(ids)
      .then((data) => setPhotosMap((prev) => ({ ...prev, ...Object.fromEntries(ids.map((id) => [id, data[id] ?? []])) })))
      .catch(() => {});
  }, [pickedItems, integrations.immich_url, photosMap]);

  // Keyboard: Escape closes the card or the filters; arrows and Page keys
  // move through time, Home goes back to now, +/- zoom, M mutes and unmutes.
  const toggleSoundtrack = soundtrack.toggle;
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
  }, [picked, showFilters, weatherModalDay, toggleSoundtrack, soundtrackAvailable]);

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

      <NowPlayingCard playing={soundtrack.playing} period={soundtrack.period} />
      <ExpandableFAB />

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
          onClose={() => setShowFilters(false)}
        />
      )}

      {/* Detail card */}
      {picked && pickedPhotos.length > 0 && pickedDay && (
        <PhotoDayGrid
          dateLabel={MODAL_DATE.format(parseAt(pickedDay) ?? Date.now())}
          photos={extras.photosForDay(pickedDay)}
          highlight={pickedPhotos[0]}
          immichUrl={integrations.immich_url ?? null}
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
              return (
                <div key={`${item.type}:${item.id}`} className="space-y-1">
                  <PluginTimelineCard
                    item={item as unknown as PluginTimelineEntry}
                    plugin={plugin}
                    integrations={integrations}
                    photos={photosMap[item.id] ?? null}
                    settings={pluginSettings[item.type]}
                  />
                  <Link
                    to={timelineDetailPath(item)}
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
