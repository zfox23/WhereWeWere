/**
 * The Settings sidebar: its sections, grouped. Also read by the Data page,
 * whose search links to matching Settings sections.
 */

import { User, Ruler, Users, Bell, Share2, Award } from 'lucide-react';
import { allClientPlugins } from '../../plugins/registry';
import { CORE_SECTION_KEYWORDS, PLUGIN_SECTION_KEYWORDS } from './settingsSearch';
import type { SectionGroup, SectionItem } from '../../components/sectionedPage/SectionedPage';

/**
 * Check-in plugins that ship a `settings` component (e.g. the mood plugin's
 * icon pack + activities, the tracks plugin's activity types). Only these
 * get a Settings section; plugins without settings are omitted entirely.
 */
export const SETTINGS_PLUGINS = allClientPlugins().filter((p) => p.client.settings);

export const CORE_SETTINGS_TABS = ['account', 'display', 'notifications', 'sharing', 'credits'] as const;

type IconComponent = SectionItem['icon'];

export function buildSettingsGroups(isAdmin: boolean): SectionGroup[] {
  const core = (value: string, label: string, icon: IconComponent): SectionItem => ({
    value, label, icon, keywords: CORE_SECTION_KEYWORDS[value] ?? [],
  });
  const groups: SectionGroup[] = [
    {
      title: 'General',
      items: [
        core('account', 'Account', User),
        core('display', 'Display', Ruler),
        core('notifications', 'Notifications', Bell),
        core('sharing', 'Sharing', Share2),
        core('credits', 'Credits', Award),
      ],
    },
    {
      title: 'Check-in types',
      items: SETTINGS_PLUGINS.map((p) => ({
        value: `plugin:${p.id}`,
        label: p.strings.title,
        icon: p.client.icon as IconComponent,
        keywords: [p.strings.singular, p.strings.plural, ...(PLUGIN_SECTION_KEYWORDS[p.id] ?? [])],
      })),
    },
  ];
  if (isAdmin) groups.push({ title: 'Admin', items: [core('users', 'Users', Users)] });
  return groups.filter((g) => g.items.length > 0);
}
