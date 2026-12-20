/**
 * Google Activity — client half.
 *
 * What Google Takeout's My Activity export holds, starting with Google
 * Flights searches: imported in Settings › Google Activity (never created by
 * hand), shown on the timeline (searches only), and drawn by the Flights
 * Data Toy.
 */

import { lazy, Suspense } from 'react';
import type { CheckinTypeClientPlugin, CheckInDetailProps } from 'wwp-shared';
import { Plane } from 'lucide-react';
import { manifest } from './manifest';
import EntryDetail from './ui/EntryDetail';
import { FlightSearchCard } from './ui/FlightSearchCard';
import { GoogleActivitySettings } from './ui/GoogleActivitySettings';

// three.js and the toy's fonts load only when the toy is opened.
const FlightsToyPage = lazy(() => import('./ui/flights/FlightsToy'));

function FlightsToy() {
  return (
    <Suspense fallback={<div className="fixed inset-x-0 top-14 bottom-0" style={{ background: '#060b17' }} />}>
      <FlightsToyPage />
    </Suspense>
  );
}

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
  settings: GoogleActivitySettings,
  toys: [
    {
      id: 'flights',
      title: 'Flights',
      description: 'Every Google Flights search you made, as threads on a globe, the trips you took in gold, and your own words about them.',
      path: '/toys/flights',
      page: FlightsToy,
      cardBackground:
        'radial-gradient(circle at 30% 120%, rgba(61,143,230,0.55), transparent 55%), radial-gradient(circle at 85% 10%, rgba(200,145,42,0.35), transparent 45%), #060b17',
      icon: Plane,
    },
  ],
};

export { manifest };
