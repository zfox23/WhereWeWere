/**
 * Google Activity entry page: one flight search (or viewed flight) — its
 * legs, the flights it named, a link back to Google Flights, and delete.
 */

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ExternalLink, Loader2, Plane, Sparkles, Trash2 } from 'lucide-react';
import type { CheckInDetailProps } from 'wwp-shared';
import { BackButton } from '../../../client/src/components/BackButton';
import { formatDate, formatTime } from '../../../client/src/utils/checkin';
import { usePageTitle } from '../../../client/src/utils/pageTitle';
import { googleActivity, type ActivityEntry } from './api';

const CARD = 'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6';

const TRIP_LABEL: Record<string, string> = { round_trip: 'Round trip', one_way: 'One way', multi_city: 'Multi-city' };
const CABIN_LABEL: Record<string, string> = {
  economy: 'Economy', premium_economy: 'Premium economy', business: 'Business', first: 'First',
};

function dayLabel(iso: string | null | undefined): string {
  if (!iso) return 'Any date';
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

function placeLabel(place: { type: string; id: string } | null | undefined, names: Record<string, string>): string {
  if (!place) return 'Anywhere';
  if (place.type === 'airport') return place.id;
  return names[place.id] ?? (place.type === 'region' ? 'a region' : 'a city');
}

export default function EntryDetail({ id }: CheckInDetailProps) {
  const navigate = useNavigate();
  const [entry, setEntry] = useState<ActivityEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  usePageTitle(entry?.details.summary ?? 'Flight search');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    googleActivity
      .entry(id)
      .then(setEntry)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, [id]);

  const remove = async () => {
    setDeleting(true);
    try {
      await googleActivity.remove(id);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete');
      setDeleting(false);
      setConfirming(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="animate-spin text-primary-600" size={32} />
      </div>
    );
  }
  if (error || !entry) {
    return (
      <div className="text-center py-20">
        <AlertCircle size={40} className="mx-auto text-red-400 mb-3" />
        <p className="text-red-600 mb-4">{error || 'Not found'}</p>
        <Link to="/" className="text-primary-600 hover:text-primary-700 font-medium">Back to Home</Link>
      </div>
    );
  }

  const d = entry.details;
  // The first leg's places are named in the entry's own words.
  const names: Record<string, string> = {};
  const first = d.legs?.[0];
  if (first?.from && first.from.type !== 'airport' && d.from_name) names[first.from.id] = d.from_name;
  if (first?.to && first.to.type !== 'airport' && d.to_name) names[first.to.id] = d.to_name;
  const facts = [
    d.trip ? TRIP_LABEL[d.trip] : null,
    d.passengers ? `${d.passengers} ${d.passengers === 1 ? 'passenger' : 'passengers'}` : null,
    d.cabin ? CABIN_LABEL[d.cabin] ?? d.cabin : null,
  ].filter(Boolean);

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <BackButton />
      <div className={CARD}>
        <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
          <Plane size={14} className="text-blue-500" />
          {entry.kind === 'view' ? 'Viewed on Google Flights' : 'Searched Google Flights'}
        </div>
        <h1 className="mt-1 text-2xl font-semibold text-gray-900 dark:text-gray-100">{d.summary || entry.title}</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {formatDate(entry.occurred_at, entry.timezone)} at {formatTime(entry.occurred_at, entry.timezone)} · {entry.timezone}
        </p>
        {facts.length > 0 && <p className="mt-2 text-sm text-gray-700 dark:text-gray-300">{facts.join(' · ')}</p>}

        {(d.legs?.length ?? 0) > 0 && (
          <ol className="mt-4 space-y-3">
            {d.legs!.map((leg, i) => (
              <li key={i} className="rounded-xl border border-gray-200 dark:border-gray-700 p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-medium text-gray-900 dark:text-gray-100">
                    {placeLabel(leg.from, names)} → {placeLabel(leg.to, names)}
                  </span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">{dayLabel(leg.date)}</span>
                </div>
                {leg.segments.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-gray-600 dark:text-gray-400">
                    {leg.segments.map((s, j) => (
                      <li key={j}>
                        {s.from} → {s.to}
                        {s.airline && ` · ${s.airline}${s.number ? ` ${s.number}` : ''}`}
                        {s.date && s.date !== leg.date && ` · ${dayLabel(s.date)}`}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        )}

        <p className="mt-4 text-xs text-gray-500 dark:text-gray-400">“{entry.title}”</p>

        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
          {entry.url && (
            <a href={entry.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary-600 dark:text-primary-400 hover:underline">
              <ExternalLink size={14} /> Open in Google Flights
            </a>
          )}
          <Link to="/toys/flights" target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-primary-600 dark:text-primary-400 hover:underline">
            <Sparkles size={14} /> Data Toys › Flights
          </Link>
          <div className="ml-auto">
            {confirming ? (
              <span className="inline-flex items-center gap-2">
                <span className="text-gray-600 dark:text-gray-400">Delete this entry?</span>
                <button type="button" onClick={remove} disabled={deleting} className="text-red-600 font-medium hover:underline">
                  {deleting ? 'Deleting…' : 'Delete'}
                </button>
                <button type="button" onClick={() => setConfirming(false)} className="text-gray-500 hover:underline">Cancel</button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirming(true)} className="inline-flex items-center gap-1 text-gray-500 hover:text-red-600">
                <Trash2 size={14} /> Delete
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
