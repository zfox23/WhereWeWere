import type { PluginDaySummary } from 'wwp-shared';
import { allClientPlugins } from '../../plugins/registry';

/** A day's plugin summaries in registry order (the order used everywhere else). */
export function orderedPlugins(
  plugins: Record<string, PluginDaySummary>,
): { id: string; summary: PluginDaySummary }[] {
  const order = allClientPlugins().map((p) => p.id);
  const rank = (id: string) => {
    const i = order.indexOf(id);
    return i === -1 ? order.length : i;
  };
  return Object.entries(plugins)
    .sort((a, b) => rank(a[0]) - rank(b[0]))
    .map(([id, summary]) => ({ id, summary }));
}
