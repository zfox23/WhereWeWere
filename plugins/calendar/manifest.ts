/**
 * Calendar — plugin manifest (pure data; shared by client + server).
 *
 * Planned events from the user's live ICS calendars. CUSTOM storage
 * (calendar_sources / calendar_events, migration 099) and outside the
 * unified timeline (`timeline: false`): planned events aren't things the
 * user did, so they never mix into the history. They show as the Upcoming
 * strip on Home, on Day Summary, and feed My Future.
 */

import type { CheckinTypeManifest } from 'wwp-shared';

export const manifest: CheckinTypeManifest = {
  id: 'calendar',
  version: '1.0.0',
  timeline: false,
  fields: [
    { name: 'title', kind: 'text', label: 'Title' },
    { name: 'location', kind: 'text', label: 'Location' },
    { name: 'starts_at', kind: 'datetime', label: 'Starts' },
    { name: 'ends_at', kind: 'datetime', label: 'Ends' },
  ],
  strings: {
    title: 'Calendar',
    singular: 'calendar event',
    plural: 'calendar events',
    newCheckIn: 'Add a calendar',
    profileTab: 'Calendar',
    confirmDelete: 'Remove this calendar?',
  },
  startOver: {
    deleteLabel: 'All calendar events (they come back on the next sync)',
    allData: {
      label: 'All calendar data (calendars and events)',
      description: 'Removes your calendar subscriptions too.',
    },
  },
};
