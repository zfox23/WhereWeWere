/**
 * Play/pause and speed for the 3D timeline's autoplay (see autoplay.ts):
 * a small bar along the bottom, shown only once switched on in the filter
 * panel.
 */

import { Pause, Play } from 'lucide-react';
import { formatSpeed, positionOf, speedAt, type Autoplay } from './autoplay';

export function AutoplayControls({ autoplay }: { autoplay: Autoplay }) {
  const { playing, toggle, speed, setSpeed } = autoplay;
  const label = formatSpeed(speed);
  return (
    <div
      role="group"
      aria-label="Autoplay"
      className="absolute z-40 bottom-3 max-sm:bottom-auto max-sm:top-16 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full bg-gray-900/80 backdrop-blur pl-1 pr-3 py-1 shadow-lg ring-1 ring-white/10"
    >
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pause autoplay' : 'Play: drift forward through time'}
        aria-pressed={playing}
        title={playing ? 'Pause (P)' : 'Play (P)'}
        className="flex h-8 w-8 items-center justify-center rounded-full text-white hover:bg-white/15"
      >
        {playing ? <Pause size={16} /> : <Play size={16} />}
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.005}
        value={positionOf(speed)}
        onChange={(e) => setSpeed(speedAt(Number(e.target.value)))}
        aria-label="Autoplay speed"
        aria-valuetext={label}
        className="h-1 w-28 sm:w-40 cursor-pointer accent-white"
      />
      <span className="w-16 text-right text-xs tabular-nums text-gray-300">{label}</span>
    </div>
  );
}
