/**
 * The 3D view's proximity readout (open with ?debug=proximity): for each
 * other track, why it sits where it does at the camera's moment.
 */

import type { SightingStats } from '../../api/client';
import { explainAt } from './proximity';
import type { ProximityState } from './useProximity';
import type { TrackGroupSpec } from './scene/TimelineScene';

const MIN = 60_000;

function minutes(ms: number): string {
  if (!Number.isFinite(ms)) return '—';
  const m = Math.round(ms / MIN);
  return Math.abs(m) >= 120 ? `${(m / 60).toFixed(1)} h` : `${m} min`;
}

function meters(d: number): string {
  return d >= 1000 ? `${(d / 1000).toFixed(d >= 10_000 ? 0 : 1)} km` : `${Math.round(d)} m`;
}

function access(a: { checkins: boolean; photos: boolean } | undefined): string {
  if (!a) return '?';
  const parts = [a.checkins && 'check-ins', a.photos && 'photos'].filter(Boolean);
  return parts.length ? parts.join(' + ') : 'nothing';
}

function sightings(name: string, st: SightingStats | undefined): string {
  if (!st) return `${name}: —`;
  return `${name}: ${st.checkins} check-ins, ${st.photos} photos (${st.photosWithGps} with GPS${
    st.photosWithoutExif ? `, ${st.photosWithoutExif} without EXIF` : ''
  }), Immich ${st.immich}`;
}

export function ProximityDebug({
  cameraTime,
  focusName,
  groups,
  proximity,
}: {
  cameraTime: number | null;
  focusName: string;
  groups: TrackGroupSpec[];
  proximity: ProximityState;
}) {
  if (cameraTime === null) return null;
  return (
    <div
      role="status"
      aria-label="Proximity debug"
      className="absolute left-3 bottom-20 md:bottom-4 z-40 max-w-[22rem] max-h-[45%] overflow-y-auto rounded-xl border border-white/15 bg-black/80 p-2.5 font-mono text-[11px] leading-snug text-gray-200 pointer-events-auto"
    >
      <div className="mb-1 text-gray-400">
        proximity @ {new Date(cameraTime).toLocaleString()} · focus: {focusName}
      </div>
      {groups.length === 0 && <div>No other tracks.</div>}
      {groups.map((g) => {
        const pair = proximity.pair(g.id);
        const info = proximity.info(g.id);
        const why = explainAt(pair, cameraTime);
        const next = pair?.together.find((s) => s.end >= cameraTime) ?? null;
        return (
          <div key={g.id} className="border-t border-white/10 py-1.5 first:border-t-0">
            <div className="font-semibold" style={{ color: g.color }}>{g.name}</div>
            <div>
              depth {(g.depth?.(cameraTime) ?? 0).toFixed(1)} · gap {g.gap(cameraTime).toFixed(2)} · farness {why.farness.toFixed(2)}
            </div>
            <div>
              together:{' '}
              {why.toTogether === 0
                ? 'YES (in a span)'
                : next
                  ? `next in ${minutes(next.start - cameraTime)}`
                  : why.toTogether < Infinity
                    ? `last ${minutes(why.toTogether)} ago`
                    : 'no spans loaded'}
              {' · '}spans {pair?.together.length ?? 0}
            </div>
            <div>
              nearest sample:{' '}
              {why.nearest
                ? `${meters(why.nearest.d)}, sightings ${minutes(why.nearest.dt)} apart, ${minutes(why.nearest.offset)} ${why.nearest.offset >= 0 ? 'after' : 'before'}`
                : 'none'}
            </div>
            <div>
              within 3 h: {why.nearby} samples · confidence {why.confidence.toFixed(2)} · estimate{' '}
              {why.known === null ? '—' : why.known.toFixed(2)}
            </div>
            <div className="text-gray-300">{sightings(focusName, info.stats?.a)}</div>
            <div className="text-gray-300">{sightings(g.name, info.stats?.b)}</div>
            <div className="text-gray-400">
              photos of you together {info.photosTogether ?? 0} · weeks loaded {info.windows}
              {info.failed ? ` · ${info.failed} failed` : ''} · data: {focusName} {access(info.sources?.a)}, {g.name}{' '}
              {access(info.sources?.b)}
            </div>
          </div>
        );
      })}
    </div>
  );
}
