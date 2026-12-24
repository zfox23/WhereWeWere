/**
 * Google Activity — plugin manifest (pure data; shared by client + server).
 *
 * Activity imported from Google Takeout's "My Activity" (Data › Import › Google
 * Activity). CUSTOM storage (google_activity_entries, migration 101). The
 * products are Google Flights (each flight search is a check-in on the
 * timeline; viewed flights are kept for the Flights toy but not shown) and
 * Google Search history (private: never on the timeline). Never entered by hand.
 */

import type { CheckinTypeManifest } from 'wwp-shared';

export const manifest: CheckinTypeManifest = {
  id: 'google_activity',
  version: '1.0.0',
  fields: [
    { name: 'summary', kind: 'text', label: 'Search' },
    { name: 'title', kind: 'text', label: 'As Google wrote it' },
  ],
  strings: {
    title: 'Google Activity',
    singular: 'Google activity',
    plural: 'Google activity',
    newCheckIn: 'Google Activity',
    profileTab: 'Google Activity',
    confirmDelete: 'Delete this activity?',
  },
  startOver: {
    deleteLabel: 'All Google Activity (imported flight searches and Google searches)',
  },
};
