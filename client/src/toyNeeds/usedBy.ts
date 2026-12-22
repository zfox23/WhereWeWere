/**
 * Which Data Toys a Data page section feeds (from the toys' declared needs),
 * for the Data page's "Used by" line and search.
 */

import type { PluginToy } from 'wwp-shared';
import { allToys } from '../plugins/registry';

/** Does a need's source ('import:music', 'import:location/swarm', 'connection:llm') belong to the Data tab? */
export function sourceInTab(source: string, tab: string): boolean {
  return source === tab || (tab.startsWith('import:') && source.startsWith(`${tab}/`));
}

/** Toys with a need (not automatic) that comes in through this Data tab. */
export function toysUsing(tab: string): PluginToy[] {
  return allToys().filter((toy) =>
    (toy.needs ?? []).some((n) => n.tier !== 'automatic' && n.sources.some((s) => sourceInTab(s, tab))));
}
