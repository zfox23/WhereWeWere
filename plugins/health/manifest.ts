/**
 * Health plugin — manifest (pure data; shared by client + server).
 *
 * Health uses CUSTOM storage. Nothing is entered by hand: the Life Dashboard
 * app on the phone pushes Android Health Connect data (Samsung Health and the
 * Galaxy Watch, among other sources) to the plugin's webhook. The timeline
 * shows workouts; steps, heart rate and body measurements appear in the day
 * summaries and the Health profile tab.
 */

import type { CheckinTypeManifest } from 'wwp-shared';

export const manifest: CheckinTypeManifest = {
  id: 'health',
  version: '1.0.0',
  fields: [
    { name: 'name', kind: 'text', label: 'Exercise type' },
    { name: 'title', kind: 'text', label: 'Title' },
    { name: 'started_at', kind: 'datetime', label: 'Start' },
    { name: 'ended_at', kind: 'datetime', label: 'End' },
    { name: 'duration_s', kind: 'integer', label: 'Duration', min: 0, unit: 's' },
    { name: 'kcal', kind: 'number', label: 'Calories', min: 0, unit: 'kcal' },
    { name: 'meters', kind: 'number', label: 'Distance', min: 0, unit: 'm' },
  ],
  strings: {
    title: 'Health',
    singular: 'workout',
    plural: 'workouts',
    newCheckIn: 'Health',
    profileTab: 'Health',
    confirmDelete: 'Delete this workout?',
  },
  startOver: {
    deleteLabel: 'All health data (workouts, steps, heart rate and body measurements)',
  },
};
