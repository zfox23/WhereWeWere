/**
 * Health plugin — client API helpers (the plugin's /api/v1/health routes).
 */

import { request } from '../../../client/src/api/client';

export interface HealthStatus {
  has_secret: boolean;
  payloads: number;
  pending: number;
  failed: number;
  last_error: string | null;
  last: {
    received_at: string;
    processed_at: string | null;
    is_test: boolean;
    counts: Record<string, number> | null;
    error: string | null;
    sequence: number | null;
  } | null;
}

export interface HealthDay {
  date: string;
  steps: number | null;
  distance_m: number | null;
  active_kcal: number | null;
  total_kcal: number | null;
  floors: number | null;
  hr_avg: number | null;
  hr_low: number | null;
  hr_high: number | null;
  spo2: number | null;
  weight_kg: number | null;
  body_fat: number | null;
  workouts: number;
  workout_minutes: number;
}

export interface HealthSeriesPoint {
  at: string;
  timezone: string;
  avg: number;
  min: number;
  max: number;
}

export interface Workout {
  id: string;
  exercise_type: string | null;
  name: string | null;
  title: string | null;
  label: string;
  started_at: string;
  ended_at: string;
  timezone: string;
  duration_s: number | null;
  kcal: number | null;
  meters: number | null;
  source: string | null;
  data: Record<string, unknown>;
  heart_rate: HealthSeriesPoint[];
}

export const health = {
  /** A measured series between two moments, e.g. heart rate in `step`-minute buckets. */
  series: (metric: string, from: string, to: string, step = 5) =>
    request<{ metric: string; kind: string; points: HealthSeriesPoint[] }>(
      `/health/series?${new URLSearchParams({ metric, from, to, step: String(step) })}`,
    ),
  status: () => request<HealthStatus>('/health/status'),
  secret: () => request<{ secret: string | null }>('/health/secret'),
  regenerateSecret: () => request<{ secret: string }>('/health/secret', { method: 'POST' }),
  removeSecret: () => request<{ secret: null }>('/health/secret', { method: 'DELETE' }),
  retry: () => request<{ retried: number }>('/health/retry', { method: 'POST' }),
  trends: (from?: string, to?: string) => {
    const qp = new URLSearchParams();
    if (from) qp.set('from', from);
    if (to) qp.set('to', to);
    return request<{ from: string; to: string; days: HealthDay[] }>(`/health/trends?${qp}`);
  },
  earliest: () => request<{ date: string | null }>('/health/stats/earliest'),
  workout: (id: string) => request<Workout>(`/health/workouts/${id}`),
  /** The user's personal webhook URL (embeds their secret webhook token). */
  webhookUrl: async () => {
    const { token } = await request<{ token: string }>('/auth/webhook-token');
    return `${window.location.origin}/api/v1/webhook/health/${token}`;
  },
};
