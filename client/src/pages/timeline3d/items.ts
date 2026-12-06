/**
 * Timeline items as things on the 3D track: a lane, a moment or a span, and
 * a short label.
 */

import type { PluginTimelineEntry } from 'wwp-shared';
import type { TimelineItem } from '../../types';
import { getClientPlugin } from '../../plugins/registry';
import { resolveTextColor } from '../../components/daySummary/dayMath';
import { itemIconMarkup, markupToImage } from './glyphs';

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
  /** A name worth showing (a venue, a song, a note); null when there's only the type to say. */
  label: string | null;
  /** Same-origin image to show on the gem (a poster or cover), if any. */
  image: string | null;
  /** Image URL of an icon drawn flat on the track instead of a gem (e.g. a mood face). */
  icon: string | null;
  /** Icon markup to put in a map pin's head instead of a gem (e.g. a venue category). */
  pin: string | null;
  /** CSS colour the lane takes on from this item until the next tinted one. */
  tint: string | null;
  item: TimelineItem;
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

/** Names are cut short so labels stay light. */
function truncate(text: string, max = 20): string {
  const flat = text.replace(/\s+/g, ' ');
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/**
 * A short name for the item: the plugin's own, or the first likely field.
 * Null when there's nothing but the check-in type to say: "Sleep" or "Mood"
 * on the track adds nothing the lane doesn't already.
 */
export function itemLabel(item: TimelineItem): string | null {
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
  return guess ? truncate(guess) : null;
}

/**
 * Where the item sits in time. Returns null for an item with no usable time.
 * `settings` are the plugin's effective settings (e.g. the mood icon pack).
 */
export function toTrackItem(item: TimelineItem, nowMs: number, settings?: Record<string, unknown>): TrackItem | null {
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
  const entry = item as unknown as PluginTimelineEntry;
  const image = plugin?.client.timelineImage?.(entry) ?? null;
  const markup = itemIconMarkup(plugin, entry, settings);
  const asPin = plugin?.client.timelineIconStyle === 'pin';
  const icon = markup && !asPin ? markupToImage(markup) : null;
  const pin = markup && asPin ? markup : null;
  const tintClass = plugin?.client.timelineTint?.(entry) ?? null;
  const tint = tintClass ? resolveTextColor(tintClass, '') || null : null;
  // An item with its cover art needs no name on the track: the art says it.
  const label = image ? null : itemLabel(item);
  return { key: `${item.type}:${item.id}`, type: item.type, start, end, ongoing, label, image, icon, pin, tint, item };
}
