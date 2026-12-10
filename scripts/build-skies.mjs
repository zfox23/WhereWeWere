#!/usr/bin/env node
/**
 * Builds the 3D timeline's sky images (client/public/skies/) and their
 * manifest (client/src/pages/timeline3d/sky/skyManifest.ts) from free
 * panoramas:
 *
 * - Day, twilight and night skies: CC0 "pure sky" HDRIs from Poly Haven
 *   (their tonemapped JPGs), one real photo per cell where one exists and
 *   graded from the nearest real one where it doesn't (rain, storms, snow,
 *   fog and cloudy nights). Each is cropped to the sky (the zenith down to
 *   the horizon) and written at 4K and 2K.
 * - The Milky Way: ESO's all-sky panorama (eso0932a, ESO/S. Brunier, CC BY
 *   4.0), in galactic coordinates, at its full 6000 px and at 2K.
 *
 * Night skies carry an alpha channel: how much they hide the stars (clouds).
 * The manifest records where each photo's sun is (so the sky can be turned
 * to put it where the real sun was), and its horizon colour.
 *
 *   node scripts/build-skies.mjs            # downloads into $SKY_CACHE (default /tmp/sky-sources)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sharp = require('sharp');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'client/public/skies');
const MANIFEST = path.join(ROOT, 'client/src/pages/timeline3d/sky/skyManifest.ts');
const CACHE = process.env.SKY_CACHE || '/tmp/sky-sources';

/**
 * The crop: from the zenith down to this far below the horizon (degrees).
 * None: Poly Haven's pure skies have no real ground, only the horizon
 * smeared downward, so the sky draws its own (see scene/sky.ts).
 */
const BELOW_DEG = 0;
const SPAN_DEG = 90 + BELOW_DEG;
const SIZES = { '4k': 4096, '2k': 2048 };

const polyHaven = (id) => ({
  id,
  url: `https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/${id}.jpg`,
  credit: `${id} by Poly Haven (CC0)`,
  page: `https://polyhaven.com/a/${id}`,
});

/**
 * Every cell: its source photo and how it's graded. Ops run in order on
 * linear light (see grade()).
 */
const SKIES = {
  // Day
  'day-clear': { src: 'qwantani_noon_puresky' },
  'day-partly': { src: 'kloofendal_48d_partly_cloudy_puresky' },
  'day-overcast': { src: 'kloofendal_overcast_puresky' },
  'day-fog': { src: 'kloofendal_misty_morning_puresky', ops: [{ haze: 0.35 }] },
  'day-rain': { src: 'mud_road_puresky', ops: [{ exposure: 0.62, saturation: 0.55, tint: [0.92, 0.97, 1.06] }, { contrast: 1.1 }] },
  'day-snow': { src: 'snow_field_puresky', ops: [{ exposure: 1.05, saturation: 0.7, tint: [0.97, 1.0, 1.05] }] },
  'day-storm': { src: 'overcast_soil_puresky', ops: [{ exposure: 0.36, saturation: 0.45, tint: [0.9, 0.98, 1.05] }, { contrast: 1.45 }] },
  // Twilight (sun near the horizon)
  'twilight-clear': { src: 'syferfontein_0d_clear_puresky' },
  'twilight-partly': { src: 'belfast_sunset_puresky' },
  'twilight-overcast': { src: 'kloppenheim_01_puresky' },
  'twilight-fog': { src: 'kloppenheim_01_puresky', ops: [{ haze: 0.45 }] },
  'twilight-rain': { src: 'kloppenheim_01_puresky', ops: [{ exposure: 0.6, saturation: 0.65, tint: [0.93, 0.97, 1.05] }, { contrast: 1.1 }] },
  'twilight-snow': { src: 'kloppenheim_01_puresky', ops: [{ exposure: 1.1, saturation: 0.5, tint: [0.96, 1.0, 1.07] }] },
  'twilight-storm': { src: 'belfast_sunset_puresky', ops: [{ exposure: 0.4, saturation: 0.75, tint: [1.0, 0.95, 1.02] }, { contrast: 1.4 }] },
  // Night: alpha is how much they hide the stars. Clear nights have no image at all.
  'night-clear': { none: true },
  'night-partly': { src: 'kloofendal_48d_partly_cloudy_puresky', ops: [{ nightClouds: true }] },
  'night-overcast': { src: 'kloppenheim_07_puresky', ops: [{ opaque: true }, { tint: [1.12, 1.0, 0.86] }] },
  'night-fog': { src: 'kloppenheim_07_puresky', ops: [{ opaque: true }, { tint: [1.12, 1.0, 0.86] }, { haze: 0.4 }] },
  'night-rain': { src: 'kloppenheim_07_puresky', ops: [{ opaque: true }, { tint: [1.12, 1.0, 0.86] }, { exposure: 0.7, saturation: 0.8 }] },
  'night-snow': { src: 'kloppenheim_07_puresky', ops: [{ opaque: true }, { exposure: 1.35, saturation: 0.6, tint: [0.97, 1.0, 1.06] }] },
  'night-storm': { src: 'kloppenheim_07_puresky', ops: [{ opaque: true }, { tint: [1.12, 1.0, 0.86] }, { exposure: 0.5 }, { contrast: 1.35 }] },
};

