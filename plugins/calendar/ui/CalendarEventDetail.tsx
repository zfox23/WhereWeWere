/**
 * A calendar event: when, where, the description (as plain text), which
 * calendar, and for past events whether you went (worked out from your
 * check-ins, or set by hand) with the check-ins that showed it.
 *
 * The same view, read-only and without matched check-ins, serves events
 * someone shares with you.
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Check, Loader2, MapPin, Repeat, RotateCcw, X } from 'lucide-react';
import type { CheckInDetailProps, PluginSharedDetailProps } from 'wwp-shared';
import { ApiError } from '../../../client/src/api/client';
import { BackButton } from '../../../client/src/components/BackButton';
import { timelineDetailPath, getClientPlugin } from '../../../client/src/plugins/registry';
import { usePageTitle } from '../../../client/src/utils/pageTitle';
import { calendarApi, type CalendarEvent } from './api';
import { formatSpan, isHappening, isPast } from './format';

const CARD =
  'bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-5 space-y-4';

const ATTENDANCE: Record<string, { label: string; className: string }> = {
  attended: { label: 'You went', className: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300' },
  missed: { label: "You didn't go", className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300' },
  unknown: { label: 'Not sure whether you went', className: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300' },
};

function EventBody({
  event,
  readOnly,
  onAttendance,
  saving,
}: {
  event: CalendarEvent;
  readOnly: boolean;
  onAttendance?: (value: 'attended' | 'missed' | null) => void;
  saving?: boolean;
}) {
  const past = isPast(event);
  const now = isHappening(event);
  const attendance = event.attendance ? ATTENDANCE[event.attendance] : null;
  const refs = event.matched_refs ?? [];
  return (
    <div className={CARD}>
      <div className="flex gap-3">
        <span className="w-1.5 shrink-0 rounded-full" style={{ backgroundColor: event.color }} aria-hidden />
        <div className="min-w-0 space-y-1">
          <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{event.title || 'Untitled event'}</h1>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {formatSpan(event)}
            {now && <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">Now</span>}
          </p>
          {event.location && (
            <p className="flex items-start gap-1.5 text-sm text-gray-600 dark:text-gray-300">
              <MapPin size={14} className="mt-0.5 shrink-0 text-gray-400" />
              <span className="whitespace-pre-wrap break-words">{event.location}</span>
            </p>
          )}
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
            <span className="inline-flex items-center gap-1">
              <CalendarDays size={12} /> {event.calendar}
            </span>
            {event.recurring && (
              <span className="inline-flex items-center gap-1">
                <Repeat size={12} /> Repeats
              </span>
            )}
            {event.status === 'TENTATIVE' && <span>Tentative</span>}
          </p>
        </div>
      </div>

      {event.description && (
        <p className="whitespace-pre-wrap break-words text-sm text-gray-700 dark:text-gray-200">{event.description}</p>
      )}

      {past && (
        <div className="space-y-2 border-t border-gray-200/70 pt-3 dark:border-gray-700/60">
          <div className="flex flex-wrap items-center gap-2">
            {attendance ? (
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${attendance.className}`}>{attendance.label}</span>
            ) : (
              <span className="text-xs text-gray-500 dark:text-gray-400">Working out whether you went…</span>
            )}
            {!readOnly && event.attendance_source === 'user' && (
              <span className="text-xs text-gray-400 dark:text-gray-500">set by you</span>
            )}
          </div>
          {!readOnly && onAttendance && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => onAttendance('attended')}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
              >
                <Check size={12} /> I went
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => onAttendance('missed')}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
              >
                <X size={12} /> I didn't go
              </button>
              {event.attendance_source === 'user' && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onAttendance(null)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 dark:hover:bg-gray-800"
                >
                  <RotateCcw size={12} /> Work it out from my check-ins
                </button>
              )}
            </div>
          )}
          {!readOnly && refs.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                {event.attendance === 'missed' ? 'Where you were instead' : 'Check-ins that show it'}
              </p>
              <ul className="space-y-1">
                {refs.map((ref) => {
                  const plugin = getClientPlugin(ref.type);
                  const Icon = plugin?.client.icon;
                  return (
                    <li key={`${ref.type}:${ref.id}`}>
                      <Link
                        to={timelineDetailPath({ type: ref.type, id: ref.id })}
                        className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-sm text-gray-700 hover:bg-white/70 dark:text-gray-200 dark:hover:bg-gray-800/70"
                      >
                        {Icon && <Icon size={14} className={plugin?.client.iconColor ?? ''} />}
                        <span className="truncate">{ref.label || plugin?.strings.singular || ref.type}</span>
                        {ref.at && (
                          <span className="ml-auto shrink-0 text-xs text-gray-400">
                            {new Date(ref.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function errorText(err: unknown, shared: boolean): string {
  if (err instanceof ApiError && err.status === 404) {
    return shared ? 'This event is no longer shared with you.' : 'This event is no longer in your calendars.';
  }
  return 'Could not load this event.';
}

export default function CalendarEventDetail({ id }: CheckInDetailProps) {
  const [event, setEvent] = useState<CalendarEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  usePageTitle(event?.title || 'Calendar event');

  useEffect(() => {
    let cancelled = false;
    setEvent(null);
    setError(null);
    calendarApi
      .event(id)
      .then((e) => !cancelled && setEvent(e))
      .catch((err) => !cancelled && setError(errorText(err, false)));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const setAttendance = async (value: 'attended' | 'missed' | null) => {
    setSaving(true);
    try {
      setEvent(await calendarApi.setAttendance(id, value));
    } catch {
      setError('Could not save that.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-4">
      <BackButton />
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!event && !error && <Loader2 className="animate-spin text-primary-600" size={24} />}
      {event && <EventBody event={event} readOnly={false} onAttendance={setAttendance} saving={saving} />}
    </div>
  );
}

/** Read-only event someone shares with you (rendered under the owner header). */
export function SharedCalendarEventDetail({ ownerId, id }: PluginSharedDetailProps) {
  const [event, setEvent] = useState<CalendarEvent | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setEvent(null);
    setError(null);
    calendarApi
      .sharedEvent(ownerId, id)
      .then((e) => !cancelled && setEvent(e))
      .catch((err) => !cancelled && setError(errorText(err, true)));
    return () => {
      cancelled = true;
    };
  }, [ownerId, id]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!event) return <Loader2 className="animate-spin text-primary-600" size={24} />;
  return <EventBody event={event} readOnly />;
}
