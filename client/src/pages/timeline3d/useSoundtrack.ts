/**
 * The 3D timeline's soundtrack (see soundtrack.ts): on or off and its
 * period (a day, week or month; both remembered), what's playing, and the
 * frame loop that mixes for the camera's moment while it's on.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { PERIODS, SoundtrackPlayer, type NowPlaying, type Period } from './soundtrack';

const STORAGE_KEY = 'timeline3d.soundtrack';
const PERIOD_KEY = 'timeline3d.soundtrackPeriod';
/** The soundtrack's volume (0..1), remembered on this device. */
export const VOLUME_KEY = 'timeline3d.soundtrackVolume';

function recallVolume(): number {
  const v = Number(recall(VOLUME_KEY));
  return recall(VOLUME_KEY) !== null && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
}
/** How often the now-playing details are refreshed (ms). */
const REPORT_MS = 250;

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

/** A list of what's playing, as text that changes when it visibly would. */
const signature = (playing: NowPlaying[]) => playing.map((p) => `${p.song.songKey}:${p.weight.toFixed(2)}`).join('|');

/** How long the animation frames may stall before a timer steps the soundtrack instead (ms). */
const BACKSTOP_MS = 200;

export function useSoundtrack(cameraTime: () => number | null, available: boolean) {
  const [on, setOn] = useState(() => available && recall(STORAGE_KEY) === 'on');
  const [period, setPeriodState] = useState<Period>(() => {
    const saved = recall(PERIOD_KEY) as Period | null;
    return saved && PERIODS.includes(saved) ? saved : 'week';
  });
  const setPeriod = useCallback((next: Period) => {
    remember(PERIOD_KEY, next);
    setPeriodState(next);
  }, []);
  const [playing, setPlaying] = useState<NowPlaying[]>([]);
  const [volume, setVolumeState] = useState(recallVolume);
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const player = useRef<SoundtrackPlayer | null>(null);
  const getPlayer = () => {
    if (!player.current) {
      player.current = new SoundtrackPlayer();
      player.current.setVolume(volumeRef.current);
    }
    return player.current;
  };
  const setVolume = useCallback((next: number) => {
    const v = Math.min(1, Math.max(0, next));
    remember(VOLUME_KEY, String(v));
    setVolumeState(v);
    player.current?.setVolume(v);
  }, []);

  /** Switch it on or off: call from a tap (browsers only start audio in response to one). */
  const onRef = useRef(on);
  onRef.current = on;
  const toggle = useCallback(() => {
    const next = !onRef.current;
    if (next) getPlayer().unlock();
    else player.current?.pause();
    remember(STORAGE_KEY, next ? 'on' : 'off');
    setOn(next);
  }, []);

  useEffect(() => {
    if (!on || !available) {
      player.current?.pause();
      setPlaying((prev) => (prev.length ? [] : prev));
      return;
    }
    const p = getPlayer();
    p.unlock();
    // Browsers only start audio from a gesture, and the system can pause it
    // (a phone's date picker, a call): while it's on but not playing, the
    // next tap, key, picked date or return to the page starts it again.
    const resume = () => {
      if (!p.running) p.unlock();
    };
    const resumeWhenShown = () => {
      if (document.visibilityState === 'visible') resume();
    };
    const gestures = ['pointerdown', 'pointerup', 'keydown', 'change'] as const;
    for (const type of gestures) window.addEventListener(type, resume, true);
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resumeWhenShown);
    let frame = 0;
    let reportedAt = 0;
    let reported = '';
    let steppedAt = 0;
    const step = (t: number) => {
      steppedAt = t;
      const camTime = cameraTime();
      if (camTime === null) return;
      p.tick(camTime, period);
      if (t - reportedAt < REPORT_MS) return;
      reportedAt = t;
      const now = p.nowPlaying();
      const sig = signature(now);
      if (sig !== reported) {
        reported = sig;
        setPlaying(now);
      }
    };
    const loop = (t: number) => {
      frame = requestAnimationFrame(loop);
      step(t);
    };
    frame = requestAnimationFrame(loop);
    // In a headset (immersive VR or AR) the page's animation frames stop:
    // only the session's run. Keep the soundtrack following the camera on a
    // timer whenever they stall, or the song would never change there.
    const backstop = window.setInterval(() => {
      const t = performance.now();
      if (t - steppedAt > BACKSTOP_MS) step(t);
    }, BACKSTOP_MS / 2);
    return () => {
      cancelAnimationFrame(frame);
      window.clearInterval(backstop);
      for (const type of gestures) window.removeEventListener(type, resume, true);
      window.removeEventListener('focus', resume);
      document.removeEventListener('visibilitychange', resumeWhenShown);
    };
  }, [on, available, cameraTime, period]);

  useEffect(
    () => () => {
      player.current?.dispose();
      player.current = null;
    },
    [],
  );

  return { on: on && available, toggle, period, setPeriod, playing, volume, setVolume };
}