const STARS = {
  id: 'eso0932a',
  url: 'https://cdn.eso.org/images/large/eso0932a.jpg',
  credit: 'ESO/S. Brunier',
  license: 'CC BY 4.0',
  page: 'https://www.eso.org/public/images/eso0932a/',
};
const STAR_SIZES = { '6k': 6000, '2k': 2048 };

// ---------------------------------------------------------------------------

async function download(url, file) {
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return file;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'WhereWeWere-sky-builder' } });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(`${file}.part`, buf);
      fs.renameSync(`${file}.part`, file);
      console.log(`  downloaded ${path.basename(file)} (${(buf.length / 1e6).toFixed(1)} MB)`);
      return file;
    } catch (err) {
      if (attempt >= 4) throw new Error(`Couldn't download ${url}: ${err.message}`);
      await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt));
    }
  }
}

/** Mean sky luminance (linear, above the horizon) each phase is brought to; day is left as photographed. */
const PHASE_LUMINANCE = { twilight: 0.11, night: 0.0055 };

function meanLuminance(img) {
  const { px, width, height } = img;
  let sum = 0, n = 0;
  for (let y = 0; y < height; y++) {
    if (rowAlt(y, height) < 0) continue;
    for (let x = 0; x < width; x++) {
      const k = (y * width + x) * 4;
      sum += luma(px[k], px[k + 1], px[k + 2]);
      n++;
    }
  }
  return sum / n;
}

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c) => {
  const x = Math.min(1, Math.max(0, c));
  return x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055;
};
const LUT = new Float32Array(256).map((_, i) => toLinear(i / 255));
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** The sky part of a source (zenith to BELOW_DEG under the horizon), `width` wide, as linear RGBA floats. */
async function loadSky(file, width) {
  const meta = await sharp(file, { limitInputPixels: false }).metadata();
  const cropH = Math.round((meta.height * SPAN_DEG) / 180);
  const h = Math.round((width / 2) * (SPAN_DEG / 180));
  const { data } = await sharp(file, { limitInputPixels: false })
    .extract({ left: 0, top: 0, width: meta.width, height: cropH })
    .resize(width, h, { fit: 'fill', kernel: 'lanczos3' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const px = new Float32Array(width * h * 4);
  for (let i = 0, j = 0; i < width * h; i++, j += 3) {
    px[i * 4] = LUT[data[j]];
    px[i * 4 + 1] = LUT[data[j + 1]];
    px[i * 4 + 2] = LUT[data[j + 2]];
    px[i * 4 + 3] = 1;
  }
  return { px, width, height: h };
}

/** Altitude (degrees) of a row's centre. */
const rowAlt = (row, height) => 90 - ((row + 0.5) / height) * SPAN_DEG;

/** Mean colour (linear) of the rows between two altitudes. */
function bandColour(img, fromAlt, toAlt) {
  const { px, width, height } = img;
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = 0; y < height; y++) {
    const alt = rowAlt(y, height);
    if (alt < fromAlt || alt > toAlt) continue;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      r += px[i]; g += px[i + 1]; b += px[i + 2]; n++;
    }
  }
  return [r / n, g / n, b / n];
}

