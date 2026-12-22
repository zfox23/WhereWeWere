/** Band Class — finds a preview's beats and levels off the main thread (see beat.ts, levels.ts). */
import { analyseBeats } from './beat';
import { analyseLevels, packLevels } from './levels';
const ctx = self;
ctx.onmessage = (e) => {
    const { key, samples, sampleRate } = e.data;
    let grid = null;
    let levels = null;
    try {
        levels = packLevels(analyseLevels(samples, sampleRate));
        grid = analyseBeats(samples, sampleRate);
    }
    catch {
        /* no beat, then */
    }
    ctx.postMessage({ key, grid, levels });
};
