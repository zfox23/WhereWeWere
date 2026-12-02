import { useEffect, useState } from 'react';
import { settings } from '../../../client/src/api/client';
import type { DistanceUnit } from '../../location/ui/geo';

/** The user's distance unit preference (metric until loaded). */
export function useDistanceUnit(): DistanceUnit {
  const [unit, setUnit] = useState<DistanceUnit>('metric');
  useEffect(() => {
    settings
      .get()
      .then((s) => {
        if (s.distance_unit === 'metric' || s.distance_unit === 'imperial') setUnit(s.distance_unit);
      })
      .catch(() => {});
  }, []);
  return unit;
}

/** "1h 5m" / "42m" for a number of seconds. */
export function formatDurationSeconds(totalSeconds: number): string {
  const totalMinutes = Math.max(0, Math.round(totalSeconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}
