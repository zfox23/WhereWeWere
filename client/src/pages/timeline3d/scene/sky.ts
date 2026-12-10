/**
 * The sky behind the track: photo panoramas for the time of day and the
 * weather (see sky/skyState.ts), crossfaded two at a time, over the real
 * Milky Way turned to where it was (see sky/astro.ts).
 *
 * Drawn first, as one triangle over the whole screen at the far plane, so
 * it costs a few texture reads a pixel and nothing else. It writes alpha 0:
 * the bloom pass only glows what has alpha (see TimelineScene), so a bright
 * daytime sky never glows.
 *
 * Each panorama is the sky only (the zenith down to the horizon; below it
 * the horizon's colours sink into the distant ground's haze), turned so its
 * sun sways gently with the time of day (see skyTurn). Clear nights
 * have no photo: just the stars and a faint glow low down. Night photos'
 * alpha is how much their clouds hide the stars.
 */

import * as THREE from 'three';
import { SKY_MANIFEST } from '../sky/skyManifest';
import type { SkyMix } from '../sky/skyState';

type SkyEntry = { none?: boolean; sunU: number; horizon: string; zenith: string; alpha: boolean; gain: string | false };
const SKIES = SKY_MANIFEST.skies as unknown as Record<string, SkyEntry>;

/** Where the images are served from. */
const BASE = '/skies';
/** Images not shown for this long are let go (unless one of the next two). */
const KEEP_MS = 20_000;
/** The Milky Way photo, a little brighter than it comes, so it reads on a small screen. */
const STAR_GAIN = 1.4;

const VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    // One triangle covering the screen, just inside the far plane.
    vec4 clip = vec4(position.xy, 0.9999, 1.0);
    vec4 world = inverse(projectionMatrix * mat4(mat3(viewMatrix))) * clip;
    vDir = world.xyz / world.w;
    gl_Position = clip;
  }
`;

const FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec3 vDir;
  uniform sampler2D skyA;
  uniform sampler2D skyB;
  uniform sampler2D stars;
  // Per layer: ready (1 when its image is loaded), its turn (u offset), weight.
  uniform vec3 layerA;
  uniform vec3 layerB;
  // Stand-ins while an image loads (and for clear nights): zenith, horizon, alpha.
  uniform vec3 zenithA;
  uniform vec3 horizonA;
  uniform float fallbackAlphaA;
  uniform vec3 zenithB;
  uniform vec3 horizonB;
  uniform float fallbackAlphaB;
  uniform float starsReady;
  uniform float starStrength;
  uniform mat3 toGalactic;
  uniform float spanRad;
  uniform vec3 groundColour;
  // HDR: per layer, a gain map (log2 of how much brighter the real sky is,
  // over gainStops stops) and whether it's in; and whether HDR is on.
  uniform sampler2D gainA;
  uniform sampler2D gainB;
  uniform vec2 gainReady;
  uniform float gainStops;
  uniform float hdr;

  const float PI = 3.141592653589793;

  // Equirectangular lookup without the seam: derivatives from whichever
  // of two wraps is continuous here.
  // 'blur' widens the footprint (a softer, lower-detail read).
  vec4 sampleWrapped(sampler2D tex, vec2 uv, float blur) {
    vec2 a = vec2(fract(uv.x), uv.y);
    vec2 b = vec2(fract(uv.x + 0.5) - 0.5, uv.y);
    vec2 dxa = dFdx(a), dya = dFdy(a), dxb = dFdx(b), dyb = dFdy(b);
    bool useB = dot(dxb, dxb) + dot(dyb, dyb) < dot(dxa, dxa) + dot(dya, dya);
    return textureGrad(tex, a, (useB ? dxb : dxa) * blur, (useB ? dyb : dya) * blur);
  }

  vec4 layer(sampler2D tex, sampler2D gain, float gainOn, vec3 info, vec3 zenith, vec3 horizon, float fallbackAlpha, float az, float alt) {
    if (info.x > 0.5) {
      // Below the horizon the photos have nothing real: carry the horizon's
      // colours down, softened so no row streaks downward.
      float v = 1.0 - (PI * 0.5 - max(alt, PI * 0.5 - spanRad)) / spanRad;
      float blur = 1.0 + 23.0 * smoothstep(0.0, 0.005, -alt);
      vec2 uv = vec2(az / (2.0 * PI) + info.y, clamp(v, 0.002, 0.999));
      vec4 c = sampleWrapped(tex, uv, blur);
      if (hdr > 0.5 && gainOn > 0.5) c.rgb *= exp2(sampleWrapped(gain, uv, blur).r * gainStops);
      return c;
    }
    float h = pow(1.0 - clamp(alt / (PI * 0.5), 0.0, 1.0), 3.0);
    return vec4(mix(zenith, horizon, h), fallbackAlpha);
  }

  void main() {
    vec3 d = normalize(vDir);
    float alt = asin(clamp(d.y, -1.0, 1.0));
    // Well under the horizon the ground covers this completely: skip the work.
    if (alt < -0.006) {
      gl_FragColor = vec4(groundColour, 0.0);
      return;
    }
    float az = atan(d.x, -d.z);

    // The Milky Way, turned to the real sky.
    vec3 starColour = vec3(0.0);
    if (starsReady > 0.5 && starStrength > 0.0) {
      vec3 g = toGalactic * d;
      float l = atan(g.y, g.x);
      float b = asin(clamp(g.z, -1.0, 1.0));
      starColour = sampleWrapped(stars, vec2(0.5 - l / (2.0 * PI), 0.5 + b / PI), 1.0).rgb * starStrength;
      // Undimmed right down to the horizon (just softened over its last half
      // degree, so the edge isn't a jagged line); none below it (the ground).
      starColour *= smoothstep(0.0, 0.009, alt);
    }

    vec4 a = layer(skyA, gainA, gainReady.x, layerA, zenithA, horizonA, fallbackAlphaA, az, alt);
    vec4 b = layer(skyB, gainB, gainReady.y, layerB, zenithB, horizonB, fallbackAlphaB, az, alt);
    // Clear patches of a night sky show the stars; a clear night (no
    // photo) adds its faint glow, brightest low down.
    vec3 ca = mix(starColour, a.rgb, a.a) + (layerA.x > 0.5 ? vec3(0.0) : a.rgb * (1.0 - a.a));
    vec3 cb = mix(starColour, b.rgb, b.a) + (layerB.x > 0.5 ? vec3(0.0) : b.rgb * (1.0 - b.a));
    vec3 colour = ca * layerA.z + cb * layerB.z;
    // Under the horizon: the horizon's glow sinking into the dark ground
    // (the floor fades into this at its far edge).
    colour = mix(colour, groundColour, smoothstep(0.0, 0.006, -alt));
    // Alpha 0: the bloom pass leaves the sky alone, except, with HDR, the
    // truly over-bright (the sun and its glow).
    float glow = hdr > 0.5 ? smoothstep(1.5, 4.0, max(max(colour.r, colour.g), colour.b)) : 0.0;
    gl_FragColor = vec4(colour, glow);
  }
`;

