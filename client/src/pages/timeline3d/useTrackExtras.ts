/**
 * Data for the 3D timeline beyond check-ins: the heart rate lane, photos
 * (for the photo cloud), sleep stage colours, music sessions' album covers
 * and each day's weather. Loaded for the stretch of time around the camera
 * and kept for the visit.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { weather as weatherApi, type DayPhoto } from '../../api/client';
import type { SleepNight } from '../../../../plugins/sleep/ui/api';
import { STAGE_ROWS } from '../../../../plugins/sleep/ui/stageColors';
import { OWN_EXTRAS, type ExtrasSource } from './extrasSource';
import { albumStretches, type AlbumStretch } from './records';
import { describeWeather, formatTemp, type WeatherSummary } from '../../../../plugins/location/ui/weatherFormat';
import { DAY_MS, HOUR_MS } from './timeScale';
import { waveGeometry } from './scene/geometry';
import type { SceneExtras } from './scene/extras';
import type { TrackItem } from './items';
import { windowKey, windowRange } from './windows';

export const HEART_LANE = 'heart_rate';
/** Not a lane any more: the id the filter panel shows and hides the photo cloud by. */
export const PHOTO_LANE = 'photos';

/** Heart rate mapped to the lane's height: this range fills it. */
const BPM_LOW = 40;
const BPM_HIGH = 170;
/** A gap longer than this between readings breaks the line. */
const HR_GAP_MS = 20 * 60_000;
/** Half the heart rate line's width. */
const HEART_HALF_WIDTH = 0.07;

/** Heart rate colour stops (bpm), like watch zones: blue at rest to red when working hard. */
const HEART_STOPS: [number, THREE.Color][] = (
  [
    [60, '#3b82f6'],
    [75, '#06b6d4'],
    [90, '#22c55e'],
    [110, '#eab308'],
    [130, '#f97316'],
    [150, '#ef4444'],
  ] as const
).map(([bpm, hex]) => [bpm, new THREE.Color(hex)]);

/** The colour for a heart rate, blended between the stops. */
export function heartColor(bpm: number): THREE.Color {
  const first = HEART_STOPS[0];
  const last = HEART_STOPS[HEART_STOPS.length - 1];
  if (!(bpm > first[0])) return first[1].clone();
  if (bpm >= last[0]) return last[1].clone();
  for (let i = 1; i < HEART_STOPS.length; i++) {
    const [hi, hiColor] = HEART_STOPS[i];
    if (bpm <= hi) {
      const [lo, loColor] = HEART_STOPS[i - 1];
      return loColor.clone().lerp(hiColor, (bpm - lo) / (hi - lo));
    }
  }
  return last[1].clone();
}
/** Rebuild the scene at most this often while data streams in. */
const BUMP_DELAY_MS = 300;

/** Local calendar date (YYYY-MM-DD) of a moment, in the browser's timezone. */
export function localDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * When a photo was taken. Immich's localDateTime is the wall-clock time
 * written as if it were UTC, so read its digits as local time.
 */
export function photoTime(localDateTime: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(localDateTime);
  if (!m) return Number.NaN;
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
}

/** Short weather text for a day marker, e.g. "Rain 12°/7°". */
export function weatherCaption(w: WeatherSummary | undefined, unit: 'metric' | 'imperial'): string | null {
  if (!w || (w.code == null && w.tmax == null)) return null;
  const { label } = describeWeather(w.code);
  const temps = w.tmax != null ? ` ${formatTemp(w.tmax, unit)}/${formatTemp(w.tmin, unit)}` : '';
  return `${label}${temps}`;
}

const STAGE_GROUP = new Map<string, string>();
for (const row of STAGE_ROWS) for (const s of row.stages) STAGE_GROUP.set(s, row.color);

interface Range {
  from: number;
  to: number;
}

export interface TrackExtras {
  extras: SceneExtras;
  /** Bumps when heart rate, photos or sleep stages arrive. */
  version: number;
  /** Bumps when something drawn on the track arrives (not photos): see takeChanges. */
  sceneVersion: number;
  /** The stretches of time whose drawn extras changed since last asked (and forgets them). */
  takeChanges: () => { start: number; end: number }[];
  /** Bumps when weather arrives. */
  weatherVersion: number;
  caption: (dayStart: number) => string | null;
  /** The day's weather (by its local midnight), once loaded. */
  weather: (dayStart: number) => WeatherSummary | undefined;
  photo: (id: string) => DayPhoto | undefined;
  /** Every loaded photo with the moment it was taken, for the photo cloud. */
  allPhotos: () => { id: string; t: number }[];
  /** A day's photos (YYYY-MM-DD) in the order they were taken. */
  photosForDay: (date: string) => DayPhoto[];
}

