/**
 * Turning a plugin's icon component into an image the 3D scene can use as a
 * texture: the component is rendered once to static markup. An SVG icon
 * (lucide) becomes an SVG data URL with its Tailwind colour filled in; text
 * (an emoji) is drawn on a canvas.
 */

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CheckinTypeClient, PluginTimelineEntry } from 'wwp-shared';
import { resolveTextColor } from '../../components/daySummary/dayMath';
import { cssToColor } from './scene/labels';

/** Pixel size icons are drawn at. */
const ICON_PX = 128;

const cache = new Map<string, string | null>();

/** An image URL for rendered icon markup, or null when there's nothing to draw. */
export function markupToImage(markup: string): string | null {
  const cached = cache.get(markup);
  if (cached !== undefined) return cached;
  let out: string | null = null;
  const svg = /<svg[\s\S]*<\/svg>/.exec(markup)?.[0];
  if (svg) {
    // The icon's colour comes from a Tailwind class (currentColor), which an
    // image can't see: resolve it and write it in.
    const classes = /class="([^"]*)"/.exec(svg)?.[1] ?? '';
    const colorClass = classes.split(/\s+/).filter((c) => /^(dark:)?text-/.test(c)).join(' ');
    const css = resolveTextColor(colorClass || undefined, '#e5e7eb');
    const hex = `#${cssToColor(css).getHexString()}`;
    out = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace(/currentColor/g, hex))}`;
  } else {
    const text = markup.replace(/<[^>]*>/g, '').trim();
    if (text) {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = ICON_PX;
        canvas.height = ICON_PX;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.font = `${ICON_PX * 0.8}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, ICON_PX / 2, ICON_PX / 2 + ICON_PX * 0.05);
          out = canvas.toDataURL();
        }
      } catch {
        out = null;
      }
    }
  }
  cache.set(markup, out);
  return out;
}

/** The plugin's track icon for an item, rendered to static markup, or null. */
export function itemIconMarkup(
  plugin: CheckinTypeClient | undefined,
  item: PluginTimelineEntry,
  settings: Record<string, unknown> | undefined,
): string | null {
  const Icon = plugin?.client.timelineIcon;
  if (!Icon) return null;
  try {
    return renderToStaticMarkup(
      createElement(Icon as React.ComponentType<{ item: PluginTimelineEntry; settings?: Record<string, unknown>; size: number }>, {
        item,
        settings,
        size: ICON_PX,
      }),
    );
  } catch {
    return null;
  }
}

/** The plugin's flat track icon for an item, as an image URL, or null. */
export function itemIcon(
  plugin: CheckinTypeClient | undefined,
  item: PluginTimelineEntry,
  settings: Record<string, unknown> | undefined,
): string | null {
  const markup = itemIconMarkup(plugin, item, settings);
  return markup ? markupToImage(markup) : null;
}

function escapeXml(text: string): string {
  return text.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

const pinCache = new Map<string, string>();

/**
 * A map pin's round head: the icon in white (an emoji in its own colours)
 * on a disc of `color` with a white rim, as an SVG data URL.
 */
export function pinHeadImage(markup: string, color: string): string {
  const key = `${color}|${markup}`;
  const hit = pinCache.get(key);
  if (hit) return hit;
  const inner = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(markup)?.[1];
  const viewBox = /viewBox="([^"]*)"/.exec(markup)?.[1] ?? '0 0 24 24';
  const vbSize = Number(viewBox.split(/\s+/)[2]) || 24;
  let glyph = '';
  if (inner) {
    // Lucide icons draw with currentColor strokes: white on the disc.
    const scale = 64 / vbSize;
    glyph = `<g transform="translate(32 32) scale(${scale})" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" color="#ffffff">${inner.replace(/currentColor/g, '#ffffff')}</g>`;
  } else {
    const text = markup.replace(/<[^>]*>/g, '').trim();
    if (text) glyph = `<text x="64" y="66" font-size="62" text-anchor="middle" dominant-baseline="middle">${escapeXml(text)}</text>`;
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">` +
    `<circle cx="64" cy="64" r="58" fill="${escapeXml(color)}" stroke="#ffffff" stroke-width="6"/>${glyph}</svg>`;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  pinCache.set(key, url);
  return url;
}
