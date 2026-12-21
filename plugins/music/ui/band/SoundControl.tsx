/**
 * Band Class — the sound control (a speaker to turn sound on and off, and a
 * volume slider beside it, in one small pill), shared by
 * the classroom and a student's page. Sound that was on last time is "armed":
 * the first click anywhere starts it. Once started in this visit, a page
 * starts it at once, so going from the classroom to a student keeps playing.
 */

import { useEffect, useState } from 'react';
import { Volume1, Volume2, VolumeX } from 'lucide-react';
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
  const Icon = !on ? VolumeX : volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  // One pill: the speaker turns sound on and off; the slider beside it sets the volume.
  return (
    <div
      className="flex h-8 items-center gap-1.5 rounded-full border border-white/10 bg-black/30 pl-1 pr-3 text-xs text-stone-300"
      onPointerDown={(e) => e.stopPropagation()}
      title={`Volume ${pct}%`}
    >
      <button
        type="button"
        onClick={toggle}
        aria-pressed={on}
        aria-label={on ? listeningLabel : armed ? 'Click anywhere to listen' : 'Click to listen'}
        className={`flex h-6 items-center gap-1 rounded-full px-1.5 hover:text-white ${on ? 'text-amber-200' : ''}`}
      >
        <Icon size={15} />
        {!on && <span>Listen</span>}
      </button>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={pct}
        onChange={(e) => setVolume(Number(e.target.value) / 100)}
        aria-label="Volume"
        aria-valuetext={`${pct}%`}
        className="h-1 w-14 cursor-pointer accent-amber-300 sm:w-16"
      />
      <span className="sr-only">{pct}%</span>
    </div>
  );
}
