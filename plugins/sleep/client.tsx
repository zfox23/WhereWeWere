/**
 * Sleep check-in type — client half.
 *
 * Ships full custom UIs for every integration point: check-in page, detail
 * page, timeline card, Home filter section, Profile tab, reflection card,
 * Data › Connections › Sleep as Android (webhook URL) and Data › Import › Sleep (CSV import).
 * The components under `ui/` were adapted from the former core components
 * (pages/SleepCheckIn, pages/SleepDetail, components/SleepCard,
 * components/SleepTab, filters/SleepFilter, settings sections) to the
 * plugin prop contracts.
 */

import type {
  CheckinTypeClientPlugin,
  CheckinCardProps,
  CheckInDetailProps,
  CheckInFormProps,
  PluginFilterSectionProps,
  PluginProfileTabProps,
  PluginReflectionCardProps,
} from 'wwp-shared';
import { Moon } from 'lucide-react';
import { manifest } from './manifest';
import { spanFromData } from 'wwp-shared';
import SleepCheckInPage from './ui/SleepCheckIn';
import SleepDetailPage from './ui/SleepDetail';
import { SleepCard } from './ui/SleepCard';
import { SleepFilter } from './ui/SleepFilter';
import { SleepTab } from './ui/SleepStats';
import { SleepReflectionCard } from './ui/SleepReflectionCard';
import { SleepSettings } from './ui/SleepSettings';
import { SleepAsAndroidImportSection } from './ui/SleepAsAndroidImportSection';
import { sleepWebhook } from './ui/api';
import { csvHeader, hasColumns } from '../../client/src/plugins/fileSample';

export const client: CheckinTypeClientPlugin = {
  icon: Moon,
  iconColor: 'text-indigo-500',
  hotkey: 's',
  fabOrder: 50,
  checkInPath: '/sleep-check-in',
  detailPath: '/sleep-entries/:id',

  checkInForm: (props: CheckInFormProps) => <SleepCheckInPage {...props} />,
  detailPage: (props: CheckInDetailProps) => <SleepDetailPage {...props} />,

  timelineCard: (props: CheckinCardProps) => <SleepCard {...props} />,
  timelineSpan: spanFromData,
  filterSection: (props: PluginFilterSectionProps) => <SleepFilter {...props} />,
  profileTab: (props: PluginProfileTabProps) => <SleepTab {...props} />,
  reflectionCard: (props: PluginReflectionCardProps) => <SleepReflectionCard {...props} />,

  connections: [
    {
      id: 'sleep-as-android',
      title: 'Sleep as Android',
      icon: Moon,
      keywords: ['Webhook', 'Sleep tracking'],
      component: SleepSettings,
      // The URL always exists; it counts as connected once events arrive.
      status: async () => ((await sleepWebhook.stats()).count > 0 ? 'connected' : 'off'),
    },
  ],
  importers: [
    {
      id: 'sleep-as-android-csv',
      title: 'Sleep as Android backup',
      keywords: ['Sleep as Android', 'sleep-export', 'csv'],
      component: SleepAsAndroidImportSection,
      accept: '.csv,text/csv',
      formats: 'A Sleep as Android backup CSV (sleep-export.csv), with Id, Tz, From and To columns.',
      detect: (f) => f.extension === 'csv' && csvHeader(f)[0] === 'id' && hasColumns(f, 'tz', 'from', 'to'),
    },
  ],
};

export { manifest };
