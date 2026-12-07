/**
 * The 3D timeline's soundtrack switch (see soundtrack.ts): on or off
 * (remembered), what's playing, and the frame loop that mixes for the
 * camera's moment while it's on.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { SoundtrackPlayer, type NowPlaying } from './soundtrack';

const STORAGE_KEY = 'timeline3d.soundtrack';
/** How often the now-playing details are refreshed (ms). */
const REPORT_MS = 250;

function remembered(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

/** A list of what's playing, as text that changes when it visibly would. */
const signature = (playing: NowPlaying[]) => playing.map((p) => `${p.song.songKey}:${p.weight.toFixed(2)}`).join('|');

export function useSoundtrack(cameraTime: () => number | null, available: boolean) {
  const [on, setOn] = useState(() => available && remembered());
  const [playing, setPlaying] = useState<NowPlaying[]>([]);
  const player = useRef<SoundtrackPlayer | null>(null);
  const getPlayer = () => (player.current ??= new SoundtrackPlayer());

  /** Switch it on or off: call from a tap (browsers only start audio in response to one). */
  const onRef = useRef(on);
  onRef.current = on;
  const toggle = useCallback(() => {
    const next = !onRef.current;
    if (next) getPlayer().unlock();
    else player.current?.pause();
    try {
      localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off');
    } catch {
      // Not remembered: fine.
    }
    setOn(next);
  }, []);

  useEffect(() => {
    if (!on || !available) {
      player.current?.pause();
      setPlaying([]);
      return;
    }
    const p = getPlayer();
    // Turned on in an earlier visit: the first tap anywhere starts the audio.
    const unlock = () => p.unlock();
    if (!p.running) {
      p.unlock();
      window.addEventListener('pointerdown', unlock, { once: true });
      window.addEventListener('keydown', unlock, { once: true });
    }
    let frame = 0;
    let reportedAt = 0;
    let reported = '';
    const loop = (t: number) => {
      frame = requestAnimationFrame(loop);
      const camTime = cameraTime();
      if (camTime === null) return;
      p.tick(camTime);
      if (t - reportedAt < REPORT_MS) return;
      reportedAt = t;
      const now = p.nowPlaying();
      const sig = signature(now);
      if (sig !== reported) {
        reported = sig;
        setPlaying(now);
      }
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [on, available, cameraTime]);

  useEffect(
    () => () => {
      player.current?.dispose();
      player.current = null;
    },
    [],
  );

  return { on: on && available, toggle, playing };
}
