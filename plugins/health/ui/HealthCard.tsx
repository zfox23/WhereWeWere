/**
 * Health timeline card: one workout from the watch / phone.
 */

import { Link, useLocation } from 'react-router-dom';
import { Clock, Dumbbell, Flame } from 'lucide-react';
import type { CheckinCardProps } from 'wwp-shared';
import { CardShell } from '../../../client/src/components/checkin-card/CardShell';
import { TimestampLink } from '../../../client/src/components/checkin-card/TimestampLink';
import { formatDistance } from '../../location/ui/geo';
import { workoutLabel } from '../services/format';
import { formatDurationSeconds, useDistanceUnit } from './useDistanceUnit';

interface WorkoutData {
  name?: string | null;
  title?: string | null;
  started_at?: string | null;
  ended_at?: string | null;
  duration_s?: number | null;
  kcal?: number | null;
  meters?: number | null;
}

export function HealthCard({ item, compact = false }: CheckinCardProps) {
  const { pathname } = useLocation();
  const unit = useDistanceUnit();
  const data = (item.data ?? {}) as WorkoutData;
  const label = workoutLabel(data);
  const startedAt = data.started_at || item.checked_in_at;
  const timezone = item.timezone || 'UTC';
  const seconds = data.duration_s ?? (data.ended_at ? (Date.parse(data.ended_at) - Date.parse(startedAt)) / 1000 : 0);
  const href = `/health/workouts/${item.id}`;
  const meters = Number(data.meters || 0);
  const kcal = Number(data.kcal || 0);

  if (compact) {
    return (
      <CardShell compact>
        <div className="flex items-center gap-2 min-w-0">
          <Dumbbell size={14} className="text-teal-500 shrink-0" />
          <Link to={href} className="text-sm font-semibold text-teal-700 dark:text-teal-300 truncate">
            {label}
          </Link>
          {meters > 0 && (
            <span className="hidden sm:inline text-xs text-gray-500 dark:text-gray-400 truncate">· {formatDistance(meters, unit)}</span>
          )}
          <span className="ml-auto inline-flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400 shrink-0">
            <Clock size={12} />
            {formatDurationSeconds(seconds)}
          </span>
        </div>
      </CardShell>
    );
  }

  return (
    <CardShell>
      <div className="flex items-center gap-2 flex-wrap">
        <Dumbbell size={16} className="text-teal-500 shrink-0" />
        <Link to={href} className="text-base font-semibold text-teal-700 dark:text-teal-300 hover:text-teal-600 dark:hover:text-teal-200 transition-colors">
          {label}
        </Link>
      </div>
      <div className="mt-2 flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
        <span className="inline-flex items-center gap-1">
          <Clock size={12} />
          {formatDurationSeconds(seconds)}
        </span>
        {meters > 0 && <span className="font-medium">{formatDistance(meters, unit)}</span>}
        {kcal > 0 && (
          <span className="inline-flex items-center gap-1">
            <Flame size={12} />
            {Math.round(kcal)} kcal
          </span>
        )}
      </div>
      <TimestampLink to={href} checkedInAt={startedAt} timezone={timezone} mode={pathname === '/' ? 'time' : 'full'} />
    </CardShell>
  );
}