export function useTrackExtras(opts: {
  range: Range | null;
  sleepItems: TrackItem[];
  /** Music sessions, whose album covers go on their bars. */
  musicItems: TrackItem[];
  showHeart: boolean;
  showPhotos: boolean;
  distanceUnit: 'metric' | 'imperial';
  /** Whose extras: yours (default) or someone's who shares with you. */
  source?: ExtrasSource;
}): TrackExtras {
  const { range, sleepItems, musicItems, showHeart, showPhotos, distanceUnit } = opts;
  const source = opts.source ?? OWN_EXTRAS;
  const heart = useRef(new Map<number, { t: number; bpm: number }[]>());
  const nights = useRef(new Map<string, SleepNight['session']>());
  const sessionAlbums = useRef(new Map<string, AlbumStretch[]>());
  const photos = useRef(new Map<string, DayPhoto[]>());
  const photoById = useRef(new Map<string, DayPhoto>());
  const weather = useRef(new Map<string, WeatherSummary>());
  const requested = useRef({
    heart: new Set<number>(),
    nights: new Set<string>(),
    sessions: new Set<string>(),
    photos: new Set<string>(),
    weather: new Set<string>(),
  });
  const photosOff = useRef(false);
  const weatherOff = useRef(false);
  const [version, setVersion] = useState(0);
  const [sceneVersion, setSceneVersion] = useState(0);
  const [weatherVersion, setWeatherVersion] = useState(0);
  const bumpTimer = useRef<number | null>(null);
  /** Stretches of time whose drawn extras changed since takeChanges last ran. */
  const changes = useRef<{ start: number; end: number }[]>([]);
  const sceneDirty = useRef(false);

  /** New data arrived; `changed` is the stretch it changes on the track (none for photos, which float apart). */
  const bump = useCallback((changed?: { start: number; end: number }) => {
    if (changed) {
      changes.current.push(changed);
      sceneDirty.current = true;
    }
    if (bumpTimer.current !== null) return;
    bumpTimer.current = window.setTimeout(() => {
      bumpTimer.current = null;
      setVersion((v) => v + 1);
      if (sceneDirty.current) {
        sceneDirty.current = false;
        setSceneVersion((v) => v + 1);
      }
    }, BUMP_DELAY_MS);
  }, []);
  const takeChanges = useCallback(() => {
    const out = changes.current;
    changes.current = [];
    return out;
  }, []);
  useEffect(() => () => {
    if (bumpTimer.current !== null) window.clearTimeout(bumpTimer.current);
  }, []);

  // Days and weeks around the camera (never after today).
  const rangeKey = range ? `${localDate(range.from)}|${localDate(Math.min(range.to, Date.now()))}` : '';
  const days = useMemo(() => {
    if (!range) return [] as string[];
    const out: string[] = [];
    const end = Math.min(range.to, Date.now());
    for (let t = range.from; t <= end + DAY_MS / 2; t += DAY_MS) out.push(localDate(t));
    return [...new Set(out)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeKey]);

  // Heart rate, a week at a time.
  useEffect(() => {
    if (!showHeart || !range) return;
    for (let k = windowKey(range.from); k <= windowKey(Math.min(range.to, Date.now())); k++) {
      if (requested.current.heart.has(k)) continue;
      requested.current.heart.add(k);
      const { start, end } = windowRange(k);
      source
        .heartSeries(new Date(start).toISOString(), new Date(Math.min(end, Date.now() + HOUR_MS)).toISOString())
        .then(({ points }) => {
          heart.current.set(
            k,
            points
              .map((p) => ({ t: Date.parse(p.at), bpm: p.avg }))
              .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.bpm))
              .sort((a, b) => a.t - b.t),
          );
          if (points.length) bump(windowRange(k));
        })
        .catch(() => requested.current.heart.delete(k));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showHeart, rangeKey, bump]);

  // Photos and weather, a day at a time.
  useEffect(() => {
    if (showPhotos && !photosOff.current) {
      for (const date of days) {
        if (requested.current.photos.has(date)) continue;
        requested.current.photos.add(date);
        source
          .dayPhotos(date)
          .then(({ enabled, assets }) => {
            if (!enabled) {
              photosOff.current = true;
              return;
            }
            photos.current.set(date, assets);
            for (const a of assets) photoById.current.set(a.id, a);
            if (assets.length) bump();
          })
          .catch(() => requested.current.photos.delete(date));
      }
    }
    if (source.weather && !weatherOff.current) {
      const fresh = days.filter((d) => !requested.current.weather.has(d));
      if (fresh.length) {
        for (const d of fresh) requested.current.weather.add(d);
        weatherApi
          .forDates(fresh)
          .then(({ enabled, days: got }) => {
            if (enabled === false) {
              weatherOff.current = true;
              return;
            }
            let any = false;
            for (const [d, w] of Object.entries(got ?? {})) {
              weather.current.set(d, w);
              any = true;
            }
            if (any) setWeatherVersion((v) => v + 1);
          })
          .catch(() => fresh.forEach((d) => requested.current.weather.delete(d)));
      }
    }
  }, [days, showPhotos, bump]);

  // Sleep stages for nights around the camera.
  useEffect(() => {
    if (!range) return;
    for (const item of sleepItems) {
      if (item.ongoing || item.end === null) continue;
      if (item.end < range.from - DAY_MS || item.start > range.to) continue;
      const id = item.item.id;
      if (requested.current.nights.has(id)) continue;
      requested.current.nights.add(id);
      source
        .night(id)
        .then((night) => {
          nights.current.set(id, night.session);
          if (night.session?.stages.length) bump({ start: item.start, end: item.end ?? item.start });
        })
        .catch(() => requested.current.nights.delete(id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleepItems, rangeKey, bump]);

  // Album runs for music sessions around the camera.
  useEffect(() => {
    if (!range) return;
    for (const item of musicItems) {
      const end = item.end ?? item.start;
      if (end < range.from - DAY_MS || item.start > range.to) continue;
      const id = item.item.id;
      if (requested.current.sessions.has(id)) continue;
      requested.current.sessions.add(id);
      source
        .sessionTracks(id)
        .then((plays) => {
          const stretches = albumStretches(plays);
          sessionAlbums.current.set(id, stretches);
          if (stretches.some((s) => s.artId)) bump({ start: item.start, end: item.end ?? item.start });
        })
        .catch(() => requested.current.sessions.delete(id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [musicItems, rangeKey, bump]);

  const unitRef = useRef(distanceUnit);
  unitRef.current = distanceUnit;
  const caption = useCallback(
    (dayStart: number) => weatherCaption(weather.current.get(localDate(dayStart)), unitRef.current),
    [],
  );

  const extras = useMemo<SceneExtras>(
    () => ({
      recordsFor: (item) => {
        if (item.type !== 'music') return null;
        const stretches = sessionAlbums.current.get(item.item.id);
        if (!stretches) return null;
        return stretches.map((s) => ({ start: s.start, end: s.end, image: s.artId ? source.albumArt(s.artId) : null }));
      },
      spanColor: (item) => {
        if (item.type !== 'sleep') return null;
        const session = nights.current.get(item.item.id);
        if (!session?.stages.length) return null;
        const stages = session.stages.map((s) => ({
          start: Date.parse(s.start_time),
          end: Date.parse(s.end_time),
          color: new THREE.Color(STAGE_GROUP.get(s.stage) ?? STAGE_ROWS[2].color),
        }));
        const fallback = new THREE.Color(STAGE_ROWS[2].color).multiplyScalar(0.6);
        return (t: number) => stages.find((s) => s.start <= t && t < s.end)?.color ?? fallback;
      },
      buildDay: (group, dayStart, dayEnd, ctx) => {
        const geometries: THREE.BufferGeometry[] = [];
        const materials: THREE.Material[] = [];
        const textures: THREE.Texture[] = [];
        const U = ctx.unitsPerHour;

        const heartLane = ctx.laneIndex(HEART_LANE);
        if (heartLane >= 0) {
          const samples: { t: number; v: number | null; color?: THREE.Color }[] = [];
          let last = -Infinity;
          for (let k = windowKey(dayStart - HOUR_MS); k <= windowKey(dayEnd + HOUR_MS); k++) {
            for (const p of heart.current.get(k) ?? []) {
              if (p.t < dayStart - 10 * 60_000 || p.t > dayEnd + 10 * 60_000) continue;
              if (p.t - last > HR_GAP_MS) samples.push({ t: p.t, v: null });
              samples.push({ t: p.t, v: (p.bpm - BPM_LOW) / (BPM_HIGH - BPM_LOW), color: heartColor(p.bpm) });
              last = p.t;
            }
          }
          if (samples.length > 1) {
            const g = waveGeometry(samples, dayStart, U, (t) => ctx.layout.centre(heartLane, t), 1.4, HEART_HALF_WIDTH);
            // Shaded by intensity (see heartColor).
            const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
            geometries.push(g);
            materials.push(m);
            group.add(new THREE.Mesh(g, m));
          }
        }

        return {
          dispose: () => {
            for (const g of geometries) g.dispose();
            for (const m of materials) m.dispose();
            for (const t of textures) t.dispose();
          },
        };
      },
    }),
    [],
  );

  const photo = useCallback((id: string) => photoById.current.get(id), []);
  const allPhotos = useCallback(
    () => [...photoById.current.values()].map((p) => ({ id: p.id, t: photoTime(p.localDateTime) })).filter((p) => Number.isFinite(p.t)),
    [],
  );
  const photosForDay = useCallback(
    (date: string) => [...(photos.current.get(date) ?? [])].sort((a, b) => photoTime(a.localDateTime) - photoTime(b.localDateTime)),
    [],
  );
  const weatherFor = useCallback((dayStart: number) => weather.current.get(localDate(dayStart)), []);

  return { extras, version, sceneVersion, takeChanges, weatherVersion, caption, weather: weatherFor, photo, allPhotos, photosForDay };
}
