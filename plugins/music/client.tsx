/**
 * Music plugin — client half.
 *
 * Most plays arrive from multi-scrobbler or an import, but a song heard out in
 * the world can be written down by hand (the check-in form). There is no detail
 * page: the timeline shows listening sessions, the Profile tab shows period
 * stats, a library and lists, and Settings holds the multi-scrobbler
 * connection and the history import.
 */

import type {
  CheckinTypeClientPlugin,
  CheckinCardProps,
  PluginProfileTabProps,
} from 'wwp-shared';
import { lazy, Suspense } from 'react';
import { Music, School } from 'lucide-react';
import { manifest } from './manifest';
import { spanFromData } from 'wwp-shared';
import { MusicCard } from './ui/MusicCard';
import { MusicTab } from './ui/MusicTab';
import { MusicSettings } from './ui/MusicSettings';
import MusicCheckInForm from './ui/MusicCheckInForm';

// The toy's fonts and pixel art load only when it's opened.
const BandToyPage = lazy(() => import('./ui/band/BandToy'));

function BandToy() {
  return (
    <Suspense fallback={<div className="fixed inset-x-0 top-14 bottom-0" style={{ background: '#1b1822' }} />}>
      <BandToyPage />
    </Suspense>
  );
}

export const client: CheckinTypeClientPlugin = {
  icon: Music,
  iconColor: 'text-pink-500',
  hotkey: 'p',
  fabOrder: 25,
  checkInPath: '/music-check-in',
  checkInForm: MusicCheckInForm,

  timelineCard: (props: CheckinCardProps) => <MusicCard {...props} />,
  timelineSpan: spanFromData,
  profileTab: (props: PluginProfileTabProps) => <MusicTab {...props} />,

  settings: MusicSettings,

  toys: [
    {
      id: 'band',
      title: 'Band Class',
      description: 'Each era of your listening as a student in a band class: drawn in pixels, written by your LLM, and yours to edit. Hover to hear them.',
      path: '/toys/band',
      page: BandToy,
      cardBackground:
        'repeating-linear-gradient(0deg, rgba(0,0,0,0.12) 0 2px, transparent 2px 6px), radial-gradient(circle at 25% 30%, rgba(242,196,109,0.45), transparent 50%), linear-gradient(180deg, #2e4a3d 0 55%, #8a5a33 55%)',
      icon: School,
    },
  ],
};

export { manifest };
