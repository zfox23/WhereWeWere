/**
 * Music's Data Toys: Band Class. In a file of its own so an exported toy's
 * runtime (client/src/toyExport/runtime) can load the toys without the rest
 * of the plugin.
 */

import { lazy, Suspense } from 'react';
import type { PluginToy } from 'wwp-shared';
import { School } from 'lucide-react';
import { isToyExport } from '../../client/src/toyExport/mode';

// The toy's fonts and pixel art load only when it's opened.
const BandToyPage = lazy(() => import('./ui/band/BandToy'));

function BandToy() {
  return (
    <Suspense fallback={<div className={`fixed inset-x-0 bottom-0 ${isToyExport() ? 'top-0' : 'top-14'}`} style={{ background: '#1b1822' }} />}>
      <BandToyPage />
    </Suspense>
  );
}

export const toys: PluginToy[] = [
  {
    id: 'band',
    title: 'Band Class',
    description: 'Each era of your listening as a student in a band class: drawn in pixels, written by your LLM, and yours to edit. Hover to hear them.',
    path: '/toys/band',
    page: BandToy,
    cardBackground:
      'repeating-linear-gradient(0deg, rgba(0,0,0,0.12) 0 2px, transparent 2px 6px), radial-gradient(circle at 25% 30%, rgba(242,196,109,0.45), transparent 50%), linear-gradient(180deg, #2e4a3d 0 55%, #8a5a33 55%)',
    icon: School,
    snapshot: (ctx) => import('./ui/band/snapshot').then((m) => m.snapshotBand(ctx)),
  },
];
