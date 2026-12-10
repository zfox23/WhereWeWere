/**
 * The ground under the track: dark, grainy, with faint contour lines, out
 * to the horizon, where it thins out into the sky.
 *
 * It's flat, below everything (other people's tracks sink toward it), and
 * the contours are drawn like a map's: lines of a landscape whose hills are
 * the track's own near the track (see TrackRelief), wandering on their own
 * away from it. Their spacing doubles as they crowd together on screen, so
 * they stay a few pixels apart from close in to a month away.
 *
 * The landscape is pinned to the world, so it stays put under the track as
 * you scroll; when the curve is worked out again (zooming swells it, and it
 * re-centres now and then) the landscape shifts with the camera's moment,
 * so the ground under you never jumps.
 *
 * It's dark everywhere, so the bloom pass (which only glows what's bright)
 * leaves it alone.
 */

import * as THREE from 'three';
import type { CurveTable } from '../curve';

const NOISE_SIZE = 256;

/** A small seeded random number generator (the same floor every time). */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A tileable noise texture: R and G smooth value noise (coarse, medium), B fine grain. */
function makeNoiseTexture(): THREE.DataTexture {
  const n = NOISE_SIZE;
  const data = new Uint8Array(n * n * 4);
  const rand = seededRandom(0x5eed);
  const layer = (cells: number) => {
    const grid = new Float32Array(cells * cells).map(() => rand());
    const at = (x: number, y: number) => grid[((y + cells) % cells) * cells + ((x + cells) % cells)];
    const out = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * cells;
        const fy = (y / n) * cells;
        const ix = Math.floor(fx);
        const iy = Math.floor(fy);
        let tx = fx - ix;
        let ty = fy - iy;
        tx = tx * tx * (3 - 2 * tx);
        ty = ty * ty * (3 - 2 * ty);
        const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * tx;
        const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * tx;
        out[y * n + x] = a + (b - a) * ty;
      }
    }
    return out;
  };
  const coarse = layer(8);
  const medium = layer(32);
  for (let i = 0; i < n * n; i++) {
    data[i * 4] = Math.round(coarse[i] * 255);
    data[i * 4 + 1] = Math.round(medium[i] * 255);
    data[i * 4 + 2] = Math.round(rand() * 255);
    data[i * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Cells across the track's relief map. */
const RELIEF_CELLS = 128;
/** Box blur passes (and radius, in cells) spreading the track's heights to the land beside it. */
const RELIEF_BLUR = { passes: 3, radius: 2 };
/** How often (ms) the relief may be worked out again while the curve keeps changing (zooming). */
const RELIEF_EVERY_MS = 120;

/**
 * The track's hills as a map around the camera: each cell's height (the
 * track's, spread out to the land beside it) and how much the track
 * decides it (1 on the track, fading to 0 a few cells away).
 */
export class TrackRelief {
  readonly texture: THREE.DataTexture;
  /** World x, z of the map's centre, and the width it spans (world units). */
  readonly centre = new THREE.Vector2();
  extent = 0;
  private data = new Uint16Array(RELIEF_CELLS * RELIEF_CELLS * 2);
  private sumY = new Float32Array(RELIEF_CELLS * RELIEF_CELLS);
  private sumW = new Float32Array(RELIEF_CELLS * RELIEF_CELLS);
  private tmp = new Float32Array(RELIEF_CELLS * RELIEF_CELLS);
  private curveVersion = -1;
  private builtAt = -Infinity;
  /** A rebuild was put off (the curve changed too soon after the last). */
  pending = false;

  constructor() {
    this.texture = new THREE.DataTexture(this.data, RELIEF_CELLS, RELIEF_CELLS, THREE.RGFormat, THREE.HalfFloatType);
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.wrapS = this.texture.wrapT = THREE.ClampToEdgeWrapping;
  }

  /**
   * Keep the map around (cx, cz), `extent` wide, for the curve as it is.
   * Returns whether it was rebuilt.
   */
  follow(curve: CurveTable, cx: number, cz: number, extent: number, now: number): boolean {
    const moved = Math.hypot(cx - this.centre.x, cz - this.centre.y) > this.extent / 5;
    const resized = extent > this.extent * 1.35 || extent < this.extent / 1.35;
    const reshaped = curve.version !== this.curveVersion;
    if (!moved && !resized && !reshaped) {
      this.pending = false;
      return false;
    }
    if (!moved && !resized && now - this.builtAt < RELIEF_EVERY_MS) {
      this.pending = true;
      return false;
    }
    this.pending = false;
    this.build(curve, cx, cz, extent);
    this.builtAt = now;
    return true;
  }

  private build(curve: CurveTable, cx: number, cz: number, extent: number) {
    const n = RELIEF_CELLS;
    const cell = extent / n;
    this.curveVersion = curve.version;
    this.extent = extent;
    this.centre.set(cx, cz);
    const { sumY, sumW, tmp } = this;
    sumY.fill(0);
    sumW.fill(0);
    const d = curve.data;
    // About two samples a cell.
    const stride = Math.max(1, Math.floor(cell / 2 / 0.5));
    const x0 = cx - extent / 2;
    const z0 = cz - extent / 2;
    for (let i = 0; i < curve.count; i += stride) {
      const gx = Math.floor((d[i * 4] - x0) / cell);
      const gz = Math.floor((d[i * 4 + 2] - z0) / cell);
      if (gx < 0 || gz < 0 || gx >= n || gz >= n) continue;
      sumY[gz * n + gx] += d[i * 4 + 1];
      sumW[gz * n + gx] += 1;
    }
    // Spread to the land beside it.
    for (const arr of [sumY, sumW]) {
      for (let p = 0; p < RELIEF_BLUR.passes; p++) {
        boxBlur(arr, tmp, n, RELIEF_BLUR.radius, true);
        boxBlur(tmp, arr, n, RELIEF_BLUR.radius, false);
      }
    }
    const peak = (2 * RELIEF_BLUR.radius + 1) ** -1;
    for (let i = 0; i < n * n; i++) {
      const w = sumW[i];
      this.data[i * 2] = THREE.DataUtils.toHalfFloat(w > 1e-4 ? sumY[i] / w : 0);
      this.data[i * 2 + 1] = THREE.DataUtils.toHalfFloat(Math.min(1, w / peak));
    }
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
  }
}

/** One box blur pass along rows (or columns), `src` into `dst`. */
function boxBlur(src: Float32Array, dst: Float32Array, n: number, r: number, rows: boolean) {
  const span = 2 * r + 1;
  for (let a = 0; a < n; a++) {
    let sum = 0;
    const at = (b: number) => (rows ? src[a * n + b] : src[b * n + a]);
    for (let b = -r; b <= r; b++) if (b >= 0 && b < n) sum += at(b);
    for (let b = 0; b < n; b++) {
      dst[rows ? a * n + b : b * n + a] = sum / span;
      const out = b - r;
      const inn = b + r + 1;
      if (out >= 0) sum -= at(out);
      if (inn < n) sum += at(inn);
    }
  }
}

const VERTEX = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec3 vWorld;
  uniform sampler2D noise;
  uniform sampler2D relief;
  uniform vec4 reliefArea; // centre x, z, extent, on (0/1)
  uniform vec2 landOffset;
  uniform vec3 baseColour;
  uniform vec3 lineColour;
  uniform vec3 fogColour;
  uniform float fogNear;
  uniform float fogFar;
  uniform float edge;
  uniform float contours;

  float n(vec2 p, float scale, mat2 turn) {
    return texture2D(noise, turn * p / scale).r * 2.0 - 1.0;
  }

  // Contour lines every 'interval' of height, about a pixel wide.
  float lines(float h, float interval, float aa) {
    float d = abs(fract(h / interval + 0.5) - 0.5) * interval;
    return 1.0 - smoothstep(0.6 * aa, 1.6 * aa, d);
  }

  void main() {
    vec2 land = vWorld.xz + landOffset;
    float dist = distance(cameraPosition, vWorld);

    // The landscape: slow wandering hills...
    const mat2 T1 = mat2(0.8, 0.6, -0.6, 0.8);
    const mat2 T2 = mat2(0.28, -0.96, 0.96, 0.28);
    float h = n(land, 2400.0, T1) * 3.0 + n(land, 900.0, T2) * 1.2 + n(land, 300.0, T1) * 0.45;
    // ...that become the track's own near it.
    if (reliefArea.w > 0.5) {
      vec2 ruv = (vWorld.xz - reliefArea.xy) / reliefArea.z + 0.5;
      if (all(greaterThan(ruv, vec2(0.0))) && all(lessThan(ruv, vec2(1.0)))) {
        vec2 r = texture2D(relief, ruv).rg;
        h = mix(h, r.r, smoothstep(0.0, 1.0, r.g));
      }
    }

    // Mottling and grain, in world space (mipmaps calm them far off).
    float mottle = texture2D(noise, T2 * land / 300.0).g;
    float grain = texture2D(noise, land / 40.0).b;
    vec3 colour = baseColour * (0.7 + 0.35 * mottle + 0.3 * grain);

    // Contours, spaced so they never crowd closer than a few pixels.
    if (contours > 0.5) {
      float aa = max(fwidth(h), 1e-5);
      float k = max(0.0, log2(aa * 7.0 / 0.25));
      float level = floor(k);
      float fade = fract(k);
      float i1 = 0.25 * exp2(level);
      // The finest lines fade out as they crowd; the next spacing up stays.
      float minor = max(lines(h, i1 * 2.0, aa), lines(h, i1, aa) * (1.0 - fade));
      // Every fourth line a little stronger.
      float major = max(lines(h, i1 * 8.0, aa), lines(h, i1 * 4.0, aa) * (1.0 - fade));
      float line = max(minor * 0.55, major);
      colour = mix(colour, lineColour, line * 0.9);
    }

    // Fades with the track into the dark, then thins out into the sky at
    // the horizon (the sky's own colours there, sunset glow and all).
    colour = mix(colour, fogColour, smoothstep(fogNear, fogFar, dist));
    gl_FragColor = vec4(colour, 1.0 - smoothstep(fogFar * 0.97, edge, dist));
  }
`;

export class Floor {
  readonly mesh: THREE.Mesh;
  readonly relief = new TrackRelief();
  private material: THREE.ShaderMaterial;
  private noise = makeNoiseTexture();
  /** Keeps the landscape still under the camera's moment when the curve is worked out again. */
  private landOffset = new THREE.Vector2();
  private lastMoment = new THREE.Vector2();
  private lastVersion = -1;

  constructor() {
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      // See-through only at the horizon; drawn before anything else see-through.
      transparent: true,
      uniforms: {
        noise: { value: this.noise },
        relief: { value: this.relief.texture },
        reliefArea: { value: new THREE.Vector4() },
        landOffset: { value: this.landOffset },
        baseColour: { value: new THREE.Color() },
        lineColour: { value: new THREE.Color() },
        fogColour: { value: new THREE.Color() },
        fogNear: { value: 0 },
        fogFar: { value: 1 },
        edge: { value: 2 },
        contours: { value: 1 },
      },
    });
    const geometry = new THREE.PlaneGeometry(2, 2);
    geometry.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -900;
  }

  /**
   * Place the floor under the camera at height `y`, reaching `reach` from
   * the camera, and keep the landscape and relief in step with the curve.
   * Returns whether the relief still needs working out again (draw on).
   */
  update(opts: {
    curve: CurveTable;
    moment: { x: number; z: number };
    camera: THREE.Camera;
    y: number;
    reach: number;
    fogNear: number;
    fogFar: number;
    base: THREE.Color;
    line: THREE.Color;
    fog: THREE.Color;
    contours: boolean;
    now: number;
  }): { pending: boolean } {
    const { curve, moment, camera } = opts;
    // The curve was worked out again: shift the land so the point under
    // the camera's moment is the same bit of land as before.
    if (curve.version !== this.lastVersion) {
      if (this.lastVersion !== -1) {
        this.landOffset.x += this.lastMoment.x - moment.x;
        this.landOffset.y += this.lastMoment.y - moment.z;
      }
      this.lastVersion = curve.version;
    }
    this.lastMoment.set(moment.x, moment.z);

    this.mesh.position.set(camera.position.x, opts.y, camera.position.z);
    this.mesh.scale.set(opts.reach, 1, opts.reach);
    this.mesh.updateMatrixWorld();

    // The relief covers what the fog leaves in view.
    const extent = Math.max(60, opts.fogFar * 1.6);
    this.relief.follow(curve, moment.x, moment.z, extent, opts.now);
    const u = this.material.uniforms;
    (u.reliefArea.value as THREE.Vector4).set(this.relief.centre.x, this.relief.centre.y, this.relief.extent, this.relief.extent > 0 ? 1 : 0);
    (u.baseColour.value as THREE.Color).copy(opts.base);
    (u.lineColour.value as THREE.Color).copy(opts.line);
    (u.fogColour.value as THREE.Color).copy(opts.fog);
    u.fogNear.value = opts.fogNear;
    u.fogFar.value = opts.fogFar;
    u.edge.value = opts.reach * 0.98;
    u.contours.value = opts.contours ? 1 : 0;
    return { pending: this.relief.pending };
  }

  dispose() {
    this.relief.dispose();
    this.noise.dispose();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
