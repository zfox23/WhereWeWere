/**
 * Just enough astronomy for the sky: where the sun is, and how to turn the
 * Milky Way (a panorama in galactic coordinates) so it sits where it really
 * was in the sky over a place at a moment.
 *
 * World directions on the page: +x east, -z north, +y up (the camera faces
 * north when zoomed out, see zoom.ts fixedHeadingFor).
 *
 * Accurate to a fraction of a degree, plenty for a backdrop.
 */

const DEG = Math.PI / 180;
const J2000_JD = 2451545.0;
const UNIX_EPOCH_JD = 2440587.5;

/** Days since J2000.0. */
function daysSinceJ2000(ms: number): number {
  return ms / 86400000 + UNIX_EPOCH_JD - J2000_JD;
}

/** Local sidereal time (radians, 0..2π) at a longitude (degrees, east positive). */
export function localSiderealTime(ms: number, lonDeg: number): number {
  const d = daysSinceJ2000(ms);
  const gmstHours = 18.697374558 + 24.06570982441908 * d;
  const lst = (gmstHours / 24) * 2 * Math.PI + lonDeg * DEG;
  const tau = 2 * Math.PI;
  return ((lst % tau) + tau) % tau;
}

export interface SunPosition {
  /** Degrees above the horizon (negative below). */
  altitude: number;
  /** Degrees clockwise from north (east 90). */
  azimuth: number;
  /** Degrees since local solar noon (-180..180; negative in the morning). */
  hourAngle: number;
}

/** Where the sun is in the sky over (lat, lon) at `ms`. */
export function sunPosition(ms: number, latDeg: number, lonDeg: number): SunPosition {
  const d = daysSinceJ2000(ms);
  const g = (357.529 + 0.98560028 * d) * DEG;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
  const e = (23.439 - 0.00000036 * d) * DEG;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const H = localSiderealTime(ms, lonDeg) - ra;
  const phi = latDeg * DEG;
  const east = -Math.cos(dec) * Math.sin(H);
  const north = Math.sin(dec) * Math.cos(phi) - Math.cos(dec) * Math.cos(H) * Math.sin(phi);
  const up = Math.sin(dec) * Math.sin(phi) + Math.cos(dec) * Math.cos(H) * Math.cos(phi);
  const azimuth = ((Math.atan2(east, north) / DEG) % 360 + 360) % 360;
  const hourAngle = ((((H / DEG) % 360) + 540) % 360) - 180;
  return { altitude: Math.asin(Math.max(-1, Math.min(1, up))) / DEG, azimuth, hourAngle };
}

/** Equatorial (J2000) to galactic coordinates, row-major. */
const EQ_TO_GAL = [
  -0.0548755604, -0.8734370902, -0.4838350155,
  0.4941094279, -0.444829630, 0.7469822445,
  -0.867666149, -0.1980763734, 0.4559837762,
];

/**
 * The matrix (row-major, 3×3) taking a world direction (see the top) to
 * galactic coordinates (x toward the galactic centre, z toward the north
 * galactic pole) over (lat, lon) at `ms`.
 */
export function worldToGalactic(ms: number, latDeg: number, lonDeg: number, out: number[] = new Array(9)): number[] {
  const phi = latDeg * DEG;
  const theta = localSiderealTime(ms, lonDeg);
  const sp = Math.sin(phi);
  const cp = Math.cos(phi);
  // Horizon directions in world coordinates: the celestial pole, the
  // equator on the meridian (Q) and west (W).
  const P = [0, sp, -cp];
  const Q = [0, cp, sp];
  const W = [-1, 0, 0];
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  // Equatorial axes (toward RA 0h, RA 6h, the pole) in world coordinates.
  const X = [ct * Q[0] + st * W[0], ct * Q[1] + st * W[1], ct * Q[2] + st * W[2]];
  const Y = [st * Q[0] - ct * W[0], st * Q[1] - ct * W[1], st * Q[2] - ct * W[2]];
  const B = [X, Y, P];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[r * 3 + c] = EQ_TO_GAL[r * 3] * B[0][c] + EQ_TO_GAL[r * 3 + 1] * B[1][c] + EQ_TO_GAL[r * 3 + 2] * B[2][c];
    }
  }
  return out;
}

/** Galactic longitude and latitude (degrees) of a world direction, with a matrix from worldToGalactic. */
export function galacticOf(m: number[], dir: [number, number, number]): { l: number; b: number } {
  const x = m[0] * dir[0] + m[1] * dir[1] + m[2] * dir[2];
  const y = m[3] * dir[0] + m[4] * dir[1] + m[5] * dir[2];
  const z = m[6] * dir[0] + m[7] * dir[1] + m[8] * dir[2];
  const l = ((Math.atan2(y, x) / DEG) % 360 + 360) % 360;
  return { l, b: Math.asin(Math.max(-1, Math.min(1, z))) / DEG };
}
