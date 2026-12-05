/**
 * Timeline items as things on the 3D track: a lane, a moment or a span, and
 * a short label.
 */

import type { PluginTimelineEntry } from 'wwp-shared';
import type { TimelineItem } from '../../types';
import { getClientPlugin } from '../../plugins/registry';

export interface TrackItem {
  /** `${type}:${id}`, unique across types. */
  key: string;
  /** Plugin id, which is also the lane. */
  type: string;
  /** Start of the item (ms). For a moment, its time. */
  start: number;
  /** End of a span (ms); null for a moment. */
  end: number | null;
  /** True for a span that is still going on (it grows up to now). */
  ongoing: boolean;
  label: string;
  /** Same-origin image to show on the gem (a poster or cover), if any. */
  image: string | null;
  item: TimelineItem;
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

function truncate(text: string, max = 32): string {
  const flat = text.replace(/\s+/g, ' ');
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/** A short name for the item: the plugin's own, or the first likely field. */
export function itemLabel(item: TimelineItem): string {
  const plugin = getClientPlugin(item.type);
  const own = plugin?.client.timelineLabel?.(item as unknown as PluginTimelineEntry);
  if (own) return truncate(own);
  const data = (item.data ?? {}) as Record<string, unknown>;
  const guess =
    str(item.venue_name) ??
    str(item.media_title) ??
    str(data.recipe_name) ??
    str(data.title) ??
    str(data.name) ??
    str(data.place) ??
    str(data.label) ??
    str(item.notes);
  if (guess) return truncate(guess);
  return plugin?.strings.title ?? item.type;
}

/** Where the item sits in time. Returns null for an item with no usable time. */
export function toTrackItem(item: TimelineItem, nowMs: number): TrackItem | null {
  const plugin = getClientPlugin(item.type);
  const span = plugin?.client.timelineSpan?.(item as unknown as PluginTimelineEntry) ?? null;
  const at = Date.parse(item.checked_in_at);
  let start = at;
  let end: number | null = null;
  let ongoing = false;
  if (span) {
    const s = Date.parse(span.start);
    if (Number.isFinite(s)) {
      start = s;
      if (span.end === null) {
        ongoing = true;
        end = Math.max(s, nowMs);
      } else {
        const e = Date.parse(span.end);
        end = Number.isFinite(e) && e > s ? e : null;
      }
    }
  }
  if (!Number.isFinite(start)) return null;
  const image = plugin?.client.timelineImage?.(item as unknown as PluginTimelineEntry) ?? null;
  return { key: `${item.type}:${item.id}`, type: item.type, start, end, ongoing, label: itemLabel(item), image, item };
}
