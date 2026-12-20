/**
 * Band Class — the class as the page shows it: every student (era),
 * interlude and guest with its span, statistics and character.
 */

import { query } from '../../../server/src/db';
import { getLlmSettings } from '../../../server/src/services/llmClient';
import { characterOf, nextMonth, type BandState } from '../band/state';
import type { BandMember, BandView } from '../band/types';
import { loadBandState, rangeStats, resolveSegments, segmentRange, warmPreviews, type StatsRange } from './bandData';

export const BAND_DRAFT_JOB = 'music-band-draft';

/** The day after YYYY-MM-DD. */
export function nextDay(d: string): string {
  return new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

/** The last day of YYYY-MM. */
const monthEnd = (m: string) => new Date(Date.parse(`${nextMonth(m)}-01T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

export interface MemberSpan {
  id: string;
  kind: BandMember['kind'];
  from: string;
  to: string;
  range: StatsRange;
}

/** Every member's span, in class order (guests by their start, after the era they start in). */
export async function memberSpans(userId: string, state: BandState) {
  const resolved = await resolveSegments(userId, state);
  const spans: MemberSpan[] = resolved.segments.map((s) => ({
    id: s.id,
    kind: s.kind,
    from: `${s.start}-01`,
    to: monthEnd(s.end),
    range: segmentRange(s),
  }));
  for (const g of state.guests) {
    spans.push({
      id: g.id,
      kind: 'guest',
      from: g.from,
      to: g.to,
      range: { id: g.id, from: g.from, to: nextDay(g.to), songs: g.songs, artists: g.artists },
    });
  }
  spans.sort((a, b) => a.from.localeCompare(b.from) || (a.kind === 'guest' ? 1 : 0) - (b.kind === 'guest' ? 1 : 0));
  return { spans, resolved };
}

export async function getBandView(userId: string): Promise<BandView> {
  const state = await loadBandState(userId);
  const { spans, resolved } = await memberSpans(userId, state);
  const [stats, llm, job] = await Promise.all([
    rangeStats(userId, spans.map((s) => s.range)),
    getLlmSettings(userId),
    query(`SELECT id FROM jobs WHERE user_id = $1 AND type = $2 AND status IN ('pending', 'running') LIMIT 1`, [userId, BAND_DRAFT_JOB]),
  ]);
  warmPreviews(userId, stats.values());
  const members: BandMember[] = spans.map((s) => ({
    id: s.id,
    kind: s.kind,
    from: s.from,
    to: s.to,
    stats: stats.get(s.id)!,
    character: characterOf(state, s.id),
    ...(s.kind === 'guest' ? { guest: state.guests.find((g) => g.id === s.id) } : {}),
  }));
  return {
    state,
    default_title: resolved.firstMonth ? `Room ${resolved.firstMonth.slice(0, 4)}` : 'Room',
    first_month: resolved.firstMonth,
    last_month: resolved.lastMonth,
    detected: resolved.detected,
    custom_segments: state.segments !== null,
    members,
    llm_configured: llm !== null,
    draft_job_id: job.rows[0]?.id ?? null,
  };
}
