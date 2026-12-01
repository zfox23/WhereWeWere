import { useEffect, useMemo } from 'react';
import { MapContainer, Marker, Polyline, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { PluginDaySummary } from 'wwp-shared';
import { ThemedTileLayer } from '../../../../plugins/location/ui/ThemedTileLayer';

export interface DayMapPoint {
  n: number;
  lat: number;
  lng: number;
  label: string;
  at: string;
  color: string;
}

export interface DayMapPath {
  label: string;
  coords: [number, number][];
  color: string;
}

/** The day's places (numbered in time order) and paths, across plugins. */
export function collectGeo(
  plugins: { id: string; summary: PluginDaySummary }[],
  colors: Record<string, string>,
): { points: DayMapPoint[]; paths: DayMapPath[] } {
  const points = plugins
    .flatMap(({ id, summary }) => (summary.geo?.points ?? []).map((p) => ({ ...p, color: colors[id] ?? '#6b7280' })))
    .sort((a, b) => a.at.localeCompare(b.at))
    .map((p, i) => ({ ...p, n: i + 1 }));
  const paths = plugins.flatMap(({ id, summary }) =>
    (summary.geo?.paths ?? []).map((p) => ({ ...p, color: colors[id] ?? '#6b7280' })),
  );
  return { points, paths };
}

function numberIcon(n: number, color: string): L.DivIcon {
  return L.divIcon({
    className: 'day-map-marker',
    html: `<div style="width:24px;height:24px;border-radius:9999px;background:${color};color:#fff;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;font:600 11px/1 system-ui,sans-serif">${n}</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

function FitBounds({ bounds }: { bounds: L.LatLngBounds }) {
  const map = useMap();
  useEffect(() => {
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [24, 24], maxZoom: 15 });
  }, [map, bounds]);
  return null;
}

export function DayMap({ points, paths }: { points: DayMapPoint[]; paths: DayMapPath[] }) {
  const bounds = useMemo(() => {
    const b = L.latLngBounds([]);
    points.forEach((p) => b.extend([p.lat, p.lng]));
    paths.forEach((p) => p.coords.forEach((c) => b.extend(c)));
    return b;
  }, [points, paths]);
  if (!bounds.isValid()) return null;
  return (
    <div className="h-72 sm:h-80 overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700 isolate">
      <MapContainer center={bounds.getCenter()} zoom={13} scrollWheelZoom={false} className="h-full w-full">
        <ThemedTileLayer />
        <FitBounds bounds={bounds} />
        {paths.map((p, i) => (
          <Polyline key={`path-${i}`} positions={p.coords} pathOptions={{ color: p.color, weight: 4, opacity: 0.85 }}>
            <Tooltip sticky>{p.label}</Tooltip>
          </Polyline>
        ))}
        {points.map((p) => (
          <Marker key={`pt-${p.n}`} position={[p.lat, p.lng]} icon={numberIcon(p.n, p.color)}>
            <Tooltip direction="top" offset={[0, -12]}>
              {p.n}. {p.label}
            </Tooltip>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
