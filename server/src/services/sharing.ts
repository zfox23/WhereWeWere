/**
 * Sharing between accounts on one instance (see migration 092_sharing.sql).
 *
 * A share lets its grantee read some of its owner's data: chosen check-in
 * types (or all of them), the owner's Immich library, and/or their imported
 * location history (for proximity only; it's never served). Everything the
 * grantee reads is served by the server acting as the owner, but only
 * through the read-only routes in routes/sharing.ts, each of which checks
 * the share first. A disabled owner or grantee suspends the share.
 */

import { normalizeLaneColors, type LaneColors } from 'wwp-shared';
import { query } from '../db';
import { allPlugins } from '../plugins/registry';
import { isUuid } from './batching';

export interface Share {
  id: string;
  ownerId: string;
  granteeId: string;
  allTypes: boolean;
  checkinTypes: string[];
  shareImmich: boolean;
  shareLocationHistory: boolean;
  showCheckins: boolean;
  showPhotos: boolean;
}

const SHARE_COLUMNS = `s.id, s.owner_id, s.grantee_id, s.all_types, s.checkin_types, s.share_immich,
  s.share_location_history, s.show_checkins, s.show_photos, s.created_at, s.updated_at`;

function toShare(row: any): Share {
  return {
    id: row.id,
    ownerId: row.owner_id,
    granteeId: row.grantee_id,
    allTypes: row.all_types,
    checkinTypes: row.checkin_types ?? [],
    shareImmich: row.share_immich,
    shareLocationHistory: row.share_location_history === true,
    showCheckins: row.show_checkins,
    showPhotos: row.show_photos,
  };
}

/** Both accounts must be active for a share to count. */
const BOTH_ACTIVE = `JOIN users o ON o.id = s.owner_id AND o.disabled_at IS NULL
  JOIN users g ON g.id = s.grantee_id AND g.disabled_at IS NULL`;

/** The live share from `ownerId` to `granteeId`, or null. */
export async function findShare(ownerId: string, granteeId: string): Promise<Share | null> {
  if (!isUuid(ownerId)) return null;
  const result = await query(
    `SELECT ${SHARE_COLUMNS} FROM shares s ${BOTH_ACTIVE}
     WHERE s.owner_id = $1 AND s.grantee_id = $2`,
    [ownerId, granteeId],
  );
  return result.rows[0] ? toShare(result.rows[0]) : null;
}

/** Every known check-in type id. */
export function knownCheckinTypes(): string[] {
  return allPlugins().map((p) => p.id);
}

/** The check-in types a share lets its grantee see (only types that exist). */
export function sharedTypes(share: Pick<Share, 'allTypes' | 'checkinTypes'>): Set<string> {
  const known = knownCheckinTypes();
  if (share.allTypes) return new Set(known);
  return new Set(share.checkinTypes.filter((t) => known.includes(t)));
}

export interface ShareSummaryUser {
  id: string;
  username: string;
  display_name: string | null;
}

