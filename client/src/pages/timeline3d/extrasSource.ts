/**
 * Where the 3D timeline's extras (heart rate, sleep stages, album covers,
 * photos, weather) come from: your own data, or someone else's that they
 * share with you, read through the sharing routes.
 */

import { daySummaries, request, sharing, type DayPhoto } from '../../api/client';
import { health as healthApi } from '../../../../plugins/health/ui/api';
import { sleepEntries, type SleepNight } from '../../../../plugins/sleep/ui/api';
import { albumArtUrl, music as musicApi } from '../../../../plugins/music/ui/api';
import type { SessionTrack } from '../../../../plugins/music/ui/types';

export interface ExtrasSource {
  /** Heart rate in 5-minute buckets between two ISO moments. */
  heartSeries: (from: string, to: string) => Promise<{ points: { at: string; avg: number }[] }>;
  night: (sleepEntryId: string) => Promise<SleepNight>;
  sessionTracks: (sessionId: string) => Promise<SessionTrack[]>;
  albumArt: (artId: string) => string;
  dayPhotos: (date: string) => Promise<{ enabled: boolean; assets: DayPhoto[] }>;
  /** A photo's thumbnail. */
  photoUrl: (id: string, size?: 'thumbnail' | 'preview') => string;
  /** Load day weather (yours only: the weather where you were). */
  weather: boolean;
}

export const OWN_EXTRAS: ExtrasSource = {
  heartSeries: (from, to) => healthApi.series('heart_rate', from, to, 5),
  night: (id) => sleepEntries.night(id),
  sessionTracks: (id) => musicApi.sessionTracks(id),
  albumArt: (artId) => albumArtUrl(artId),
  dayPhotos: (date) => daySummaries.photos(date),
  photoUrl: (id, size = 'thumbnail') => `/api/v1/immich/thumbnail/${id}?size=${size}`,
  weather: true,
};

/** Someone's extras, through what they share with you. */
export function sharedExtrasSource(ownerId: string): ExtrasSource {
  const via = `/sharing/from/${ownerId}/via`;
  return {
    heartSeries: (from, to) =>
      request(`${via}/health/series?${new URLSearchParams({ metric: 'heart_rate', from, to, step: '5' })}`),
    night: (id) => request<SleepNight>(`${via}/sleep-entries/${id}/night`),
    sessionTracks: (id) => request<SessionTrack[]>(`${via}/music/sessions/${id}/tracks`),
    albumArt: (artId) => `/api/v1${via}/music/albums/${artId}/art`,
    dayPhotos: (date) => sharing.dayPhotos(ownerId, date),
    photoUrl: (id, size = 'thumbnail') => sharing.thumbnailUrl(ownerId, id, size),
    weather: false,
  };
}
