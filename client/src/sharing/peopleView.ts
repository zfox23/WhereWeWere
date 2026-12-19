/**
 * Whose check-ins and photos the 2D Home timeline shows: yours ("me") and
 * each person who shares with you. Settings > Sharing holds the saved
 * defaults for sharers (yours are always on); the filter sheet only writes
 * temporary overrides to the URL, so Back/Forward restore the view and a
 * fresh visit is back to the defaults.
 *
 *   hide=me.checkins,<ownerId>.photos   switch off what's on by default
 *   show=<ownerId>.checkins              switch on what's off by default
 */

import type { IncomingShare } from '../api/client';

export type PeopleKind = 'checkins' | 'photos';
/** "me", or the id of someone who shares with you. */
export type PeopleSource = string;

export const HIDE_PARAM = 'hide';
export const SHOW_PARAM = 'show';

function tokens(params: URLSearchParams, name: string): Set<string> {
  return new Set((params.get(name) ?? '').split(',').map((t) => t.trim()).filter(Boolean));
}

const token = (source: PeopleSource, kind: PeopleKind) => `${source}.${kind}`;

/** What Settings > Sharing (or, for you, always on) says. */
export function defaultShown(source: PeopleSource, kind: PeopleKind, shares: IncomingShare[] | null): boolean {
  if (source === 'me') return true;
  const share = (shares ?? []).find((s) => s.owner.id === source);
  if (!share) return false;
  return kind === 'checkins' ? share.show_checkins : share.show_photos;
}

/** Whether it shows now: the URL override if any, else the default. */
export function isShown(
  params: URLSearchParams,
  source: PeopleSource,
  kind: PeopleKind,
  shares: IncomingShare[] | null,
): boolean {
  const t = token(source, kind);
  if (tokens(params, SHOW_PARAM).has(t)) return true;
  if (tokens(params, HIDE_PARAM).has(t)) return false;
  return defaultShown(source, kind, shares);
}

/** The params with one switch set; back to the default drops its override. */
export function withShown(
  params: URLSearchParams,
  source: PeopleSource,
  kind: PeopleKind,
  shown: boolean,
  shares: IncomingShare[] | null,
): URLSearchParams {
  const next = new URLSearchParams(params);
  const t = token(source, kind);
  const hide = tokens(params, HIDE_PARAM);
  const show = tokens(params, SHOW_PARAM);
  hide.delete(t);
  show.delete(t);
  if (shown !== defaultShown(source, kind, shares)) (shown ? show : hide).add(t);
  for (const [name, set] of [[HIDE_PARAM, hide], [SHOW_PARAM, show]] as const) {
    if (set.size > 0) next.set(name, [...set].join(','));
    else next.delete(name);
  }
  return next;
}

/** The params without any people overrides. */
export function withoutPeopleOverrides(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  next.delete(HIDE_PARAM);
  next.delete(SHOW_PARAM);
  return next;
}

/** Overrides that actually change something (ignores stale ids and no-ops). */
export function activeOverrides(
  params: URLSearchParams,
  shares: IncomingShare[] | null,
): { source: PeopleSource; kind: PeopleKind; shown: boolean }[] {
  const out: { source: PeopleSource; kind: PeopleKind; shown: boolean }[] = [];
  const sources: PeopleSource[] = ['me', ...(shares ?? []).map((s) => s.owner.id)];
  for (const source of sources) {
    for (const kind of ['checkins', 'photos'] as const) {
      if (!offered(source, kind, shares)) continue;
      const shown = isShown(params, source, kind, shares);
      if (shown !== defaultShown(source, kind, shares)) out.push({ source, kind, shown });
    }
  }
  return out;
}

/** Whether the switch exists at all (they share any check-ins / their photos). */
export function offered(source: PeopleSource, kind: PeopleKind, shares: IncomingShare[] | null): boolean {
  if (source === 'me') return true;
  const share = (shares ?? []).find((s) => s.owner.id === source);
  if (!share) return false;
  return kind === 'checkins' ? share.all_types || share.checkin_types.length > 0 : share.share_immich;
}
