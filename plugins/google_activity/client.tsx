/**
 * Google Activity — client half.
 *
 * What Google Takeout's My Activity export holds, starting with Google
 * Flights searches: imported in Data › Import › Google Activity (never created by
 * hand), shown on the timeline (searches only), and drawn by the Flights
 * Data Toy.
 */

import type { CheckinTypeClientPlugin, CheckInDetailProps } from 'wwp-shared';
import { Plane } from 'lucide-react';
import { manifest } from './manifest';
import EntryDetail from './ui/EntryDetail';
import { FlightSearchCard } from './ui/FlightSearchCard';
import { GoogleActivitySettings } from './ui/GoogleActivitySettings';
import { toys } from './toys';

export const client: CheckinTypeClientPlugin = {
  icon: Plane,
  iconColor: 'text-blue-500',
  // Required by the contract; with noCheckIn no route is registered for it.
  checkInPath: '/google-activity',
  noCheckIn: true,
  detailPath: '/google-activity/:id',

  detailPage: (props: CheckInDetailProps) => <EntryDetail {...props} />,
  timelineCard: FlightSearchCard,
  timelineLabel: (item) => (typeof item.data?.summary === 'string' && item.data.summary ? item.data.summary : null),
  importers: [
    {
      id: 'flights',
      title: 'Google Flights activity',
      keywords: ['Google Takeout', 'My Activity', 'MyActivity.html', 'Flight searches', 'html', 'json', 'zip', 'tgz'],
      component: GoogleActivitySettings,
    },
  ],
  toys,
};

export { manifest };
