/**
 * Google Activity — server half.
 *
 * CUSTOM storage: google_activity_entries (migration 101). Flight searches
 * are timeline items; viewed flights stay off the timeline (the Flights toy
 * and the entry's page use them). Google Search history (product 'search') is
 * private: every hook that shows, shares or describes entries is limited to
 * product 'flights', so searches never reach the timeline, a share or an LLM
 * prompt. Only backup and start-over cover every product. The one thing made
 * of them is Band Class's Search Constellation (services/searches.ts), which
 * is backed up and deleted with them here.
 *
 *   - api: /api/v1/google-activity (routes.ts): the import, entries, and the
 *     Flights toy's data
 *   - settingsKeys: `flights_toy`, the toy's prose and choices (so backups and
 *     start-over carry it with the plugin's settings)
 *   - llm: flight searches for the life summary and day narrative
 *   - backup / start-over
 */

import type { CheckinTypeServerPlugin, PluginTimelineContext } from 'wwp-shared';
import { isValidTimeZone } from 'wwp-shared';
import { pool, query } from '../../server/src/db';
import { timelineColumnList } from '../../server/src/plugins/timeline';
import { timelineWhereConditions } from '../../server/src/plugins/sql';
import { isUuid } from '../../server/src/services/batching';
import { band } from '../music/services/bandHost';
import { router } from './routes';
import { cleanText, insertEntries } from './services/entries';
import { forgetFlightTrips } from './services/toy';
import { validateFlightsToySettings } from './services/toySettings';
import { flightsNeeds } from './services/toyNeeds';

type Executor = { query: (sql: string, values?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }> };

function asRecords(value: unknown): Record<string, any>[] {
  return Array.isArray(value) ? value.filter((v) => v && typeof v === 'object') : [];
}

