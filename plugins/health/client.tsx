/**
 * Health plugin — client half.
 *
 * Nothing is checked in by hand (`noCheckIn`): data arrives from the phone.
 * The timeline shows workouts (card + detail page), the Profile tab shows
 * trends, and Data › Connections › Health Connect holds the phone connection.
 */

import type { CheckinTypeClientPlugin, CheckinCardProps, CheckInDetailProps, PluginProfileTabProps } from 'wwp-shared';
import { HeartPulse } from 'lucide-react';
import { manifest } from './manifest';
import { spanFromData } from 'wwp-shared';
import { HealthCard } from './ui/HealthCard';
import WorkoutDetail from './ui/WorkoutDetail';
import { HealthTab } from './ui/HealthTab';
import { HealthConnection, HealthSettings } from './ui/HealthSettings';
import { health } from './ui/api';

export const client: CheckinTypeClientPlugin = {
  icon: HeartPulse,
  iconColor: 'text-teal-500',
  noCheckIn: true,
  // Required by the contract; unused while noCheckIn is set.
  checkInPath: '/health',
  detailPath: '/health/workouts/:id',

  detailPage: (props: CheckInDetailProps) => <WorkoutDetail {...props} />,
  timelineCard: (props: CheckinCardProps) => <HealthCard {...props} />,
  timelineSpan: spanFromData,
  timelineLabel: (item) => {
    const d = item.data ?? {};
    const name = typeof d.title === 'string' && d.title ? d.title : d.name;
    return typeof name === 'string' && name ? name : null;
  },
  profileTab: (props: PluginProfileTabProps) => <HealthTab {...props} />,

  settings: HealthSettings,
  connections: [
    {
      id: 'health-connect',
      title: 'Health Connect',
      icon: HeartPulse,
      keywords: ['Life Dashboard', 'Samsung Health', 'Galaxy Watch', 'Webhook', 'Signing secret', 'Steps', 'Heart rate'],
      component: HealthConnection,
      status: async () => {
        const s = await health.status();
        if (!s.has_secret && s.payloads === 0) return 'off';
        return s.last?.error ? 'error' : s.payloads > 0 ? 'connected' : 'off';
      },
    },
  ],
};

export { manifest };
