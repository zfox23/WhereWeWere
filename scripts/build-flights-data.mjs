#!/usr/bin/env node
/**
 * Builds the data the Google Activity plugin's Flights toy ships with:
 *
 * - plugins/google_activity/data/airports.json: every airport with an IATA
 *   code that has scheduled service (or is large/medium), from OurAirports
 *   (public domain): code -> [lat, lng, name, municipality, country, size]
 *   where size is 3 large, 2 medium, 1 small.
 * - client/public/toys/earth-{2k,4k}.webp: the globe's night texture
 *   (equirectangular): Natural Earth land, lakes and borders (public
 *   domain), with every one of those airports as a faint light.
 *
 *   node scripts/build-flights-data.mjs     # downloads into $FLIGHTS_CACHE (default /tmp/flights-sources)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sharp = require('sharp');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = process.env.FLIGHTS_CACHE || '/tmp/flights-sources';
const AIRPORTS_OUT = path.join(ROOT, 'plugins/google_activity/data/airports.json');
const TEXTURE_DIR = path.join(ROOT, 'client/public/toys');

const SOURCES = {
  'airports.csv': 'https://davidmegginson.github.io/ourairports-data/airports.csv',
  'ne_50m_land.json': 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_land.geojson',
  'ne_50m_lakes.json': 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_lakes.geojson',
  'ne_50m_admin_0_boundary_lines_land.json':
    'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_boundary_lines_land.geojson',
};

async function source(name) {
  const file = path.join(CACHE, name);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(CACHE, { recursive: true });
    console.log(`Downloading ${SOURCES[name]}`);
    const res = await fetch(SOURCES[name]);
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return fs.readFileSync(file, 'utf8');
}

/** RFC 4180-ish CSV (OurAirports quotes every text field). */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const SIZES = { large_airport: 3, medium_airport: 2, small_airport: 1, seaplane_base: 1 };

async function buildAirports() {
  const rows = parseCsv(await source('airports.csv'));
  const header = rows.shift();
  const col = (name) => header.indexOf(name);
  const [cType, cName, cLat, cLng, cCountry, cCity, cSched, cIata] = [
    'type', 'name', 'latitude_deg', 'longitude_deg', 'iso_country', 'municipality', 'scheduled_service', 'iata_code',
  ].map(col);
  const out = {};
  for (const r of rows) {
    const code = (r[cIata] ?? '').trim().toUpperCase();
    const size = SIZES[r[cType]];
    if (!/^[A-Z0-9]{3}$/.test(code) || !size) continue;
    if (size === 1 && r[cSched] !== 'yes') continue;
    const lat = Number(r[cLat]);
    const lng = Number(r[cLng]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const entry = [Math.round(lat * 1e4) / 1e4, Math.round(lng * 1e4) / 1e4, r[cName], r[cCity] || null, r[cCountry] || null, size];
    // A code shared by two rows (rare): keep the bigger airport, then the one with service.
    const held = out[code];
    if (held && held[5] >= size) continue;
    out[code] = entry;
  }
  const sorted = Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
  fs.mkdirSync(path.dirname(AIRPORTS_OUT), { recursive: true });
  fs.writeFileSync(AIRPORTS_OUT, JSON.stringify(sorted));
  console.log(`airports.json: ${Object.keys(sorted).length} airports, ${(fs.statSync(AIRPORTS_OUT).size / 1024).toFixed(0)} KB`);
  return sorted;
}

// --- The globe texture ---------------------------------------------------------

const OCEAN = '#040914';
const LAND = '#0c1626';
const COAST = '#2b4a78';
const BORDER = '#1c2d4a';

function ringPath(ring, W, H) {
  let d = '';
  ring.forEach(([lng, lat], i) => {
    const x = ((lng + 180) / 360) * W;
    const y = ((90 - lat) / 180) * H;
    d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  return d;
}

function geometryPaths(geojson, W, H, close) {
  const parts = [];
  for (const f of geojson.features) {
    const g = f.geometry;
    if (!g) continue;
    const polys =
      g.type === 'Polygon' ? [g.coordinates]
        : g.type === 'MultiPolygon' ? g.coordinates
          : g.type === 'LineString' ? [[g.coordinates]]
            : g.type === 'MultiLineString' ? g.coordinates.map((l) => [l])
              : [];
    for (const poly of polys) for (const ring of poly) parts.push(ringPath(ring, W, H) + (close ? 'Z' : ''));
  }
  return parts.join('');
}

async function buildTexture(airports, W) {
  const H = W / 2;
  const land = JSON.parse(await source('ne_50m_land.json'));
  const lakes = JSON.parse(await source('ne_50m_lakes.json'));
  const borders = JSON.parse(await source('ne_50m_admin_0_boundary_lines_land.json'));
  const k = W / 4096;
  const lights = Object.values(airports)
    .map(([lat, lng, , , , size]) => {
      const x = ((lng + 180) / 360) * W;
      const y = ((90 - lat) / 180) * H;
      const r = (size === 3 ? 4.5 : size === 2 ? 2.6 : 1.5) * k;
      const a = size === 3 ? 0.55 : size === 2 ? 0.32 : 0.2;
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" fill="url(#light)" fill-opacity="${a}"/>`;
    })
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <radialGradient id="light"><stop offset="0" stop-color="#fff4dc"/><stop offset="0.35" stop-color="#e8d3a8" stop-opacity="0.6"/><stop offset="1" stop-color="#e8d3a8" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${OCEAN}"/>
  <path d="${geometryPaths(land, W, H, true)}" fill="${LAND}" stroke="${COAST}" stroke-width="${(1.6 * k).toFixed(2)}" stroke-linejoin="round"/>
  <path d="${geometryPaths(lakes, W, H, true)}" fill="${OCEAN}" stroke="${COAST}" stroke-width="${(0.8 * k).toFixed(2)}"/>
  <path d="${geometryPaths(borders, W, H, false)}" fill="none" stroke="${BORDER}" stroke-width="${(0.9 * k).toFixed(2)}"/>
  ${lights}
</svg>`;
  fs.mkdirSync(TEXTURE_DIR, { recursive: true });
  const name = `earth-${W / 1024}k.webp`;
  await sharp(Buffer.from(svg), { limitInputPixels: false }).webp({ quality: 82 }).toFile(path.join(TEXTURE_DIR, name));
  console.log(`${name}: ${(fs.statSync(path.join(TEXTURE_DIR, name)).size / 1024).toFixed(0)} KB`);
}

const airports = await buildAirports();
await buildTexture(airports, 2048);
await buildTexture(airports, 4096);
