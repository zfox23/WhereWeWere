/**
 * Adaptive quality: when frames run slow, lower the pixel ratio, then turn
 * the bloom glow off. It only ever steps down (a page reload starts again
 * at the top), so it never flickers between levels.
 */

export interface QualityLevel {
  pixelRatio: number;
  bloom: boolean;
}

export const QUALITY_LEVELS: QualityLevel[] = [
  { pixelRatio: 2, bloom: true },
  { pixelRatio: 1.5, bloom: true },
  { pixelRatio: 1.25, bloom: false },
  { pixelRatio: 1, bloom: false },
];

/** Frames to ignore after a change (shader compiles, first loads). */
const WARMUP_FRAMES = 45;
/** Frames averaged per decision. */
const WINDOW_FRAMES = 90;
/** Average frame time above this (seconds) steps quality down. */
const SLOW_FRAME_S = 1 / 40;

export class QualityGovernor {
  private index = 0;
  private skip = WARMUP_FRAMES;
  private total = 0;
  private count = 0;

  constructor(private onChange: (level: QualityLevel) => void) {}

  get level(): QualityLevel {
    return QUALITY_LEVELS[this.index];
  }

  /** Record one frame's duration (seconds). */
  sample(dt: number) {
    if (this.skip > 0) {
      this.skip--;
      return;
    }
    this.total += dt;
    this.count++;
    if (this.count < WINDOW_FRAMES) return;
    const avg = this.total / this.count;
    this.total = 0;
    this.count = 0;
    if (avg > SLOW_FRAME_S && this.index < QUALITY_LEVELS.length - 1) {
      this.index++;
      this.skip = WARMUP_FRAMES;
      this.onChange(this.level);
    }
  }
}