export const server: CheckinTypeServerPlugin = {
  toyNeeds: { flights: flightsNeeds },
  storage: 'custom',

  api: [{ mount: '/google-activity', router }],

  settingsKeys: [
    {
      name: 'flights_toy',
      type: 'json',
      label: 'Data Toys › Flights: your words and choices',
      default: { prose: {}, home_route: null },
      validate: validateFlightsToySettings,
    },
  ],

  buildTimelineSelect: () => ({
    sql: `
      SELECT ${timelineColumnList({
        type: `'google_activity'`,
        id: 'ga.id',
        user_id: 'ga.user_id',
        notes: 'NULL::text',
        checked_in_at: 'ga.occurred_at',
        created_at: 'ga.created_at',
        data: `jsonb_build_object(
          'product', ga.product,
          'kind', ga.kind,
          'title', ga.title,
          'summary', ga.details->>'summary',
          'trip', ga.details->>'trip',
          'legs', ga.details->'legs'
        )`,
        timezone: 'ga.timezone',
      })}
      FROM google_activity_entries ga
    `,
  }),

  buildTimelineWhere: (ctx: PluginTimelineContext) => {
    const conds = timelineWhereConditions(ctx, {
      alias: 'ga',
      timestampColumn: 'occurred_at',
      timezoneColumn: 'timezone',
      search: (c, q) => c.push(`(ga.title ILIKE '%' || ? || '%' OR ga.details->>'summary' ILIKE '%' || ? || '%')`, q, q),
    });
    // Only flight searches: viewed flights and Google Search history stay off.
    conds.push(`ga.product = 'flights' AND ga.kind = 'search'`);
    return conds.build();
  },

  resolveTimestamps: () => ({
    sql: 'SELECT id, occurred_at AS checked_in_at FROM google_activity_entries WHERE id = ANY($1::uuid[]) AND product = \'flights\'',
  }),

  earliestDate: () => ({
    sql: `SELECT MIN(DATE(occurred_at AT TIME ZONE COALESCE(timezone, 'UTC')))::text AS date
          FROM google_activity_entries WHERE user_id = $1 AND product = 'flights' AND kind = 'search'`,
  }),

  llm: {
    label: 'flight searches (Google Flights; searching is not travelling)',
    gather: async (user_id, from, to) => {
      const result = await query(
        `SELECT occurred_at AS checked_in_at, timezone,
                jsonb_build_object('summary', details->>'summary', 'title', title) AS data
           FROM google_activity_entries
          WHERE user_id = $1 AND product = 'flights' AND kind = 'search'
            AND (occurred_at AT TIME ZONE timezone)::date BETWEEN $2::date AND $3::date
          ORDER BY occurred_at
          LIMIT 2000`,
        [user_id, from, to],
      );
      return result.rows;
    },
    toLines: (row) => {
      const d = row.data as { summary?: string | null; title?: string };
      return [`- searched for flights: ${d.summary || d.title || 'flights'}`];
    },
  },

  // ------------------------------------------------------------------
  // Backup / start-over
  // ------------------------------------------------------------------

  backupExport: async (ctx) => {
    const run: Executor = ctx.client ?? { query };
    const result = await run.query(
      `SELECT id, product, kind, title, url, occurred_at, timezone, details, source_ref, source_filename, created_at
         FROM google_activity_entries WHERE user_id = $1 ORDER BY occurred_at`,
      [ctx.user_id],
    );
    const deleted = await run.query('SELECT source_ref FROM google_activity_deleted WHERE user_id = $1', [ctx.user_id]);
    return { entries: result.rows, deleted: deleted.rows.map((r) => r.source_ref), constellation: await band.skyBackup(ctx.user_id) };
  },

  backupImport: async (ctx, payload) => {
    const data = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
    const ownsClient = ctx.client == null;
    const client = ctx.client ?? (await pool.connect());
    let restored = 0;
    try {
      const rows: Record<string, unknown>[] = [];
      for (const e of asRecords(data.entries)) {
        if (!isUuid(e.id) || typeof e.title !== 'string' || typeof e.source_ref !== 'string' || !e.occurred_at) {
          ctx.errors?.push(`Skipped a Google Activity entry with missing fields (${String(e.id ?? 'no id')}).`);
          continue;
        }
        rows.push({
          id: e.id,
          product: typeof e.product === 'string' ? e.product.slice(0, 40) : 'flights',
          kind: e.kind === 'view' || e.kind === 'visit' ? e.kind : 'search',
          title: cleanText(e.title, 500),
          url: typeof e.url === 'string' ? cleanText(e.url, 4000) : null,
          occurred_at: e.occurred_at,
          timezone: typeof e.timezone === 'string' && isValidTimeZone(e.timezone) ? e.timezone : 'UTC',
          details: e.details && typeof e.details === 'object' ? e.details : {},
          source_ref: e.source_ref.slice(0, 200),
          source_filename: typeof e.source_filename === 'string' ? cleanText(e.source_filename, 500) : null,
          created_at: e.created_at ?? null,
        });
      }
      restored = await insertEntries(client, ctx.user_id, rows);
      const deleted = Array.isArray(data.deleted) ? data.deleted.filter((r): r is string => typeof r === 'string' && r.length <= 200) : [];
      await client.query('INSERT INTO google_activity_deleted (user_id, source_ref) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING', [ctx.user_id, deleted]);
      await band.skyRestore(ctx.user_id, data.constellation, client);
    } finally {
      if (ownsClient) client.release();
    }
    forgetFlightTrips(ctx.user_id);
    return restored;
  },

  deleteUserData: async (ctx) => {
    const run: Executor = ctx.client ?? { query };
    const r = await run.query(`DELETE FROM google_activity_entries WHERE user_id = $1`, [ctx.user_id]);
    await run.query('DELETE FROM google_activity_deleted WHERE user_id = $1', [ctx.user_id]);
    await band.forgetSky(ctx.user_id, run);
    forgetFlightTrips(ctx.user_id);
    return r.rowCount ?? 0;
  },
};
