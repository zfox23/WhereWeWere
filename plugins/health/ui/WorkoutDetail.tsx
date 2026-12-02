/**
 * Workout detail page: what the watch recorded, with heart rate through it.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CalendarDays, Clock, Dumbbell, Flame, HeartPulse, Loader2, Route, Smartphone } from 'lucide-react';
import type { CheckInDetailProps } from 'wwp-shared';
import { BackButton } from '../../../client/src/components/BackButton';
import { TimeSeriesChart } from '../../../client/src/components/charts/TimeSeriesChart';
import { formatDate, localDateKey } from '../../../client/src/utils/checkin';
import { usePageTitle } from '../../../client/src/utils/pageTitle';
import { formatDistance } from '../../location/ui/geo';
import { sourceName } from '../services/format';
import { health, type Workout } from './api';
import { formatDurationSeconds, useDistanceUnit } from './useDistanceUnit';

const CARD = 'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6';
const HR_COLOR = '#ef4444';

export default function WorkoutDetail({ id }: CheckInDetailProps) {
  const [workout, setWorkout] = useState<Workout | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const unit = useDistanceUnit();
  usePageTitle(workout ? workout.label : 'Workout');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    health
      .workout(id)
      .then(setWorkout)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load the workout'))
      .finally(() => setLoading(false));
  }, [id]);

  const hrStats = useMemo(() => {
    const pts = workout?.heart_rate ?? [];
    if (pts.length === 0) return null;
    return {
      avg: Math.round(pts.reduce((sum, p) => sum + p.avg, 0) / pts.length),
      max: Math.round(Math.max(...pts.map((p) => p.max))),
    };
  }, [workout]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="animate-spin text-primary-600" size={32} />
      </div>
    );
  }

  if (error || !workout) {
    return (
      <div className="text-center py-20">
        <AlertCircle size={40} className="mx-auto text-red-400 mb-3" />
        <p className="text-red-600 mb-4">{error || 'Workout not found'}</p>
        <Link to="/" className="text-primary-600 hover:text-primary-700 font-medium">Back to Home</Link>
      </div>
    );
  }

  const seconds = workout.duration_s ?? (Date.parse(workout.ended_at) - Date.parse(workout.started_at)) / 1000;
  const day = localDateKey(workout.started_at, workout.timezone);
  const source = sourceName(workout.source);

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <BackButton />

      <div className={`${CARD} space-y-4`}>
        <div className="flex items-center gap-2 flex-wrap">
          <Dumbbell size={20} className="text-teal-500 shrink-0" />
          <h1 className="text-xl font-bold text-teal-700 dark:text-teal-300">{workout.label}</h1>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Fact icon={Clock} label="Duration" value={formatDurationSeconds(seconds)} />
          {workout.meters != null && workout.meters > 0 && <Fact icon={Route} label="Distance" value={formatDistance(workout.meters, unit)} />}
          {workout.kcal != null && workout.kcal > 0 && <Fact icon={Flame} label="Calories" value={`${Math.round(workout.kcal)} kcal`} />}
          {hrStats && <Fact icon={HeartPulse} label="Heart rate" value={`${hrStats.avg} avg · ${hrStats.max} max`} />}
        </div>

        <div className="space-y-2 text-sm text-gray-500 dark:text-gray-400">
          <div className="flex items-center gap-2">
            <Clock size={14} />
            <span>
              <time dateTime={workout.started_at}>{formatDate(workout.started_at, workout.timezone)}</time>
            </span>
            <Link
              to={`/summary/${day}`}
              aria-label="View this day's summary"
              title="View this day's summary"
              className="inline-flex items-center justify-center rounded-md p-1 text-gray-500 hover:text-primary-600 dark:text-gray-400 dark:hover:text-primary-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            >
              <CalendarDays size={14} />
            </Link>
          </div>
          {source && (
            <div className="flex items-center gap-2">
              <Smartphone size={14} />
              <span>Recorded by {source}</span>
            </div>
          )}
        </div>
      </div>

      {workout.heart_rate.length > 0 && (
        <div className={`${CARD} space-y-2`}>
          <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-2">
            <HeartPulse size={16} className="text-red-500" /> Heart rate
          </h2>
          <TimeSeriesChart
            points={workout.heart_rate.map((p) => ({ at: p.at, value: p.avg, min: p.min, max: p.max }))}
            from={workout.started_at}
            to={workout.ended_at}
            timezone={workout.timezone}
            color={HR_COLOR}
            gapMinutes={10}
            unit="bpm"
            label="Heart rate"
          />
        </div>
      )}
    </div>
  );
}

function Fact({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="rounded-xl bg-gray-50 dark:bg-gray-800/60 px-3 py-2">
      <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-gray-500 dark:text-gray-400">
        <Icon size={12} /> {label}
      </div>
      <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">{value}</div>
    </div>
  );
}
