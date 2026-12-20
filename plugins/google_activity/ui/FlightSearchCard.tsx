/**
 * Google Activity timeline card: one Google Flights search.
 */

import { Link, useLocation } from 'react-router-dom';
import { Plane } from 'lucide-react';
import type { CheckinCardProps } from 'wwp-shared';
import { CardShell } from '../../../client/src/components/checkin-card/CardShell';
import { TimestampLink } from '../../../client/src/components/checkin-card/TimestampLink';

interface SearchData {
  title?: string | null;
  summary?: string | null;
  trip?: string | null;
}

const TRIP_LABEL: Record<string, string> = {
  round_trip: 'Round trip',
  one_way: 'One way',
  multi_city: 'Multi-city',
};

export function FlightSearchCard({ item, compact = false }: CheckinCardProps) {
  const { pathname } = useLocation();
  const data = (item.data ?? {}) as SearchData;
  const label = data.summary || data.title || 'Flight search';
  const href = `/google-activity/${item.id}`;
  const trip = data.trip ? TRIP_LABEL[data.trip] : null;

  if (compact) {
    return (
      <CardShell compact>
        <div className="flex items-center gap-2 min-w-0">
          <Plane size={14} className="text-blue-500 shrink-0" />
          <Link to={href} className="text-sm font-semibold text-blue-700 dark:text-blue-300 truncate">
            {label}
          </Link>
          <span className="ml-auto text-xs text-gray-500 dark:text-gray-400 shrink-0">searched</span>
        </div>
      </CardShell>
    );
  }

  return (
    <CardShell>
      <div className="flex items-center gap-2 flex-wrap">
        <Plane size={16} className="text-blue-500 shrink-0" />
        <span className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">Searched Google Flights</span>
      </div>
      <Link
        to={href}
        className="mt-1 block text-base font-semibold text-blue-700 dark:text-blue-300 hover:text-blue-600 dark:hover:text-blue-200 transition-colors"
      >
        {label}
      </Link>
      {trip && <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">{trip}</div>}
      <TimestampLink to={href} checkedInAt={item.checked_in_at} timezone={item.timezone || 'UTC'} mode={pathname === '/' ? 'time' : 'full'} />
    </CardShell>
  );
}
