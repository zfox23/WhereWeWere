/** Band Class — finds a preview's beats and levels off the main thread (see beat.ts, levels.ts). */

import { analyseBeats } from './beat';
import { analyseLevels, packLevels } from './levels';

interface Job {
  key: string;
  samples: Float32Array;
  sampleRate: number;
}

const ctx = self as unknown as { onmessage: ((e: MessageEvent<Job>) => void) | null; postMessage: (m: unknown) => void };

ctx.onmessage = (e) => {
  const { key, samples, sampleRate } = e.data;
  let grid = null;
  let levels: string | null = null;
  try {
    levels = packLevels(analyseLevels(samples, sampleRate));
    grid = analyseBeats(samples, sampleRate);
  } catch {
    /* no beat, then */
  }
  ctx.postMessage({ key, grid, levels });
};