interface Loaded {
  texture: THREE.Texture | null;
  loading: boolean;
  usedAt: number;
}

export interface SkyBackdropOptions {
  /** Big images (desktop): 8K skies (4K where the GPU can't take 8K) and the full-size Milky Way. */
  large: boolean;
  /** An image finished loading (draw again). */
  onLoad: () => void;
  renderer: THREE.WebGLRenderer;
}

export class SkyBackdrop {
  readonly mesh: THREE.Mesh;
  /** The sky's colour at the horizon right now (linear), for the floor's haze. */
  readonly horizon = new THREE.Color();
  private material: THREE.ShaderMaterial;
  private loaded = new Map<string, Loaded>();
  private stars: Loaded = { texture: null, loading: false, usedAt: 0 };
  private loader = new THREE.TextureLoader();
  private size: string;
  private starSize: string;
  private anisotropy: number;
  private disposed = false;
  private hdrOn = false;
  /** Gain maps by file (several skies share one source). */
  private gains = new Map<string, Loaded>();
  private scratchA = new THREE.Color();
  private scratchB = new THREE.Color();

  constructor(private opts: SkyBackdropOptions) {
    const maxTexture = opts.renderer.capabilities.maxTextureSize;
    this.size = opts.large ? (maxTexture >= 8192 ? '8k' : maxTexture >= 4096 ? '4k' : '2k') : '2k';
    this.starSize = opts.large && maxTexture >= 6000 ? '6k' : '2k';
    // Sharper toward the horizon on desktops (where the sky is squeezed most).
    this.anisotropy = Math.min(opts.large ? 16 : 4, opts.renderer.capabilities.getMaxAnisotropy());
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        skyA: { value: null },
        skyB: { value: null },
        stars: { value: null },
        layerA: { value: new THREE.Vector3() },
        layerB: { value: new THREE.Vector3() },
        zenithA: { value: new THREE.Color() },
        horizonA: { value: new THREE.Color() },
        fallbackAlphaA: { value: 1 },
        zenithB: { value: new THREE.Color() },
        horizonB: { value: new THREE.Color() },
        fallbackAlphaB: { value: 1 },
        starsReady: { value: 0 },
        starStrength: { value: 0 },
        toGalactic: { value: new THREE.Matrix3() },
        groundColour: { value: new THREE.Color() },
        gainA: { value: null },
        gainB: { value: null },
        gainReady: { value: new THREE.Vector2() },
        gainStops: { value: SKY_MANIFEST.gainStops },
        hdr: { value: 0 },
        spanRad: { value: THREE.MathUtils.degToRad(90 + SKY_MANIFEST.belowDeg) },
      },
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    // Before everything else.
    this.mesh.renderOrder = -1000;
  }

  /**
   * Show `mix` (from skyMix), with the Milky Way turned by `galactic`
   * (row-major, from worldToGalactic). `next` names skies coming up soon,
   * to fetch ahead.
   */
  update(mix: SkyMix, galactic: number[], now: number, next: string[] = []) {
    const u = this.material.uniforms;
    const layers = [mix.layers[0], mix.layers[1] ?? { key: mix.layers[0].key, weight: 0 }];
    const sunTurn = mix.turn / 360;
    let starsWanted = 0;
    this.horizon.setRGB(0, 0, 0);
    layers.forEach((layer, i) => {
      const suffix = i === 0 ? 'A' : 'B';
      const entry = SKIES[layer.key];
      const tex = layer.weight > 0 || i === 0 ? this.texture(layer.key, now) : null;
      const info = u[`layer${suffix}`].value as THREE.Vector3;
      // Turn the photo so its sun sits where the sky's turn says (see skyTurn).
      info.set(tex ? 1 : 0, entry ? entry.sunU - sunTurn : 0, layer.weight);
      u[`sky${suffix}`].value = tex;
      const gain = this.hdrOn && tex && entry?.gain ? this.gainTexture(entry.gain, now) : null;
      u[`gain${suffix}`].value = gain;
      (u.gainReady.value as THREE.Vector2).setComponent(i, gain ? 1 : 0);
      if (entry) {
        (u[`zenith${suffix}`].value as THREE.Color).set(entry.zenith);
        (u[`horizon${suffix}`].value as THREE.Color).set(entry.horizon);
        // A loading image stands in as its colours; a clear night shows its stars.
        u[`fallbackAlpha${suffix}`].value = entry.none ? 0 : 1;
        this.horizon.add((i === 0 ? this.scratchA : this.scratchB).set(entry.horizon).multiplyScalar(layer.weight));
        if (entry.alpha) starsWanted += layer.weight;
      }
    });
    for (const key of next) this.texture(key, now);

    // Stars only behind night skies (twilight and day photos are opaque).
    const strength = STAR_GAIN * mix.stars * Math.min(1, starsWanted * 1.5);
    if (strength > 0) this.starsTexture(now);
    u.stars.value = this.stars.texture;
    u.starsReady.value = this.stars.texture ? 1 : 0;
    u.starStrength.value = strength;
    const m = galactic;
    (u.toGalactic.value as THREE.Matrix3).set(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8]);
    this.release(now);
  }

  /** Real sky brightness (the sun can glow), on desktops at the top quality levels. */
  setHdr(on: boolean) {
    this.material.uniforms.hdr.value = on ? 1 : 0;
    this.hdrOn = on;
  }

  /** The distant ground's haze (the floor's fog), which the sky turns into below the horizon. */
  setGround(colour: THREE.Color) {
    (this.material.uniforms.groundColour.value as THREE.Color).copy(colour);
  }

  private load(url: string, slot: Loaded, colour = true) {
    slot.loading = true;
    this.loader.load(
      url,
      (texture) => {
        if (this.disposed) {
          texture.dispose();
          return;
        }
        texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.anisotropy = this.anisotropy;
        texture.generateMipmaps = true;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        slot.texture = texture;
        slot.loading = false;
        this.opts.onLoad();
      },
      undefined,
      () => {
        // Leave it as its colours (and try again a while later).
        slot.loading = false;
        slot.usedAt = -Infinity;
      },
    );
  }

  /** The image for a sky, loading it if need be (null until it's in, and for clear nights). */
  private texture(key: string, now: number): THREE.Texture | null {
    const entry = SKIES[key];
    if (!entry || entry.none) return null;
    let slot = this.loaded.get(key);
    if (!slot) {
      slot = { texture: null, loading: false, usedAt: now };
      this.loaded.set(key, slot);
      this.load(`${BASE}/${key}-${this.size}.webp`, slot);
    }
    slot.usedAt = now;
    return slot.texture;
  }

  /** A gain map (linear data, not colour), loading it if need be. */
  private gainTexture(file: string, now: number): THREE.Texture | null {
    let slot = this.gains.get(file);
    if (!slot) {
      slot = { texture: null, loading: false, usedAt: now };
      this.gains.set(file, slot);
      this.load(`${BASE}/${file}`, slot, false);
    }
    slot.usedAt = now;
    return slot.texture;
  }

  private starsTexture(now: number) {
    this.stars.usedAt = now;
    if (!this.stars.texture && !this.stars.loading) this.load(`${BASE}/stars-${this.starSize}.webp`, this.stars);
  }

  /** Let go of images not used for a while (big ones take a lot of memory). */
  private release(now: number) {
    for (const [key, slot] of this.gains) {
      if (slot.loading || now - slot.usedAt < KEEP_MS) continue;
      slot.texture?.dispose();
      this.gains.delete(key);
    }
    for (const [key, slot] of this.loaded) {
      if (slot.loading || now - slot.usedAt < KEEP_MS) continue;
      slot.texture?.dispose();
      this.loaded.delete(key);
    }
    if (this.stars.texture && now - this.stars.usedAt > KEEP_MS * 3) {
      this.stars.texture.dispose();
      this.stars.texture = null;
    }
  }

  dispose() {
    this.disposed = true;
    for (const slot of this.loaded.values()) slot.texture?.dispose();
    this.loaded.clear();
    for (const slot of this.gains.values()) slot.texture?.dispose();
    this.gains.clear();
    this.stars.texture?.dispose();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
