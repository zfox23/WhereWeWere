/**
 * Who you were with at a moment, from what people share with you (see the
 * server's /sharing/together-at): for suggesting companions on a check-in.
 */

import { useEffect, useState } from 'react';
import { sharing, type SharePerson } from '../api/client';
import { useIncomingShares } from './useIncomingShares';

export interface TogetherAtPerson {
  owner: SharePerson;
  place: string | null;
}

const cache = new Map<string, TogetherAtPerson[]>();
/** Wait this long after the time or place stops changing (typing a time). */
const DEBOUNCE_MS = 500;

/**
 * `at`: the check-in's time (ISO or ms; nothing to look up when missing or
 * invalid). `coords`: where you are then, for a check-in being written.
 */
export function useTogetherAt(at: string | number | null | undefined, coords?: { lat: number; lng: number } | null): TogetherAtPerson[] {
  const ms = typeof at === 'number' ? at : at ? Date.parse(at) : Number.NaN;
  // A minute is fine enough, and keeps the cache useful.
  const minute = Number.isFinite(ms) ? Math.round(ms / 60_000) * 60_000 : null;
  const key = minute === null ? null : `${minute}|${coords ? `${coords.lat.toFixed(4)},${coords.lng.toFixed(4)}` : ''}`;
  const [people, setPeople] = useState<TogetherAtPerson[]>(() => (key ? cache.get(key) ?? [] : []));
  // Only worth asking when someone shares with you.
  const { shares } = useIncomingShares();
  const anyone = (shares?.length ?? 0) > 0;

  useEffect(() => {
    if (!key || minute === null || !anyone) {
      setPeople([]);
      return;
    }
    const hit = cache.get(key);
    if (hit) {
      setPeople(hit);
      return;
    }
    let live = true;
    const timer = window.setTimeout(() => {
      let request: ReturnType<typeof sharing.togetherAt>;
      try {
        request = sharing.togetherAt(minute, coords);
      } catch {
        return;
      }
      request
        .then(({ people: found }) => {
          const list = (found ?? []).map((p) => ({ owner: p.owner, place: p.place }));
          cache.set(key, list);
          if (live) setPeople(list);
        })
        .catch(() => {
          if (live) setPeople([]);
        });
    }, DEBOUNCE_MS);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
    // coords is folded into key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, anyone]);

  return people;
}
