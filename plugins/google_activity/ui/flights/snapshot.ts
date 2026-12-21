/**
 * Data Toys › Flights, exported: what the page loads, recorded for the HTML
 * file (see PluginToy.snapshot).
 */

import type { ToySnapshotContext } from 'wwp-shared';
import { EARTH_TEXTURES, STARS_TEXTURE } from './globe';

export async function snapshotFlights(ctx: ToySnapshotContext): Promise<void> {
  ctx.progress('your searches');
  await Promise.all([
    ctx.json('/google-activity/flights'),
    // Slow the first time (it reads all your location data); cached after.
    ctx.json('/google-activity/flights/trips'),
    // Only the toy's own setting (your words and route), not the plugin's others.
    ctx.json<Record<string, unknown>>('/plugins/google_activity/settings', (s) => ({ flights_toy: s.flights_toy })),
    ...[...EARTH_TEXTURES, STARS_TEXTURE].map((url) => ctx.asset(url)),
  ]);
}
