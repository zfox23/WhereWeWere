import { Router, Request, Response } from 'express';
import { query } from '../db';
import { allPlugins, rebasePlaceholders, timelinePlugins } from '../plugins/registry';
import { genericTimelineSelect, genericTimelineWhere } from '../plugins/genericStore';
import type { PluginTimelineContext } from 'wwp-shared';
import { currentUserId } from '../auth/context';
import { findShare, sharedTypes } from '../services/sharing';

const router = Router();

function extractDateString(value: unknown): string | null {
  if (!value) return null;
  const raw = String(value);
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

/**
 * Parse the optional `types` query param (comma-separated plugin ids, or a
 * single id) into a set. Returns null when the param is absent/empty so the
 * caller can treat it as "all types".
 */
function parseTypeFilterIds(raw: unknown): Set<string> | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const parts = (Array.isArray(raw) ? raw : [raw])
    .map((v) => String(v))
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter((v) => v !== '');
  return parts.length > 0 ? new Set(parts) : null;
}

/**
 * A branch of the unified timeline: a SELECT plus its WHERE.
 * Placeholders in `whereSql` are 1-based relative to `values`.
 */
interface TimelineBranch {
  key: string;
  selectSql: string;
  whereSql: string | null;
  values: unknown[];
  /** Optional row-level post-processing for this branch's rows (plugins). */
  postProcess?: (rows: unknown[]) => unknown[];
}

/** One account whose check-ins go into the timeline, and the types it may contribute. */
export interface TimelineSource {
  userId: string;
  /** Types this account may contribute (null: every type). */
  types: Set<string> | null;
}

export interface TimelineQuery {
  sources: TimelineSource[];
  from: string | null;
  to: string | null;
  q: string | null;
  companion: string | null;
  /** Narrow to these plugin ids (null: all). */
  types: Set<string> | null;
  /** Plugin filter params by plugin id (only non-empty entries). */
  pluginFilterParams: Map<string, Record<string, string>>;
  limit: number;
  offset: number;
  /** Only these check-in ids (a single shared check-in's detail page). */
  ids?: string[];
}

/** Plugin filter params scoped out of a query string, by plugin id. */
export function pluginFilterParamsFrom(query: Record<string, unknown>): Map<string, Record<string, string>> {
  const out = new Map<string, Record<string, string>>();
  for (const plugin of allPlugins()) {
    const params: Record<string, string> = {};
    for (const name of plugin.filterParams ?? []) {
      const v = query[name];
      if (typeof v === 'string' && v !== '') params[name] = v;
    }
    out.set(plugin.id, params);
  }
  return out;
}

/**
 * The unified timeline: a UNION ALL of one branch per (account, check-in
 * type), newest first. Each account in `sources` contributes only its
 * allowed types; rows carry their owner's `user_id`.
 */
