import { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo, type ChangeEvent, type CSSProperties } from 'react';
import { Link, useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { Search, SlidersHorizontal, Plus, Loader2, MapPin, X, AlignJustify, Rows3, Box } from 'lucide-react';
import { timeline as timelineApi, settings, immich as immichApi, musicListening, weather as weatherApi, sharing as sharingApi } from '../api/client';
import { ImmichAsset, ListeningBefore, TimelineItem } from '../types';
import type { PluginTimelineEntry } from 'wwp-shared';
import { allClientPlugins, getClientPlugin, hasClientPlugin, timelineClientPlugins } from '../plugins/registry';
import { PluginTimelineCard } from '../plugins/autoCard';
import ExpandableFAB, { FAB_PLUGINS } from '../components/ExpandableFAB';
import { plugins as pluginApi } from '../plugins/api';
import Filters from '../components/filters/Filters';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { CompanionPhoto } from '../components/CompanionName';
import { usePageTitle } from '../utils/pageTitle';
import WeatherBadge from '../../../plugins/location/ui/WeatherBadge';
import WeatherModal from '../../../plugins/location/ui/WeatherModal';
import type { WeatherSummary } from '../../../plugins/location/ui/weatherFormat';
import { dedupeListening } from '../utils/listening';
import { prefersReducedMotion } from '../appearance';
import { DaySummaryStrip } from '../components/daySummary/DaySummaryStrip';
import { useDaySummaryStrips } from '../components/daySummary/useDaySummaryStrips';
import { useAuth } from '../contexts/AuthContext';
import { useIncomingShares } from '../sharing/useIncomingShares';
import { SharedFilterSection, type PeopleViewControl } from '../sharing/SharedFilterSection';
import { activeOverrides, isShown, offered, withShown } from '../sharing/peopleView';
import { personName } from '../sharing/people';
import { SharedCard } from '../sharing/SharedCard';
import type { IncomingShare } from '../api/client';

const PAGE_SIZE = 20;

/**
 * The feed survives navigating away and back (Layout remounts the page on
 * every route change): the loaded items, paging state and scroll position are
 * parked here on unmount and restored on the next mount with the same
 * filters, then revalidated in the background. Module-level so it outlives
 * the component; dropped after a few minutes or when it grows large.
 */
interface FeedSnapshot {
  key: string;
  items: TimelineItem[];
  hasMore: boolean;
  scrollY: number;
  savedAt: number;
}
let feedSnapshot: FeedSnapshot | null = null;
const FEED_SNAPSHOT_MAX_AGE_MS = 10 * 60 * 1000;
const FEED_SNAPSHOT_MAX_ITEMS = 500;
/** How long the router state that drives the jump to a music session lives (outlasts the card's highlight). */
const FOCUS_STATE_CLEAR_MS = 4000;

/** Hotkey -> plugin check-in route (plugins with a declared hotkey). */
const PLUGIN_HOTKEYS: Record<string, string> = Object.fromEntries(
  allClientPlugins()
    .filter((p) => p.client.hotkey && !p.client.noCheckIn)
    .map((p) => [p.client.hotkey as string, p.client.checkInPath]),
);
/** Hotkey -> plugin id, for Shift+hotkey ("only this type, then search"). */
const PLUGIN_HOTKEY_IDS: Record<string, string> = Object.fromEntries(
  timelineClientPlugins()
    .filter((p) => p.client.hotkey)
    .map((p) => [(p.client.hotkey as string).toLowerCase(), p.id]),
);

/** Every check-in plugin in the timeline gets the generic filter section + include state. */
const NEW_PLUGINS = timelineClientPlugins();
/** Plugins with a section above the feed (e.g. upcoming calendar events). */
const HOME_TOP_PLUGINS = allClientPlugins().filter((p) => p.client.homeTop);

// ⚡ Bolt Optimization: Memoize Intl.DateTimeFormat instances
// Creating new Intl.DateTimeFormat instances is expensive (~30x slower).
// By caching them, we significantly reduce main thread blocking when rendering large timeline feeds.
const dateHeaderFormatter = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

function formatDateHeader(dateStr: string) {
  return dateHeaderFormatter.format(new Date(dateStr + 'T12:00:00'));
}

const localDateFormatters = new Map<string, Intl.DateTimeFormat>();

/**
 * Get the local calendar date of a checkin in its timezone (YYYY-MM-DD).
 * Every branch of the unified timeline emits the shared `timezone` column;
 * falls back to browser local time when it is null.
 */
function getLocalDateKey(item: TimelineItem): string {
  const tz = item.timezone ?? 'default';
  let formatter = localDateFormatters.get(tz);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', tz !== 'default' ? { timeZone: tz } : {});
    localDateFormatters.set(tz, formatter);
  }
  return formatter.format(new Date(item.checked_in_at));
}

function groupByDate(items: TimelineItem[]): Map<string, TimelineItem[]> {
  const groups = new Map<string, TimelineItem[]>();
  for (const item of items) {
    const date = getLocalDateKey(item);
    if (!groups.has(date)) groups.set(date, []);
    groups.get(date)!.push(item);
  }
  return groups;
}

function fillDateGaps(grouped: Map<string, TimelineItem[]>): Map<string, TimelineItem[]> {
  const dates = Array.from(grouped.keys()).sort();
  if (dates.length < 2) return grouped;
  const filled = new Map<string, TimelineItem[]>();
  const start = new Date(dates[0] + 'T12:00:00');
  const end = new Date(dates[dates.length - 1] + 'T12:00:00');

  const toLocalDateKey = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  for (let d = new Date(end); d >= start; d.setDate(d.getDate() - 1)) {
    const key = toLocalDateKey(d);
    filled.set(key, grouped.get(key) || []);
  }
  return filled;
}

