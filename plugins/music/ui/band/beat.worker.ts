/** Band Class — finds a preview's beats off the main thread (see beat.ts). */

import { analyseBeats } from './beat';

interface Job {
  key: string;
  samples: Float32Array;
  sampleRate: number;
}

const ctx = self as unknown as { onmessage: ((e: MessageEvent<Job>) => void) | null; postMessage: (m: unknown) => void };

ctx.onmessage = (e) => {
  const { key, samples, sampleRate } = e.data;
  let grid = null;
  try {
    grid = analyseBeats(samples, sampleRate);
  } catch {
    /* no beat, then */
  }
  ctx.postMessage({ key, grid });
};
