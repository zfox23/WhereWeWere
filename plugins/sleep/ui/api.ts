/**
 * Sleep check-in type — client API helpers.
 *
 * All endpoints live under the sleep plugin's own API routers (mounted at
 * `/sleep-entries`, `/webhook/sleep-as-android/:token`, and `/import/sleep-as-android`).
 * Previously these helpers lived in the core client (`client/src/api/client.ts`)
 * and pointed at removed core routes; they now hit the plugin's real endpoints
 * so the sleep type is fully self-contained.
 */

import { apiFetch, request } from '../../../client/src/api/client';
import type {
  SleepDailyPoint,
  SleepEntry,
  SleepRatingBucket,
  SleepSummaryStats,
} from './types';

const BASE = '/sleep-entries';

export const sleepEntries = {
  list: (params?: Record<string, string>) =>
    request<SleepEntry[]>(`${BASE}?${new URLSearchParams(params)}`),
  get: (id: string) => request<SleepEntry>(`${BASE}/${id}`),
  create: (data: any) =>
    request<SleepEntry>(BASE, { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) =>
    request<SleepEntry>(`${BASE}/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: string) =>
    request<void>(`${BASE}/${id}`, { method: 'DELETE' }),
  /** Stages (Samsung Health or Sleep as Android via Health Connect) and heart rate (health plugin) for the night. */
  night: (id: string) => request<SleepNight>(`${BASE}/${id}/night`),
};

export interface SleepNight {
  /** The span both charts share: the entry and its stages. */
  from: string;
  to: string | null;
  session: {
    source: string | null;
    started_at: string;
    ended_at: string;
    stages: { stage: string; start_time: string; end_time: string }[];
    summary: { deep: number; light: number; rem: number; awake: number; other: number };
  } | null;
  heart_rate: { at: string; avg: number; min: number; max: number }[];
}

const STATS = `${BASE}/stats`;

function rangeQp(from?: string, to?: string) {
  const qp = new URLSearchParams();
  if (from && to) { qp.set('from', from); qp.set('to', to); }
  return qp.toString();
}

// Stats are always the signed-in user's own (the server scopes by session).
export const sleepStats = {
  summary: (from?: string, to?: string) =>
    request<SleepSummaryStats>(`${STATS}/summary?${rangeQp(from, to)}`),
  daily: (from?: string, to?: string) =>
    request<SleepDailyPoint[]>(`${STATS}/daily?${rangeQp(from, to)}`),
  ratingDistribution: (from?: string, to?: string) =>
    request<SleepRatingBucket[]>(`${STATS}/rating-distribution?${rangeQp(from, to)}`),
  earliest: () =>
    request<{ date: string | null }>(`${STATS}/earliest`),
  /** Sleep stages over the period: per-night metrics, the typical night, overnight heart rate. */
  stages: (from?: string, to?: string) =>
    request<SleepStageStats>(`${STATS}/stages?${rangeQp(from, to)}`),
};

export interface SleepStageMinutes { deep: number; light: number; rem: number; awake: number; other: number }

export interface SleepStageNight {
  id: string;
  /** The night's date (the local day it ended). */
  date: string;
  started_at: string;
  ended_at: string;
  timezone: string | null;
  source: string | null;
  /** Null for a night without stages, or with implausible ones. */
  metrics: {
    stages: SleepStageMinutes;
    in_bed_minutes: number;
    asleep_minutes: number;
    efficiency: number;
    latency_minutes: number;
    awakenings: number;
    waso_minutes: number;
    onset: string | null;
  } | null;
  /** Why the night's stages were left out of the stats; null when used or absent. */
  implausible: { code: string; message: string }[] | null;
  /** Overnight heart rate (lowest and average of 5-minute averages); null without readings. */
  hr: { low: number; avg: number } | null;
}

export interface SleepStageStats {
  coverage: { nights: number; staged: number; implausible: number };
  nights: SleepStageNight[];
  typical: { offset_minutes: number; nights: number; deep: number; light: number; rem: number; awake: number }[];
  typical_bin_minutes: number;
}

export const sleepWebhook = {
  /** Number of webhook events received for the signed-in user. */
  stats: () => request<{ count: number }>(`${STATS}/webhook-events`),
  /**
   * The user's personal webhook URL. The secret token is per user; regenerating
   * it (Settings > Account) changes the URL.
   */
  url: async () => {
    const { token } = await request<{ token: string }>('/auth/webhook-token');
    return `${window.location.origin}/api/v1/webhook/sleep-as-android/${token}`;
  },
};

export const sleepAsAndroidImport = {
  /** Import a Sleep as Android .csv export into sleep entries. */
  importFile: async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    const res = await apiFetch(`/api/v1/import/sleep-as-android`, {
      method: 'POST',
      body: form,
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ message: res.statusText }));
      throw new Error(error.message || `Import failed: ${res.status}`);
    }
    return res.json() as Promise<{ imported: number; skipped: number; errors: string[]; total_errors: number }>;
  },
};
