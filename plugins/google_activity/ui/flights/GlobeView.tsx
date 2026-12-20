/**
 * React wrapper for the Flights globe: creates it once, feeds it data and
 * state, and shows a tooltip for the place under the pointer.
 */

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { FlightGlobe, type GlobeHover, type GlobePlace, type GlobeThread, type GlobeTrip } from './globe';

export interface GlobeHandle {
  zoomBy: (factor: number) => void;
  reset: () => void;
  frame: (points: { lat: number; lng: number }[], ms?: number) => void;
}

interface Props {
  places: GlobePlace[];
  threads: GlobeThread[];
  trips: GlobeTrip[];
  labelled?: string[];
  compact?: boolean;
  autoRotate?: boolean;
  /** Day (days since 1970, fraction = progress through it) up to which to draw; Infinity for all. */
  reveal?: number;
  focusDay?: number | null;
  focusOnly?: boolean;
  /** Tooltip text for a place. */
  describe?: (place: GlobePlace) => { title: string; lines: string[] };
  /** Tooltip text for a route (its key). */
  describeRoute?: (route: string) => { title: string; lines: string[] };
  /** Makes routes hoverable and clickable (null: a click on nothing). */
  onRouteClick?: (route: string | null) => void;
  /** The route kept lit (e.g. while its details are open). */
  selectedRoute?: string | null;
  className?: string;
  ariaLabel: string;
}

export const GlobeView = forwardRef<GlobeHandle, Props>(function GlobeView(
  {
    places, threads, trips, labelled, compact, autoRotate, reveal = Infinity, focusDay = null, focusOnly = false,
    describe, describeRoute, onRouteClick, selectedRoute = null, className, ariaLabel,
  },
  ref,
) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const globeRef = useRef<FlightGlobe | null>(null);
  const [hover, setHover] = useState<GlobeHover | null>(null);
  const [failed, setFailed] = useState(false);
  // The globe is made once; it calls the latest handler.
  const clickRef = useRef(onRouteClick);
  clickRef.current = onRouteClick;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    try {
      globeRef.current = new FlightGlobe(host, {
        compact,
        autoRotate,
        labelled,
        onHover: setHover,
        onRouteClick: onRouteClick ? (route) => clickRef.current?.(route) : undefined,
      });
    } catch (err) {
      console.error('Flights globe failed to start:', err);
      setFailed(true);
    }
    return () => {
      globeRef.current?.dispose();
      globeRef.current = null;
    };
    // Created once; data and state flow in through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    globeRef.current?.setData(places, threads, trips);
    // Trips have their own effect; this one is for the whole set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places, threads]);

  useEffect(() => {
    globeRef.current?.updateTrips(trips);
  }, [trips]);

  useEffect(() => {
    globeRef.current?.setReveal(reveal);
  }, [reveal]);

  useEffect(() => {
    globeRef.current?.setFocusDay(focusDay, focusOnly);
  }, [focusDay, focusOnly]);

  useEffect(() => {
    globeRef.current?.setSelectedRoute(selectedRoute);
    // setData clears the selection: re-apply after new data too.
  }, [selectedRoute, places, threads]);

  useImperativeHandle(
    ref,
    () => ({
      zoomBy: (f) => globeRef.current?.zoomBy(f),
      reset: () => globeRef.current?.reset(),
      frame: (points, ms) => globeRef.current?.frame(points, ms),
    }),
    [],
  );

  const tip = !hover
    ? null
    : hover.place
      ? describe?.(hover.place) ?? null
      : hover.route
        ? describeRoute?.(hover.route) ?? null
        : null;

  // The overlays need a positioned box. Add `relative` only when the caller
  // hasn't positioned it: with both classes, `relative` wins in the built CSS
  // and an `absolute inset-0` globe collapses to no height.
  const positioned = /(^|\s)(absolute|fixed|sticky)(\s|$)/.test(className ?? '');
  return (
    <div className={`${positioned ? '' : 'relative '}${className ?? ''}`}>
      <div ref={hostRef} className="absolute inset-0" role="img" aria-label={ariaLabel} />
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-400 p-6 text-center">
          This browser couldn't start the 3D globe (WebGL is off or unavailable).
        </div>
      )}
      {tip && hover && (
        <div
          className="pointer-events-none absolute z-10 rounded-lg border border-white/10 bg-slate-950/90 px-3 py-2 text-xs text-slate-200 shadow-xl backdrop-blur-sm"
          style={{ left: Math.min(hover.x + 14, (hostRef.current?.clientWidth ?? 400) - 220), top: hover.y + 14, maxWidth: 220 }}
        >
          <div className="font-semibold text-slate-50">{tip.title}</div>
          {tip.lines.map((l) => (
            <div key={l} className="text-slate-400">{l}</div>
          ))}
          {hover.route && !hover.place && onRouteClick && <div className="mt-1 text-[11px] text-slate-500">Click for dates and trips</div>}
        </div>
      )}
    </div>
  );
});
