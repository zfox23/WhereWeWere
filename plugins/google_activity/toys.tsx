/**
 * Google Activity's Data Toys: Flights. In a file of its own so an exported
 * toy's runtime (client/src/toyExport/runtime) can load the toys without
 * the rest of the plugin.
 */

import { lazy, Suspense } from 'react';
import type { PluginToy } from 'wwp-shared';
import { Plane } from 'lucide-react';
import { isToyExport } from '../../client/src/toyExport/mode';

// three.js and the toy's fonts load only when the toy is opened.
const FlightsToyPage = lazy(() => import('./ui/flights/FlightsToy'));

function FlightsToy() {
  return (
    <Suspense fallback={<div className={`fixed inset-x-0 bottom-0 ${isToyExport() ? 'top-0' : 'top-14'}`} style={{ background: '#060b17' }} />}>
      <FlightsToyPage />
    </Suspense>
  );
}

export const toys: PluginToy[] = [
  {
    id: 'flights',
    title: 'Flights',
    description: 'Every Google Flights search you made, as threads on a globe, the trips you took in gold, and your own words about them.',
    path: '/toys/flights',
    page: FlightsToy,
    cardBackground:
      'radial-gradient(circle at 30% 120%, rgba(61,143,230,0.55), transparent 55%), radial-gradient(circle at 85% 10%, rgba(200,145,42,0.35), transparent 45%), #060b17',
    icon: Plane,
    snapshot: (ctx) => import('./ui/flights/snapshot').then((m) => m.snapshotFlights(ctx)),
    needs: [
      {
        id: 'searches',
        tier: 'required',
        title: 'Google Flights searches',
        adds: 'Every search becomes a thread on the globe; the numbers, routes and busiest days come from them.',
        howTo: 'Google Takeout › My Activity › Flights (MyActivity.html, or the Takeout .zip/.tgz that holds it).',
        sources: ['import:google_activity/flights'],
      },
      {
        id: 'location-history',
        tier: 'better',
        title: 'Location history',
        adds: 'Where you actually were. A search whose destination you visited around those dates turns gold as a trip you took.',
        howTo: 'Your Google Timeline: the Takeout Location History .zip, or the Timeline .json the Google Maps app exports from your phone.',
        sources: ['import:location/google-timeline'],
      },
      {
        id: 'checkins',
        tier: 'better',
        title: 'Check-ins',
        adds: 'Places you checked in near a searched destination mark that trip as taken.',
        howTo: 'Your Swarm (Foursquare) export, or check-ins you make in WhereWeWere.',
        sources: ['import:location/swarm'],
      },
      {
        id: 'photos',
        tier: 'best',
        title: 'Photos with locations',
        adds: 'Geotagged photos from your Immich library are more evidence of where you went.',
        howTo: 'Connect your Immich server.',
        sources: ['connection:immich'],
      },
      {
        id: 'tracks',
        tier: 'best',
        title: 'Tracks',
        adds: 'Runs, rides and walks recorded on a trip show you were there.',
        howTo: 'Connect Strava, or drop .gpx / .tcx files from your watch.',
        sources: ['connection:strava', 'import:tracks/gpx'],
      },
      {
        id: 'calendar',
        tier: 'best',
        title: 'Calendars',
        adds: 'An event that names the destination (a hotel, a flight, a city) confirms the trip.',
        howTo: 'Add your calendars’ ICS links.',
        sources: ['connection:calendars'],
      },
      {
        id: 'places',
        tier: 'automatic',
        title: 'Places on the globe',
        adds: 'Airports come from a built-in list; cities are found by name with the Photon geocoder, a few at a time.',
        sources: [],
      },
    ],
  },
];