function grade(img, ops = []) {
  const { px, width, height } = img;
  const n = width * height;
  for (const op of ops) {
    if (op.opaque) continue;
    if (op.exposure !== undefined || op.saturation !== undefined || op.tint) {
      const e = op.exposure ?? 1;
      const s = op.saturation ?? 1;
      const t = op.tint ?? [1, 1, 1];
      for (let i = 0; i < n; i++) {
        const k = i * 4;
        const l = luma(px[k], px[k + 1], px[k + 2]);
        for (let c = 0; c < 3; c++) px[k + c] = (l + (px[k + c] - l) * s) * e * t[c];
      }
    }
    if (op.contrast !== undefined) {
      // Around middle grey, in display terms.
      const mid = 0.18;
      for (let i = 0; i < n; i++) {
        const k = i * 4;
        for (let c = 0; c < 3; c++) {
          const v = Math.max(1e-5, px[k + c]);
          px[k + c] = mid * (v / mid) ** op.contrast;
        }
      }
    }
    if (op.haze !== undefined) {
      // Mist: everything toward the horizon's colour, most low down.
      const hz = bandColour(img, 0, 6).map((v) => v * 1.08);
      for (let y = 0; y < height; y++) {
        const alt = Math.max(0, rowAlt(y, height));
        const w = Math.min(1, op.haze + (1 - op.haze) * Math.exp(-alt / 10) * 0.9);
        for (let x = 0; x < width; x++) {
          const k = (y * width + x) * 4;
          for (let c = 0; c < 3; c++) px[k + c] += (hz[c] - px[k + c]) * w;
        }
      }
    }
    if (op.nightClouds) {
      // A day's clouds at night: dark, faintly lit from below by towns,
      // hiding the stars where they're thick. Blue sky (blue well above red)
      // reads as clear.
      for (let y = 0; y < height; y++) {
        const alt = rowAlt(y, height);
        const glow = Math.exp(-Math.max(0, alt) / 18);
        for (let x = 0; x < width; x++) {
          const k = (y * width + x) * 4;
          const r = px[k], g = px[k + 1], b = px[k + 2];
          const blueness = (b - r) / Math.max(1e-4, b);
          const cloud = Math.min(1, Math.max(0, (0.62 - blueness) / 0.42));
          const bright = luma(r, g, b);
          const lit = 0.006 + 0.01 * Math.min(1, bright) + 0.018 * glow;
          px[k] = lit * 1.12;
          px[k + 1] = lit * 1.0;
          px[k + 2] = lit * 1.05;
          px[k + 3] = cloud ** 0.8 * 0.97;
        }
      }
    }
  }
  return img;
}

/** Where the photo's sun is, as a share of the way across (0..1): the brightest stretch above the horizon. */
function sunU(img) {
  const { px, width, height } = img;
  const cols = new Float64Array(width);
  for (let y = 0; y < height; y++) {
    const alt = rowAlt(y, height);
    if (alt > 75) continue;
    for (let x = 0; x < width; x++) {
      const k = (y * width + x) * 4;
      const l = luma(px[k], px[k + 1], px[k + 2]);
      cols[x] += l ** 4;
    }
  }
  // Smooth round the wrap.
  const r = Math.round(width / 72);
  let best = 0, bestX = 0;
  for (let x = 0; x < width; x++) {
    let s = 0;
    for (let d = -r; d <= r; d++) s += cols[(x + d + width) % width];
    if (s > best) { best = s; bestX = x; }
  }
  return (bestX + 0.5) / width;
}

async function writeSky(img, file, size, alpha) {
  const { px, width, height } = img;
  const w = size;
  const h = Math.round((height * size) / width);
  const channels = alpha ? 4 : 3;
  const buf = Buffer.alloc(width * height * channels);
  for (let i = 0; i < width * height; i++) {
    for (let c = 0; c < 3; c++) buf[i * channels + c] = Math.round(toSrgb(px[i * 4 + c]) * 255);
    if (alpha) buf[i * channels + 3] = Math.round(Math.min(1, Math.max(0, px[i * 4 + 3])) * 255);
  }
  await sharp(buf, { raw: { width, height, channels } })
    .resize(w, h, { kernel: 'lanczos3' })
    .webp({ quality: alpha ? 82 : 80, alphaQuality: 90, effort: 6, smartSubsample: true })
    .toFile(file);
  return fs.statSync(file).size;
}

