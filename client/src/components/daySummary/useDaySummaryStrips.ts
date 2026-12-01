import { useEffect, useRef, useState } from 'react';
import { daySummaries, type DaySummaryStrip } from '../../api/client';

/** Most dates per request (the server caps a batch at 200). */
const BATCH = 100;

/**
 * Strip data (per-plugin stats + saved one-liner) for each date shown on the
 * timeline. Each date is requested once per mount; failed dates are retried
 * the next time the date list changes.
 */
export function useDaySummaryStrips(dates: string[]): Record<string, DaySummaryStrip> {
  const [strips, setStrips] = useState<Record<string, DaySummaryStrip>>({});
  const requested = useRef<Set<string>>(new Set());
  const key = dates.join(',');

  useEffect(() => {
    const fresh = (key ? key.split(',') : []).filter((d) => !requested.current.has(d));
    if (fresh.length === 0) return;
    fresh.forEach((d) => requested.current.add(d));
    for (let i = 0; i < fresh.length; i += BATCH) {
      const batch = fresh.slice(i, i + BATCH);
      daySummaries
        .forDates(batch)
        .then(({ days }) => setStrips((prev) => ({ ...prev, ...days })))
        .catch(() => batch.forEach((d) => requested.current.delete(d)));
    }
  }, [key]);

  return strips;
}
