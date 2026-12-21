/**
 * SCUBA dive check-in type — client half.
 *
 * Ships custom UIs for every integration point: check-in page, detail page,
 * timeline card, Profile tab (dive stats), reflection card, and
 * Data › Import › SCUBA (Diving Log import). Storage is generic, so check-in
 * CRUD/timeline/backup come from the framework.
 */

import type {
  CheckinTypeClientPlugin,
  CheckinCardProps,
  CheckInDetailProps,
  CheckInFormProps,
  PluginProfileTabProps,
  PluginReflectionCardProps,
} from 'wwp-shared';
import { Waves } from 'lucide-react';
import { manifest } from './manifest';
import ScubaCheckInPage from './ui/ScubaCheckIn';
import ScubaDetailPage from './ui/ScubaDetail';
import { ScubaCard } from './ui/ScubaCard';
import { ScubaTab } from './ui/ScubaTab';
import { ScubaReflectionCard } from './ui/ScubaReflectionCard';
import { ScubaSettings } from './ui/ScubaSettings';
import { headAsLatin1, startsWithBytes } from '../../client/src/plugins/fileSample';

export const client: CheckinTypeClientPlugin = {
  icon: Waves,
  iconColor: 'text-cyan-600 dark:text-cyan-400',
  hotkey: 'd',
  fabOrder: 80,
  checkInPath: '/scuba-dive',
  // Detail page lives at the framework default /checkins/scuba/:id.
  detailPath: '/checkins/scuba/:id',

  checkInForm: (props: CheckInFormProps) => <ScubaCheckInPage {...props} />,
  detailPage: () => <ScubaDetailPage />,

  timelineCard: (props: CheckinCardProps) => <ScubaCard {...props} />,
  timelineSpan: (item) => {
    const minutes = Number(item.data?.bottom_time);
    if (!item.checked_in_at || !Number.isFinite(minutes) || minutes <= 0) return null;
    return { start: item.checked_in_at, end: new Date(Date.parse(item.checked_in_at) + minutes * 60_000).toISOString() };
  },
  timelineLabel: (item) => (typeof item.data?.place === 'string' && item.data.place ? item.data.place : null),
  profileTab: (props: PluginProfileTabProps) => <ScubaTab {...props} />,
  reflectionCard: (props: PluginReflectionCardProps) => <ScubaReflectionCard {...props} />,

  importers: [
    {
      id: 'diving-log',
      title: 'Diving Log backup',
      keywords: ['Diving Log', 'Logbook', 'Dives', 'sql', 'sqlite'],
      component: ScubaSettings,
      accept: '.sql,.sqlite,.db,application/sqlite',
      formats: 'A Diving Log 4.x logbook backup (.sql, from Diving Log › Logbook › Backup).',
      detect: (f) => startsWithBytes(f, 'SQLite format 3\u0000')
        && (/^(sql|sqlite|db)$/.test(f.extension))
        && (f.extension === 'sql' || /CREATE TABLE\s+["\[]?Logbook/i.test(headAsLatin1(f))),
    },
  ],
};

export { manifest };
