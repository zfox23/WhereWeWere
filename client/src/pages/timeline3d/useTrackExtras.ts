/**
 * Data for the 3D timeline beyond check-ins: the heart rate lane, the photo
 * lane, sleep stage colors and the weather at each day marker. Loaded for
 * the stretch of time around the camera and kept for the visit.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { daySummaries, immich as immichApi, weather as weatherApi, type DayPhoto } from '../../api/client';
import { health as healthApi } from '../../../../plugins/health/ui/api';
import { sleepEntries, type SleepNight } from '../../../../plugins/sleep/ui/api';
import { STAGE_ROWS } from '../../../../plugins/sleep/ui/stageColors';
import { albumArtUrl, music as musicApi } from '../../../../plugins/music/ui/api';
import { albumStretches, recordQuaternion, type AlbumStretch } from './records';
import { LABEL_LAYER } from './scene/labels';
import { describeWeather, formatTemp, type WeatherSummary } from '../../../../plugins/location/ui/weatherFormat';
import { clusterMoments } from './cluster';
import { DAY_MS, HOUR_MS } from './timeScale';
import { pointOnTrack, trackFrame } from './track';
import type { Interval } from './laneLayout';
import { waveGeometry } from './scene/geometry';
import type { SceneExtras } from './scene/extras';
import type { TrackItem } from './items';
import { windowKey, windowRange } from './windows';

export const HEART_LANE = 'heart_rate';
export const PHOTO_LANE = 'photos';

/** Heart rate mapped to the lane's height: this range fills it. */
const BPM_LOW = 40;
const BPM_HIGH = 170;
/** A gap longer than this between readings breaks the line. */
const HR_GAP_MS = 20 * 60_000;
const PHOTO_SIZE = 0.62;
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
/** Below this zoom (units per hour), photo cards are plain tiles, not thumbnails. */
const THUMBNAIL_MIN_ZOOM = 1;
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
  /** Bumps when weather arrives. */
  weatherVersion: number;
  caption: (dayStart: number) => string | null;
  /** The day's weather (by its local midnight), once loaded. */
  weather: (dayStart: number) => WeatherSummary | undefined;
  photo: (id: string) => DayPhoto | undefined;
}

export function useTrackExtras(opts: {
  range: Range | null;
  sleepItems: TrackItem[];
  /** Music sessions, whose album covers go on their bars. */
  musicItems: TrackItem[];
  showHeart: boolean;
  showPhotos: boolean;
  distanceUnit: 'metric' | 'imperial';
}): TrackExtras {
  const { range, sleepItems, musicItems, showHeart, showPhotos, distanceUnit } = opts;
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
  const [weatherVersion, setWeatherVersion] = useState(0);
  const bumpTimer = useRef<number | null>(null);

  const bump = useCallback(() => {
    if (bumpTimer.current !== null) return;
    bumpTimer.current = window.setTimeout(() => {
      bumpTimer.current = null;
      setVersion((v) => v + 1);
    }, BUMP_DELAY_MS);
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
      healthApi
        .series('heart_rate', new Date(start).toISOString(), new Date(Math.min(end, Date.now() + HOUR_MS)).toISOString(), 5)
        .then(({ points }) => {
          heart.current.set(
            k,
            points
              .map((p) => ({ t: Date.parse(p.at), bpm: p.avg }))
              .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.bpm))
              .sort((a, b) => a.t - b.t),
          );
          if (points.length) bump();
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
        daySummaries
          .photos(date)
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
    if (!weatherOff.current) {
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
      sleepEntries
        .night(id)
        .then((night) => {
          nights.current.set(id, night.session);
          if (night.session?.stages.length) bump();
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
      musicApi
        .sessionTracks(id)
        .then((plays) => {
          const stretches = albumStretches(plays);
          sessionAlbums.current.set(id, stretches);
          if (stretches.some((s) => s.artId)) bump();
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
      // The photo lane is busy around each photo. (The heart rate line has
      // no lane surface, so it never widens.)
      laneIntervals: (laneId) => {
        const out: Interval[] = [];
        if (laneId === PHOTO_LANE) {
          for (const list of photos.current.values()) {
            for (const p of list) {
              const t = photoTime(p.localDateTime);
              if (Number.isFinite(t)) out.push({ start: t, end: t });
            }
          }
        }
        return out;
      },
      recordsFor: (item) => {
        if (item.type !== 'music') return null;
        const stretches = sessionAlbums.current.get(item.item.id);
        if (!stretches) return null;
        return stretches.map((s) => ({ start: s.start, end: s.end, image: s.artId ? albumArtUrl(s.artId) : null }));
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

        const photoLane = ctx.laneIndex(PHOTO_LANE);
        const dayPhotos = photoLane >= 0 ? photos.current.get(localDate(dayStart + HOUR_MS)) ?? [] : [];
        if (dayPhotos.length) {
          const moments = dayPhotos
            .map((p) => ({ key: p.id, type: PHOTO_LANE, start: photoTime(p.localDateTime) }))
            .filter((p) => Number.isFinite(p.start) && p.start >= dayStart && p.start < dayEnd);
          // Each photo is a record, like the music albums: flat on its lane
          // until it reaches the reading spot, then easing up to a propped
          // lean (the scene tilts it every frame). Tapping one opens the
          // burst it belongs to (photos within a card's length of each other).
          const bursts = clusterMoments(moments, (PHOTO_SIZE / U) * HOUR_MS);
          const plane = new THREE.PlaneGeometry(PHOTO_SIZE, PHOTO_SIZE).translate(0, PHOTO_SIZE / 2, 0);
          geometries.push(plane);
          const tileColor = ctx.laneColor(PHOTO_LANE) ?? new THREE.Color('#a3e635');
          const thumbs = U >= THUMBNAIL_MIN_ZOOM;
          const loader = new THREE.TextureLoader();
          const tile = new THREE.MeshBasicMaterial({ color: tileColor, side: THREE.DoubleSide });
          materials.push(tile);
          let index = 0;
          for (const burst of bursts) {
            const keys = burst.members.map((m) => `photo:${m.key}`);
            for (const photo of [...burst.members].sort((a, b) => a.start - b.start)) {
              const frame = trackFrame(photo.start, dayStart, U);
              const p = pointOnTrack(frame, ctx.layout.centre(photoLane, photo.start), 0.03 + index * 0.002);
              let material = tile;
              if (thumbs) {
                const texture = loader.load(immichApi.thumbnailUrl(photo.key));
                texture.colorSpace = THREE.SRGBColorSpace;
                textures.push(texture);
                material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide });
                materials.push(material);
              }
              const mesh = new THREE.Mesh(plane, material);
              mesh.position.set(p.x, p.y, p.z);
              mesh.quaternion.copy(recordQuaternion(frame, 0));
              mesh.renderOrder = index;
              mesh.userData.keys = keys;
              // Drawn after the glow, in the photo's true colours.
              mesh.layers.set(LABEL_LAYER);
              group.add(mesh);
              ctx.addRecord(mesh, photo.start, frame);
              index++;
            }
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
  const weatherFor = useCallback((dayStart: number) => weather.current.get(localDate(dayStart)), []);

  return { extras, version, weatherVersion, caption, weather: weatherFor, photo };
}
