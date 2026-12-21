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
  },
];
