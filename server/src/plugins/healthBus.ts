/**
 * Health bus: how plugins share health data without reading each other's
 * tables.
 *
 * - The plugin that receives health records (the health plugin's Health
 *   Connect webhook) hands them on with {@link dispatchHealthRecords}; every
 *   plugin declaring a `healthRecords` hook gets the payload keys it asked
 *   for (e.g. sleep takes 'sleep' sessions with their stages).
 * - A plugin that stores health series declares `healthSeries`; others read
 *   them with {@link getHeartRateSeries} (e.g. heart rate during a night).
 */

import type { HealthRecordBatch, HealthSeriesPoint } from 'wwp-shared';
import { allPlugins } from './registry';

/**
 * Hand a batch to every consumer that declared one of its keys. A consumer
 * failing is logged and never stops the others (or the sender).
 */
export async function dispatchHealthRecords(userId: string, batch: HealthRecordBatch): Promise<void> {
  for (const plugin of allPlugins()) {
    const hook = plugin.server.healthRecords;
    if (!hook) continue;
    const wanted = new Set(hook.types);
    const records: HealthRecordBatch['records'] = {};
    for (const [key, rows] of Object.entries(batch.records)) {
      if (wanted.has(key) && rows.length > 0) records[key] = rows;
    }
    const deleted = batch.deleted.filter((d) => wanted.has(d.type));
    if (Object.keys(records).length === 0 && deleted.length === 0) continue;
    try {
      await hook.ingest(userId, { records, deleted });
    } catch (err) {
      console.error(`Health bus: plugin "${plugin.id}" failed to ingest records:`, err);
    }
  }
}

/** True when some plugin provides health series. */
export function hasHealthSeriesProvider(): boolean {
  return allPlugins().some((plugin) => plugin.server.healthSeries);
}

/**
 * Heart rate between two moments in `stepMinutes` windows, from the first
 * provider; empty when no plugin provides it.
 */
export async function getHeartRateSeries(
  userId: string,
  from: Date,
  to: Date,
  stepMinutes = 5,
): Promise<HealthSeriesPoint[]> {
  const provider = allPlugins().find((plugin) => plugin.server.healthSeries)?.server.healthSeries;
  if (!provider) return [];
  return provider.heartRate(userId, from, to, stepMinutes);
}
