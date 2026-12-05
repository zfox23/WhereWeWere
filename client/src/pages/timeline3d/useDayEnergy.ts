/**
 * Day energy scores around the camera, loaded four weeks at a time, as a
 * smooth curve for the track's shape.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { daySummaries } from '../../api/client';
import { DAY_MS } from './timeScale';
import { energyCurve, type EnergyFn } from './energy';

const BLOCK_DAYS = 28;
const BLOCK_MS = BLOCK_DAYS * DAY_MS;

function isoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Returns null until the first scores arrive (the track stays neutral). */
export function useDayEnergy(range: { from: number; to: number } | null): EnergyFn | null {
  const scores = useRef(new Map<string, number | null>());
  const requested = useRef(new Set<number>());
  const [version, setVersion] = useState(0);

  const first = range ? Math.floor((range.from - DAY_MS) / BLOCK_MS) : 0;
  const last = range ? Math.floor((Math.min(range.to, Date.now()) + DAY_MS) / BLOCK_MS) : -1;

  useEffect(() => {
    for (let k = last; k >= first; k--) {
      if (requested.current.has(k)) continue;
      requested.current.add(k);
      // A day of padding each side, so softening at the block's edges has neighbours.
      const from = isoDate(k * BLOCK_MS - DAY_MS);
      const to = isoDate(Math.min((k + 1) * BLOCK_MS, Date.now() + DAY_MS));
      daySummaries
        .energy(from, to)
        .then(({ days }) => {
          for (const [date, day] of Object.entries(days)) scores.current.set(date, day.score);
          setVersion((v) => v + 1);
        })
        .catch(() => requested.current.delete(k));
    }
  }, [first, last]);

  return useMemo(
    () => (version > 0 ? energyCurve(new Map(scores.current)) : null),
    [version],
  );
}
