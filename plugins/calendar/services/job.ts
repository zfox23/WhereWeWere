/**
 * Calendar plugin — the `calendar-sync` job ("Sync now"). Params:
 * `{ source_id?: string }` (one calendar, else all of the user's).
 */

import type { PluginJobDefinition } from 'wwp-shared';
import { currentUserId } from '../../../server/src/auth/context';
import { CALENDAR_SYNC_JOB, describeResults, syncUserSources } from './sync';

export const calendarSyncJob: PluginJobDefinition = {
  jobType: CALENDAR_SYNC_JOB,
  internal: true,
  handler: async (ctx) => {
    const sourceId = typeof ctx.params.source_id === 'string' ? ctx.params.source_id : null;
    await ctx.updateProgress({ phase: 'syncing', message: 'Downloading calendars…' });
    const results = await syncUserSources(currentUserId(), { sourceId, isCancelled: ctx.isCancelled });
    const message = describeResults(results);
    await ctx.updateProgress({ phase: 'done', message });
    return { results, message };
  },
};
