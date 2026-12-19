/**
 * /summary/:date — one day across every plugin: the AI one-liner, stats
 * compared with the usual day, the day hour by hour, a map, photos, and a
 * section per plugin. Share exports the day as a JPG.
 */

import type React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, Share2, Sparkles, Users, AlertCircle } from 'lucide-react';
import { daySummaries, immich as immichApi, type DayPhoto, type DaySummaryDetail } from '../api/client';
import { BackButton } from '../components/BackButton';
import { getClientPlugin } from '../plugins/registry';
import { usePageTitle } from '../utils/pageTitle';
import { orderedPlugins } from '../components/daySummary/pluginOrder';
import { usePluginColors } from '../components/daySummary/usePluginColors';
import { HourStrip } from '../components/daySummary/HourStrip';
import { DayMap, collectGeo } from '../components/daySummary/DayMap';
import { DayChart } from '../components/daySummary/DayCharts';
import { describeComparison, formatClock, formatLongDate, isDateParam, shiftDate } from '../components/daySummary/dayMath';
import { ShareDayDialog } from '../components/daySummary/ShareDayDialog';

type IconComponent = React.ElementType<{ size?: number; className?: string }>;

const TONE_CLASSES = {
  up: 'text-emerald-600 dark:text-emerald-400',
  down: 'text-amber-600 dark:text-amber-400',
  same: 'text-gray-400 dark:text-gray-500',
} as const;

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="card p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-200">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function DaySummaryPage() {
  const { date: rawDate } = useParams<{ date: string }>();
  const date = isDateParam(rawDate) ? rawDate : null;
  const [data, setData] = useState<DaySummaryDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<DayPhoto[]>([]);
  const [narrating, setNarrating] = useState(false);
  const [narrateError, setNarrateError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  usePageTitle(date ? formatLongDate(date) : 'Day summary');

  useEffect(() => {
    if (!date) return;
    let cancelled = false;
    setData(null);
    setError(null);
    setPhotos([]);
    setNarrateError(null);
    daySummaries
      .day(date)
      .then((d) => { if (!cancelled) setData(d); })
      .catch((err: unknown) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load the day'); });
    daySummaries
      .photos(date)
      .then((p) => { if (!cancelled) setPhotos(p.assets); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [date]);

  const plugins = useMemo(() => (data ? orderedPlugins(data.plugins) : []), [data]);
  const colors = usePluginColors(plugins.map((p) => p.id));
  const geo = useMemo(() => collectGeo(plugins, colors), [plugins, colors]);
  const companions = useMemo(
    () => [...new Set(plugins.flatMap((p) => p.summary.companions ?? []))].sort((a, b) => a.localeCompare(b)),
    [plugins],
  );
  const comparisonFor = useCallback(
    (pluginId: string, key: string) => data?.comparisons.find((c) => c.plugin_id === pluginId && c.key === key),
    [data],
  );

  const narrate = async () => {
    if (!date) return;
    setNarrating(true);
    setNarrateError(null);
    try {
      const narrative = await daySummaries.narrate(date);
      setData((prev) => (prev ? { ...prev, narrative } : prev));
    } catch (err) {
      setNarrateError(err instanceof Error ? err.message : 'Failed to write the summary');
    } finally {
      setNarrating(false);
    }
  };

  if (!date) {
    return (
      <div className="py-16 text-center text-sm text-gray-500 dark:text-gray-400">
        That isn't a valid date. <Link to="/" className="text-primary-600 hover:underline">Back to the timeline</Link>
      </div>
    );
  }

  const isFuture = date >= todayLocal();
  const hasAnything = plugins.length > 0 || photos.length > 0;

  return (
    <div className="space-y-4 pb-8">
      <div className="flex items-center justify-between gap-2">
        <BackButton />
        <button
          type="button"
          onClick={() => setShareOpen(true)}
          disabled={!data}
          className="btn-secondary inline-flex items-center gap-1.5 text-sm"
        >
          <Share2 size={14} />
          Share
        </button>
      </div>

      <header className="flex items-center justify-between gap-2">
        <Link
          to={`/summary/${shiftDate(date, -1)}`}
          className="p-2 rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
          aria-label="Previous day"
        >
          <ChevronLeft size={20} />
        </Link>
        <div className="text-center min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white">{formatLongDate(date)}</h1>
          <Link
            to={`/?from=${date}&to=${date}`}
            className="text-xs text-primary-600 dark:text-primary-400 hover:underline"
          >
            See the day's check-ins
          </Link>
        </div>
        {isFuture ? (
          <span className="p-2 text-gray-300 dark:text-gray-700" aria-hidden>
            <ChevronRight size={20} />
          </span>
        ) : (
          <Link
            to={`/summary/${shiftDate(date, 1)}`}
            className="p-2 rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
            aria-label="Next day"
          >
            <ChevronRight size={20} />
          </Link>
        )}
      </header>

      {error && (
        <div className="card p-4 flex items-center gap-2 text-sm text-red-600 dark:text-red-400">
          <AlertCircle size={16} /> {error}
        </div>
      )}
      {!data && !error && (
        <div className="flex justify-center py-16">
          <Loader2 className="animate-spin text-gray-400" size={28} />
        </div>
      )}

      {data && (
        <>
          <section className="card p-4 sm:p-5" aria-label="The day in a sentence">
            {data.narrative ? (
              <div className="flex items-start gap-3">
                <Sparkles size={18} className="mt-0.5 shrink-0 text-primary-500" aria-hidden />
                <p className="flex-1 text-base text-gray-800 dark:text-gray-100 leading-relaxed">{data.narrative.text}</p>
                <button
                  type="button"
                  onClick={narrate}
                  disabled={narrating || !data.llm_configured}
                  className="shrink-0 p-1.5 rounded-full text-gray-400 hover:text-primary-600 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50"
                  title="Write it again"
                  aria-label="Write the summary again"
                >
                  {narrating ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
                </button>
              </div>
            ) : data.llm_configured ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {plugins.length > 0 ? 'Sum the day up in a sentence.' : 'Nothing was logged on this day.'}
                </p>
                {plugins.length > 0 && (
                  <button type="button" onClick={narrate} disabled={narrating} className="btn-primary inline-flex items-center gap-1.5 text-sm">
                    {narrating ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                    {narrating ? 'Writing…' : 'Summarize'}
                  </button>
                )}
              </div>
            ) : (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Set up an LLM in <Link to="/settings?tab=integrations" className="text-primary-600 hover:underline">Settings → Integrations</Link> to sum the day up in a sentence.
              </p>
            )}
            {narrateError && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{narrateError}</p>}
          </section>

          {!hasAnything && (
            <p className="text-center text-sm text-gray-500 dark:text-gray-400 py-8">Nothing was logged on this day.</p>
          )}

          {plugins.length > 0 && (
            <section aria-label="The day in numbers" className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {plugins.flatMap(({ id, summary }) => {
                const plugin = getClientPlugin(id);
                const Icon = plugin?.client.icon as IconComponent | undefined;
                return summary.stats.map((stat) => {
                  const c = comparisonFor(id, stat.key);
                  const cmp = c ? describeComparison(c) : null;
                  return (
                    <div key={`${id}-${stat.key}`} className="card px-3 py-2.5">
                      <div
                        className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-gray-500 dark:text-gray-400"
                        title={plugin?.strings.title ?? id}
                      >
                        {Icon && <Icon size={12} className={plugin?.client.iconColor} />}
                        <span className="truncate">{stat.label}</span>
                      </div>
                      <div className="mt-0.5 text-lg font-semibold text-gray-900 dark:text-white tabular-nums">{stat.display}</div>
                      {cmp && (
                        <div className={`text-xs ${TONE_CLASSES[cmp.tone]}`} title={`Compared with the ${data.baseline_days} days before`}>
                          {cmp.text}
                        </div>
                      )}
                    </div>
                  );
                });
              })}
            </section>
          )}

          {companions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
              <Users size={14} className="text-gray-400" aria-hidden />
              <span className="text-gray-400 dark:text-gray-500">With</span>
              {companions.map((name) => (
                <Link key={name} to={`/?companion=${encodeURIComponent(name)}`} className="rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-0.5 hover:bg-gray-200 dark:hover:bg-gray-700">
                  {name}
                </Link>
              ))}
            </div>
          )}

          {plugins.some((p) => p.summary.events?.length) && (
            <Section title="Hour by hour">
              <HourStrip date={date} plugins={plugins} colors={colors} />
            </Section>
          )}

          {(geo.points.length > 0 || geo.paths.length > 0) && (
            <Section title="Where you went">
              <DayMap points={geo.points} paths={geo.paths} />
              {geo.points.length > 0 && (
                <ol className="grid sm:grid-cols-2 gap-x-4 gap-y-1 text-xs text-gray-600 dark:text-gray-300">
                  {geo.points.map((p) => (
                    <li key={p.n} className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white" style={{ backgroundColor: p.color }}>
                        {p.n}
                      </span>
                      <span className="truncate">{p.label}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Section>
          )}

          {photos.length > 0 && (
            <Section title={`Photos (${photos.length})`}>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {photos.map((p) => (
                  <a
                    key={p.id}
                    href={immichApi.thumbnailUrl(p.id, 'preview')}
                    target="_blank"
                    rel="noreferrer"
                    className="block aspect-square overflow-hidden rounded-md bg-gray-100 dark:bg-gray-800"
                  >
                    <img src={immichApi.thumbnailUrl(p.id)} alt={p.originalFileName} loading="lazy" className="h-full w-full object-cover" />
                  </a>
                ))}
              </div>
            </Section>
          )}

          {plugins
            .filter(({ summary }) => summary.highlights?.length || summary.charts?.length)
            .map(({ id, summary }) => {
              const plugin = getClientPlugin(id);
              const Icon = plugin?.client.icon as IconComponent | undefined;
              return (
                <section key={id} className="card p-4 sm:p-5 space-y-4" aria-label={plugin?.strings.title ?? id}>
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-200">
                    {Icon && <Icon size={16} className={plugin?.client.iconColor} />}
                    {plugin?.strings.title ?? id}
                  </h2>
                  {summary.charts?.map((chart, i) => (
                    <DayChart key={i} chart={chart} date={date} color={colors[id]} />
                  ))}
                  {summary.highlights && summary.highlights.length > 0 && (
                    <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                      {summary.highlights.map((h, i) => {
                        const event = summary.events?.find((e) => e.at === h.at);
                        const body = (
                          <>
                            {h.image && (
                              <img src={h.image} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded object-cover bg-gray-100 dark:bg-gray-800" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-medium text-gray-800 dark:text-gray-100">{h.title}</div>
                              {h.subtitle && <div className="truncate text-xs text-gray-500 dark:text-gray-400">{h.subtitle}</div>}
                            </div>
                            {h.at && (
                              <span className="shrink-0 text-xs tabular-nums text-gray-400 dark:text-gray-500">
                                {formatClock(h.at, event?.timezone ?? null)}
                              </span>
                            )}
                          </>
                        );
                        return (
                          <li key={i}>
                            {h.href ? (
                              <Link to={h.href} className="flex items-center gap-3 py-2 -mx-2 px-2 rounded-md hover:bg-gray-50 dark:hover:bg-gray-800/60">
                                {body}
                              </Link>
                            ) : (
                              <div className="flex items-center gap-3 py-2">{body}</div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
        </>
      )}

      {shareOpen && data && (
        <ShareDayDialog
          date={date}
          data={data}
          photos={photos}
          colors={colors}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}
