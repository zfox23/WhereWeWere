/**
 * Loads check-ins for the 3D timeline a week at a time around the camera.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { timeline as timelineApi } from '../../api/client';
import type { TimelineItem } from '../../types';
import { windowDateParams, windowKey, windowsToEvict, windowsToLoad } from './windows';

/** The API's per-request cap. */
const PAGE_LIMIT = 500;
/** Pages per window at most (a very busy week). */
const MAX_PAGES = 8;

async function fetchWindow(key: number, filters: Record<string, string>): Promise<TimelineItem[]> {
  const { from, to } = windowDateParams(key);
  const out: TimelineItem[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const rows = (await timelineApi.list({
      ...filters,
      from,
      to,
      limit: String(PAGE_LIMIT),
      offset: String(page * PAGE_LIMIT),
    })) as TimelineItem[];
    out.push(...rows);
    if (rows.length < PAGE_LIMIT) break;
  }
  return out;
}

export interface TimelineWindows {
  items: TimelineItem[];
  loading: boolean;
  error: string | null;
  /** Tell the loader where the camera is; loads and drops windows as needed. */
  setCamera: (cameraMs: number, aheadMs: number, behindMs: number) => void;
  /** Reload the window holding now (after a check-in, or on refocus). */
  refreshNewest: () => void;
}

/**
 * `filters` are timeline query params (search, companion, plugin filters).
 * Changing them starts over.
 */
export function useTimelineWindows(filters: Record<string, string>): TimelineWindows {
  const filterKey = JSON.stringify(filters);
  const [windows, setWindows] = useState<Map<number, TimelineItem[]>>(new Map());
  const [pending, setPending] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const requested = useRef(new Set<number>());
  const generation = useRef(0);
  const lastCamera = useRef<{ cameraMs: number; aheadMs: number; behindMs: number } | null>(null);
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  const load = useCallback((keys: number[], force = false) => {
    const gen = generation.current;
    for (const key of keys) {
      if (!force && requested.current.has(key)) continue;
      requested.current.add(key);
      setPending((n) => n + 1);
      fetchWindow(key, filtersRef.current)
        .then((rows) => {
          if (gen !== generation.current) return;
          setError(null);
          setWindows((prev) => new Map(prev).set(key, rows));
        })
        .catch((err: unknown) => {
          if (gen !== generation.current) return;
          requested.current.delete(key);
          setError(err instanceof Error ? err.message : 'Failed to load the timeline');
        })
        .finally(() => setPending((n) => Math.max(0, n - 1)));
    }
  }, []);

  const setCamera = useCallback(
    (cameraMs: number, aheadMs: number, behindMs: number) => {
      lastCamera.current = { cameraMs, aheadMs, behindMs };
      const wanted = windowsToLoad(cameraMs, aheadMs, behindMs, Date.now());
      load(wanted);
      const evict = windowsToEvict(requested.current, wanted);
      if (evict.length > 0) {
        for (const k of evict) requested.current.delete(k);
        setWindows((prev) => {
          const next = new Map(prev);
          for (const k of evict) next.delete(k);
          return next;
        });
      }
    },
    [load],
  );

  const refreshNewest = useCallback(() => {
    load([windowKey(Date.now())], true);
  }, [load]);

  // New filters: drop everything and load again around the camera.
  useEffect(() => {
    generation.current++;
    requested.current.clear();
    setWindows(new Map());
    setPending(0);
    const cam = lastCamera.current;
    if (cam) setCamera(cam.cameraMs, cam.aheadMs, cam.behindMs);
  }, [filterKey, setCamera]);

  const items = useMemo(() => {
    const seen = new Map<string, TimelineItem>();
    for (const rows of windows.values()) for (const row of rows) seen.set(`${row.type}:${row.id}`, row);
    return [...seen.values()];
  }, [windows]);

  return { items, loading: pending > 0, error, setCamera, refreshNewest };
}
