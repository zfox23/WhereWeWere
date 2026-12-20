/**
 * Client-side check-in type plugin registry.
 *
 * Joins each plugin's shared manifest (from plugins/<name>/manifest.ts)
 * with its client half (plugins/<name>/client.tsx). Enforces duplicate-id
 * detection and provides the lookup helpers the app shell (Home, Profile,
 * Settings, routing) uses to render plugin check-in types.
 */

import type { CheckinTypeClient, PluginToy } from 'wwp-shared';
import { isValidPluginId } from 'wwp-shared';

// Register plugins here. Convention:
//   import { client as moodClient, manifest as moodManifest } from '../../../plugins/mood/client';
import { client as moodClient, manifest as moodManifest } from '../../../plugins/mood/client';
import { client as sleepClient, manifest as sleepManifest } from '../../../plugins/sleep/client';
import { client as healthClient, manifest as healthManifest } from '../../../plugins/health/client';
import { client as tracksClient, manifest as tracksManifest } from '../../../plugins/tracks/client';
import { client as locationClient, manifest as locationManifest } from '../../../plugins/location/client';
import { client as mediaClient, manifest as mediaManifest } from '../../../plugins/media/client';
import { client as scubaClient, manifest as scubaManifest } from '../../../plugins/scuba/client';
import { client as musicClient, manifest as musicManifest } from '../../../plugins/music/client';
import { client as foodClient, manifest as foodManifest } from '../../../plugins/food/client';
import { client as notesClient, manifest as notesManifest } from '../../../plugins/notes/client';
import { client as calendarClient, manifest as calendarManifest } from '../../../plugins/calendar/client';
import { client as googleActivityClient, manifest as googleActivityManifest } from '../../../plugins/google_activity/client';

const registrations: CheckinTypeClient[] = [
  { ...moodManifest, client: moodClient },
  { ...sleepManifest, client: sleepClient },
  { ...healthManifest, client: healthClient },
  { ...tracksManifest, client: tracksClient },
  { ...locationManifest, client: locationClient },
  { ...mediaManifest, client: mediaClient },
  { ...scubaManifest, client: scubaClient },
  { ...musicManifest, client: musicClient },
  { ...foodManifest, client: foodClient },
  { ...notesManifest, client: notesClient },
  { ...calendarManifest, client: calendarClient },
  { ...googleActivityManifest, client: googleActivityClient },
];

const byId = new Map<string, CheckinTypeClient>();

for (const plugin of registrations) {
  if (!isValidPluginId(plugin.id)) {
    throw new Error(`Plugin id "${plugin.id}" is invalid (must match /^[a-z][a-z0-9_]*$/)`);
  }
  if (byId.has(plugin.id)) {
    throw new Error(`Duplicate check-in plugin id: ${plugin.id}`);
  }
  byId.set(plugin.id, plugin);
}

/** All registered client plugins, in registration order. */
export function allClientPlugins(): CheckinTypeClient[] {
  return registrations;
}

/**
 * Plugins whose check-ins appear in the unified timeline (Home feed and
 * filters, the 3D lanes). Types with `timeline: false` (planned calendar
 * events) are left out.
 */
export function timelineClientPlugins(): CheckinTypeClient[] {
  return registrations.filter((p) => p.timeline !== false);
}

/** Look up a client plugin by id. */
export function getClientPlugin(id: string): CheckinTypeClient | undefined {
  return byId.get(id);
}

/** True when a client plugin with this id is registered. */
export function hasClientPlugin(id: string): boolean {
  return byId.has(id);
}

/**
 * Detail route for a plugin's check-in: the plugin's detailPath pattern with
 * :id substituted, or the generic fallback.
 */
export function pluginDetailPath(pluginId: string, checkinId: string): string {
  const plugin = byId.get(pluginId);
  if (plugin?.client.detailPath) {
    return plugin.client.detailPath.replace(':id', checkinId);
  }
  return `/checkins/${pluginId}/${checkinId}`;
}

/** Detail route from a timeline item (works for built-in types too). */
export function timelineDetailPath(item: { type: string; id: string }): string {
  if (hasClientPlugin(item.type)) {
    return pluginDetailPath(item.type, item.id);
  }
  // Legacy built-in routes.
  switch (item.type) {
    default: return `/checkins/${item.type}/${item.id}`;
  }
}

/** Every Data Toy the plugins contribute, in registration order. */
export function allToys(): (PluginToy & { pluginId: string })[] {
  return registrations.flatMap((p) => (p.client.toys ?? []).map((toy) => ({ ...toy, pluginId: p.id })));
}
