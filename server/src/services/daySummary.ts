/**
 * Per-day summaries: the aggregation the /day-summaries routes run across
 * every plugin's `daySummary` hook, and the "vs. your usual day" comparison.
 */

import type { CheckinTypeServer, PluginDaySummary, PluginDaySummaryHook } from 'wwp-shared';
import { allPlugins } from '../plugins/registry';

interface DaySummaryPluginEntry {
  plugin: CheckinTypeServer;
  hook: PluginDaySummaryHook;
}

function daySummaryPlugins(): DaySummaryPluginEntry[] {
  return allPlugins()
    .map((plugin) => ({ plugin, hook: plugin.server.daySummary }))
    .filter((e): e is DaySummaryPluginEntry => e.hook != null);
}

/** date -> pluginId -> that plugin's summary (plugins without data are absent). */
export type DaySummaries = Record<string, Record<string, PluginDaySummary>>;

/**
 * Run every plugin's hook for the given dates. A failing plugin is logged
 * and left out rather than failing the whole summary.
 */
export async function gatherDaySummaries(
  userId: string,
  dates: string[],
  detail: boolean,
): Promise<DaySummaries> {
  const out: DaySummaries = {};
  for (const date of dates) out[date] = {};
  if (dates.length === 0) return out;
  const entries = daySummaryPlugins();
  const results = await Promise.all(
    entries.map(({ plugin, hook }) =>
      hook.summarize(userId, dates, detail).catch((err: unknown) => {
        console.error(`Day summary for plugin ${plugin.id} failed:`, err);
        return {} as Record<string, PluginDaySummary>;
      }),
    ),
  );
  entries.forEach(({ plugin }, i) => {
    for (const [date, summary] of Object.entries(results[i])) {
      if (!out[date]) continue;
      if (summary.stats.length === 0 && !summary.highlights?.length && !summary.events?.length) continue;
      out[date][plugin.id] = summary;
    }
  });
  return out;
}

/** A stat compared with the user's usual day. */
export interface StatComparison {
  plugin_id: string;
  key: string;
  label: string;
  value: number;
  display: string;
  /** Average over the baseline window (see DaySummaryStat.baseline). */
  baseline: number;
  /** Days in the window that had this stat. */
  baseline_days: number;
}

/**
 * Compare a day's stats with the `BASELINE_DAYS` days before it. 'sum' stats
 * average over every day in the window (a day without data counts as 0);
 * 'mean' stats average over the days that have a value.
 */
export function compareWithBaseline(
  day: Record<string, PluginDaySummary>,
  window: DaySummaries,
  windowLength: number,
): StatComparison[] {
  const comparisons: StatComparison[] = [];
  for (const [pluginId, summary] of Object.entries(day)) {
    for (const stat of summary.stats) {
      if (!stat.baseline) continue;
      let total = 0;
      let days = 0;
      for (const plugins of Object.values(window)) {
        const match = plugins[pluginId]?.stats.find((s) => s.key === stat.key);
        if (!match) continue;
        total += match.value;
        days++;
      }
      const divisor = stat.baseline === 'sum' ? windowLength : days;
      if (divisor === 0 || days === 0) continue;
      comparisons.push({
        plugin_id: pluginId,
        key: stat.key,
        label: stat.label,
        value: stat.value,
        display: stat.display,
        baseline: total / divisor,
        baseline_days: days,
      });
    }
  }
  return comparisons;
}
