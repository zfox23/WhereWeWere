/**
 * The Flights toy's needs, live (see the toy's `needs` in ../toys.tsx):
 * searches are required; where the user was (location history, check-ins,
 * photos, tracks) and calendars turn searches into taken trips; places are
 * found automatically.
 */

import type { ToyNeedStatus } from 'wwp-shared';
import {
  allStatuses, calendarStatus, checkinsStatus, countedRows, fmtCount, immichStatus,
  locationHistoryStatus, plural, rowsStatus, spanText,
} from '../../../server/src/services/toyNeeds';
import { flightsToyData } from './toy';

export const FLIGHTS_IDEAL_SEARCHES = 100;

export async function flightsNeeds(userId: string): Promise<Record<string, ToyNeedStatus>> {
  const searches = await countedRows('google_activity_entries', 'occurred_at', userId, `AND kind = 'search'`);
  return allStatuses({
    searches: async () => ({
      met: searches.n > 0,
      summary: searches.n > 0 ? `${plural(searches.n, 'search', 'searches')}${spanText(searches.first, searches.last)}` : 'None yet',
      level: { value: searches.n, min: 1, ideal: FLIGHTS_IDEAL_SEARCHES, unit: 'searches' },
    }),
    'location-history': () => locationHistoryStatus(userId),
    checkins: () => checkinsStatus(userId),
    photos: () => immichStatus(userId),
    tracks: () => rowsStatus('tracks', 'started_at', userId, ['track']),
    calendar: () => calendarStatus(userId),
    places: async () => {
      if (searches.n === 0) return { met: false, summary: 'Nothing to place yet' };
      const { stats } = (await flightsToyData(userId)).model;
      return {
        met: stats.places > 0,
        summary: stats.unplaced > 0
          ? `${plural(stats.places, 'place')} on the globe; ${fmtCount(stats.unplaced)} of ${fmtCount(stats.searches)} searches not placed yet`
          : `${plural(stats.places, 'place')} on the globe`,
      };
    },
  });
}
