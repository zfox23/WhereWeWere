/**
 * Adaptive quality. Desktops start at the top: multisampled (smooth edges)
 * and drawn at 1.5× the screen's resolution, then shed those as frames run
 * slow; phones start where they always have. Below that: lower pixel
 * ratios, then no bloom glow.
 *
 * When frames have run comfortably fast for a while it steps back up (a
 * moment of slowness, like a big image loading, shouldn't cost a fast
 * machine its quality for good), but never to a level that has already
 * proved too slow twice, so it can't flicker between levels.
 */

export interface QualityLevel {
  /** Most pixels drawn per CSS pixel. */
  pixelRatio: number;
  /** Draw at up to this multiple of the screen's own resolution (supersampling). */
  supersample: number;
  /** Multisampling (0: none). */
  samples: number;
  bloom: boolean;
  /** Over-bright neon and sun with a wider glow, tone mapped (see TimelineScene.applyQuality). */
  hdr: boolean;
  /** A smoothing pass for what multisampling misses (thin lines, shader detail). */
  smaa: boolean;
}

export const QUALITY_LEVELS: QualityLevel[] = [
  { pixelRatio: 2, supersample: 1.5, samples: 4, bloom: true, hdr: true, smaa: true },
  { pixelRatio: 2, supersample: 1, samples: 4, bloom: true, hdr: true, smaa: true },
  { pixelRatio: 2, supersample: 1, samples: 0, bloom: true, hdr: false, smaa: false },
  { pixelRatio: 1.5, supersample: 1, samples: 0, bloom: true, hdr: false, smaa: false },
  { pixelRatio: 1.25, supersample: 1, samples: 0, bloom: false, hdr: false, smaa: false },
  { pixelRatio: 1, supersample: 1, samples: 0, bloom: false, hdr: false, smaa: false },
];

/** Where phones (and anything without a fine pointer) start: no multisampling, no supersampling. */
export const PHONE_START_LEVEL = 2;

/** Pixels drawn per CSS pixel at a level, on a screen with this device pixel ratio. */
export function pixelRatioFor(level: QualityLevel, devicePixelRatio: number): number {
  return Math.min(level.pixelRatio, Math.max(1, devicePixelRatio || 1) * level.supersample);
}

/** Frames to ignore after a change (shader compiles, first loads). */
const WARMUP_FRAMES = 45;
/** Frames averaged per decision. */
const WINDOW_FRAMES = 90;
/** Average frame time above this (seconds) steps quality down. */
const SLOW_FRAME_S = 1 / 40;
/** Average frame time below this (seconds), FAST_WINDOWS windows running, steps quality up. */
const FAST_FRAME_S = 1 / 50;
const FAST_WINDOWS = 3;
/** A level that has proved too slow this many times isn't tried again. */
const MAX_FAILS = 2;

export class QualityGovernor {
  private index: number;
  private skip = WARMUP_FRAMES;
  private total = 0;
  private count = 0;
  private fastWindows = 0;
  private fails = new Array(QUALITY_LEVELS.length).fill(0);

  constructor(
    private onChange: (level: QualityLevel) => void,
    private readonly top = 0,
  ) {
    this.index = top;
  }

  get level(): QualityLevel {
    return QUALITY_LEVELS[this.index];
  }

  get levelIndex(): number {
    return this.index;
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
      this.fails[this.index]++;
      this.fastWindows = 0;
      this.change(this.index + 1);
    } else if (avg < FAST_FRAME_S && this.index > this.top && this.fails[this.index - 1] < MAX_FAILS) {
      if (++this.fastWindows >= FAST_WINDOWS) {
        this.fastWindows = 0;
        this.change(this.index - 1);
      }
    } else {
      this.fastWindows = 0;
    }
  }

  private change(index: number) {
    this.index = index;
    this.skip = WARMUP_FRAMES;
    this.onChange(this.level);
  }
}
