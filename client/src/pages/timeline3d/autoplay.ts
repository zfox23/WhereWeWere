/**
 * Autoplay for the 3D timeline: the camera drifts forward through time at a
 * set speed (hours of timeline per second), stopping at the present. Its
 * controls are hidden until switched on in the filter panel; whether
 * they're shown and the speed are remembered on this device.
 */

import { useCallback, useEffect, useState } from 'react';
import { HOUR_MS } from './timeScale';

const SHOWN_KEY = 'timeline3d.autoplayControls';
const SPEED_KEY = 'timeline3d.autoplaySpeed';

/** Slowest and fastest speeds, in hours of timeline per second. */
export const MIN_SPEED = 0.25;
export const MAX_SPEED = 7 * 24;
export const DEFAULT_SPEED = 4;

/** Slider position (0..1) to hours per second: a log scale, so slow speeds get room. */
export function speedAt(position: number): number {
  const p = Math.min(1, Math.max(0, position));
  return MIN_SPEED * (MAX_SPEED / MIN_SPEED) ** p;
}

/** Hours per second to slider position (inverse of speedAt). */
export function positionOf(speed: number): number {
  const s = Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed));
  return Math.log(s / MIN_SPEED) / Math.log(MAX_SPEED / MIN_SPEED);
}

const round = (n: number) => (n < 10 ? Math.round(n * 10) / 10 : Math.round(n));

/** "15 min/s", "4 h/s", "1.5 days/s". */
export function formatSpeed(hoursPerSecond: number): string {
  if (hoursPerSecond < 1) return `${Math.round(hoursPerSecond * 60)} min/s`;
  if (hoursPerSecond < 24) return `${round(hoursPerSecond)} h/s`;
  const days = round(hoursPerSecond / 24);
  return `${days} ${days === 1 ? 'day' : 'days'}/s`;
}

function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not remembered: fine.
  }
}

function recallSpeed(): number {
  const saved = recall(SPEED_KEY);
  const v = Number(saved);
  return saved !== null && Number.isFinite(v) ? Math.min(MAX_SPEED, Math.max(MIN_SPEED, v)) : DEFAULT_SPEED;
}

/**
 * Autoplay state, driving the scene: `setDrift` is given timeline ms per
 * second (0 when stopped). Call `ended` when the scene reaches the present.
 */
export function useAutoplay(setDrift: (msPerSecond: number) => void) {
  const [shown, setShown] = useState(() => recall(SHOWN_KEY) === 'on');
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeedState] = useState(recallSpeed);

  const toggleShown = useCallback(() => {
    setShown((v) => {
      remember(SHOWN_KEY, v ? 'off' : 'on');
      return !v;
    });
    // Hiding the controls stops the drift, so it can't run on unseen.
    setPlaying(false);
  }, []);
  const setSpeed = useCallback((next: number) => {
    const s = Math.min(MAX_SPEED, Math.max(MIN_SPEED, next));
    remember(SPEED_KEY, String(s));
    setSpeedState(s);
  }, []);
  const toggle = useCallback(() => setPlaying((v) => !v), []);
  const ended = useCallback(() => setPlaying(false), []);

  useEffect(() => {
    setDrift(shown && playing ? speed * HOUR_MS : 0);
  }, [shown, playing, speed, setDrift]);

  return { shown, toggleShown, playing, toggle, ended, speed, setSpeed };
}

export type Autoplay = ReturnType<typeof useAutoplay>;
