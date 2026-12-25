/**
 * Music's Data Toys: Band Class. In a file of its own so an exported toy's
 * runtime (client/src/toyExport/runtime) can load the toys without the rest
 * of the plugin.
 */

import { lazy, Suspense } from 'react';
import type { PluginToy, ToyNeed } from 'wwp-shared';
import { School } from 'lucide-react';
import { isToyExport } from '../../client/src/toyExport/mode';

// The toy's fonts and pixel art load only when it's opened.
const BandToyPage = lazy(() => import('./ui/bandHost'));
const OpenClassPage = lazy(() => import('./ui/bandHost').then((m) => ({ default: m.OpenClass })));

function BandToy() {
  return (
    <Suspense fallback={<div className={`fixed inset-x-0 bottom-0 ${isToyExport() ? 'top-0' : 'top-14'}`} style={{ background: '#1b1822' }} />}>
      <BandToyPage />
    </Suspense>
  );
}

const BandSharing = lazy(() => import('./ui/BandSharing'));
const BandSharingSection = () => (
  <Suspense fallback={null}>
    <BandSharing />
  </Suspense>
);

/** A class somebody shared by link: for anyone, signed in or not. */
function OpenClass() {
  return (
    <Suspense fallback={<div className="fixed inset-0" style={{ background: '#1b1822' }} />}>
      <OpenClassPage />
    </Suspense>
  );
}

/** Left out of exported copies, whose readers aren't to hear of the place at all (client/vite.toy-export.config.ts). */
const searches: ToyNeed[] = import.meta.env.VITE_TOY_EXPORT
  ? []
  : [
      {
        id: 'searches',
        tier: 'best',
        title: 'Google searches',
        adds: 'Opens the Search Constellation: a night sky where everything you’ve searched for is a star, with one of your class beside you. Only you can go there; exports, visits and links have a made-up one instead. (It also needs an LLM and an embedding model.)',
        howTo: 'Google Takeout › My Activity › Search.',
        sources: ['import:google_activity/search'],
      },
    ];

export const toys: PluginToy[] = [
  {
    id: 'band',
    title: 'Band Class',
    description: 'Each era of your listening as a student in a band class: drawn in pixels, written by your LLM, and yours to edit. Hover to hear them, visit other people’s classes, and take yours to Band Camp.',
    path: '/toys/band',
    page: BandToy,
    // Other people's classes and camps don't need music of one's own.
    openTo: ['people', 'visit', 'camp'],
    publicPage: { path: '/room/:token', page: OpenClass },
    sharingSection: BandSharingSection,
    cardBackground:
      'repeating-linear-gradient(0deg, rgba(0,0,0,0.12) 0 2px, transparent 2px 6px), radial-gradient(circle at 25% 30%, rgba(242,196,109,0.45), transparent 50%), linear-gradient(180deg, #2e4a3d 0 55%, #8a5a33 55%)',
    icon: School,
    snapshot: (ctx) => import('./ui/bandHost').then((m) => m.snapshot(ctx)),
    // Dozens of songs and covers, and rooms painted by web workers.
    exportAs: 'folder',
    exportHeadSetting: 'band_export_head',
    exportChoices: [
      {
        id: 'others',
        label: 'Include other people’s characters at Band Camp',
        hint: 'Their names, looks, top songs, music in common with yours, and recent conversations. Without this, only your own characters are there.',
        on: true,
      },
    ],
    needs: [
      {
        id: 'plays',
        tier: 'required',
        title: 'Music plays',
        adds: 'Your listening history, split into eras where your top artists and genres change. Each era of two months or more becomes a student; about two years makes a full class.',
        howTo: 'Any of: your Spotify extended streaming history (request it under Account › Privacy on spotify.com), a Last.fm scrobbles CSV, a Maloja export, or a live Multi-scrobbler connection.',
        sources: ['import:music', 'connection:multi-scrobbler'],
      },
      {
        id: 'llm',
        tier: 'better',
        title: 'An LLM',
        adds: 'Writes each student: their name, instrument, outfit, room and story. Without it the students are there, unnamed and unwritten.',
        howTo: 'Connect an OpenAI-compatible LLM server (e.g. a local one).',
        sources: ['connection:llm'],
      },
      {
        id: 'places',
        tier: 'best',
        title: 'Places',
        adds: 'Where you went during each era, for the LLM to write about.',
        howTo: 'Check-ins: your Swarm export, Google Timeline places, or check-ins made in WhereWeWere.',
        sources: ['import:location'],
      },
      {
        id: 'moods',
        tier: 'best',
        title: 'Moods',
        adds: 'How each era felt, and what you were doing then, for the LLM to write from.',
        howTo: 'Your Daylio backup or CSV export.',
        sources: ['import:mood/daylio'],
      },
      {
        id: 'notes',
        tier: 'best',
        title: 'Notes',
        adds: 'What you wrote at the time gives the LLM the details of your life in each era.',
        howTo: 'Markdown or text files, voice memos, or your LinkedIn export.',
        sources: ['import:notes'],
      },
      {
        id: 'calendar',
        tier: 'best',
        title: 'Calendars',
        adds: 'Gigs, trips and plans from each era, for the stories.',
        howTo: 'Add your calendars’ ICS links.',
        sources: ['connection:calendars'],
      },
      {
        id: 'media',
        tier: 'best',
        title: 'Films, books and games',
        adds: 'What you finished or loved in each era, for the stories.',
        howTo: 'Check-ins made in WhereWeWere, or a Plex, Steam or Yamtrack connection or import.',
        sources: ['connection:plex', 'connection:steam', 'import:media/yamtrack'],
      },
      {
        id: 'movement',
        tier: 'best',
        title: 'Tracks and workouts',
        adds: 'Runs, hikes and training: habits that began or stopped, and the longest days out.',
        howTo: 'GPX files, Strava, or workouts from Health Connect.',
        sources: ['import:tracks/gpx', 'connection:strava', 'connection:health-connect'],
      },
      ...searches,
      {
        id: 'genres',
        tier: 'automatic',
        title: 'Genres',
        adds: 'Looked up on MusicBrainz; they help find where one era ends and the next begins.',
        sources: [],
      },
      {
        id: 'art',
        tier: 'automatic',
        title: 'Album art',
        adds: 'Looked up on MusicBrainz; the students’ outfits and rooms take their colours from it.',
        sources: [],
      },
      {
        id: 'previews',
        tier: 'automatic',
        title: 'Song previews',
        adds: '30-second previews from Apple, so you can hear each student play.',
        sources: [],
      },
    ],
  },
];
