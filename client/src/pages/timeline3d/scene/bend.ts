/**
 * Bending the straight track onto its curve on the GPU.
 *
 * Everything on the track is built straight, in track space (see track.ts).
 * Materials patched here bend each vertex as it's drawn: the vertex's
 * distance along the track picks a spot on the curve (a float texture of
 * the curve's samples, see curve.ts), and its sideways offset and height
 * are laid out from there. Changing the curve's shape (zooming out) only
 * means uploading a new texture: nothing is rebuilt.
 *
 * Bent objects can't be frustum culled or ray cast by three.js (their
 * bounds are in track space); the scene culls whole days itself and picks
 * on screen.
 */

import * as THREE from 'three';
import { CURVE_STEP, type CurveTable } from '../curve';
import { HOUR_MS } from '../timeScale';

const TEXTURE_WIDTH = 2048;

/** Shared by every bent material, so one update reaches them all. */
const uniforms = {
  uCurveTex: { value: null as THREE.DataTexture | null },
  uCurveWidth: { value: TEXTURE_WIDTH },
  uCurveCount: { value: 2 },
  /** Fractional sample index of the camera's moment (z = 0 in track space). */
  uCurveCamIndex: { value: 0 },
  uCurveStep: { value: CURVE_STEP },
  /** How much wider than built the track is drawn (zoomed out, see CurveTable.widthScale). */
  uCurveWidthScale: { value: 1 },
  /** The world group's matrix (identity on the page; placed and scaled in a headset) and its inverse. */
  uCurveWorld: { value: new THREE.Matrix4() },
  uCurveWorldInv: { value: new THREE.Matrix4() },
};

const BEND_GLSL = /* glsl */ `
uniform highp sampler2D uCurveTex;
uniform int uCurveWidth;
uniform float uCurveCount;
uniform float uCurveCamIndex;
uniform float uCurveStep;
uniform float uCurveWidthScale;
uniform mat4 uCurveWorld;
uniform mat4 uCurveWorldInv;
vec4 curveSample(int i) {
  i = clamp(i, 0, int(uCurveCount) - 1);
  return texelFetch(uCurveTex, ivec2(i % uCurveWidth, i / uCurveWidth), 0);
}
vec3 curveBend(vec3 worldPos) {
  vec3 p = (uCurveWorldInv * vec4(worldPos, 1.0)).xyz;
  float fi = clamp(uCurveCamIndex - p.z / uCurveStep, 0.0, uCurveCount - 1.001);
  float fl = floor(fi);
  int i = int(fl);
  float f = fi - fl;
  vec4 a = curveSample(i);
  vec4 b = curveSample(i + 1);
  // A smooth (cubic Hermite) curve through the samples rather than straight
  // pieces between them, so bends have no corners however wide the track.
  vec3 p0 = curveSample(i - 1).xyz;
  vec3 p3 = curveSample(i + 2).xyz;
  vec3 m1 = (b.xyz - p0) * 0.5;
  vec3 m2 = (p3 - a.xyz) * 0.5;
  float f2 = f * f;
  float f3 = f2 * f;
  vec3 c = (2.0 * f3 - 3.0 * f2 + 1.0) * a.xyz + (f3 - 2.0 * f2 + f) * m1 + (-2.0 * f3 + 3.0 * f2) * b.xyz + (f3 - f2) * m2;
  float h = mix(a.w, b.w, f);
  float m = (b.y - a.y) / uCurveStep;
  vec3 r = vec3(cos(h), 0.0, sin(h));
  vec3 u = normalize(vec3(-m * sin(h), 1.0, m * cos(h)));
  return (uCurveWorld * vec4(c + r * (p.x * uCurveWidthScale) + u * p.y, 1.0)).xyz;
}
`;

const MESH_PROJECT = /* glsl */ `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = viewMatrix * vec4( curveBend( ( modelMatrix * mvPosition ).xyz ), 1.0 );
gl_Position = projectionMatrix * mvPosition;
`;

const SPRITE_CENTRE = 'vec4 mvPosition = modelViewMatrix[ 3 ];';
const SPRITE_BENT = 'vec4 mvPosition = viewMatrix * vec4( curveBend( modelMatrix[ 3 ].xyz ), 1.0 );';

const patched = new WeakSet<THREE.Material>();

/** Make a material bend its vertices onto the curve (once; shared materials stay patched). */
export function bendMaterial(material: THREE.Material) {
  if (patched.has(material)) return;
  patched.add(material);
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous?.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    let vs = shader.vertexShader.replace('#include <common>', `#include <common>\n${BEND_GLSL}`);
    if (vs.includes('#include <project_vertex>')) vs = vs.replace('#include <project_vertex>', MESH_PROJECT);
    else vs = vs.replace(SPRITE_CENTRE, SPRITE_BENT);
    shader.vertexShader = vs;
  };
  const key = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => `${key()}|curve-bend`;
  material.needsUpdate = true;
}

/** Bend everything under `root` (and stop three.js culling it by its straight bounds). */
export function bendObject(root: THREE.Object3D) {
  root.traverse((obj) => {
    obj.frustumCulled = false;
    const material = (obj as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!material) return;
    if (Array.isArray(material)) material.forEach(bendMaterial);
    else bendMaterial(material);
  });
}

/** Keeps the GPU copy of the curve in step with the CPU table. */
export class CurveTexture {
  private texture: THREE.DataTexture | null = null;
  private version = -1;

  /**
   * Upload the table if it changed, and point the bend at the camera's
   * moment and the world group's placement.
   */
  update(table: CurveTable, camTime: number, world: THREE.Matrix4) {
    if (table.version !== this.version) {
      this.version = table.version;
      const rows = Math.max(1, Math.ceil(table.count / TEXTURE_WIDTH));
      let texture = this.texture;
      if (!texture || (texture.image.height as number) < rows) {
        texture?.dispose();
        texture = new THREE.DataTexture(new Float32Array(TEXTURE_WIDTH * rows * 4), TEXTURE_WIDTH, rows, THREE.RGBAFormat, THREE.FloatType);
        texture.minFilter = THREE.NearestFilter;
        texture.magFilter = THREE.NearestFilter;
        texture.generateMipmaps = false;
        this.texture = texture;
      }
      (texture.image.data as Float32Array).set(table.data.subarray(0, table.count * 4));
      texture.needsUpdate = true;
      uniforms.uCurveTex.value = texture;
      uniforms.uCurveCount.value = table.count;
    }
    uniforms.uCurveWidthScale.value = table.widthScale;
    uniforms.uCurveCamIndex.value = (camTime - table.startMs) / ((CURVE_STEP / table.unitsPerHour) * HOUR_MS);
    uniforms.uCurveWorld.value.copy(world);
    uniforms.uCurveWorldInv.value.copy(world).invert();
  }

  dispose() {
    this.texture?.dispose();
    this.texture = null;
    uniforms.uCurveTex.value = null;
    this.version = -1;
  }
}
