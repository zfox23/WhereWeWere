/**
 * The Data page sidebar: Connections (every service WhereWeWere connects
 * to), Import (every plugin with file importers) and Manage (jobs, backups,
 * timestamp fixes, starting over). Also read by Settings, whose search links
 * to matching Data sections.
 */

import { Archive, Clock, Link2, ListChecks, Trash2 } from 'lucide-react';
import type { CheckinTypeClient, PluginConnection } from 'wwp-shared';
import { allClientPlugins } from '../../plugins/registry';
import { CORE_CONNECTIONS } from './coreConnections';
import type { SectionGroup, SectionItem } from '../../components/sectionedPage/SectionedPage';
import { toysUsing } from '../../toyNeeds/usedBy';

type IconComponent = SectionItem['icon'];

const byTitle = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title);

/** Every connection, the app's own and the plugins', by title. */
export function allConnections(): PluginConnection[] {
  const seen = new Set<string>();
  const list = [...CORE_CONNECTIONS, ...allClientPlugins().flatMap((p) => p.client.connections ?? [])];
  for (const c of list) {
    if (seen.has(c.id)) throw new Error(`Duplicate connection id: ${c.id}`);
    seen.add(c.id);
  }
  return list.sort(byTitle);
}

/** Plugins that import files, by title. */
export function importPlugins(): CheckinTypeClient[] {
  return allClientPlugins()
    .filter((p) => (p.client.importers ?? []).length > 0)
    .sort((a, b) => a.strings.title.localeCompare(b.strings.title));
}

export interface ManageSection {
  id: string;
  title: string;
  icon: IconComponent;
  keywords: string[];
}

export const MANAGE_SECTIONS: ManageSection[] = [
  { id: 'jobs', title: 'Jobs', icon: ListChecks, keywords: ['Background jobs', 'Import progress', 'Running', 'Failed'] },
  { id: 'backup', title: 'Backup & Restore', icon: Archive, keywords: ['Export', 'Download', 'Restore', 'Backup', 'zip'] },
  { id: 'timestamps', title: 'Timestamp Reconciliation', icon: Clock, keywords: ['Timezones', 'Time zone', 'Offsets'] },
  { id: 'start-over', title: 'Start Over', icon: Trash2, keywords: ['Danger zone', 'Delete all data', 'Delete'] },
];

export function buildDataGroups(): SectionGroup[] {
  const groups: SectionGroup[] = [
    {
      title: 'Connections',
      items: allConnections().map((c) => ({
        value: `connection:${c.id}`,
        label: c.title,
        icon: (c.icon ?? Link2) as IconComponent,
        keywords: [...(c.keywords ?? []), ...toysUsing(`connection:${c.id}`).map((t) => t.title)],
      })),
    },
    {
      title: 'Import',
      items: importPlugins().map((p) => ({
        value: `import:${p.id}`,
        label: p.strings.title,
        icon: p.client.icon as IconComponent,
        keywords: [
          ...(p.client.importers ?? []).flatMap((i) => [i.title, ...(i.keywords ?? [])]),
          ...toysUsing(`import:${p.id}`).map((t) => t.title),
        ],
      })),
    },
    {
      title: 'Manage',
      items: MANAGE_SECTIONS.map((m) => ({ value: `manage:${m.id}`, label: m.title, icon: m.icon, keywords: m.keywords })),
    },
  ];
  return groups.filter((g) => g.items.length > 0);
}

/** Every Data section, flat (for Settings' cross-links). */
export function dataNavItems(): SectionItem[] {
  return buildDataGroups().flatMap((g) => g.items);
}
