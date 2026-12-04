/**
 * The 3D timeline: each check-in type on its own glowing lane of a curving
 * track. Scrolling down moves back in time, so the present recedes into the
 * distance. Lives at /timeline-3d beside the Home feed for now.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ExternalLink, List, Loader2, Minus, Plus, X } from 'lucide-react';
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
import { toTrackItem } from './items';
import { useTimelineWindows } from './useTimelineWindows';

/** True when the browser can draw WebGL. */
export function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

const HEADER_DATE = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

/** Timeline query params carried over from Home's filters (not the date range). */
function filterParams(searchParams: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  const names = ['q', 'companion', ...allClientPlugins().flatMap((p) => p.filterParams ?? [])];
  for (const name of names) {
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
  const [searchParams] = useSearchParams();
  const filters = useMemo(() => filterParams(searchParams), [searchParams]);
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<TimelineScene | null>(null);
  const [supported] = useState(webglAvailable);
  const [cameraTime, setCameraTime] = useState<number | null>(null);
  const [picked, setPicked] = useState<PickResult | null>(null);
  const [integrations, setIntegrations] = useState<Record<string, string | null>>({});
  const [pluginSettings, setPluginSettings] = useState<Record<string, Record<string, unknown>>>({});
  const [photosMap, setPhotosMap] = useState<Record<string, ImmichAsset[]>>({});

  const windows = useTimelineWindows(filters);
  const setCameraRef = useRef(windows.setCamera);
  setCameraRef.current = windows.setCamera;

  const plugins = allClientPlugins();
  const colors = usePluginColors(plugins.map((p) => p.id), '#9ca3af');
  const lanes: LaneSpec[] = useMemo(
    () => plugins.map((p) => ({ id: p.id, color: colors[p.id] ?? '#9ca3af', title: p.strings.title })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [colors],
  );

  // Create the scene once.
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !supported) return;
    const scene = new TimelineScene(host, {
      reducedMotion: prefersReducedMotion(),
      onPick: setPicked,
      onCameraTime: (ms) => {
        setCameraTime(ms);
        const { aheadMs, behindMs } = scene.visibleRange();
        setCameraRef.current(ms, aheadMs, behindMs);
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

  useEffect(() => {
    const now = Date.now();
    const trackItems = windows.items.map((it) => toTrackItem(it, now)).filter((t) => t !== null);
    sceneRef.current?.setItems(trackItems);
  }, [windows.items]);

  // Integration URLs and plugin settings, for the detail cards.
  useEffect(() => {
    settingsApi
      .get()
      .then((s) => {
        setIntegrations({
          immich_url: s.immich_url ? s.immich_url.replace(/\/+$/, '') : null,
          dawarich_url: s.dawarich_url ? s.dawarich_url.replace(/\/+$/, '') : null,
        });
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

  // Close the card with Escape.
  useEffect(() => {
    if (!picked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPicked(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picked]);

  const zoomBy = useCallback((f: number) => sceneRef.current?.zoomBy(f), []);
  const goNow = useCallback(() => sceneRef.current?.goNow(), []);

  if (!supported) {
    return (
      <div className="py-16 text-center space-y-3">
        <p className="text-sm text-gray-600 dark:text-gray-400">This browser can't show the 3D timeline (WebGL is off or unavailable).</p>
        <Link to={{ pathname: '/', search: location.search }} className="text-sm font-medium text-primary-600 dark:text-primary-400">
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
          to={{ pathname: '/', search: location.search }}
          className={`${toolbarButton} pointer-events-auto`}
          aria-label="Switch to the list timeline"
          title="List timeline"
        >
          <List size={16} />
          <span className="hidden sm:inline">2D</span>
        </Link>
        <div className="flex-1 text-center text-sm font-semibold text-gray-100 drop-shadow tabular-nums" aria-live="polite">
          {cameraTime !== null ? HEADER_DATE.format(cameraTime) : ''}
          {windows.loading && <Loader2 size={14} className="inline ml-2 animate-spin text-gray-400" aria-label="Loading" />}
        </div>
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button type="button" className={toolbarButton} onClick={() => zoomBy(1 / 1.5)} aria-label="Zoom out">
            <Minus size={16} />
          </button>
          <button type="button" className={toolbarButton} onClick={() => zoomBy(1.5)} aria-label="Zoom in">
            <Plus size={16} />
          </button>
          <button type="button" className={toolbarButton} onClick={goNow}>
            Now
          </button>
        </div>
      </div>

      {windows.error && (
        <div role="alert" className="absolute top-14 left-1/2 -translate-x-1/2 rounded-xl bg-red-900/80 px-3 py-2 text-xs text-red-100">
          {windows.error}
        </div>
      )}

      {/* Detail card */}
      {picked && pickedItems.length > 0 && (
        <div
          role="dialog"
          aria-label="Check-in details"
          className="absolute inset-x-2 bottom-2 md:inset-x-auto md:right-4 md:top-16 md:bottom-4 md:w-[26rem] max-h-[70%] md:max-h-none flex flex-col rounded-2xl border border-white/15 bg-white/95 dark:bg-gray-900/95 shadow-2xl"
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