export async function queryTimeline(tq: TimelineQuery): Promise<any[]> {
  const plugins = timelinePlugins();
  const { pluginFilterParams } = tq;
  const activePluginFilterIds = plugins
    .filter((p) => Object.keys(pluginFilterParams.get(p.id) ?? {}).length > 0)
    .map((p) => p.id);

  // Decide which types to include (plugin filters win first — a plugin's
  // declared filterParams pin the timeline to that type). An explicit
  // `types` list narrows the union to those branches so a single included
  // type returns its rows directly instead of the client paginating past
  // every other type's more recent check-ins.
  let includedIds: string[];
  if (activePluginFilterIds.length > 0) {
    includedIds = [activePluginFilterIds[0]];
  } else if (tq.types) {
    includedIds = plugins.filter((p) => tq.types!.has(p.id)).map((p) => p.id);
  } else {
    includedIds = plugins.map((p) => p.id);
  }

  // ------------------------------------------------------------------
  // Assemble branches in display order, tracking the global param offset.
  // ------------------------------------------------------------------
  const branches: TimelineBranch[] = [];

  for (const source of tq.sources) {
    for (const id of includedIds) {
      if (source.types && !source.types.has(id)) continue;
      const plugin = plugins.find((p) => p.id === id);
      if (!plugin) continue;
      const key = `plugin:${plugin.id}`;
      const ctx: PluginTimelineContext = {
        user_id: source.userId,
        from: tq.from,
        to: tq.to,
        q: tq.q,
        filterParams: pluginFilterParams.get(plugin.id) ?? {},
      };

      if (plugin.server.storage === 'custom') {
        if (!plugin.server.buildTimelineSelect || !plugin.server.buildTimelineWhere) {
          console.error(`Plugin "${plugin.id}" declares custom storage but is missing timeline hooks`);
          continue;
        }
        const { sql: selectSql, postProcess } = plugin.server.buildTimelineSelect();
        const clause = plugin.server.buildTimelineWhere(ctx);
        branches.push({ key, selectSql, whereSql: clause?.sql ?? null, values: clause?.values ?? [], postProcess });
      } else {
        const clause = genericTimelineWhere(plugin, ctx);
        branches.push({ key, selectSql: genericTimelineSelect(plugin.id), whereSql: clause.sql, values: clause.values });
      }
    }
  }

  if (branches.length === 0) return [];

  // Concatenate per-branch WHERE values with rebased placeholders, then
  // append limit/offset.
  const params: unknown[] = [];
  const branchSqls = branches.map((branch) => {
    const whereSql = branch.whereSql ? rebasePlaceholders(branch.whereSql, params.length) : null;
    params.push(...branch.values);
    return {
      sql: `${branch.selectSql}
        ${whereSql ? `WHERE ${whereSql}` : ''}`,
    };
  });

  const limitNum = tq.limit;
  const offsetNum = tq.offset;
  params.push(limitNum);
  const limitParam = `$${params.length}`;
  params.push(offsetNum);
  const offsetParam = `$${params.length}`;

  // Without a companion or id filter, no branch can contribute more than
  // limit+offset rows to the final page, so cap each branch (sorted) before
  // the UNION instead of materialising and sorting every plugin's full
  // history for every page. With those filters the cap would be applied
  // before filtering, so it stays off.
  const outerFilter = Boolean(tq.companion) || Boolean(tq.ids);
  let perBranchLimitParam: string | null = null;
  if (branches.length > 1 && !outerFilter) {
    params.push(limitNum + offsetNum);
    perBranchLimitParam = `$${params.length}`;
  }

  const unionSql =
    branches.length === 1
      ? branchSqls[0].sql
      : branchSqls
          .map((b) =>
            perBranchLimitParam
              ? `(\n${b.sql}\nORDER BY checked_in_at DESC, id DESC LIMIT ${perBranchLimitParam}\n)`
              : `(\n${b.sql}\n)`
          )
          .join('\nUNION ALL\n');

  // Every branch already filters on its account; the outer user_id check is
  // a backstop so a plugin whose WHERE forgot it still can't leak rows.
  params.push(tq.sources.map((s) => s.userId));
  const conditions = [`timeline.user_id = ANY($${params.length}::uuid[])`];

  if (tq.companion) {
    // The companion filter applies to the aliased (type, id) envelope
    // columns of every branch; companions belong to the check-in's owner.
    params.push(tq.companion);
    conditions.push(`EXISTS (
        SELECT 1 FROM companions comp
        WHERE comp.checkin_type = timeline.type
          AND comp.checkin_id = timeline.id
          AND comp.user_id = timeline.user_id
          AND comp.name = $${params.length}
      )`);
  }
  if (tq.ids) {
    params.push(tq.ids);
    conditions.push(`timeline.id = ANY($${params.length}::uuid[])`);
  }

  const sql = `SELECT * FROM (
        ${unionSql}
      ) AS timeline
      WHERE ${conditions.join('\n        AND ')}
      ORDER BY checked_in_at DESC, id DESC
      LIMIT ${limitParam} OFFSET ${offsetParam}`;

  const result = await query(sql, params);

  // Row-level post-processing (plugins): slice the merged rows back into
  // per-type rows by their `type` column, run the type's hook once, and
  // keep the overall order intact.
  const postProcessors = new Map<string, (rows: unknown[]) => unknown[]>();
  for (const b of branches) if (b.postProcess && !postProcessors.has(b.key)) postProcessors.set(b.key, b.postProcess);
  if (postProcessors.size > 0) {
    const byKey = new Map([...postProcessors.keys()].map((k) => [k, [] as any[]]));
    for (const row of result.rows) byKey.get(`plugin:${(row as any).type}`)?.push(row);
    for (const [key, fn] of postProcessors) {
      const rows = byKey.get(key) ?? [];
      if (rows.length > 0) fn(rows);
    }
  }

  return result.rows;
}

/**
 * The `users` query param: comma-separated account ids whose check-ins to
 * include. The signed-in user is "me" or their own id; anyone else must
 * have shared with them, and contributes only the types they shared. Ids
 * without a live share are skipped. Absent: just the signed-in user.
 */
async function timelineSources(raw: unknown, me: string): Promise<TimelineSource[]> {
  const ids = parseTypeFilterIds(raw);
  if (!ids) return [{ userId: me, types: null }];
  const sources: TimelineSource[] = [];
  for (const id of ids) {
    if (id === 'me' || id === me) {
      if (!sources.some((s) => s.userId === me)) sources.push({ userId: me, types: null });
      continue;
    }
    const share = await findShare(id, me);
    if (share && !sources.some((s) => s.userId === share.ownerId)) {
      sources.push({ userId: share.ownerId, types: sharedTypes(share) });
    }
  }
  return sources;
}

// GET / - unified timeline of all check-in types (built-ins + plugins), for
// the signed-in user and (with `users`) accounts that shared with them.
router.get('/', async (req: Request, res: Response) => {
  try {
    const { from, to, limit = '50', offset = '0', types } = req.query;
    const me = currentUserId();
    const sources = await timelineSources(req.query.users, me);
    if (sources.length === 0) return res.json([]);
    const rows = await queryTimeline({
      sources,
      from: extractDateString(from),
      to: extractDateString(to),
      q: typeof req.query.q === 'string' && req.query.q.trim() ? req.query.q.trim() : null,
      // Core companion filter: only check-ins (of any type) carrying this
      // companion name.
      companion: typeof req.query.companion === 'string' && req.query.companion.trim() !== ''
        ? req.query.companion.trim()
        : null,
      types: parseTypeFilterIds(types),
      pluginFilterParams: pluginFilterParamsFrom(req.query as Record<string, unknown>),
      // Clamp: NaN/negative values would 500 in Postgres, and no cap would
      // let one request load the whole history.
      limit: Math.min(Math.max(parseInt(limit as string, 10) || 50, 1), 500),
      offset: Math.max(parseInt(offset as string, 10) || 0, 0),
    });
    res.json(rows);
  } catch (err) {
    console.error('Error listing timeline:', err);
    res.status(500).json({ error: 'Failed to list timeline' });
  }
});

export const timelineRouter = router;
