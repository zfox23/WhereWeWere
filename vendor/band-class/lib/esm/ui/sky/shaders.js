/**
 * Band Class — the Search Constellation's shaders (WebGL 1). The night sky
 * and the grain of the clouds are painted once, onto textures; what's drawn
 * every frame is cheap: that picture, a cloud for each group, lines, stars.
 */
/** The part of the sky that's painted (beyond what one can look at, so that it has no edges): x, y, w, h. */
export const PAINTED = [-500, -400, 2600, 1900];
/** How many random numbers there are each way in the table noise is made from. */
export const TABLE = 256;
/**
 * Random numbers come from a table, not from arithmetic: phones work a sum
 * out a little differently from one place in a shader to another, and a hash
 * makes that a lot, so that neighbouring cells of the noise didn't meet.
 */
const NOISE = `
uniform sampler2D u_table;
float hash(vec2 p) { return texture2D(u_table, (floor(mod(p + 0.5, ${TABLE}.0)) + 0.5) / ${TABLE}.0).r; }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 6; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; }
  return v;
}`;
export const FLAT_VS = `
attribute vec2 a_at;
varying vec2 v_uv;
void main() { v_uv = a_at * 0.5 + 0.5; gl_Position = vec4(a_at, 0.0, 1.0); }`;
/** The Milky Way, from the upper left down to its bright middle at the lower right, with dark lanes through it. */
export const NIGHT_FS = `
precision highp float;
varying vec2 v_uv;
uniform vec4 u_part;
${NOISE}
void main() {
  vec2 w = u_part.xy + v_uv * u_part.zw;
  vec2 p = w / 1000.0;
  float bend = (fbm(p * 1.7 + 9.0) - 0.5) * 0.16;
  vec2 along = normalize(vec2(0.78, 0.80)), across = vec2(-along.y, along.x);
  vec2 from = p - vec2(0.42, 0.02);
  float t = dot(from, along), s = dot(from, across) + bend;
  float core = exp(-pow((t - 0.95) / 0.34, 2.0));
  float wide = 0.15 + 0.07 * core;
  float n = fbm(p * 5.0), fine = fbm(p * 15.0 + 4.0);
  float band = exp(-s * s / (wide * wide));
  float lanes = smoothstep(0.42, 0.66, fbm(p * vec2(4.2, 4.6) + 21.0) * 0.72 + fine * 0.34) * exp(-pow((s - 0.03) / (wide * 0.75), 2.0));
  float glow = band * (0.25 + 1.15 * n * n * 2.0) * (0.55 + 1.0 * core) * (1.0 - 0.88 * lanes);
  vec3 cool = vec3(0.30, 0.42, 0.62), warm = vec3(0.92, 0.62, 0.45), rose = vec3(0.74, 0.54, 0.60);
  vec3 col = mix(vec3(0.030, 0.040, 0.068), vec3(0.034, 0.082, 0.080), smoothstep(-0.1, 0.8, p.y + 0.3 * (n - 0.5)));
  col *= 0.75 + 0.5 * n;
  col = mix(col, vec3(0.020, 0.019, 0.030), smoothstep(1.35, 1.75, p.x) * 0.7);
  vec3 light = mix(cool, mix(rose, warm, smoothstep(0.3, 0.6, fine)), clamp(core * 1.25 * exp(-s * s / 0.012), 0.0, 1.0));
  col += light * glow * 0.47;
  // Stars too many and too faint to tell apart.
  float dust = 0.0;
  for (int k = 0; k < 2; k++) {
    vec2 c = w / (4.4 + 2.7 * float(k)) + float(k) * 17.0, i = floor(c);
    vec2 at = vec2(hash(i + 3.0), hash(i + 11.0)) * 0.7 + 0.15 - fract(c);
    dust += exp(-dot(at, at) * 26.0) * pow(hash(i), 5.0);
  }
  // (Kept apart: close up they'd be smudges.)
  gl_FragColor = vec4(col, dust * (0.14 + 0.95 * glow));
}`;
/** Grain for the clouds, that joins its own edges. */
export const GRAIN_FS = `
precision highp float;
varying vec2 v_uv;
${NOISE}
float around(vec2 p, float n, float k) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec2 a = mod(i, n), b = mod(i + 1.0, n);
  return mix(mix(hash(a + k), hash(vec2(b.x, a.y) + k), f.x), mix(hash(vec2(a.x, b.y) + k), hash(b + k), f.x), f.y);
}
float cloud(vec2 uv, float k) {
  float v = 0.0, a = 0.5, n = 4.0;
  for (int i = 0; i < 6; i++) { v += a * around(uv * n, n, k + float(i) * 7.0); n *= 2.0; a *= 0.5; }
  return v;
}
void main() { gl_FragColor = vec4(cloud(v_uv, 1.0), cloud(v_uv, 31.0), cloud(v_uv, 67.0), 1.0); }`;
/** The night, as it's looked at, and the last light over the land, which sinks with it. */
export const BACK_FS = `
precision highp float;
varying vec2 v_uv;
uniform sampler2D u_night;
uniform vec4 u_part;
uniform vec3 u_cam;
uniform vec2 u_box;
uniform float u_sunk;
uniform vec3 u_planet;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec2 px = vec2(v_uv.x, 1.0 - v_uv.y) * u_box;
  vec2 w = u_cam.xy + (px - u_box * 0.5) / u_cam.z;
  vec4 night = texture2D(u_night, (w - u_part.xy) / u_part.zw);
  vec3 col = night.rgb + vec3(0.80, 0.85, 1.0) * night.a * 0.30 * (1.0 - u_sunk);
  float up = (u_box.y - px.y) / u_box.y + u_sunk * 0.55;
  float side = px.x / u_box.x;
  float low = exp(-pow(up / 0.30, 2.0));
  vec3 last = mix(vec3(0.40, 0.33, 0.20), vec3(0.17, 0.22, 0.11), smoothstep(0.0, 0.55, side));
  col = mix(col, last, low * (0.62 - 0.40 * smoothstep(0.3, 1.0, side)));
  col += vec3(0.02, 0.055, 0.045) * exp(-pow(up / 0.62, 2.0)) * (1.0 - 0.6 * side);
  // A planet, low over the hill.
  float d = length(px - u_planet.xy) / u_planet.z;
  col += vec3(1.0, 0.86, 0.66) * (exp(-d * d * 3.2) * 1.5 + 0.34 / (1.0 + d * d * 0.9) * exp(-d * 0.16)) * (1.0 - u_sunk);
  col += (hash(gl_FragCoord.xy) - 0.5) / 160.0;
  gl_FragColor = vec4(col, 1.0);
}`;
export const CLOUD_VS = `
attribute vec2 a_at;
uniform vec3 u_cam;
uniform vec2 u_box;
/** Its middle, how far it reaches, how flat it is; and how it leans. */
uniform vec4 u_group;
uniform vec2 u_lean;
varying vec2 v_q;
void main() {
  v_q = a_at * 1.75;
  vec2 q = v_q * u_group.z * vec2(1.0, u_group.w);
  vec2 w = u_group.xy + vec2(q.x * u_lean.x - q.y * u_lean.y, q.x * u_lean.y + q.y * u_lean.x);
  vec2 s = (w - u_cam.xy) * u_cam.z / (u_box * 0.5);
  gl_Position = vec4(s.x, -s.y, 0.0, 1.0);
}`;
/** Thin in the middle, where the stars are, and thickest toward its edge. */
export const CLOUD_FS = `
precision highp float;
varying vec2 v_q;
uniform sampler2D u_grain;
uniform vec3 u_colour;
/** Where in the grain it's cut from, how strongly it glows, and the time (s). */
uniform vec4 u_cut;
void main() {
  vec2 g = v_q * 0.23 + u_cut.xy;
  vec3 a = texture2D(u_grain, g + u_cut.w * vec2(0.0006, 0.0003)).rgb;
  vec3 b = texture2D(u_grain, g * 2.3 - u_cut.w * vec2(0.0004, 0.0007) + a.rg * 0.22).rgb;
  float r = length(v_q) + (a.r - 0.5) * 1.25 + (b.g - 0.5) * 0.35;
  float body = smoothstep(1.42, 0.55, r) * (0.42 + 0.58 * smoothstep(0.0, 0.85, r));
  float wisps = smoothstep(0.36, 0.72, a.g * 0.55 + b.r * 0.55);
  float edge = smoothstep(1.75, 1.35, length(v_q));
  float thick = body * (0.22 + 1.05 * wisps) * edge;
  vec3 col = mix(u_colour, u_colour.gbr * 0.6 + u_colour * 0.4, clamp((b.b - 0.45) * 1.5, 0.0, 0.55));
  col = mix(col, vec3(1.0, 0.95, 0.92), thick * thick * 0.16);
  gl_FragColor = vec4(col * thick * u_cut.z, 0.0);
}`;
export const LINE_VS = `
attribute vec2 a_from;
attribute vec2 a_to;
/** Which end (0, 1), and which side of the line (-1, 1). */
attribute vec2 a_end;
uniform vec3 u_cam;
uniform vec2 u_box;
uniform float u_thick;
varying float v_side;
void main() {
  vec2 a = (a_from - u_cam.xy) * u_cam.z, b = (a_to - u_cam.xy) * u_cam.z;
  float far = max(length(b - a), 0.001);
  vec2 d = (b - a) / far;
  // It stops short of the stars.
  float gap = min(7.0, far * 0.3);
  vec2 s = mix(a + d * gap, b - d * gap, a_end.x) + vec2(-d.y, d.x) * a_end.y * u_thick;
  v_side = a_end.y;
  s /= u_box * 0.5;
  gl_Position = vec4(s.x, -s.y, 0.0, 1.0);
}`;
export const LINE_FS = `
precision mediump float;
varying float v_side;
uniform vec4 u_ink;
void main() { gl_FragColor = vec4(u_ink.rgb * u_ink.a * (1.0 - v_side * v_side), 0.0); }`;
export const STAR_VS = `
attribute vec2 a_at;
attribute vec3 a_colour;
/** How bright (0..1), when (days), and its own number (0..1). */
attribute vec3 a_star;
/** 1: what's been asked for. */
attribute float a_found;
uniform vec3 u_cam;
uniform vec2 u_box;
/** The days that are lit, and how soft their ends are. */
uniform vec3 u_when;
/** Device px to a CSS px, how close one looks (1: the whole sky), the time (s), and whether something's asked for. */
uniform vec4 u_look;
/** The biggest point there can be. */
uniform float u_most;
/** The fewer there are to see, the bigger each is (1: as they are). */
uniform float u_few;
varying vec4 v_colour;
varying float v_sharp;
void main() {
  vec2 s = (a_at - u_cam.xy) * u_cam.z / (u_box * 0.5);
  gl_Position = vec4(s.x, -s.y, 0.0, 1.0);
  float lit = smoothstep(u_when.x - u_when.z, u_when.x, a_star.y) * (1.0 - smoothstep(u_when.y, u_when.y + u_when.z, a_star.y));
  float asked = mix(1.0, mix(0.10, 1.0, a_found), u_look.w);
  float found = a_found * u_look.w * lit;
  float bright = a_star.x;
  float twinkle = 1.0 - (0.10 + 0.22 * bright) * (0.5 + 0.5 * sin(u_look.z * (0.7 + 2.6 * a_star.z) + a_star.z * 97.0));
  float size = (1.5 + 5.6 * bright * bright + 2.2 * found) * pow(u_look.y, 0.46) * mix(1.0, u_few, lit);
  float shown = mix(0.045, u_few, lit) * asked * twinkle;
  // Smaller than a pixel: fainter instead.
  float px = size * 2.6 * u_look.x;
  gl_PointSize = clamp(px, 2.0, u_most);
  shown *= min(1.0, px / 3.2);
  v_sharp = clamp(px / 9.0, 0.0, 1.0);
  v_colour = vec4(mix(a_colour, vec3(1.0, 0.88, 0.55), found * 0.6), shown * (0.20 + 0.95 * bright + 0.6 * found) * mix(1.0, 1.7, clamp((u_look.y - 1.0) / 5.0, 0.0, 1.0)));
  if (shown < 0.004) gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
}`;
export const STAR_FS = `
precision mediump float;
varying vec4 v_colour;
varying float v_sharp;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float core = exp(-d * d * mix(4.0, 26.0, v_sharp));
  float halo = exp(-d * 4.2) * (1.0 - d) * 0.42 * v_sharp;
  vec3 col = mix(v_colour.rgb, vec3(1.0), core * 0.38);
  gl_FragColor = vec4(col * (core + halo) * v_colour.a, 0.0);
}`;
