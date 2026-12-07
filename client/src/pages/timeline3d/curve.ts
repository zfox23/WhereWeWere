/**
 * The track's curve, sampled: positions and headings every CURVE_STEP world
 * units along the track over a window around the camera, found by adding up
 * the heading (see track.ts) from an anchor moment.
 *
 * The same table goes to the GPU (scene/bend.ts), which bends the straight
 * track-space geometry onto it; here it answers the same question on the
 * CPU (for the camera, picking, label placement and the photo cloud).
 *
 * World positions are relative to the anchor's point on the curve, which
 * stays near the camera (the table is rebuilt around the camera when it
 * wanders far, and whenever the shape changes), so numbers stay small.
 */

import { DAY_MS, HOUR_MS } from './timeScale';
import { headingFrom, headingTerms, heightAt, trackEnergyVersion, type Vec3 } from './track';

/** Distance between samples along the track (world units). */
export const CURVE_STEP = 0.5;
/** How much of the curve (in time, either side of the camera) is worked out; days beyond it aren't drawn. */
export const CURVE_REACH_MS = 50 * DAY_MS;
/** The curve is worked out again around the camera once it has moved this far from where it was. */
const CURVE_RECENTRE_MS = 10 * DAY_MS;

export interface CurveFrame {
  pos: Vec3;
  /** Heading (radians, see headingAt). */
  heading: number;
  /** Unit vector along the track toward the present. */
  tangent: Vec3;
  /** Unit vector to the right, level with the ground. */
  right: Vec3;
  /** Unit vector up from the track surface. */
  up: Vec3;
}

export class CurveTable {
  /** Moment at the table's first sample. */
  startMs = 0;
  /** Moment whose point is the origin. */
  anchorMs = 0;
  count = 0;
  exaggeration = 0;
  /**
   * How much wider than built the track is drawn: everything's sideways
   * offset is stretched by this (zoomed out, so the track fills more of
   * the view). Not part of the table: it can change every frame.
   */
  widthScale = 1;
  /** x, y, z, heading per sample. */
  data = new Float32Array(0);
  /** Bumped on every rebuild (the GPU copy follows it). */
  version = 0;
  /** The energy the table was worked out for (see trackEnergyVersion). */
  private energyVersion = -1;
  /** What doesn't change with zoom, per sample: heading terms and height (see headingTerms). */
  private terms = new Float64Array(0);
  private heights = new Float32Array(0);
  private termsKey = '';

  constructor(readonly unitsPerHour: number) {}

  /** Moment between two samples. */
  get stepMs(): number {
    return (CURVE_STEP / this.unitsPerHour) * HOUR_MS;
  }

  /** Whether `ms` lies inside the table (with a sample to spare at each end). */
  covers(ms: number): boolean {
    const i = this.indexOf(ms);
    return this.count > 2 && i >= 1 && i <= this.count - 2;
  }

  /** Moment of the last sample. */
  get endMs(): number {
    return this.startMs + (this.count - 1) * this.stepMs;
  }

  /**
   * Keep the table worked out around the camera at `camTime` (CURVE_REACH_MS
   * either side, never far past `now`), for this `exaggeration`: rebuilt when
   * the shape changes (the exaggeration, or the energy), the camera wanders
   * far from where it was worked out, or the present outgrows it. Returns
   * whether it was rebuilt.
   */
  follow(camTime: number, now: number, exaggeration: number): boolean {
    const stale =
      this.energyVersion !== trackEnergyVersion() ||
      Math.abs(exaggeration - this.exaggeration) > 1e-6 ||
      Math.abs(camTime - this.anchorMs) > CURVE_RECENTRE_MS ||
      !this.covers(Math.min(now, camTime + CURVE_REACH_MS - DAY_MS));
    if (!stale) return false;
    this.build(camTime, camTime - CURVE_REACH_MS, Math.min(camTime + CURVE_REACH_MS, now + 2 * DAY_MS), exaggeration);
    return true;
  }

