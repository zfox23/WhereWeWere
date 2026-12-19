/**
 * Health plugin — choosing which step buckets the day summary's hourly chart
 * shows (pure; no database).
 */

/** One stored step bucket and the apps that wrote it. */
export interface StepBucket {
  at: string;
  timezone: string;
  total: number;
  sources: string[];
}

/**
 * The step buckets the hourly chart can trust. Apps write steps at very
 * different detail: the phone's step counter in records of a few minutes,
 * Samsung Health sometimes as one record for the whole day. Life Dashboard
 * puts a record wholly in the bucket it starts in and does not remove
 * duplicates between apps, so that day-long record piles up at midnight on
 * top of steps the phone also counted. Keep only the app with the most
 * buckets (the finest detail). A bucket mixing it with another app stays,
 * as it can't be split; buckets with no recorded app stay too.
 */
export function fromDetailedSource(buckets: StepBucket[]): StepBucket[] {
  const counts = new Map<string, number>();
  for (const b of buckets) for (const s of new Set(b.sources)) counts.set(s, (counts.get(s) ?? 0) + 1);
  if (counts.size <= 1) return buckets;
  const [best] = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return buckets.filter((b) => b.sources.length === 0 || b.sources.includes(best));
}

/** Says how much of the day's steps the hourly bars hold, when clearly short of it. */
export function coverageNote(shown: number, daySteps: number | null): string | undefined {
  if (daySteps == null || daySteps <= 0 || shown >= daySteps * 0.95) return undefined;
  const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
  return `These hours hold ${fmt(shown)} of the day's ${fmt(daySteps)} steps. The rest came in as a single daily count, with no times.`;
}
