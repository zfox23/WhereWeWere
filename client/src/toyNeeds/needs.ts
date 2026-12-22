/**
 * Data Toys' needs on the client: their live status (GET /toys/:id/needs),
 * readiness, and where each source lives on the Data page.
 */

import { useCallback, useEffect, useState } from 'react';
import type { PluginToy, ToyNeed, ToyNeedStatus, ToyNeedTier } from 'wwp-shared';
import { request } from '../api/client';
import { allConnections, importPlugins } from '../pages/data/dataNav';
import type { DropTarget } from '../pages/data/drop/routing';

export type NeedStatuses = Record<string, ToyNeedStatus>;

export const fetchToyNeeds = (toyId: string) => request<NeedStatuses>(`/toys/${encodeURIComponent(toyId)}/needs`);

/** A toy's need statuses, or null while loading; `error` when the check failed. */
export function useToyNeeds(toyId: string, enabled = true) {
  const [statuses, setStatuses] = useState<NeedStatuses | null>(null);
  const [error, setError] = useState(false);
  const reload = useCallback(async () => {
    try {
      setStatuses(await fetchToyNeeds(toyId));
      setError(false);
    } catch {
      setError(true);
    }
  }, [toyId]);
  useEffect(() => {
    if (enabled) void reload();
  }, [enabled, reload]);
  return { statuses, error, reload };
}

export const TIERS: { tier: ToyNeedTier; title: string; blurb: string }[] = [
  { tier: 'required', title: 'Needs', blurb: 'The toy is made from this.' },
  { tier: 'better', title: 'Better with', blurb: 'Noticeably more to see.' },
  { tier: 'best', title: 'Best with', blurb: 'The toy at its fullest.' },
  { tier: 'automatic', title: 'Looked up automatically', blurb: 'Nothing to bring in: WhereWeWere finds these as it goes.' },
];

export interface Readiness {
  /** Required needs not met yet (the toy shows its needs page instead). */
  missingRequired: ToyNeed[];
  /** Better / Best needs not met. */
  missingExtras: ToyNeed[];
}

export function readiness(toy: PluginToy, statuses: NeedStatuses): Readiness {
  const needs = toy.needs ?? [];
  const unmet = (n: ToyNeed) => !statuses[n.id]?.met;
  return {
    missingRequired: needs.filter((n) => n.tier === 'required' && unmet(n)),
    missingExtras: needs.filter((n) => (n.tier === 'better' || n.tier === 'best') && unmet(n)),
  };
}

export interface SourceLink {
  label: string;
  href: string;
}

/** Where a need's source is on the Data page, or null when its plugin isn't installed. */
export function sourceLink(source: string): SourceLink | null {
  const [kind, rest = ''] = source.split(/:(.*)/s);
  const href = (tab: string) => `/data?tab=${tab}`;
  if (kind === 'connection') {
    const c = allConnections().find((x) => x.id === rest);
    return c ? { label: `Data › Connections › ${c.title}`, href: href(`connection:${c.id}`) } : null;
  }
  if (kind === 'import') {
    const [pluginId, importerId] = rest.split('/');
    const plugin = importPlugins().find((p) => p.id === pluginId);
    if (!plugin) return null;
    const importer = importerId ? plugin.client.importers?.find((i) => i.id === importerId) : null;
    if (importerId && !importer) return null;
    return {
      label: `Data › Import › ${plugin.strings.title}${importer ? ` › ${importer.title}` : ''}`,
      href: href(`import:${plugin.id}`),
    };
  }
  return null;
}

/** Does a drop target (an importer) bring in one of the toy's needs? */
export function isToyTarget(toy: PluginToy, target: DropTarget): boolean {
  const [pluginId] = target.key.split('/');
  return (toy.needs ?? []).some((n) => n.sources.some((s) => s === `import:${target.key}` || s === `import:${pluginId}`));
}