export interface OutgoingShare {
  id: string;
  grantee: ShareSummaryUser;
  all_types: boolean;
  checkin_types: string[];
  share_immich: boolean;
  share_location_history: boolean;
  /** Whether the grantee currently has it switched on (read-only for the owner). */
  grantee_showing: boolean;
  /** False while the grantee's account is disabled. */
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface IncomingShare {
  id: string;
  owner: ShareSummaryUser;
  all_types: boolean;
  /** The types actually shared (all known types when all_types). */
  checkin_types: string[];
  share_immich: boolean;
  share_location_history: boolean;
  show_checkins: boolean;
  show_photos: boolean;
  /** The owner's 3D Timeline lane colours. */
  lane_colors: LaneColors;
  created_at: string;
  updated_at: string;
}

/** Shares the user has given (to anyone) and received (from active owners). */
export async function listShares(userId: string): Promise<{ outgoing: OutgoingShare[]; incoming: IncomingShare[] }> {
  const [out, inc] = await Promise.all([
    query(
      `SELECT ${SHARE_COLUMNS}, g.username AS other_username, g.display_name AS other_display_name,
              (g.disabled_at IS NULL) AS other_active
       FROM shares s JOIN users g ON g.id = s.grantee_id
       WHERE s.owner_id = $1
       ORDER BY lower(g.username)`,
      [userId],
    ),
    query(
      `SELECT ${SHARE_COLUMNS}, o.username AS other_username, o.display_name AS other_display_name,
              os.lane_colors AS owner_lane_colors
       FROM shares s ${BOTH_ACTIVE}
       LEFT JOIN user_settings os ON os.user_id = s.owner_id
       WHERE s.grantee_id = $1
       ORDER BY lower(o.username)`,
      [userId],
    ),
  ]);
  return {
    outgoing: out.rows.map((r: any) => ({
      id: r.id,
      grantee: { id: r.grantee_id, username: r.other_username, display_name: r.other_display_name },
      all_types: r.all_types,
      checkin_types: r.checkin_types ?? [],
      share_immich: r.share_immich,
      share_location_history: r.share_location_history === true,
      grantee_showing: r.show_checkins || r.show_photos,
      active: r.other_active,
      created_at: r.created_at,
      updated_at: r.updated_at,
    })),
    incoming: inc.rows.map((r: any) => ({
      id: r.id,
      owner: { id: r.owner_id, username: r.other_username, display_name: r.other_display_name },
      all_types: r.all_types,
      checkin_types: [...sharedTypes(toShare(r))],
      share_immich: r.share_immich,
      share_location_history: r.share_location_history === true,
      show_checkins: r.show_checkins,
      show_photos: r.show_photos,
      // Their 3D Timeline lane colours, so their track looks as they chose.
      lane_colors: normalizeLaneColors(r.owner_lane_colors),
      created_at: r.created_at,
      updated_at: r.updated_at,
    })),
  };
}

export interface ShareInput {
  all_types: boolean;
  checkin_types: string[];
  share_immich: boolean;
  share_location_history: boolean;
}

/** Validate what an owner asks to share; returns an error message or the clean input. */
export function parseShareInput(body: unknown): { error: string } | { value: ShareInput } {
  const b = (body ?? {}) as Record<string, unknown>;
  const allTypes = b.all_types === true;
  const shareImmich = b.share_immich === true;
  const shareHistory = b.share_location_history === true;
  const rawTypes = Array.isArray(b.checkin_types) ? b.checkin_types : [];
  if (!rawTypes.every((t) => typeof t === 'string')) return { error: 'checkin_types must be a list of type ids' };
  const known = knownCheckinTypes();
  const unknown = (rawTypes as string[]).filter((t) => !known.includes(t));
  if (unknown.length > 0) return { error: `Unknown check-in type: ${unknown.join(', ')}` };
  const types = allTypes ? [] : [...new Set(rawTypes as string[])].sort();
  if (!allTypes && types.length === 0 && !shareImmich && !shareHistory) {
    return { error: 'Choose at least one thing to share' };
  }
  return { value: { all_types: allTypes, checkin_types: types, share_immich: shareImmich, share_location_history: shareHistory } };
}

/**
 * Share with the active account called `username` (case-insensitive), or
 * update what's shared with them if a share already exists.
 */
export async function upsertShareByUsername(
  ownerId: string,
  username: string,
  input: ShareInput,
): Promise<{ error: string; status: number } | { id: string; created: boolean }> {
  const found = await query(
    'SELECT id FROM users WHERE lower(username) = lower($1) AND disabled_at IS NULL',
    [username.trim()],
  );
  const granteeId: string | undefined = found.rows[0]?.id;
  if (!granteeId) return { error: 'No active account has that username', status: 404 };
  if (granteeId === ownerId) return { error: "You can't share with yourself", status: 400 };
  const result = await query(
    `INSERT INTO shares (owner_id, grantee_id, all_types, checkin_types, share_immich, share_location_history)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (owner_id, grantee_id) DO UPDATE
       SET all_types = EXCLUDED.all_types, checkin_types = EXCLUDED.checkin_types,
           share_immich = EXCLUDED.share_immich, share_location_history = EXCLUDED.share_location_history,
           updated_at = NOW()
     RETURNING id, (xmax = 0) AS created`,
    [ownerId, granteeId, input.all_types, input.checkin_types, input.share_immich, input.share_location_history],
  );
  return { id: result.rows[0].id, created: result.rows[0].created };
}

export async function updateOutgoingShare(ownerId: string, id: string, input: ShareInput): Promise<boolean> {
  if (!isUuid(id)) return false;
  const result = await query(
    `UPDATE shares SET all_types = $3, checkin_types = $4, share_immich = $5, share_location_history = $6, updated_at = NOW()
     WHERE id = $1 AND owner_id = $2`,
    [id, ownerId, input.all_types, input.checkin_types, input.share_immich, input.share_location_history],
  );
  return (result.rowCount ?? 0) > 0;
}

/** Delete a share the user gave (owner revokes) or received (grantee removes). */
export async function deleteShare(userId: string, id: string, side: 'owner' | 'grantee'): Promise<boolean> {
  if (!isUuid(id)) return false;
  const column = side === 'owner' ? 'owner_id' : 'grantee_id';
  const result = await query(`DELETE FROM shares WHERE id = $1 AND ${column} = $2`, [id, userId]);
  return (result.rowCount ?? 0) > 0;
}

/** The grantee's own choice of what shows on their timelines. */
export async function updateIncomingPrefs(
  granteeId: string,
  id: string,
  prefs: { show_checkins?: boolean; show_photos?: boolean },
): Promise<boolean> {
  if (!isUuid(id)) return false;
  const result = await query(
    `UPDATE shares
     SET show_checkins = COALESCE($3, show_checkins),
         show_photos = COALESCE($4, show_photos)
     WHERE id = $1 AND grantee_id = $2`,
    [id, granteeId, prefs.show_checkins ?? null, prefs.show_photos ?? null],
  );
  return (result.rowCount ?? 0) > 0;
}