const hex = (lin) => '#' + lin.map((v) => Math.round(toSrgb(v) * 255).toString(16).padStart(2, '0')).join('');

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(MANIFEST), { recursive: true });
  const manifest = {
    belowDeg: BELOW_DEG,
    sizes: Object.keys(SIZES),
    skies: {},
    stars: { sizes: Object.keys(STAR_SIZES), credit: STARS.credit, license: STARS.license, page: STARS.page },
    credits: [],
  };
  const used = new Set();
  for (const [key, spec] of Object.entries(SKIES)) {
    console.log(key);
    if (spec.none) {
      manifest.skies[key] = { none: true, alpha: true, sunU: 0, horizon: '#0b1020', zenith: '#02030a' };
      continue;
    }
    const src = polyHaven(spec.src);
    used.add(spec.src);
    const file = await download(src.url, path.join(CACHE, `${spec.src}.jpg`));
    const img = await loadSky(file, SIZES['4k']);
    // Where the sun is, before grading (fog and night hide it).
    const u = sunU(img);
    // Poly Haven's JPGs are each exposed to look like daylight: bring
    // twilight and night down to how bright those skies really feel.
    const target = PHASE_LUMINANCE[key.split('-')[0]];
    if (target && !spec.ops?.some((o) => o.nightClouds)) {
      const mean = meanLuminance(img);
      grade(img, [{ exposure: target / mean }]);
    }
    grade(img, spec.ops);
    const alpha = key.startsWith('night-');
    let bytes = 0;
    for (const [name, size] of Object.entries(SIZES)) bytes += await writeSky(img, path.join(OUT_DIR, `${key}-${name}.webp`), size, alpha);
    const horizon = bandColour(img, 0, 4);
    const zenith = bandColour(img, 70, 90);
    manifest.skies[key] = { src: spec.src, alpha, sunU: Number(u.toFixed(4)), horizon: hex(horizon), zenith: hex(zenith) };
    console.log(`  sunU ${u.toFixed(3)} horizon ${hex(horizon)} zenith ${hex(zenith)} (${(bytes / 1e6).toFixed(2)} MB)`);
  }
  for (const id of used) {
    const p = polyHaven(id);
    manifest.credits.push({ name: id, by: 'Poly Haven', license: 'CC0', page: p.page });
  }
  manifest.credits.push({ name: 'The Milky Way panorama (eso0932a)', by: STARS.credit, license: STARS.license, page: STARS.page });

  console.log('stars');
  const starsFile = await download(STARS.url, path.join(CACHE, 'eso0932a.jpg'));
  for (const [name, w] of Object.entries(STAR_SIZES)) {
    await sharp(starsFile, { limitInputPixels: false })
      .resize(w, w / 2, { fit: 'fill', kernel: 'lanczos3' })
      .webp({ quality: 86, effort: 6, smartSubsample: true })
      .toFile(path.join(OUT_DIR, `stars-${name}.webp`));
    console.log(`  stars-${name}.webp ${(fs.statSync(path.join(OUT_DIR, `stars-${name}.webp`)).size / 1e6).toFixed(2)} MB`);
  }

  fs.writeFileSync(
    MANIFEST,
    '/** Generated by scripts/build-skies.mjs: do not edit. */\n\n' +
      `export const SKY_MANIFEST = ${JSON.stringify(manifest, null, 2)} as const;\n`,
  );
  fs.writeFileSync(
    path.join(OUT_DIR, 'CREDITS.md'),
    '# Sky image credits\n\nBuilt by `scripts/build-skies.mjs` (cropped, resized and, for some, colour-graded).\n\n' +
      manifest.credits.map((c) => `- ${c.name}: ${c.by}, ${c.license} — ${c.page}`).join('\n') +
      '\n',
  );
  console.log('done');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
