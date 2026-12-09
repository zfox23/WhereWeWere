/**
 * Loads how close the focused person was to each other person on the 3D
 * view, a week at a time around the camera (see proximity.ts).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sharing, type Proximity } from '../../api/client';
import { mergeProximity, type PairProximity } from './proximity';
import { windowKey, windowRange } from './windows';

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export interface ProximityState {
  /** Bumps when new data arrives. */
  version: number;
  /** What's loaded for the focused person and `other` (null until something is). */
  pair: (other: string) => PairProximity | null;
  /** For the debug readout: what's been loaded for the pair, and what the server could compare. */
  info: (other: string) => { windows: number; failed: number; sources: Proximity['sources'] | null };
  /** Bumps on every response, empty ones too (for the debug readout only). */
  loadedTick: number;
}

export function useProximity(focus: string | null, others: string[], range: { from: number; to: number } | null): ProximityState {
  const loaded = useRef(new Map<string, Map<number, Proximity>>());
  const requested = useRef(new Set<string>());
  const merged = useRef(new Map<string, PairProximity>());
  const failures = useRef(new Map<string, number>());
  const [version, setVersion] = useState(0);
  const [loadedTick, setLoadedTick] = useState(0);
  const othersKey = others.join(',');

  const firstKey = range ? windowKey(range.from) - 1 : 0;
  const lastKey = range ? windowKey(Math.min(range.to, Date.now())) : -1;

  useEffect(() => {
    if (!focus || !range) return;
    for (const other of others) {
      if (other === focus) continue;
      const pk = pairKey(focus, other);
      for (let k = lastKey; k >= firstKey; k--) {
        const req = `${pk}#${k}`;
        if (requested.current.has(req)) continue;
        requested.current.add(req);
        const { start, end } = windowRange(k);
        sharing
          .proximity(focus, other, start, end)
          .then((p) => {
            let windows = loaded.current.get(pk);
            if (!windows) loaded.current.set(pk, (windows = new Map()));
            windows.set(k, p);
            merged.current.delete(pk);
            setLoadedTick((n) => n + 1);
            if (p.samples.length || p.together.length) setVersion((v) => v + 1);
          })
          .catch((err) => {
            requested.current.delete(req);
            failures.current.set(pk, (failures.current.get(pk) ?? 0) + 1);
            console.warn('[proximity] window failed', { focus, other, window: k, err });
          });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, othersKey, firstKey, lastKey]);

  const pair = useCallback(
    (other: string) => {
      if (!focus) return null;
      const pk = pairKey(focus, other);
      const hit = merged.current.get(pk);
      if (hit) return hit;
      const windows = loaded.current.get(pk);
      if (!windows) return null;
      const result = mergeProximity([...windows.values()]);
      merged.current.set(pk, result);
      return result;
    },
    // A new version means new data: hand out a new function so users recompute.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [focus, version],
  );

  const info = useCallback(
    (other: string) => {
      if (!focus) return { windows: 0, failed: 0, sources: null };
      const pk = pairKey(focus, other);
      const windows = loaded.current.get(pk);
      const last = windows ? [...windows.values()].at(-1) : undefined;
      return { windows: windows?.size ?? 0, failed: failures.current.get(pk) ?? 0, sources: last?.sources ?? null };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [focus, loadedTick],
  );

  return useMemo(() => ({ version, pair, info, loadedTick }), [version, pair, info, loadedTick]);
}
