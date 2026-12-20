/**
 * Band Class — the listen button (and the volume slider under it), shared by
 * the classroom and a student's page. Sound that was on last time is "armed":
 * the first click anywhere starts it. Once started in this visit, a page
 * starts it at once, so going from the classroom to a student keeps playing.
 */

import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { getVolume, onVolume, rememberSound, setSoundLive, setVolume, soundLive, soundWanted } from './audio';

export interface SoundEngine {
  start(): void;
  stop(): void;
}

export function SoundControl({ engine, onChange, listeningLabel = 'Listening · mute' }: { engine: SoundEngine; onChange?: (on: boolean) => void; listeningLabel?: string }) {
  const [on, setOn] = useState(false);
  const [armed, setArmed] = useState(false);
  const [volume, setVol] = useState(getVolume());
  useEffect(() => onVolume(setVol), []);

  const turn = (next: boolean) => {
    setOn(next);
    onChange?.(next);
  };

  // Carry on, or wait for the first click, as last time.
  useEffect(() => {
    if (!soundWanted()) return;
    if (soundLive()) {
      engine.start();
      turn(true);
    } else setArmed(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine]);

  useEffect(() => {
    if (!armed) return;
    const start = () => {
      engine.start();
      setSoundLive(true);
      turn(true);
      setArmed(false);
    };
    document.addEventListener('pointerdown', start, { once: true });
    return () => document.removeEventListener('pointerdown', start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [armed, engine]);

  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (on || armed) {
      engine.stop();
      setArmed(false);
      setSoundLive(false);
      rememberSound(false);
      turn(false);
    } else {
      engine.start();
      setSoundLive(true);
      rememberSound(true);
      turn(true);
    }
  };

  const pct = Math.round(volume * 100);
  return (
    <div className="flex flex-col items-stretch gap-1">
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={toggle}
        className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-stone-300 hover:text-white"
        aria-pressed={on}
      >
        {on ? <Volume2 size={14} /> : <VolumeX size={14} />}
        {on ? listeningLabel : armed ? 'Click anywhere to listen' : 'Click to listen'}
      </button>
      <label className="flex items-center gap-1.5 px-2 text-[10px] text-stone-500" onPointerDown={(e) => e.stopPropagation()}>
        <span className="sr-only">Volume</span>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={pct}
          onChange={(e) => setVolume(Number(e.target.value) / 100)}
          aria-label="Volume"
          aria-valuetext={`${pct}%`}
          className="h-1 min-w-0 flex-1 cursor-pointer accent-amber-300"
        />
        <span className="w-7 text-right tabular-nums">{pct}%</span>
      </label>
    </div>
  );
}
