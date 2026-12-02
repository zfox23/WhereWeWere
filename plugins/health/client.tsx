/**
 * Health plugin — client half.
 *
 * Nothing is checked in by hand (`noCheckIn`): data arrives from the phone.
 * The timeline shows workouts (card + detail page), the Profile tab shows
 * trends, and Settings > Health holds the phone connection.
 */

import type { CheckinTypeClientPlugin, CheckinCardProps, CheckInDetailProps, PluginProfileTabProps } from 'wwp-shared';
import { HeartPulse } from 'lucide-react';
import { manifest } from './manifest';
import { HealthCard } from './ui/HealthCard';
import WorkoutDetail from './ui/WorkoutDetail';
import { HealthTab } from './ui/HealthTab';
import { HealthSettings } from './ui/HealthSettings';

export const client: CheckinTypeClientPlugin = {
  icon: HeartPulse,
  iconColor: 'text-teal-500',
  noCheckIn: true,
  // Required by the contract; unused while noCheckIn is set.
  checkInPath: '/health',
  detailPath: '/health/workouts/:id',

  detailPage: (props: CheckInDetailProps) => <WorkoutDetail {...props} />,
  timelineCard: (props: CheckinCardProps) => <HealthCard {...props} />,
  profileTab: (props: PluginProfileTabProps) => <HealthTab {...props} />,

  settings: HealthSettings,
};

export { manifest };
