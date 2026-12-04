/**
 * Merging moments that would overlap on a lane into one cluster gem.
 *
 * Two moments in the same lane closer together than `gapMs` (about one gem
 * length at the current zoom) join the same cluster. Spans are never
 * clustered.
 */

export interface Clusterable {
  key: string;
  type: string;
  start: number;
}

export interface Cluster<T extends Clusterable> {
  /** Lane (plugin id). */
  type: string;
  /** Where the gem sits: the middle of the members' times. */
  at: number;
  members: T[];
}

export function clusterMoments<T extends Clusterable>(items: T[], gapMs: number): Cluster<T>[] {
  const byLane = new Map<string, T[]>();
  for (const item of items) {
    const list = byLane.get(item.type);
    if (list) list.push(item);
    else byLane.set(item.type, [item]);
  }
  const out: Cluster<T>[] = [];
  for (const [type, list] of byLane) {
    list.sort((a, b) => a.start - b.start);
    let current: T[] = [];
    const flush = () => {
      if (current.length === 0) return;
      const at = (current[0].start + current[current.length - 1].start) / 2;
      out.push({ type, at, members: current });
      current = [];
    };
    for (const item of list) {
      // Compare with the cluster's first member, so a long chain of items
      // each a little apart doesn't merge into one huge cluster.
      if (current.length > 0 && item.start - current[0].start > gapMs) flush();
      current.push(item);
    }
    flush();
  }
  return out;
}
