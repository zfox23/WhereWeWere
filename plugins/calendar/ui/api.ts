/**
 * Calendar plugin — client API helpers (the plugin's router at /api/v1/calendar,
 * and the sharing pass-through for calendars someone shares with you).
 */

import { request } from '../../../client/src/api/client';

export interface CalendarSource {
  id: string;
  name: string;
  /** Null after a restore: backups leave the address out. */
  url_masked: string | null;
  color: string;
  show_on_timeline: boolean;
  use_in_forecast: boolean;
  self_emails: string[];
  calendar_timezone: string | null;
  last_synced_at: string | null;
  last_attempt_at: string | null;
  last_error: string | null;
  event_count: number;
  created_at: string;
}

export interface MatchedRef {
  type: string;
  id: string;
  label: string | null;
  at: string | null;
}

export interface CalendarEvent {
  id: string;
  source_id: string;
  calendar: string;
  color: string;
  title: string;
  description: string | null;
  location: string | null;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  start_date: string | null;
  end_date: string | null;
  timezone: string | null;
  recurring: boolean;
  status: string | null;
  attendance: 'attended' | 'missed' | 'unknown' | null;
  attendance_source?: 'auto' | 'user' | null;
  matched_refs?: MatchedRef[];
}

export interface CalendarStats {
  calendars: number;
  upcoming_week: number;
  past_90: { planned: number; attended: number; missed: number };
  top_series: { title: string; planned: number; attended: number }[];
}

export interface SourceInput {
  name?: string;
  url?: string;
  color?: string;
  show_on_timeline?: boolean;
  use_in_forecast?: boolean;
  self_emails?: string[];
}

const BASE = '/calendar';

function range(from: Date, to: Date): string {
  return new URLSearchParams({ from: from.toISOString(), to: to.toISOString() }).toString();
}

export const calendarApi = {
  sources: () => request<CalendarSource[]>(`${BASE}/sources`),
  addSource: (input: SourceInput) =>
    request<CalendarSource>(`${BASE}/sources`, { method: 'POST', body: JSON.stringify(input) }),
  updateSource: (id: string, input: SourceInput) =>
    request<CalendarSource>(`${BASE}/sources/${id}`, { method: 'PATCH', body: JSON.stringify(input) }),
  deleteSource: (id: string) => request<{ ok: true }>(`${BASE}/sources/${id}`, { method: 'DELETE' }),
  syncSource: (id: string) => request<{ job_id: string }>(`${BASE}/sources/${id}/sync`, { method: 'POST' }),
  syncAll: () => request<{ job_id: string }>(`${BASE}/sync`, { method: 'POST' }),
  upcoming: (from: Date, to: Date) => request<CalendarEvent[]>(`${BASE}/upcoming?${range(from, to)}`),
  event: (id: string) => request<CalendarEvent>(`${BASE}/events/${id}`),
  setAttendance: (id: string, attendance: 'attended' | 'missed' | null) =>
    request<CalendarEvent>(`${BASE}/events/${id}/attendance`, { method: 'PUT', body: JSON.stringify({ attendance }) }),
  stats: () => request<CalendarStats>(`${BASE}/stats`),
  sharedUpcoming: (ownerId: string, from: Date, to: Date) =>
    request<CalendarEvent[]>(`/sharing/from/${ownerId}/via${BASE}/shared/upcoming?${range(from, to)}`),
  sharedEvent: (ownerId: string, id: string) =>
    request<CalendarEvent>(`/sharing/from/${ownerId}/via${BASE}/shared/events/${id}`),
};
