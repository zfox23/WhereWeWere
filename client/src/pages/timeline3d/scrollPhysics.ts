/**
 * Moving the camera through time: wheel, drag and fling input with easing.
 *
 * Input moves a target moment; the camera's moment glides toward it. A drag
 * follows the finger directly, and letting go mid-swipe carries on in the
 * same direction (momentum). The camera can't move past the present: its
 * moment stays at least `presentGapMs` before now, so the now line stays in
 * view ahead.
 */

import { HOUR_MS } from './timeScale';

/** How quickly the camera catches up with the target (per second). */
const EASE_RATE = 9;
/** How far a fling carries, as seconds of the release velocity. */
const FLING_SECONDS = 0.45;

export interface ScrollOptions {
  /** Skip easing and momentum (prefers-reduced-motion). */
  reducedMotion?: boolean;
}

export class TimeScroller {
  current: number;
  target: number;
  presentGapMs: number;
  reducedMotion: boolean;
  private dragLastY: number | null = null;
  private dragLastAt = 0;
  private dragVelocity = 0; // ms of timeline per ms of wall time

  constructor(startMs: number, presentGapMs: number, opts: ScrollOptions = {}) {
    this.current = startMs;
    this.target = startMs;
    this.presentGapMs = presentGapMs;
    this.reducedMotion = Boolean(opts.reducedMotion);
  }

  /** Latest moment the camera may sit at. */
  upperBound(nowMs: number): number {
    return nowMs - this.presentGapMs;
  }

  private clamp(nowMs: number) {
    const max = this.upperBound(nowMs);
    if (this.target > max) this.target = max;
  }

  /**
   * Wheel or trackpad scroll. Positive `deltaY` (scrolling down) goes back
   * in time. `msPerPixel` sets how much time one pixel of scroll covers.
   */
  wheel(deltaY: number, msPerPixel: number, nowMs: number) {
    this.target -= deltaY * msPerPixel;
    this.clamp(nowMs);
    if (this.reducedMotion) this.current = this.target;
  }

  /** Finger or mouse goes down at screen y. */
  dragStart(y: number, atMs: number) {
    this.dragLastY = y;
    this.dragLastAt = atMs;
    this.dragVelocity = 0;
  }

  /**
   * Finger moves. Pushing the track up the screen (like scrolling a page
   * down) goes back in time.
   */
  dragMove(y: number, atMs: number, msPerPixel: number, nowMs: number) {
    if (this.dragLastY === null) return;
    const dy = this.dragLastY - y; // > 0 when the finger moves up
    const dt = Math.max(1, atMs - this.dragLastAt);
    const deltaMs = -dy * msPerPixel;
    this.target += deltaMs;
    this.current = this.target;
    // Smooth the velocity so one jittery sample doesn't decide the fling.
    this.dragVelocity = this.dragVelocity * 0.6 + (deltaMs / dt) * 0.4;
    this.dragLastY = y;
    this.dragLastAt = atMs;
    this.clamp(nowMs);
    this.current = Math.min(this.current, this.upperBound(nowMs));
  }

  /** Finger lifts: keep going for a moment in the direction of the swipe. */
  dragEnd(atMs: number, nowMs: number) {
    if (this.dragLastY === null) return;
    // A pause before lifting means no fling.
    const idle = atMs - this.dragLastAt;
    if (!this.reducedMotion && idle < 80) {
      this.target += this.dragVelocity * FLING_SECONDS * 1000;
      this.clamp(nowMs);
    }
    this.dragLastY = null;
    this.dragVelocity = 0;
  }

  get dragging(): boolean {
    return this.dragLastY !== null;
  }

  /** Move straight away by `deltaMs` (a headset's thumbstick or a pulled track). */
  nudge(deltaMs: number, nowMs: number) {
    this.target += deltaMs;
    this.clamp(nowMs);
    this.current = this.target;
  }

  /**
   * Autoplay: carry the camera steadily forward in time by `msPerSecond`
   * of timeline per second (paused while a finger holds the track). A
   * scroll or jump meanwhile still glides as usual and the drift carries on
   * from there. Returns true once it has reached the present.
   */
  drift(dtSeconds: number, msPerSecond: number, nowMs: number): boolean {
    const max = this.upperBound(nowMs);
    if (this.dragging || msPerSecond <= 0) return this.target >= max;
    const delta = msPerSecond * Math.max(0, dtSeconds);
    this.target = Math.min(this.target + delta, max);
    this.current = Math.min(this.current + delta, max);
    return this.target >= max;
  }

  /** Jump (with a glide) to a moment, e.g. "Now" or a picked date. */
  goTo(ms: number, nowMs: number) {
    this.target = ms;
    this.clamp(nowMs);
    if (this.reducedMotion) this.current = this.target;
  }

  /**
   * Advance the glide by `dtSeconds`. Returns true while the camera is still
   * moving (so the caller knows to keep rendering).
   */
  step(dtSeconds: number, nowMs: number): boolean {
    this.clamp(nowMs);
    if (this.current > this.upperBound(nowMs)) this.current = this.upperBound(nowMs);
    if (this.reducedMotion || this.dragging) {
      if (!this.dragging) this.current = this.target;
      return false;
    }
    const diff = this.target - this.current;
    if (Math.abs(diff) < 1000) {
      // Within a second of timeline: settle.
      this.current = this.target;
      return false;
    }
    const k = 1 - Math.exp(-EASE_RATE * Math.max(0, dtSeconds));
    this.current += diff * k;
    return true;
  }
}

/** Time covered by one pixel of scrolling, so one screen height ≈ the near stretch. */
export function msPerPixel(nearHours: number, viewportHeight: number): number {
  return (nearHours * HOUR_MS) / Math.max(200, viewportHeight);
}