  /** Rebuild over [fromMs, toMs], with its origin at `anchorMs`'s point. */
  build(anchorMs: number, fromMs: number, toMs: number, exaggeration: number) {
    const stepMs = this.stepMs;
    const before = Math.ceil((anchorMs - fromMs) / stepMs);
    const after = Math.ceil((toMs - anchorMs) / stepMs);
    const count = before + after + 1;
    if (this.data.length < count * 4) this.data = new Float32Array(count * 4);
    const d = this.data;
    this.count = count;
    this.anchorMs = anchorMs;
    this.startMs = anchorMs - before * stepMs;
    this.exaggeration = exaggeration;
    this.energyVersion = trackEnergyVersion();
    // Zooming only changes the exaggeration: the rest is kept from last time.
    const key = `${this.startMs}:${count}:${trackEnergyVersion()}`;
    if (key !== this.termsKey) {
      this.termsKey = key;
      if (this.terms.length < count * 4) {
        this.terms = new Float64Array(count * 4);
        this.heights = new Float32Array(count);
      }
      const scratch = new Float64Array(4);
      for (let i = 0; i < count; i++) {
        const ms = this.startMs + i * stepMs;
        this.terms.set(headingTerms(ms, scratch), i * 4);
        this.heights[i] = heightAt(ms);
      }
    }
    const terms = this.terms;
    const heading = (i: number) => headingFrom(terms, exaggeration, i * 4);
    // The anchor sits at x = z = 0; walk outward both ways, averaging the
    // heading over each step (trapezoid rule).
    const a = before;
    d[a * 4] = 0;
    d[a * 4 + 2] = 0;
    d[a * 4 + 3] = heading(a);
    for (let i = a + 1; i < count; i++) {
      const h = heading(i);
      const prev = d[(i - 1) * 4 + 3];
      d[i * 4] = d[(i - 1) * 4] + ((Math.sin(prev) + Math.sin(h)) / 2) * CURVE_STEP;
      d[i * 4 + 2] = d[(i - 1) * 4 + 2] - ((Math.cos(prev) + Math.cos(h)) / 2) * CURVE_STEP;
      d[i * 4 + 3] = h;
    }
    for (let i = a - 1; i >= 0; i--) {
      const h = heading(i);
      const next = d[(i + 1) * 4 + 3];
      d[i * 4] = d[(i + 1) * 4] - ((Math.sin(next) + Math.sin(h)) / 2) * CURVE_STEP;
      d[i * 4 + 2] = d[(i + 1) * 4 + 2] + ((Math.cos(next) + Math.cos(h)) / 2) * CURVE_STEP;
      d[i * 4 + 3] = h;
    }
    for (let i = 0; i < count; i++) d[i * 4 + 1] = this.heights[i];
    this.version++;
  }

  /** Fractional sample index of moment `ms`. */
  indexOf(ms: number): number {
    return (ms - this.startMs) / this.stepMs;
  }

  /** The curve at moment `ms` (clamped to the table). */
  frame(ms: number): CurveFrame {
    const fi = Math.max(0, Math.min(this.count - 1.000001, this.indexOf(ms)));
    const i = Math.max(0, Math.min(this.count - 2, Math.floor(fi)));
    const f = fi - i;
    const d = this.data;
    const a = i * 4;
    const b = a + 4;
    const pos = {
      x: d[a] + (d[b] - d[a]) * f,
      y: d[a + 1] + (d[b + 1] - d[a + 1]) * f,
      z: d[a + 2] + (d[b + 2] - d[a + 2]) * f,
    };
    const heading = d[a + 3] + (d[b + 3] - d[a + 3]) * f;
    const slope = (d[b + 1] - d[a + 1]) / CURVE_STEP;
    return frameFrom(pos, heading, slope);
  }

  /**
   * World position of a track-space point (`x` across, `y` up, `z` along,
   * with z = 0 at `zeroMs`): the same bend the GPU applies.
   */
  bend(p: Vec3, zeroMs: number, out: Vec3 = { x: 0, y: 0, z: 0 }): Vec3 {
    const ms = zeroMs + (-p.z / this.unitsPerHour) * HOUR_MS;
    const f = this.frame(ms);
    const across = p.x * this.widthScale;
    out.x = f.pos.x + f.right.x * across + f.up.x * p.y;
    out.y = f.pos.y + f.right.y * across + f.up.y * p.y;
    out.z = f.pos.z + f.right.z * across + f.up.z * p.y;
    return out;
  }
}

/** Frame vectors for a heading and a slope (rise per unit along the track). */
function frameFrom(pos: Vec3, heading: number, slope: number): CurveFrame {
  const s = Math.sin(heading);
  const c = Math.cos(heading);
  const tl = Math.hypot(1, slope);
  const ul = Math.hypot(slope, 1);
  return {
    pos,
    heading,
    tangent: { x: s / tl, y: slope / tl, z: -c / tl },
    right: { x: c, y: 0, z: s },
    up: { x: (-slope * s) / ul, y: 1 / ul, z: (slope * c) / ul },
  };
}
