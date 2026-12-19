/**
 * Life data for LLM features: every check-in in a period, from each plugin's
 * `llm` hook (gather + toLines), as one chronological entry list.
 */

import type { CheckinTypeServer, PluginLlmHook, PluginLlmRow } from 'wwp-shared';
import { allPlugins } from '../plugins/registry';
import { buildChronologicalEntries, type LifeEntry } from './llmCompaction';

export interface LlmPluginEntry {
  plugin: CheckinTypeServer;
  hook: PluginLlmHook;
}

/** Plugins that contribute to LLM features. */
export function allLlmPlugins(): LlmPluginEntry[] {
  return allPlugins()
    .map((plugin) => ({ plugin, hook: plugin.server.llm }))
    .filter((entry): entry is LlmPluginEntry => entry.hook !== null && entry.hook !== undefined);
}

const stampFormats = new Map<string, Intl.DateTimeFormat>();

/** "Tue 2026-12-02 14:30" in the row's own zone. */
export function stampOf(at: string | Date, timezone: string | null): string {
  const zone = timezone || 'UTC';
  let fmt = stampFormats.get(zone);
  if (!fmt) {
    try {
      fmt = new Intl.DateTimeFormat('en-CA', {
        timeZone: zone, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      });
    } catch {
      fmt = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'UTC', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      });
    }
    stampFormats.set(zone, fmt);
  }
  const parts = Object.fromEntries(fmt.formatToParts(new Date(at)).map((p) => [p.type, p.value]));
  return `${parts.weekday} ${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

/**
 * Every check-in in [from, to] (local dates) as a flat chronological entry
 * list. With `stamp`, each entry's first line starts with its local weekday,
 * date and time (not every plugin's lines carry their date). `exclude` leaves
 * plugin ids out.
 */
export async function gatherLifeData(
  userId: string,
  from: string,
  to: string,
  opts: { stamp?: boolean; exclude?: string[] } = {},
): Promise<{ entries: LifeEntry[]; totals: Record<string, number>; hasAnyData: boolean }> {
  const llmPlugins = allLlmPlugins().filter(({ plugin }) => !opts.exclude?.includes(plugin.id));
  const pluginRowsList = await Promise.all(
    llmPlugins.map(({ plugin, hook }) =>
      hook.gather(userId, from, to).catch((err: unknown) => {
        console.error(`Plugin "${plugin.id}" llm.gather failed:`, err);
        return [] as PluginLlmRow[];
      }),
    ),
  );
  const sources = llmPlugins.map(({ hook }, i) => {
    const stamped: PluginLlmHook = opts.stamp
      ? {
          ...hook,
          toLines: (row) => {
            const lines = hook.toLines(row);
            if (lines.length === 0) return lines;
            const [first, ...rest] = lines;
            return [`[${stampOf(row.checked_in_at, row.timezone)}] ${first.replace(/^-\s*/, '')}`, ...rest];
          },
        }
      : hook;
    return { label: hook.label, rows: (pluginRowsList[i] ?? []) as PluginLlmRow[], hook: stamped };
  });
  const { entries, totals } = await buildChronologicalEntries(sources);
  return { entries, totals, hasAnyData: entries.length > 0 };
}
