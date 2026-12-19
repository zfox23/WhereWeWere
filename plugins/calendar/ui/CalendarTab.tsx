/**
 * Profile > Calendar: how many calendars, what's coming this week, and how
 * often plans were kept lately (attendance worked out from check-ins).
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import type { PluginProfileTabProps } from 'wwp-shared';
import { calendarApi, type CalendarStats } from './api';

const CARD =
  'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-5';

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className={CARD}>
      <div className="text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-100">{value}</div>
      <div className="text-xs text-gray-500 dark:text-gray-400">{label}</div>
    </div>
  );
}

export function CalendarTab(_props: PluginProfileTabProps) {
  const [stats, setStats] = useState<CalendarStats | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    calendarApi.stats().then(setStats).catch(() => setError(true));
  }, []);

  if (error) return <p className="text-sm text-red-600">Could not load your calendar stats.</p>;
  if (!stats) return <Loader2 className="animate-spin text-primary-600" size={24} />;

  if (stats.calendars === 0) {
    return (
      <div className={`${CARD} text-sm text-gray-600 dark:text-gray-300`}>
        No calendars yet.{' '}
        <Link to="/settings?tab=plugin:calendar" className="font-medium text-primary-600 dark:text-primary-400">
          Add one in Settings
        </Link>{' '}
        to see upcoming events on Home and use them in My Future.
      </div>
    );
  }

  const known = stats.past_90.attended + stats.past_90.missed;
  const kept = known > 0 ? `${Math.round((stats.past_90.attended / known) * 100)}%` : '—';

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat value={String(stats.calendars)} label={stats.calendars === 1 ? 'calendar' : 'calendars'} />
        <Stat value={String(stats.upcoming_week)} label="events in the next 7 days" />
        <Stat value={String(stats.past_90.planned)} label="events in the last 90 days" />
        <Stat value={kept} label="plans kept (where known)" />
      </div>
      {stats.top_series.length > 0 && (
        <div className={`${CARD} space-y-2`}>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Repeating events, last 6 months</h3>
          <ul className="space-y-1.5">
            {stats.top_series.map((s) => (
              <li key={s.title} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate text-gray-700 dark:text-gray-200">{s.title || 'Untitled'}</span>
                <span className="shrink-0 tabular-nums text-xs text-gray-500 dark:text-gray-400">
                  went {s.attended} of {s.planned}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
