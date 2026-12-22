/**
 * Building blocks for Data Toys' need statuses (CheckinTypeServerPlugin.toyNeeds):
 * counts and wording, plus the needs several toys share (check-ins, photos,
 * location history, calendars, the LLM).
 */

import type { ToyNeedStatus } from 'wwp-shared';
import { query } from '../db';
import { getImmichSettings } from './immich';
import { getLlmSettings } from './llmClient';
import type { LlmFeature } from './llmConfigs';

export const fmtCount = (n: number) => n.toLocaleString('en-US');

/** "1 search" / "1,204 searches". */
export const plural = (n: number, one: string, many = `${one}s`) => `${fmtCount(n)} ${n === 1 ? one : many}`;

const fmtMonth = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

/** ", Mar 2019 – Nov 2026" (or one month), or '' without dates. */
export function spanText(first: Date | string | null | undefined, last: Date | string | null | undefined): string {
  if (!first || !last) return '';
  const a = fmtMonth(new Date(first));
  const b = fmtMonth(new Date(last));
  return a === b ? `, ${a}` : `, ${a} – ${b}`;
}

/** A single number from SQL (the first column of the first row). */
export async function countOf(sql: string, params: unknown[]): Promise<number> {
  const r = await query(sql, params);
  return Number(Object.values(r.rows[0] ?? {})[0] ?? 0);
}

/** A table's rows for the user, with their first and last time. */
export async function countedRows(
  table: string,
  timeColumn: string,
  userId: string,
  where = '',
): Promise<{ n: number; first: Date | null; last: Date | null }> {
  const r = await query(
    `SELECT COUNT(*)::int AS n, MIN(${timeColumn}) AS first, MAX(${timeColumn}) AS last
       FROM ${table} WHERE user_id = $1 ${where}`,
    [userId],
  );
  return { n: r.rows[0]?.n ?? 0, first: r.rows[0]?.first ?? null, last: r.rows[0]?.last ?? null };
}

/** Met when there's at least one row: "N things, Mar 2019 – Nov 2026" or "None yet". */
export async function rowsStatus(
  table: string,
  timeColumn: string,
  userId: string,
  noun: [string, string?],
  where = '',
): Promise<ToyNeedStatus> {
  const { n, first, last } = await countedRows(table, timeColumn, userId, where);
  return n > 0
    ? { met: true, summary: `${plural(n, noun[0], noun[1])}${spanText(first, last)}` }
    : { met: false, summary: 'None yet' };
}

export const checkinsStatus = (userId: string) =>
  rowsStatus('checkins', 'checked_in_at', userId, ['check-in']);

export const locationHistoryStatus = (userId: string) =>
  rowsStatus('location_history', 'recorded_at', userId, ['point']);

export const moodsStatus = (userId: string) =>
  rowsStatus('mood_checkins', 'checked_in_at', userId, ['mood']);

export const notesStatus = (userId: string) =>
  rowsStatus('note_checkins', 'checked_in_at', userId, ['note']);

export async function calendarStatus(userId: string): Promise<ToyNeedStatus> {
  const sources = await countOf(`SELECT COUNT(*) FROM calendar_sources WHERE user_id = $1`, [userId]);
  if (sources === 0) return { met: false, summary: 'No calendars connected' };
  const events = await countOf(`SELECT COUNT(*) FROM calendar_events WHERE user_id = $1`, [userId]);
  return { met: events > 0, summary: `${plural(sources, 'calendar')}, ${plural(events, 'event')}` };
}

export async function immichStatus(userId: string): Promise<ToyNeedStatus> {
  return (await getImmichSettings(userId))
    ? { met: true, summary: 'Connected' }
    : { met: false, summary: 'Not connected' };
}

export async function llmStatus(userId: string, feature: LlmFeature): Promise<ToyNeedStatus> {
  return (await getLlmSettings(userId, feature))
    ? { met: true, summary: 'Connected' }
    : { met: false, summary: 'Not connected' };
}

/**
 * Every status at once; one that fails reads "Couldn't check" instead of
 * failing the rest.
 */
export async function allStatuses(
  checks: Record<string, () => Promise<ToyNeedStatus>>,
): Promise<Record<string, ToyNeedStatus>> {
  const entries = await Promise.all(
    Object.entries(checks).map(async ([id, check]) => {
      try {
        return [id, await check()] as const;
      } catch (err) {
        console.error(`Toy need ${id} failed:`, err);
        return [id, { met: false, summary: "Couldn't check" }] as const;
      }
    }),
  );
  return Object.fromEntries(entries);
}