export default function Home() {
  usePageTitle('Home');
  const { user } = useAuth();
  const me = user?.id ?? null;
  // People who share with you, and which of their data you chose to show.
  const { shares } = useIncomingShares();
  const sharesReady = shares !== null;
  const shareByOwner = useMemo(
    () => new Map<string, IncomingShare>((shares ?? []).map((s) => [s.owner.id, s])),
    [shares],
  );
  const [searchParams, setSearchParams] = useSearchParams();
  // Whose check-ins and photos show: the saved defaults (Settings >
  // Sharing; yours always on) with the filter sheet's temporary overrides
  // from the URL (see sharing/peopleView.ts).
  const showMyCheckins = isShown(searchParams, 'me', 'checkins', shares);
  const showMyPhotos = isShown(searchParams, 'me', 'photos', shares);
  const checkinShares = useMemo(
    () => (shares ?? []).filter((s) => offered(s.owner.id, 'checkins', shares) && isShown(searchParams, s.owner.id, 'checkins', shares)),
    [shares, searchParams],
  );
  const photoShares = useMemo(
    () => (shares ?? []).filter((s) => offered(s.owner.id, 'photos', shares) && isShown(searchParams, s.owner.id, 'photos', shares)),
    [shares, searchParams],
  );
  const peopleOverrides = useMemo(() => activeOverrides(searchParams, shares), [searchParams, shares]);
  const peopleView = useMemo<PeopleViewControl>(() => ({
    isShown: (source, kind) => isShown(searchParams, source, kind, shares),
    toggle: (source, kind) =>
      setSearchParams((prev) => withShown(prev, source, kind, !isShown(prev, source, kind, shares), shares), { replace: true }),
  }), [searchParams, setSearchParams, shares]);
  // Their check-ins come in through the same timeline query as yours
  // (absent `users` means just yours).
  const sharerIds = checkinShares.map((s) => s.owner.id).sort();
  const usersParam = showMyCheckins
    ? (sharerIds.length > 0 ? ['me', ...sharerIds].join(',') : '')
    : sharerIds.join(',');
  // Everyone's check-ins hidden: nothing to ask the server for.
  const nothingToLoad = !showMyCheckins && sharerIds.length === 0;
  const navigate = useNavigate();
  const location = useLocation();
  const newId = (location.state as { newId?: string } | null)?.newId ?? null;
  const newIdAnimatedRef = useRef<string | null>(null);
  // Set when a card's music preview links to its listening session: the
  // session's own card is revealed, expanded and highlighted (see MusicCard).
  const focusSession = (location.state as { focusSession?: string } | null)?.focusSession ?? null;
  // Take (and clear) the parked feed once, on first render. A just-created
  // check-in (location.state.newId) needs a fresh load, so it skips restore.
  const restoredRef = useRef<FeedSnapshot | null | undefined>(undefined);
  if (restoredRef.current === undefined) {
    const snap = feedSnapshot;
    feedSnapshot = null;
    restoredRef.current =
      snap &&
      !newId &&
      !focusSession &&
      snap.key === `${searchParams.toString()}|` &&
      Date.now() - snap.savedAt < FEED_SNAPSHOT_MAX_AGE_MS
        ? snap
        : null;
  }
  const restored = restoredRef.current;
  const [items, setItems] = useState<TimelineItem[]>(restored?.items ?? []);
  // Inclusion state for each check-in plugin type.
  const [pluginIncludes, setPluginIncludes] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(NEW_PLUGINS.map((p) => [p.id, true])),
  );
  const setAllPluginIncludes = useCallback((value: boolean) => {
    setPluginIncludes(Object.fromEntries(NEW_PLUGINS.map((p) => [p.id, value])));
  }, []);
  const setOnlyPluginInclude = useCallback((pluginId: string, value: boolean) => {
    setPluginIncludes(Object.fromEntries(
      NEW_PLUGINS.map((p) => [p.id, value && p.id === pluginId]),
    ));
  }, []);
  const [loading, setLoading] = useState(!restored);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(restored?.hasMore ?? true);
  const [error, setError] = useState<string | null>(null);
  // Failure while appending the next page: keep the feed visible and stop
  // auto-paging (otherwise the sentinel re-triggers the failing request forever).
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [immichUrl, setImmichUrl] = useState<string | null>(null);
  const [dawarichUrl, setDawarichUrl] = useState<string | null>(null);
  const [openTimelineDotDate, setOpenTimelineDotDate] = useState<string | null>(null);
  const [pluginSettings, setPluginSettings] = useState<Record<string, Record<string, unknown>>>({});
  const [timelineDensity, setTimelineDensity] = useState<'comfortable' | 'compact'>('comfortable');
  const [photosMap, setPhotosMap] = useState<Record<string, ImmichAsset[]>>({});
  const [listeningMap, setListeningMap] = useState<Record<string, ListeningBefore | null>>({});
  const [weatherMap, setWeatherMap] = useState<Record<string, WeatherSummary>>({});
  const [distanceUnit, setDistanceUnit] = useState<'metric' | 'imperial'>('metric');
  const [weatherModalDate, setWeatherModalDate] = useState<string | null>(null);
  const weatherRequestedRef = useRef<Set<string>>(new Set());

  // Fetch integration URLs from settings
  useEffect(() => {
    settings.get().then((s) => {
      if (s.immich_url) setImmichUrl(s.immich_url.replace(/\/+$/, ''));
      if (s.dawarich_url) setDawarichUrl(s.dawarich_url.replace(/\/+$/, ''));
      if (s.distance_unit === 'imperial') setDistanceUnit('imperial');
      if (s.timeline_density === 'compact' || s.timeline_density === 'comfortable') setTimelineDensity(s.timeline_density);
    }).catch(() => {});
  }, []);

  // Load each plugin's settings (e.g. the mood icon pack) for its cards.
  useEffect(() => {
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

  const toggleTimelineDensity = useCallback(() => {
    // Side effects don't belong in a state updater (StrictMode runs updaters
    // twice, which sent two PUTs per click): compute the next value from the
    // current state, then set and persist it.
    const next = timelineDensity === 'compact' ? 'comfortable' : 'compact';
    setTimelineDensity(next);
    settings.update({ timeline_density: next }).catch(() => {});
  }, [timelineDensity]);


  // Read filters from URL params
  const searchQuery = searchParams.get('q') || '';
  const fromDate = searchParams.get('from') || '';
  const toDate = searchParams.get('to') || '';
  const venueId = searchParams.get('venue_id') || '';
  const category = searchParams.get('category') || '';
  const country = searchParams.get('country') || '';
  // Core companion filter: only check-ins carrying this companion name.
  const companion = searchParams.get('companion') || '';
  const [showFilters, setShowFilters] = useState(false);
  // Type to select once a cleared refinement stops pinning the timeline.
  const pendingOnlyTypeRef = useRef<string | null>(null);

  // Check-in plugin filter params, scoped per plugin.
  const pluginFilterParams = useMemo(() => {
    const out: Record<string, Record<string, string>> = {};
    for (const plugin of NEW_PLUGINS) {
      const params: Record<string, string> = {};
      for (const name of plugin.filterParams ?? []) {
        const v = searchParams.get(name);
        if (v) params[name] = v;
      }
      out[plugin.id] = params;
    }
    return out;
  }, [searchParams]);
  const pluginFilterKeys = NEW_PLUGINS.flatMap((p) => p.filterParams ?? []);
  const activePluginFilterId = useMemo(() => {
    for (const plugin of NEW_PLUGINS) {
      if (Object.keys(pluginFilterParams[plugin.id] ?? {}).length > 0) return plugin.id;
    }
    return null;
  }, [pluginFilterParams]);
  const hasPluginFilter = activePluginFilterId !== null;

  // Plugin ids currently included in the timeline. When this is a proper
  // subset of all types (e.g. only SCUBA on), it is sent to the server as the
  // `types` param so the timeline UNION is narrowed to those branches — a
  // single included type then returns its rows directly instead of the
  // client paginating past every other type's more recent check-ins.
  const includedPluginIds = Object.keys(pluginIncludes).filter((id) => pluginIncludes[id] ?? true);
  const hasNarrowedTypes = includedPluginIds.length > 0 && includedPluginIds.length < NEW_PLUGINS.length;
  const typesParam = hasNarrowedTypes ? includedPluginIds.join(',') : null;

  // The include toggle stays locked while any plugin filter is active (the
  // filter pins the timeline to its own type).
  const pluginTypeToggleDisabled = hasPluginFilter;

  // Whether any plugin check-in type is currently included in the timeline.
  const anyPluginOn = Object.entries(pluginIncludes).some(([, v]) => v ?? true);

  const pluginFilterSpecs = NEW_PLUGINS.map((plugin) => ({
    plugin,
    included: pluginIncludes[plugin.id] ?? true,
    // Only another type's active filter disables this section's controls; the
    // type owning the active filter stays selectable so its sub-filters can
    // be adjusted without clearing everything first.
    filtersDisabled: (activePluginFilterId !== null && activePluginFilterId !== plugin.id) || !(pluginIncludes[plugin.id] ?? true),
    sectionDisabled: (activePluginFilterId !== null && activePluginFilterId !== plugin.id) || !(pluginIncludes[plugin.id] ?? true),
    typeToggleDisabled: pluginTypeToggleDisabled,
    params: pluginFilterParams[plugin.id] ?? {},
    onToggleIncluded: () => selectPluginType(plugin.id),
    onSetParam: (name: string, value: string) => setPluginTypeFilter(plugin.id, name, value),
  }));

  function includedForType(type: string): boolean {
    if (NEW_PLUGINS.some((p) => p.id === type)) return pluginIncludes[type] ?? true;
    return true;
  }

  function invertPluginTypes() {
    if (pluginTypeToggleDisabled) return;
    setPluginIncludes((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([id, v]) => [id, !(v ?? true)]),
      ),
    );
  }

  /** Drop every plugin refinement param from the URL. */
  function clearPluginFilterParams() {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const key of pluginFilterKeys) next.delete(key);
      next.delete('venue_id');
      next.delete('category');
      next.delete('country');
      next.delete('type');
      return next;
    }, { replace: true });
  }

  /**
   * Type chip click. From "All", a chip selects only that type (so its
   * refinements show); after that chips toggle in and out, and deselecting
   * the last one returns to All. While a refinement is active, another chip
   * drops the refinement and switches to that type alone, and the refined
   * type's own chip drops it and returns to All.
   */
  function selectPluginType(pluginId: string) {
    if (hasPluginFilter) {
      if (pluginId === activePluginFilterId) {
        selectAllPluginTypes();
        return;
      }
      // Clearing the params flips hasPluginFilter, whose effect below would
      // reset to All; it applies this type instead.
      pendingOnlyTypeRef.current = pluginId;
      clearPluginFilterParams();
      return;
    }
    setPluginIncludes((prev) => {
      const on = (id: string) => prev[id] ?? true;
      const allOn = NEW_PLUGINS.every((p) => on(p.id));
      if (allOn) {
        return Object.fromEntries(NEW_PLUGINS.map((p) => [p.id, p.id === pluginId]));
      }
      const othersOn = NEW_PLUGINS.some((p) => p.id !== pluginId && on(p.id));
      if (on(pluginId) && !othersOn) {
        return Object.fromEntries(NEW_PLUGINS.map((p) => [p.id, true]));
      }
      return { ...prev, [pluginId]: !on(pluginId) };
    });
  }

  /** "All" chip: every type again, without any type refinement. */
  function selectAllPluginTypes() {
    pendingOnlyTypeRef.current = null;
    if (hasPluginFilter) clearPluginFilterParams();
    setAllPluginIncludes(true);
  }

  function setDateRange(from: string, to: string) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (from) next.set('from', from); else next.delete('from');
      if (to) next.set('to', to); else next.delete('to');
      return next;
    }, { replace: true });
  }

  function setPluginTypeFilter(pluginId: string, name: string, value: string) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      // Clear every other type's filter params (mutual exclusivity).
      for (const key of pluginFilterKeys) next.delete(key);
      next.delete('venue_id');
      next.delete('category');
      next.delete('country');
      next.delete('track_activity');
      next.delete('type');
      if (value) next.set(name, value);
      return next;
    }, { replace: true });

    if (value) {
      setAllPluginIncludes(false);
      setOnlyPluginInclude(pluginId, true);
    }
  }

  // A plugin filter narrows to that one plugin type.
  useEffect(() => {
    if (activePluginFilterId) {
      if (hasClientPlugin(activePluginFilterId)) {
        setOnlyPluginInclude(activePluginFilterId, true);
      }
    }
  }, [activePluginFilterId, setOnlyPluginInclude]);

  // Restores include state. Plugin filter branches intentionally do NOT
  // touch `pluginIncludes`: plugin sections are independent of the legacy
  // `type` selection, and unconditionally resetting them here clobbered
  // plugin toggles whenever the URL-sync effect below wrote `type` after a
  // normal include toggle.
  useEffect(() => {
    if (hasPluginFilter) return;
    const pending = pendingOnlyTypeRef.current;
    pendingOnlyTypeRef.current = null;
    if (pending && hasClientPlugin(pending)) {
      setOnlyPluginInclude(pending, true);
      return;
    }
    setAllPluginIncludes(true);
  }, [hasPluginFilter, setAllPluginIncludes, setOnlyPluginInclude]);

  // Below md the filters open as a bottom sheet over the feed.
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const filterSheetOpen = showFilters && !isDesktop;
  useEffect(() => {
    if (!filterSheetOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowFilters(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [filterSheetOpen]);

  const sentinelRef = useRef<HTMLDivElement>(null);
  const feedContainerRef = useRef<HTMLDivElement>(null);
  const revealObserverRef = useRef<IntersectionObserver | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const offsetRef = useRef(restored?.items.length ?? 0);
  // Number of restored items to revalidate on the first load (0 = normal load).
  const revalidateCountRef = useRef(restored?.items.length ?? 0);
  // Bumped by every reload so a slow response for an old filter/query can't
  // overwrite (or be appended to) the results of a newer one.
  const loadGenRef = useRef(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  // Local value for the search input. The URL param is the source of truth,
  // but controlling the input directly from it lags a render behind while the
  // URL update round-trips; on mobile, autocorrect edits see that stale value
  // and duplicate text. Keep the input controlled by synchronous local state
  // and mirror changes into the URL.
  const [searchInput, setSearchInput] = useState(searchQuery);

  /** Focus the search box (scrolled into view) with its text selected. */
  const focusSearch = useCallback(() => {
    const input = searchInputRef.current;
    if (!input) return;
    window.scrollTo({ top: 0 });
    input.focus();
    input.select();
  }, []);

  /**
   * Shift+hotkey: show only that type, then search. Pressing it again for the
   * type that is already the only one returns to All.
   */
  const searchOnlyPluginType = (pluginId: string) => {
    if (hasPluginFilter) {
      // Same type -> All; another type -> drop the refinement and switch.
      selectPluginType(pluginId);
    } else if (includedPluginIds.length === 1 && includedPluginIds[0] === pluginId) {
      setAllPluginIncludes(true);
    } else {
      setOnlyPluginInclude(pluginId, true);
    }
    if (!isDesktop) setShowFilters(false);
    focusSearch();
  };
  // The keydown listener is registered once; it reads the latest closure.
  const searchOnlyPluginTypeRef = useRef(searchOnlyPluginType);
  searchOnlyPluginTypeRef.current = searchOnlyPluginType;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl/⌘+K focuses search from anywhere, even inside another field.
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!e.repeat) focusSearch();
        return;
      }

      const target = e.target as HTMLElement;
      const isEditable =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable;
      if (isEditable || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;

      if (e.key === '/') {
        e.preventDefault();
        focusSearch();
        return;
      }

      const key = e.key.toLowerCase();
      if (e.shiftKey) {
        // Shift+hotkey filters to that type (it used to open a check-in too).
        const pluginId = PLUGIN_HOTKEY_IDS[key];
        if (pluginId) {
          e.preventDefault();
          searchOnlyPluginTypeRef.current(pluginId);
        }
        return;
      }

      // Plugin-declared hotkeys: open that type's check-in.
      const route = PLUGIN_HOTKEYS[key];
      if (route) {
        e.preventDefault();
        navigate(route);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [navigate, focusSearch]);

  const setFilter = useCallback((key: string, value: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) {
        next.set(key, value);
      } else {
        next.delete(key);
      }
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  // Sync the search input from the URL only when the change came from outside
  // the input (e.g. clear filters, deep-link navigation). While the input is
  // focused we are the source of truth, so never overwrite it.
  useEffect(() => {
    if (document.activeElement !== searchInputRef.current) {
      setSearchInput(searchQuery);
    }
  }, [searchQuery]);

  const handleSearchChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchInput(value);
    setFilter('q', value);
  }, [setFilter]);

  const fetchTimeline = useCallback(
    async (offset: number, append: boolean, opts?: { count?: number }) => {
      const pageSize = opts?.count ?? PAGE_SIZE;
      // A reload starts a new generation; an append belongs to the current one.
      const gen = append ? loadGenRef.current : ++loadGenRef.current;
      if (append) {
        setLoadingMore(true);
      } else {
        // A revalidation (opts.count) keeps the restored feed on screen.
        if (!opts?.count) setLoading(true);
        setError(null);
      }
      setLoadMoreError(null);

      if (nothingToLoad) {
        setItems([]);
        setHasMore(false);
        setLoading(false);
        setLoadingMore(false);
        return;
      }

      try {
        const params: Record<string, string> = {
          limit: String(pageSize),
          offset: String(offset),
        };
        if (searchQuery.trim()) params.q = searchQuery.trim();
        if (fromDate) params.from = fromDate;
        if (toDate) params.to = toDate;
        if (venueId) params.venue_id = venueId;
        if (category) params.category = category;
        if (country) params.country = country;
        if (companion.trim()) params.companion = companion.trim();
        // Narrow the server-side timeline UNION to the included types so a
        // single selected type (e.g. only SCUBA) returns its rows directly
        // instead of the client paginating past other types' check-ins.
        if (typesParam) params.types = typesParam;
        if (usersParam) params.users = usersParam;
        // Plugin filter params (including the media plugin's media_subtype).
          for (const [pluginId, pluginParams] of Object.entries(pluginFilterParams)) {
            for (const [name, value] of Object.entries(pluginParams)) {
              params[name] = value;
            }
          }

        const data = await timelineApi.list(params);
        if (gen !== loadGenRef.current) return; // superseded by a newer reload
        if (append) {
          setItems((prev) => [...prev, ...data]);
        } else {
          setItems(data);
        }
        setHasMore(data.length === pageSize);
        offsetRef.current = offset + data.length;
      } catch (err) {
        if (gen !== loadGenRef.current) return;
        const message = err instanceof Error ? err.message : 'Failed to load check-ins';
        if (append) {
          setLoadMoreError(message);
          setHasMore(false);
        } else {
          setError(message);
        }
        } finally {
          // A superseded request leaves the loading flags to the newer one.
          if (gen === loadGenRef.current) {
            setLoading(false);
            setLoadingMore(false);
          }
        }
      },
      [searchQuery, fromDate, toDate, venueId, category, country, companion, pluginFilterParams, typesParam, usersParam, nothingToLoad]
    );

  // Park the feed for the next mount (see FeedSnapshot). A layout-effect
  // cleanup runs before the DOM is torn down, so window.scrollY is still the
  // feed's scroll position here.
  const feedStateRef = useRef({ items, hasMore, key: '' });
  feedStateRef.current = { items, hasMore, key: `${searchParams.toString()}|${typesParam ?? ''}` };
  useLayoutEffect(() => {
    return () => {
      const { items: current, hasMore: more, key } = feedStateRef.current;
      feedSnapshot =
        current.length > 0 && current.length <= FEED_SNAPSHOT_MAX_ITEMS
          ? { key, items: current, hasMore: more, scrollY: window.scrollY, savedAt: Date.now() }
          : null;
    };
  }, []);
  useLayoutEffect(() => {
    if (restoredRef.current) window.scrollTo(0, restoredRef.current.scrollY);
  }, []);

  // Initial load + reload on filter changes (once we know whose check-ins
  // to include, so shared ones don't pop in after a second load).
  useEffect(() => {
    if (!sharesReady) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(() => {
      const revalidateCount = revalidateCountRef.current;
      revalidateCountRef.current = 0;
      if (revalidateCount > 0) {
        // First load after restoring the parked feed: refresh the same
        // window in place so edits/deletes made meanwhile show up without
        // resetting the scroll position.
        fetchTimeline(0, false, { count: revalidateCount });
        return;
      }
      offsetRef.current = 0;
      fetchTimeline(0, false);
    }, 300);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [fetchTimeline, sharesReady]);

  // All visible timeline items for cross-type photo deduplication
  const timelineItems = useMemo(() => items, [items]);

  const isMine = useCallback((item: TimelineItem) => !me || !item.user_id || item.user_id === me, [me]);

  // Fetch photos for loaded timeline check-ins (batch with deduplication)
  useEffect(() => {
    if (!immichUrl || timelineItems.length === 0) return;
    const newIds = timelineItems.filter(isMine).map((c) => c.id).filter((id) => !(id in photosMap));
    if (newIds.length === 0) return;
    immichApi.photosForCheckins(newIds).then((data) => {
      setPhotosMap((prev) => ({ ...prev, ...data }));
    }).catch(() => {});
  }, [timelineItems, immichUrl, photosMap, isMine]);

  // Photos from people who share them: theirs around their own check-ins,
  // and theirs taken around yours. Keyed `${ownerId}:${checkinId}`.
  const [sharedPhotos, setSharedPhotos] = useState<Record<string, ImmichAsset[]>>({});
  const sharedPhotosRequested = useRef(new Set<string>());
  useEffect(() => {
    for (const share of photoShares) {
      const ownerId = share.owner.id;
      const fresh = (list: TimelineItem[]) =>
        list.map((i) => i.id).filter((id) => !sharedPhotosRequested.current.has(`${ownerId}:${id}`));
      const mine = fresh(timelineItems.filter(isMine));
      const theirs = fresh(timelineItems.filter((i) => i.user_id === ownerId));
      const load = (ids: string[], fetcher: (ownerId: string, ids: string[]) => Promise<Record<string, ImmichAsset[]>>) => {
        for (let k = 0; k < ids.length; k += 100) {
          const batch = ids.slice(k, k + 100);
          batch.forEach((id) => sharedPhotosRequested.current.add(`${ownerId}:${id}`));
          fetcher(ownerId, batch)
            .then((data) => {
              setSharedPhotos((prev) => {
                const next = { ...prev };
                for (const id of batch) next[`${ownerId}:${id}`] = data[id] ?? [];
                return next;
              });
            })
            .catch(() => batch.forEach((id) => sharedPhotosRequested.current.delete(`${ownerId}:${id}`)));
        }
      };
      if (mine.length) load(mine, sharingApi.photosAround);
      if (theirs.length) load(theirs, sharingApi.photosForCheckins);
    }
  }, [timelineItems, photoShares, isMine]);

  /**
   * The photos a card shows: yours (on your check-ins), plus those of each
   * person whose photos you show, marked as theirs. A photo of theirs that is
   * already on one of their own check-ins doesn't repeat on yours.
   */
  const photosForItem = useMemo(() => {
    const onTheirOwn = new Set<string>();
    for (const share of photoShares) {
      for (const item of timelineItems) {
        if (item.user_id !== share.owner.id) continue;
        for (const a of sharedPhotos[`${share.owner.id}:${item.id}`] ?? []) onTheirOwn.add(`${share.owner.id}:${a.id}`);
      }
    }
    // Their photos may also come back from your own Immich (e.g. Immich
    // partner sharing): shown as theirs, so not again as yours.
    const theirIds = new Set<string>();
    for (const share of photoShares) {
      for (const item of timelineItems) {
        for (const a of sharedPhotos[`${share.owner.id}:${item.id}`] ?? []) theirIds.add(a.id);
      }
    }
    return (item: TimelineItem): ImmichAsset[] | null => {
      const mine = isMine(item);
      const ownAll = mine && showMyPhotos ? photosMap[item.id] ?? null : null;
      const own = ownAll && theirIds.size ? ownAll.filter((a) => !theirIds.has(a.id)) : ownAll;
      const shared: ImmichAsset[] = [];
      for (const share of photoShares) {
        if (!mine && item.user_id !== share.owner.id) continue;
        for (const a of sharedPhotos[`${share.owner.id}:${item.id}`] ?? []) {
          if (mine && onTheirOwn.has(`${share.owner.id}:${a.id}`)) continue;
          shared.push({ ...a, owner: share.owner });
        }
      }
      if (shared.length === 0) return own;
      return [...(own ?? []), ...shared];
    };
  }, [photoShares, timelineItems, sharedPhotos, photosMap, isMine, showMyPhotos]);

  // Your photos around the check-ins of people whose check-ins you show,
  // taken while you were together (the server checks). Keyed `${ownerId}:${checkinId}`.
  const [myPhotosOnTheirs, setMyPhotosOnTheirs] = useState<Record<string, ImmichAsset[]>>({});
  const myPhotosRequested = useRef(new Set<string>());
  useEffect(() => {
    if (!immichUrl || !showMyPhotos) return;
    for (const share of checkinShares) {
      const ownerId = share.owner.id;
      const ids = timelineItems
        .filter((i) => i.user_id === ownerId)
        .map((i) => i.id)
        .filter((id) => !myPhotosRequested.current.has(`${ownerId}:${id}`));
      for (let k = 0; k < ids.length; k += 100) {
        const batch = ids.slice(k, k + 100);
        batch.forEach((id) => myPhotosRequested.current.add(`${ownerId}:${id}`));
        sharingApi
          .photosMine(ownerId, batch)
          .then((data) => {
            setMyPhotosOnTheirs((prev) => {
              const next = { ...prev };
              for (const id of batch) next[`${ownerId}:${id}`] = data[id] ?? [];
              return next;
            });
          })
          .catch(() => batch.forEach((id) => myPhotosRequested.current.delete(`${ownerId}:${id}`)));
      }
    }
  }, [timelineItems, checkinShares, immichUrl, showMyPhotos]);

  // Fetch what was playing at each loaded check-in (music sessions themselves
  // are timeline items, so they get no preview).
  useEffect(() => {
    const newIds = timelineItems
      .filter((c) => c.type !== 'music' && isMine(c) && !(c.id in listeningMap))
      .map((c) => c.id);
    if (newIds.length === 0) return;
    musicListening
      .around(newIds)
      .then((data) => {
        setListeningMap((prev) => ({
          ...prev,
          ...Object.fromEntries(newIds.map((id) => [id, data[id] ?? null])),
        }));
      })
      .catch(() => {});
  }, [timelineItems, listeningMap, isMine]);
  // Songs shared by check-ins close together show on the earliest one only.
  const shownListening = useMemo(() => dedupeListening(listeningMap), [listeningMap]);

  // Fetch the weather for each loaded day (empty unless the user enabled it
  // in Settings > Location). Each day is requested once.
  useEffect(() => {
    const fresh = Array.from(new Set(timelineItems.map(getLocalDateKey)))
      .filter((d) => !weatherRequestedRef.current.has(d));
    if (fresh.length === 0) return;
    fresh.forEach((d) => weatherRequestedRef.current.add(d));
    weatherApi
      .forDates(fresh)
      .then(({ days }) => setWeatherMap((prev) => ({ ...prev, ...days })))
      .catch(() => fresh.forEach((d) => weatherRequestedRef.current.delete(d)));
  }, [timelineItems]);

  // A music preview elsewhere linked here: make sure music isn't filtered out.
  useEffect(() => {
    if (focusSession) setAllPluginIncludes(true);
  }, [focusSession, setAllPluginIncludes]);

  // Scroll to the linked session once its card is on screen, paging in more of
  // the day if needed, then drop the router state so a reload doesn't repeat it.
  useEffect(() => {
    if (!focusSession || loading) return;
    const el = feedContainerRef.current?.querySelector<HTMLElement>(`[data-timeline-id="${focusSession}"]`);
    if (!el) {
      if (hasMore && !loadingMore && (fromDate || toDate)) fetchTimeline(offsetRef.current, true);
      return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const timer = setTimeout(() => {
      navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null });
    }, FOCUS_STATE_CLEAR_MS);
    return () => clearTimeout(timer);
  }, [focusSession, loading, loadingMore, hasMore, items, fromDate, toDate, fetchTimeline, navigate, location.pathname, location.search]);

  // IntersectionObserver for infinite scroll
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading && !loadingMore) {
          fetchTimeline(offsetRef.current, true);
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, fetchTimeline]);

  useEffect(() => {
    const feed = feedContainerRef.current;
    if (!feed) return;

    const cards = Array.from(feed.querySelectorAll<HTMLElement>('[data-home-reveal]'));
    if (cards.length === 0) return;

    if (prefersReducedMotion()) {
      cards.forEach((card) => card.classList.add('is-visible'));
      return;
    }

    revealObserverRef.current?.disconnect();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15, rootMargin: '0px 0px -8% 0px' }
    );

    cards.forEach((card) => {
      if (card.classList.contains('is-visible')) return;
      observer.observe(card);
    });

    revealObserverRef.current = observer;
    return () => observer.disconnect();
    // pluginIncludes must retrigger this effect: when a type is
    // re-included, React mounts fresh `motion-safe-reveal` divs that would
    // otherwise never receive `.is-visible` and stay at opacity 0.
  }, [items, pluginIncludes, loading, loadingMore]);

  // Scroll to and animate newly created entry
  useEffect(() => {
    if (!newId || newId === newIdAnimatedRef.current || loading) return;
    const el = feedContainerRef.current?.querySelector<HTMLElement>(`[data-new-entry="${newId}"]`);
    if (!el) return;
    newIdAnimatedRef.current = newId;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.history.replaceState(null, '', '/');
  }, [newId, loading, items]);

  const clearFilters = () => {
    setSearchParams({}, { replace: true });
    setAllPluginIncludes(true);
    setShowFilters(false);
  };

  /** Apply a date-only filter for the given date, clearing all other filters. */
  const filterByDate = (date: string) => {
    setSearchParams(() => {
      const next = new URLSearchParams();
      next.set('from', date);
      next.set('to', date);
      return next;
    }, { replace: true });
    setAllPluginIncludes(true);
  };

  const hasNewPluginFilter = Object.keys(pluginIncludes).some((k) => !(pluginIncludes[k] ?? true));
  const hasTypeSelectionFilter = hasNewPluginFilter;
  const hasActiveFilters = searchQuery || fromDate || toDate || venueId || category || country || companion || hasPluginFilter || hasTypeSelectionFilter || peopleOverrides.length > 0;
  const visibleItems = useMemo(
    () => items.filter((item) => {
      // Someone else's check-in only while you show theirs.
      if (isMine(item) ? !showMyCheckins : !checkinShares.some((s) => s.owner.id === item.user_id)) return false;
      if (NEW_PLUGINS.some((p) => p.id === item.type)) return pluginIncludes[item.type] ?? true;
      return false;
    }),
    [items, pluginIncludes, isMine, checkinShares, showMyCheckins]
  );

  /**
   * Your photos on their cards: each on one card only (the latest), and
   * not when it's already on one of your shown cards or shown as theirs.
   */
  const myPhotosByTheirCard = useMemo(() => {
    const out = new Map<string, ImmichAsset[]>();
    if (!showMyPhotos || !me) return out;
    const taken = new Set<string>();
    for (const item of visibleItems) {
      if (!isMine(item)) continue;
      for (const a of photosForItem(item) ?? []) taken.add(a.id);
    }
    for (const item of visibleItems) {
      if (isMine(item)) continue;
      for (const a of photosForItem(item) ?? []) taken.add(a.id);
    }
    const self = user ? { id: user.id, username: user.username, display_name: user.display_name } : null;
    if (!self) return out;
    for (const item of visibleItems) {
      if (isMine(item)) continue;
      const mineHere: ImmichAsset[] = [];
      for (const a of myPhotosOnTheirs[`${item.user_id}:${item.id}`] ?? []) {
        if (taken.has(a.id)) continue;
        taken.add(a.id);
        mineHere.push({ ...a, self });
      }
      if (mineHere.length > 0) out.set(item.id, mineHere);
    }
    return out;
  }, [showMyPhotos, me, user, visibleItems, isMine, photosForItem, myPhotosOnTheirs]);
  const theirCardPhotos = (item: TimelineItem): ImmichAsset[] | null => {
    const theirs = photosForItem(item);
    const mine = myPhotosByTheirCard.get(item.id);
    if (!mine) return theirs;
    return [...(theirs ?? []), ...mine];
  };
  const rawGrouped = groupByDate(visibleItems);
  const grouped = dawarichUrl && !hasActiveFilters ? fillDateGaps(rawGrouped) : rawGrouped;
  // Every shown day gets a summary strip, describing the whole day whatever
  // the filters.
  const daySummaryStrips = useDaySummaryStrips(Array.from(grouped.keys()));

  // Build active filter pills for display
  const filterPills: { label: React.ReactNode; key: string; onRemove?: () => void }[] = [];
  // People switched away from their defaults in the filter sheet.
  for (const o of peopleOverrides) {
    const owner = o.source === 'me' ? null : shareByOwner.get(o.source)?.owner;
    const whose = owner ? `${personName(owner)}'s` : 'your';
    const what = o.kind === 'checkins' ? 'check-ins' : 'photos';
    filterPills.push({
      label: `${o.shown ? 'Showing' : 'Hiding'} ${whose} ${what}`,
      key: `people:${o.source}.${o.kind}`,
      onRemove: () => setSearchParams((prev) => withShown(prev, o.source, o.kind, !o.shown, shares), { replace: true }),
    });
  }
  if (venueId) {
    const locationItem = items.find(i => i.type === 'location');
    filterPills.push({ label: `Venue: ${locationItem?.venue_name || venueId}`, key: 'venue_id' });
  }
  if (category) filterPills.push({ label: `Category: ${category}`, key: 'category' });
  if (country) filterPills.push({ label: `Country: ${country}`, key: 'country' });
  if (companion) {
    filterPills.push({
      label: (
        <span className="inline-flex items-center gap-1">
          <CompanionPhoto name={companion} size={14} />
          Companion: {companion}
        </span>
      ),
      key: 'companion',
    });
  }
  if (fromDate && toDate && fromDate === toDate) {
    filterPills.push({ label: `Date: ${fromDate}`, key: 'from' });
  } else {
    if (fromDate) filterPills.push({ label: `From: ${fromDate}`, key: 'from' });
    if (toDate) filterPills.push({ label: `Until: ${toDate}`, key: 'to' });
  }
  // One pill per active plugin filter param (e.g. the media plugin's
  // media_subtype). Generic over all check-in plugins that declare filterParams.
  for (const plugin of NEW_PLUGINS) {
    for (const [name, value] of Object.entries(pluginFilterParams[plugin.id] ?? {})) {
      filterPills.push({ label: `${plugin.strings.title}: ${value}`, key: name });
    }
  }
  // Type selection (when no refinement already implies it).
  if (hasNewPluginFilter && !hasPluginFilter && includedPluginIds.length > 0) {
    const title = (id: string) => getClientPlugin(id)?.strings.title ?? id;
    const excluded = NEW_PLUGINS.filter((p) => !(pluginIncludes[p.id] ?? true));
    const label = includedPluginIds.length <= excluded.length
      ? `Only ${includedPluginIds.map(title).join(', ')}`
      : `Hiding ${excluded.map((p) => title(p.id)).join(', ')}`;
    filterPills.push({ label, key: 'types' });
  }

  return (
    <div className="space-y-4">
      {/* Search bar */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <button
            type="button"
            onClick={() => searchInputRef.current?.focus()}
            className="absolute left-3 top-1/2 z-10 -translate-y-1/2 text-primary-400 transition-colors hover:text-primary-500"
            aria-label="Focus search"
          >
            <Search size={18} />
          </button>
          <input
            ref={searchInputRef}
            type="text"
            value={searchInput}
            onChange={handleSearchChange}
            onKeyDown={(e) => {
              // Esc clears the search first, then leaves the box.
              if (e.key !== 'Escape') return;
              e.preventDefault();
              if (searchInput) {
                setSearchInput('');
                setFilter('q', '');
              } else {
                e.currentTarget.blur();
              }
            }}
            placeholder="Search check-ins..."
            className="w-full pl-10 pr-4 py-3 bg-white/70 dark:bg-gray-900/70 border border-white/40 dark:border-gray-700/40 rounded-2xl text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none shadow-sm shadow-black/3 dark:text-gray-100"
          />
        </div>
        <Link
          to={{ pathname: '/timeline-3d', search: location.search }}
          className="px-3 py-3 rounded-2xl border transition-all bg-white/70 dark:bg-gray-900/70 border-white/40 dark:border-gray-700/40 text-gray-600 dark:text-gray-400 hover:bg-white/90 dark:hover:bg-gray-800/90 shadow-sm shadow-black/3"
          title="3D timeline"
          aria-label="Switch to the 3D timeline"
        >
          <Box size={18} />
        </Link>
        <button
          onClick={toggleTimelineDensity}
          className={`px-3 py-3 rounded-2xl border transition-all ${
            timelineDensity === 'compact'
              ? 'bg-primary-50/70 border-primary-300/60 text-primary-600 dark:bg-primary-900/30 dark:text-primary-400'
              : 'bg-white/70 dark:bg-gray-900/70 border-white/40 dark:border-gray-700/40 text-gray-600 dark:text-gray-400 hover:bg-white/90 dark:hover:bg-gray-800/90 shadow-sm shadow-black/3'
          }`}
          title={timelineDensity === 'compact' ? 'Comfortable density' : 'Compact density'}
          aria-label={timelineDensity === 'compact' ? 'Switch to comfortable density' : 'Switch to compact density'}
        >
          {timelineDensity === 'compact' ? <AlignJustify size={18} /> : <Rows3 size={18} />}
        </button>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={`relative px-3 py-3 rounded-2xl border transition-all ${
            showFilters || hasActiveFilters
              ? 'bg-primary-50/70 border-primary-300/60 text-primary-600 dark:bg-primary-900/30 dark:text-primary-400'
              : 'bg-white/70 dark:bg-gray-900/70 border-white/40 dark:border-gray-700/40 text-gray-600 dark:text-gray-400 hover:bg-white/90 dark:hover:bg-gray-800/90 shadow-sm shadow-black/3'
          }`}
          aria-label={showFilters ? "Hide filters" : filterPills.length > 0 ? `Show filters (${filterPills.length} active)` : "Show filters"}
          aria-expanded={showFilters}
        >
          <SlidersHorizontal size={18} />
          {filterPills.length > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-primary-600 text-white text-[11px] font-semibold leading-5 text-center tabular-nums">
              {filterPills.length}
            </span>
          )}
        </button>
      </div>

      {/* Active filter pills */}
      {filterPills.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {filterPills.map((pill) => (
            <span
              key={pill.key}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-400 rounded-full text-xs font-medium"
            >
              {pill.label}
              <button
                aria-label={`Remove filter: ${typeof pill.label === 'string' ? pill.label : pill.key}`}
                onClick={() => {
                  if (pill.onRemove) {
                    pill.onRemove();
                  } else if (pill.key === 'types') {
                    setAllPluginIncludes(true);
                  } else if (pill.key === 'from' && fromDate === toDate) {
                    setSearchParams((prev) => {
                      const next = new URLSearchParams(prev);
                      next.delete('from');
                      next.delete('to');
                      return next;
                    }, { replace: true });
                  } else {
                    setFilter(pill.key, '');
                  }
                }}
                className="hover:text-primary-900 ml-0.5"
              >
                <X size={12} />
              </button>
            </span>
          ))}
          {filterPills.length > 1 && (
            <button
              onClick={clearFilters}
              className="text-xs text-gray-500 hover:text-gray-700 px-2 py-1"
              aria-label="Clear all active filters"
            >
              Clear all
            </button>
          )}
        </div>
      )}

      {/* Expanded filters: inline on md+, a bottom sheet on phones */}
      {isDesktop ? (
        <div
          inert={!showFilters}
          className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-300 ease-out ${showFilters ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none'}`}
        >
          <div className="min-h-0">
            <Filters
              hasActiveFilters={Boolean(hasActiveFilters)}
              fromDate={fromDate}
              toDate={toDate}
              onSetDateRange={setDateRange}
              onClearAll={clearFilters}
              pluginFilterSpecs={pluginFilterSpecs}
              onSelectAllTypes={selectAllPluginTypes}
              onInvertPluginFilters={invertPluginTypes}
              sharedSection={<SharedFilterSection view={peopleView} />}
            />
          </div>
        </div>
      ) : (
        <div
          inert={!filterSheetOpen}
          className={`fixed inset-0 z-70 ${filterSheetOpen ? '' : 'pointer-events-none'}`}
        >
          <button
            type="button"
            aria-label="Dismiss filters"
            tabIndex={-1}
            onClick={() => setShowFilters(false)}
            className={`absolute inset-0 bg-black/40 transition-opacity duration-300 ${filterSheetOpen ? 'opacity-100' : 'opacity-0'}`}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Filters"
            // Closed: slid off-screen AND invisible (visibility flips only
            // after the slide), so no edge or shadow peeks above the screen bottom.
            className={`absolute inset-x-0 bottom-0 max-h-[85vh] max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-2xl bg-white dark:bg-gray-900 px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] transition-[translate,visibility,box-shadow] duration-300 ease-out ${filterSheetOpen ? 'translate-y-0 visible shadow-xl' : 'translate-y-full invisible shadow-none'}`}
          >
            <div className="sticky top-0 z-10 -mx-4 mb-2 flex items-center justify-between bg-white dark:bg-gray-900 px-4 pt-3 pb-2">
              <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-200">Filters</h2>
              <button
                type="button"
                aria-label="Close filters"
                onClick={() => setShowFilters(false)}
                className="-mr-2 rounded-full p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              >
                <X size={20} />
              </button>
            </div>
            <Filters
              variant="sheet"
              hasActiveFilters={Boolean(hasActiveFilters)}
              fromDate={fromDate}
              toDate={toDate}
              onSetDateRange={setDateRange}
              onClearAll={clearFilters}
              pluginFilterSpecs={pluginFilterSpecs}
              onSelectAllTypes={selectAllPluginTypes}
              onInvertPluginFilters={invertPluginTypes}
              sharedSection={<SharedFilterSection view={peopleView} />}
            />
          </div>
        </div>
      )}

      {/* Plugin sections above the feed (upcoming calendar events), unless Home is narrowed by search or date */}
      {!searchQuery && !fromDate && !toDate && HOME_TOP_PLUGINS.map((plugin) => {
        const Top = plugin.client.homeTop!;
        const sharers = checkinShares
          .filter((s) => s.all_types || s.checkin_types.includes(plugin.id))
          .map((s) => s.owner);
        return <Top key={plugin.id} showMine={showMyCheckins} sharers={sharers} />;
      })}

      {openTimelineDotDate && (
        <button
          type="button"
          aria-label="Close timeline quick actions"
          onClick={() => setOpenTimelineDotDate(null)}
          className="fixed inset-0 z-20 cursor-default"
        />
      )}

      {/* Feed */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="animate-spin text-primary-600" size={32} />
        </div>
      ) : error ? (
        <div className="text-center py-20">
          <p className="text-red-600 mb-4">{error}</p>
          <button
            onClick={() => fetchTimeline(0, false)}
            className="btn-primary"
          >
            Retry
          </button>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-8 text-center">
          <MapPin size={40} className="mx-auto text-gray-300 mb-3" />
          <p className="text-gray-500 mb-4">
            {hasActiveFilters ? 'No check-ins match your filters.' : 'No check-ins yet. Start exploring!'}
          </p>
          {!hasActiveFilters && FAB_PLUGINS[0] && (
            <Link to={FAB_PLUGINS[0].client.checkInPath} className="btn-primary">
              <MapPin size={18} className="mr-2" />
              First Check In
            </Link>
          )}
        </div>
      ) : (
        <div ref={feedContainerRef} className="space-y-0">
          {Array.from(grouped.entries()).map(([date, dateItems]) => (
            <div key={date} className="relative">
              {/* Date header with timeline dot */}
              <div className="flex items-center gap-3 py-2">
                <div className="relative z-30">
                  <button
                    type="button"
                    onClick={() => setOpenTimelineDotDate((prev) => prev === date ? null : date)}
                    className="group -m-1.5 p-1.5 shrink-0 relative z-10 flex items-center justify-center"
                    aria-label={`Open quick check-in actions for ${formatDateHeader(date)}`}
                    aria-expanded={openTimelineDotDate === date}
                  >
                    <span className={`w-3 h-3 rounded-full bg-primary-500 ring-4 dark:ring-primary-900/30 flex items-center justify-center transition-transform group-hover:scale-110 ${openTimelineDotDate === date ? 'ring-primary-200 dark:ring-primary-800/70' : 'ring-primary-100'}`}>
                      <Plus size={8} className={`text-white transition-opacity ${openTimelineDotDate === date ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} />
                    </span>
                  </button>
                  {/* Rendered only for the open date: a hidden copy per date put
                      hundreds of focusable controls (inside aria-hidden content) in the DOM. */}
                  {openTimelineDotDate === date && (
                  <div
                    className="absolute left-[-9px] top-1/2 -translate-y-1/2 z-30 flex items-center gap-3 rounded-full border border-gray-200 dark:border-gray-700 bg-white/95 dark:bg-gray-900/95 px-2 py-1 shadow-lg backdrop-blur-sm"
                    role="group"
                    aria-label={`Add a check-in on ${formatDateHeader(date)}`}
                  >
                    <button
                      type="button"
                      aria-label="Close"
                      className="w-3 h-3 rounded-full bg-primary-500 ring-4 rotate-45 dark:ring-primary-900/30 ring-primary-200 dark:ring-primary-800/70 flex items-center justify-center transition-transform group-hover:scale-110"
                      onClick={() => setOpenTimelineDotDate(null)}>
                      <Plus size={8} className="text-white" />
                    </button>
                    {FAB_PLUGINS.map((plugin) => {
                      const Icon = plugin.client.icon as React.ElementType<{ size?: number; className?: string }>;
                      return (
                        <Link
                          key={plugin.id}
                          to={`${plugin.client.checkInPath}?date=${encodeURIComponent(date)}`}
                          className={`p-1.5 rounded-full transition-colors hover:bg-gray-100 dark:hover:bg-gray-800`}
                          title={`${plugin.strings.title} check-in`}
                          onClick={() => setOpenTimelineDotDate(null)}
                        >
                          <Icon size={24} className={plugin.client.iconColor} />
                        </Link>
                      );
                    })}
                  </div>
                  )}
                </div>
                <h2 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
                  <button
                    type="button"
                    onClick={() => filterByDate(date)}
                    className="hover:text-primary-600 dark:hover:text-primary-400 transition-colors"
                    title={`Show all check-ins on ${formatDateHeader(date)}`}
                  >
                    {formatDateHeader(date)}
                  </button>
                </h2>
                {weatherMap[date] && (
                  <WeatherBadge weather={weatherMap[date]} unit={distanceUnit} onClick={() => setWeatherModalDate(date)} />
                )}
              </div>
              <DaySummaryStrip date={date} strip={daySummaryStrips[date]} dateLabel={formatDateHeader(date)} />
              {/* Cards with vertical line */}
              {dateItems.length > 0 ? (
                <div className={`ml-[5px] border-l-2 border-gray-200 dark:border-gray-700 pl-3 pb-4 ${timelineDensity === 'compact' ? 'space-y-1.5' : 'space-y-3'}`}>
                  {dateItems.map((item, index) => {
                    const revealStyle: CSSProperties = {
                      transitionDelay: `${Math.min(index, 8) * 36}ms`,
                    };

                    const isNew = item.id === newId;
                    return (
                      <div
                        key={item.id}
                        data-timeline-id={item.id}
                        {...(isNew ? { 'data-new-entry': item.id } : { 'data-home-reveal': '' })}
                        className={isNew ? 'new-entry-highlight' : 'motion-safe-reveal'}
                        style={isNew ? undefined : revealStyle}
                      >
                        {hasClientPlugin(item.type) ? (
                          isMine(item) ? (
                            <PluginTimelineCard
                              item={item as unknown as PluginTimelineEntry}
                              plugin={getClientPlugin(item.type)!}
                              integrations={{ immich_url: immichUrl, dawarich_url: dawarichUrl }}
                              compact={timelineDensity === 'compact'}
                              photos={photosForItem(item)}
                              listening={shownListening[item.id] ?? null}
                              settings={pluginSettings[item.type]}
                            />
                          ) : shareByOwner.get(item.user_id) ? (
                            <SharedCard owner={shareByOwner.get(item.user_id)!.owner} item={item}>
                              <PluginTimelineCard
                                item={item as unknown as PluginTimelineEntry}
                                plugin={getClientPlugin(item.type)!}
                                integrations={{ immich_url: null, dawarich_url: null }}
                                compact={timelineDensity === 'compact'}
                                photos={theirCardPhotos(item)}
                                settings={pluginSettings[item.type]}
                              />
                            </SharedCard>
                          ) : null
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="ml-[5px] border-l-2 border-gray-200 dark:border-gray-700 pl-6 pb-4">
                  <p className="text-xs text-gray-400 dark:text-gray-500 italic">No check-ins</p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Infinite scroll sentinel */}
      <div ref={sentinelRef} className="h-4" />
      {loadingMore && (
        <div className="flex items-center justify-center py-4">
          <Loader2 className="animate-spin text-gray-400" size={24} />
        </div>
      )}
      {loadMoreError && (
        <div className="text-center py-4">
          <p className="text-sm text-red-600 mb-2">{loadMoreError}</p>
          <button
            onClick={() => {
              setHasMore(true);
              fetchTimeline(offsetRef.current, true);
            }}
            className="btn-primary"
          >
            Retry
          </button>
        </div>
      )}

      {weatherModalDate && (
        <WeatherModal
          date={weatherModalDate}
          dateLabel={formatDateHeader(weatherModalDate)}
          unit={distanceUnit}
          onClose={() => setWeatherModalDate(null)}
        />
      )}

      {/* FAB */}
      <ExpandableFAB />
    </div>
  );
}
