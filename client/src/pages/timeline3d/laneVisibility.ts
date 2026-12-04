/**
 * Which lanes the 3D timeline shows, remembered on this device.
 */

import { useCallback, useState } from 'react';

const STORAGE_KEY = 'timeline3d.hiddenLanes';

function load(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const ids = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function save(hidden: Set<string>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...hidden]));
  } catch {
    // Private mode or storage full: the choice lasts for this visit only.
  }
}

export interface LaneVisibility {
  hidden: Set<string>;
  /** Flip one lane (the legend). Hiding the last shown lane shows them all again. */
  toggle: (id: string) => void;
  /** Filter chip semantics, like Home: from "all", a chip shows only that lane. */
  select: (id: string) => void;
  showAll: () => void;
  invert: () => void;
}

/** `ids` are the lanes the filter chips cover (the check-in types). */
export function useLaneVisibility(allIds: string[], chipIds: string[]): LaneVisibility {
  const [hidden, setHidden] = useState<Set<string>>(load);

  const update = useCallback(
    (next: Set<string>) => {
      // Never hide everything: that would be an empty screen.
      const result = allIds.every((id) => next.has(id)) ? new Set<string>() : next;
      save(result);
      setHidden(result);
    },
    [allIds],
  );

  const toggle = useCallback(
    (id: string) => {
      const next = new Set(hidden);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      update(next);
    },
    [hidden, update],
  );

  const select = useCallback(
    (id: string) => {
      const allChipsShown = chipIds.every((c) => !hidden.has(c));
      if (allChipsShown) {
        // Show only this type (extra lanes such as heart rate stay as they are).
        update(new Set([...hidden, ...chipIds.filter((c) => c !== id)]));
        return;
      }
      const next = new Set(hidden);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      // Deselecting the last chip goes back to all of them.
      if (chipIds.every((c) => next.has(c))) for (const c of chipIds) next.delete(c);
      update(next);
    },
    [hidden, chipIds, update],
  );

  const showAll = useCallback(() => {
    update(new Set([...hidden].filter((id) => !chipIds.includes(id))));
  }, [hidden, chipIds, update]);

  const invert = useCallback(() => {
    const next = new Set([...hidden].filter((id) => !chipIds.includes(id)));
    for (const c of chipIds) if (!hidden.has(c)) next.add(c);
    if (chipIds.every((c) => next.has(c))) return;
    update(next);
  }, [hidden, chipIds, update]);

  return { hidden, toggle, select, showAll, invert };
}
