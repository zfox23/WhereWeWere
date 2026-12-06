/**
 * The 3D timeline in a headset (WebXR): VR, or mixed reality where the
 * device supports it (Quest's passthrough).
 *
 * The track floats at chest height, about 1.5 m wide, with the camera's
 * moment where you stand: the future stretches ahead of you into the fog
 * and the past runs behind you. Move through time with a thumbstick, or by
 * grabbing the track (trigger, grip, or a pinch on Vision Pro) and pulling
 * it toward you or pushing it away.
 */

import { HOUR_MS, nearHours } from './timeScale';

export type XRMode = 'immersive-vr' | 'immersive-ar';

/** Height of the track above the floor (metres). */
export const XR_CHEST_HEIGHT = 1.2;
/** Width of the whole track, every lane at full width (metres). */
export const XR_TRACK_WIDTH_M = 1.5;
/** How far the track is drawn ahead and behind (metres). */
export const XR_DRAW_DISTANCE_M = 20;
/** VR fog: starts and ends (metres). */
export const XR_FOG_NEAR_M = 4;
export const XR_FOG_FAR_M = 18;
/** Where records stand up: this far in front of you (metres). */
export const XR_READING_SPOT_M = 0.35;
/** Thumbstick dead zone. */
const STICK_DEAD_ZONE = 0.15;
/** A full thumbstick push moves this share of the near stretch per second. */
const STICK_SPEED = 0.5;

/** The XR modes this browser and device can start, VR first. */
export async function supportedXRModes(xr: XRSystem | undefined = typeof navigator !== 'undefined' ? navigator.xr : undefined): Promise<XRMode[]> {
  if (!xr) return [];
  const modes: XRMode[] = [];
  for (const mode of ['immersive-vr', 'immersive-ar'] as const) {
    try {
      if (await xr.isSessionSupported(mode)) modes.push(mode);
    } catch {
      // Blocked by policy or unsupported: leave it out.
    }
  }
  return modes;
}

/** Metres per world unit, so `trackWidthUnits` spans XR_TRACK_WIDTH_M. */
export function xrScale(trackWidthUnits: number): number {
  return XR_TRACK_WIDTH_M / Math.max(1, trackWidthUnits);
}

/**
 * Time moved by pulling the track: a hand moving `dzMetres` toward you
 * (+z, the track coming with it) brings what was ahead closer, so time moves
 * toward the present.
 */
export function grabDeltaMs(dzMetres: number, metresPerUnit: number, unitsPerHour: number): number {
  return (dzMetres / metresPerUnit / unitsPerHour) * HOUR_MS;
}

/**
 * Time moved by a thumbstick in `dtSeconds`: pushing forward (axis negative,
 * as gamepads report it) moves toward the present.
 */
export function stickDeltaMs(axisY: number, dtSeconds: number, unitsPerHour: number): number {
  if (Math.abs(axisY) < STICK_DEAD_ZONE) return 0;
  const strength = (Math.abs(axisY) - STICK_DEAD_ZONE) / (1 - STICK_DEAD_ZONE);
  return -Math.sign(axisY) * strength * STICK_SPEED * nearHours(unitsPerHour) * HOUR_MS * dtSeconds;
}

/** How far ahead and behind to draw the track, in time. */
export function xrRangeMs(metresPerUnit: number, unitsPerHour: number): number {
  return (XR_DRAW_DISTANCE_M / metresPerUnit / unitsPerHour) * HOUR_MS;
}
