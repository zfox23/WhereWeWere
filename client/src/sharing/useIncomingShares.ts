/**
 * Shares other people gave you, kept in one place so Settings, Home and the
 * 3D timeline agree. Loaded once per page load (a sign-out reloads the page,
 * so it never outlives the account) and refreshed after any change.
 */

import { useCallback, useEffect, useState } from 'react';
import { sharing, type IncomingShare } from '../api/client';

let cache: IncomingShare[] | null = null;
let inflight: Promise<IncomingShare[]> | null = null;
const listeners = new Set<(shares: IncomingShare[]) => void>();

function publish(shares: IncomingShare[]) {
  cache = shares;
  for (const l of listeners) l(shares);
}

/** Fetch the shares again and tell every user of the hook. */
export function refreshIncomingShares(): Promise<IncomingShare[]> {
  if (inflight) return inflight;
  let request: ReturnType<typeof sharing.list>;
  try {
    request = sharing.list();
  } catch (err) {
    // No sharing API (e.g. a test's stand-in for the client): nobody shares.
    return Promise.reject(err);
  }
  inflight = request
    .then((data) => {
      const incoming = Array.isArray(data?.incoming) ? data.incoming : [];
      publish(incoming);
      return incoming;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Replace the cached list (e.g. Settings already has the fresh one). */
export function setIncomingShares(shares: IncomingShare[]) {
  publish(shares);
}

export interface IncomingSharesState {
  /** null until loaded. */
  shares: IncomingShare[] | null;
  /** Change what of one person's data you show; updates everyone at once. */
  setView: (shareId: string, prefs: { show_checkins?: boolean; show_photos?: boolean }) => Promise<void>;
}

export function useIncomingShares(): IncomingSharesState {
  const [shares, setShares] = useState<IncomingShare[] | null>(cache);

  useEffect(() => {
    listeners.add(setShares);
    if (cache === null) refreshIncomingShares().catch(() => publish([]));
    else setShares(cache);
    return () => {
      listeners.delete(setShares);
    };
  }, []);

  const setView = useCallback(async (shareId: string, prefs: { show_checkins?: boolean; show_photos?: boolean }) => {
    // Optimistic: the toggle flips at once; a failure puts it back.
    const before = cache;
    if (before) publish(before.map((s) => (s.id === shareId ? { ...s, ...prefs } : s)));
    try {
      await sharing.setView(shareId, prefs);
    } catch (err) {
      if (before) publish(before);
      throw err;
    }
  }, []);

  return { shares, setView };
}

/** The people whose check-ins you've chosen to show. */
export function shownCheckinOwners(shares: IncomingShare[] | null): IncomingShare[] {
  return (shares ?? []).filter((s) => s.show_checkins && (s.all_types || s.checkin_types.length > 0));
}

/** The people whose photos you've chosen to show. */
export function shownPhotoOwners(shares: IncomingShare[] | null): IncomingShare[] {
  return (shares ?? []).filter((s) => s.show_photos && s.share_immich);
}
