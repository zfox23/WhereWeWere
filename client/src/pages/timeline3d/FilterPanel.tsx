/**
 * Search and filters for the 3D timeline: the same search, companion and
 * per-type refinements as Home (kept in the URL, so they carry over between
 * the two views). Type chips show and hide lanes.
 */

import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { EyeOff, Music, Play, Search, X } from 'lucide-react';
import Filters, { type PluginFilterSpec } from '../../components/filters/Filters';
import { timelineClientPlugins } from '../../plugins/registry';
import type { LaneVisibility } from './laneVisibility';
import type { LegendLane } from './laneColors';
import { SharedFilterSection } from '../../sharing/SharedFilterSection';
import { PERIODS, type Period } from './soundtrack';

const PERIOD_LABEL: Record<Period, string> = { day: 'Day', '3days': '3 days', week: 'Week', month: 'Month' };

const PLUGINS = timelineClientPlugins();

export function filterParamNames(): string[] {
  return ['q', 'companion', ...PLUGINS.flatMap((p) => p.filterParams ?? [])];
}

export function FilterPanel({
  lanes,
  extraLanes = [],
  soundtrack,
  autoplay,
  privacy,
  onClose,
}: {
  lanes: LaneVisibility;
  /** Lanes that aren't check-in types (heart rate, photos): shown and hidden here. */
  extraLanes?: LegendLane[];
  /** Each period's top song playing as you fly through (when music is set up). */
  soundtrack?: { on: boolean; toggle: () => void; period: Period; setPeriod: (period: Period) => void };
  /** Whether the autoplay controls (play and speed) show on the page; hidden by default. */
  autoplay?: { shown: boolean; toggleShown: () => void };
  /** Privacy mode: names hidden, photos blurred, taps open nothing. */
  privacy?: { on: boolean; toggle: () => void };
  onClose: () => void;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const companion = searchParams.get('companion') ?? '';
  const [searchInput, setSearchInput] = useState(q);
  useEffect(() => setSearchInput(q), [q]);

  const setParam = (name: string, value: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true },
    );
  };

  // The type whose refinement is active pins the timeline to that type.
  const activeRefinement = PLUGINS.find((p) => (p.filterParams ?? []).some((n) => searchParams.get(n)));
  const specs: PluginFilterSpec[] = PLUGINS.map((plugin) => {
    const included = !lanes.hidden.has(plugin.id);
    const blocked = Boolean(activeRefinement && activeRefinement.id !== plugin.id);
    return {
      plugin,
      included,
      filtersDisabled: blocked || !included,
      sectionDisabled: blocked || !included,
      typeToggleDisabled: false,
      params: Object.fromEntries((plugin.filterParams ?? []).flatMap((n) => {
        const v = searchParams.get(n);
        return v ? [[n, v]] : [];
      })),
      onToggleIncluded: () => lanes.select(plugin.id),
      onSetParam: (name, value) => setParam(name, value),
    };
  });

  const hasActive =
    Boolean(q || companion || activeRefinement) || PLUGINS.some((p) => lanes.hidden.has(p.id));

  const clearAll = () => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const n of filterParamNames()) next.delete(n);
        return next;
      },
      { replace: true },
    );
    lanes.showAll();
  };

  return (
    <div
      role="dialog"
      aria-label="Filters"
      className="absolute z-50 inset-x-0 bottom-0 max-h-[80%] md:inset-x-auto md:left-4 md:top-16 md:bottom-4 md:max-h-none md:w-[24rem] overflow-y-auto overscroll-contain rounded-t-2xl md:rounded-2xl bg-white dark:bg-gray-900 shadow-2xl p-4 space-y-4"
    >
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-primary-400" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setParam('q', e.target.value);
            }}
            placeholder="Search check-ins..."
            aria-label="Search check-ins"
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm dark:text-gray-100 outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
          aria-label="Close filters"
        >
          <X size={18} />
        </button>
      </div>

      {companion && (
        <div className="flex">
          <button
            type="button"
            onClick={() => setParam('companion', '')}
            className="inline-flex items-center gap-1.5 rounded-full border border-primary-500 bg-primary-50 dark:bg-primary-900/30 px-3 py-1.5 text-xs font-medium text-primary-700 dark:text-primary-300"
            aria-label={`Stop filtering by ${companion}`}
          >
            With {companion}
            <X size={12} />
          </button>
        </div>
      )}

      {extraLanes.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Also show</h3>
          <div className="flex flex-wrap gap-1.5">
            {extraLanes.map((lane) => {
              const shown = !lanes.hidden.has(lane.id);
              const Icon = lane.icon;
              return (
                <button
                  key={lane.id}
                  type="button"
                  aria-pressed={shown}
                  onClick={() => lanes.toggle(lane.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    shown
                      ? 'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300'
                      : 'border-gray-200 dark:border-gray-700 bg-white/60 dark:bg-gray-800/60 text-gray-600 dark:text-gray-300'
                  }`}
                >
                  <Icon size={14} style={{ color: shown ? lane.color : undefined }} />
                  {lane.title}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {soundtrack && (
        <section className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Sound</h3>
          <button
            type="button"
            aria-pressed={soundtrack.on}
            onClick={soundtrack.toggle}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
              soundtrack.on
                ? 'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300'
                : 'border-gray-200 dark:border-gray-700 bg-white/60 dark:bg-gray-800/60 text-gray-600 dark:text-gray-300'
            }`}
          >
            <Music size={14} />
            Play the top song
            <kbd className="ml-1 rounded border border-current/30 px-1 text-[10px] opacity-60 max-sm:hidden">M</kbd>
          </button>
          <div role="radiogroup" aria-label="Top song of each" className="flex items-center gap-1.5">
            <span className="text-xs text-gray-500 dark:text-gray-400">Of each</span>
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={soundtrack.period === p}
                onClick={() => soundtrack.setPeriod(p)}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                  soundtrack.period === p
                    ? 'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300'
                    : 'border-gray-200 dark:border-gray-700 bg-white/60 dark:bg-gray-800/60 text-gray-600 dark:text-gray-300'
                }`}
              >
                {PERIOD_LABEL[p]}
              </button>
            ))}
          </div>
        </section>
      )}

      {privacy && (
        <section className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Privacy</h3>
          <button
            type="button"
            aria-pressed={privacy.on}
            onClick={privacy.toggle}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
              privacy.on
                ? 'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300'
                : 'border-gray-200 dark:border-gray-700 bg-white/60 dark:bg-gray-800/60 text-gray-600 dark:text-gray-300'
            }`}
          >
            <EyeOff size={14} />
            Privacy mode
          </button>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Hides check-in and people&apos;s names, blurs photos, and stops taps opening anything. Off again when you reload.
          </p>
        </section>
      )}

      {autoplay && (
        <section className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Autoplay</h3>
          <button
            type="button"
            aria-pressed={autoplay.shown}
            onClick={autoplay.toggleShown}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
              autoplay.shown
                ? 'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300'
                : 'border-gray-200 dark:border-gray-700 bg-white/60 dark:bg-gray-800/60 text-gray-600 dark:text-gray-300'
            }`}
          >
            <Play size={14} />
            Show play controls
            <kbd className="ml-1 rounded border border-current/30 px-1 text-[10px] opacity-60 max-sm:hidden">P</kbd>
          </button>
        </section>
      )}

      <Filters
        variant="sheet"
        showDateRange={false}
        hasActiveFilters={hasActive}
        fromDate=""
        toDate=""
        onSetDateRange={() => {}}
        onClearAll={clearAll}
        pluginFilterSpecs={specs}
        onSelectAllTypes={lanes.showAll}
        onInvertPluginFilters={lanes.invert}
        sharedSection={<SharedFilterSection />}
      />
    </div>
  );
}
