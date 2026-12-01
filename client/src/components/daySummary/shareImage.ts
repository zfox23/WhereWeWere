/**
 * Draws a day summary as a shareable image on a canvas: a designed card in
 * the theme's colors, not a screenshot of the page. Everything drawn is
 * same-origin (Immich thumbnails go through the app's proxy) so the canvas
 * can be exported. The map is drawn as plain shapes: map tiles come from
 * another site and would block the export.
 */

import type { DaySummaryEvent, DaySummaryHighlight, DaySummaryStat } from 'wwp-shared';
import { MINUTES_PER_DAY, clampToDay, hourLabel, minutesIntoDay } from './dayMath';

export type ShareFormat = 'square' | 'story';

export interface ShareOptions {
  format: ShareFormat;
  narrative: boolean;
  map: boolean;
  places: boolean;
  photos: boolean;
  companions: boolean;
  personal: boolean;
}

export const DEFAULT_SHARE_OPTIONS: ShareOptions = {
  format: 'square',
  narrative: true,
  map: false,
  places: false,
  photos: false,
  companions: false,
  personal: false,
};

export interface SharePlugin {
  id: string;
  title: string;
  color: string;
  stats: DaySummaryStat[];
  events: DaySummaryEvent[];
  highlights: DaySummaryHighlight[];
}

export interface ShareInput {
  date: string;
  dateTitle: string;
  dateSubtitle: string;
  narrative: string | null;
  plugins: SharePlugin[];
  points: { lat: number; lng: number; color: string }[];
  paths: { coords: [number, number][]; color: string }[];
  companions: string[];
  photoUrls: string[];
  theme: { from: string; to: string; accent: string; font: string };
}

export const SIZES: Record<ShareFormat, { w: number; h: number }> = {
  square: { w: 1080, h: 1080 },
  story: { w: 1080, h: 1920 },
};

const PAD = 72;
const GAP = 36;
const WHITE = '#ffffff';
const SOFT = 'rgba(255,255,255,0.72)';
const PANEL = 'rgba(255,255,255,0.12)';

/** What the image shows once the privacy options are applied. */
export function visibleContent(input: ShareInput, options: ShareOptions) {
  const plugins = input.plugins.map((p) => ({
    ...p,
    stats: p.stats.filter((s) => s.strip && (options.personal || !s.personal)),
    highlights: p.highlights.filter((h) => (options.personal || !h.personal) && (options.places || !h.place)),
  }));
  const stats = plugins.flatMap((p) => p.stats.map((s) => ({ plugin: p, stat: s })));
  const highlights = plugins
    .filter((p) => p.highlights.length > 0)
    .map((p) => ({ plugin: p, highlight: p.highlights[0] }));
  const rows = plugins.filter((p) => p.events.length > 0 && (options.personal || p.stats.length > 0 || p.highlights.length > 0));
  return { plugins, stats, highlights, rows };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Wrap text to lines no wider than `maxWidth` (at most `maxLines`, with an ellipsis). */
export function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !line) {
      line = next;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
  kept[maxLines - 1] = `${last.trimEnd()}…`;
  return kept;
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

export function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, r: number) {
  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale;
  const sh = h / scale;
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
  ctx.restore();
}

/** Web Mercator projection of the day's geo into a box. */
function projectGeo(input: ShareInput, x: number, y: number, w: number, h: number) {
  const merc = (lat: number, lng: number): [number, number] => {
    const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
    return [lng / 360 + 0.5, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
  };
  const all = [
    ...input.points.map((p) => merc(p.lat, p.lng)),
    ...input.paths.flatMap((p) => p.coords.map(([lat, lng]) => merc(lat, lng))),
  ];
  if (all.length === 0) return null;
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  // Never zoom past a few city blocks, so a single place isn't a lone dot.
  const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY, 0.00002);
  const inner = 40;
  const scale = Math.min((w - inner * 2) / span, (h - inner * 2) / span);
  const cx = (minX + Math.max(...xs)) / 2;
  const cy = (minY + Math.max(...ys)) / 2;
  return (lat: number, lng: number): [number, number] => {
    const [mx, my] = merc(lat, lng);
    return [x + w / 2 + (mx - cx) * scale, y + h / 2 + (my - cy) * scale];
  };
}

/** Render the share image onto `canvas` (resized to the format). */
export async function renderShareImage(canvas: HTMLCanvasElement, input: ShareInput, options: ShareOptions): Promise<void> {
  const { w, h } = SIZES[options.format];
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const story = options.format === 'story';
  const font = (size: number, weight = 400) => `${weight} ${size}px ${input.theme.font}`;
  const content = visibleContent(input, options);
  const innerW = w - PAD * 2;

  const photos = options.photos
    ? (await Promise.all(input.photoUrls.slice(0, story ? 4 : 3).map(loadImage))).filter((i): i is HTMLImageElement => i !== null)
    : [];

  // Background.
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, input.theme.from);
  bg.addColorStop(1, input.theme.to);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = 'top';

  const footerH = 40;
  const bottom = h - PAD - footerH;
  let y = PAD;

  // Header: weekday + date.
  ctx.fillStyle = SOFT;
  ctx.font = font(30, 600);
  ctx.fillText(input.dateSubtitle.toUpperCase(), PAD, y);
  y += 44;
  ctx.fillStyle = WHITE;
  ctx.font = font(story ? 84 : 72, 800);
  ctx.fillText(fitText(ctx, input.dateTitle, innerW), PAD, y);
  y += (story ? 84 : 72) + GAP;

  // A section is drawn only when it fits in what's left.
  const room = () => bottom - y;

  if (options.narrative && input.narrative) {
    const size = story ? 46 : 40;
    ctx.font = font(size, 500);
    const lines = wrapText(ctx, input.narrative, innerW, story ? 5 : 3);
    const blockH = lines.length * size * 1.3;
    if (blockH <= room()) {
      ctx.fillStyle = WHITE;
      lines.forEach((line, i) => ctx.fillText(line, PAD, y + i * size * 1.3));
      y += blockH + GAP;
    }
  }

  // Stat tiles.
  const stats = content.stats.slice(0, story ? 8 : 6);
  if (stats.length > 0) {
    const cols = stats.length <= 2 ? stats.length : stats.length === 4 ? 2 : 3;
    const tileW = (innerW - (cols - 1) * 20) / cols;
    const tileH = 132;
    const rowsN = Math.ceil(stats.length / cols);
    const blockH = rowsN * tileH + (rowsN - 1) * 20;
    if (blockH <= room()) {
      stats.forEach(({ plugin, stat }, i) => {
        const tx = PAD + (i % cols) * (tileW + 20);
        const ty = y + Math.floor(i / cols) * (tileH + 20);
        ctx.fillStyle = PANEL;
        roundRect(ctx, tx, ty, tileW, tileH, 24);
        ctx.fill();
        ctx.fillStyle = plugin.color;
        ctx.beginPath();
        ctx.arc(tx + 34, ty + 38, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = SOFT;
        ctx.font = font(24, 600);
        ctx.fillText(fitText(ctx, plugin.title.toUpperCase(), tileW - 70), tx + 54, ty + 26);
        ctx.fillStyle = WHITE;
        ctx.font = font(44, 700);
        ctx.fillText(fitText(ctx, stat.display, tileW - 48), tx + 24, ty + 66);
      });
      y += blockH + GAP;
    }
  }

  // Hour-by-hour strip.
  const rows = content.rows.slice(0, story ? 7 : 4);
  if (rows.length > 0) {
    const rowH = 26;
    const labelW = 0;
    const blockH = rows.length * (rowH + 10) + 34;
    if (blockH <= room()) {
      const sx = PAD + labelW;
      const sw = innerW - labelW;
      const px = (m: number) => sx + (clampToDay(m) / MINUTES_PER_DAY) * sw;
      rows.forEach((p, i) => {
        const ry = y + i * (rowH + 10);
        ctx.fillStyle = PANEL;
        roundRect(ctx, sx, ry, sw, rowH, 8);
        ctx.fill();
        ctx.fillStyle = p.color;
        for (const e of p.events) {
          const start = minutesIntoDay(e.at, e.timezone, input.date);
          if (e.end) {
            const end = minutesIntoDay(e.end, e.timezone, input.date);
            if (end < 0 || start > MINUTES_PER_DAY) continue;
            const x0 = px(start);
            roundRect(ctx, x0, ry + 4, Math.max(px(end) - x0, 6), rowH - 8, 5);
            ctx.fill();
          } else if (start >= 0 && start <= MINUTES_PER_DAY) {
            ctx.beginPath();
            ctx.arc(px(start), ry + rowH / 2, 8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });
      ctx.fillStyle = SOFT;
      ctx.font = font(22, 500);
      const ay = y + rows.length * (rowH + 10) + 2;
      [0, 6, 12, 18, 24].forEach((hr) => {
        ctx.textAlign = hr === 0 ? 'left' : hr === 24 ? 'right' : 'center';
        ctx.fillText(hourLabel(hr), px(hr * 60), ay);
      });
      ctx.textAlign = 'left';
      y += blockH + GAP;
    }
  }

  // Map: drawn shapes, no tiles.
  if (options.map && (input.points.length > 0 || input.paths.length > 0)) {
    const mapH = story ? 520 : 300;
    if (mapH <= room()) {
      ctx.fillStyle = PANEL;
      roundRect(ctx, PAD, y, innerW, mapH, 28);
      ctx.fill();
      const project = projectGeo(input, PAD, y, innerW, mapH);
      if (project) {
        ctx.save();
        roundRect(ctx, PAD, y, innerW, mapH, 28);
        ctx.clip();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const path of input.paths) {
          ctx.strokeStyle = path.color;
          ctx.lineWidth = 7;
          ctx.beginPath();
          path.coords.forEach(([lat, lng], i) => {
            const [px, py] = project(lat, lng);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.stroke();
        }
        input.points.forEach((p, i) => {
          const [px, py] = project(p.lat, p.lng);
          ctx.fillStyle = p.color;
          ctx.strokeStyle = WHITE;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(px, py, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = WHITE;
          ctx.font = font(20, 700);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(i + 1), px, py + 1);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
        });
        ctx.restore();
      }
      y += mapH + GAP;
    }
  }

  // Photos.
  if (photos.length > 0) {
    const cols = story ? 2 : photos.length;
    const size = (innerW - (cols - 1) * 16) / cols;
    const rowsN = Math.ceil(photos.length / cols);
    const cell = story ? Math.min(size, 360) : Math.min(size, 300);
    const blockH = rowsN * cell + (rowsN - 1) * 16;
    if (blockH <= room()) {
      photos.forEach((img, i) => {
        const cellW = (innerW - (cols - 1) * 16) / cols;
        drawCover(ctx, img, PAD + (i % cols) * (cellW + 16), y + Math.floor(i / cols) * (cell + 16), cellW, cell, 20);
      });
      y += blockH + GAP;
    }
  }

  // Highlights: one notable item per plugin.
  const lineH = 50;
  const maxHighlights = Math.max(0, Math.floor((room() - (options.companions && input.companions.length ? lineH : 0)) / lineH));
  const highlights = content.highlights.slice(0, Math.min(maxHighlights, story ? 6 : 4));
  for (const { plugin, highlight } of highlights) {
    ctx.fillStyle = plugin.color;
    ctx.beginPath();
    ctx.arc(PAD + 9, y + 18, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = font(32, 700);
    ctx.fillStyle = WHITE;
    const title = fitText(ctx, highlight.title, innerW * 0.62);
    ctx.fillText(title, PAD + 32, y);
    const tw = ctx.measureText(title).width;
    if (highlight.subtitle) {
      ctx.font = font(28, 400);
      ctx.fillStyle = SOFT;
      ctx.fillText(fitText(ctx, highlight.subtitle, innerW - 32 - tw - 20), PAD + 32 + tw + 20, y + 3);
    }
    y += lineH;
  }

  if (options.companions && input.companions.length > 0 && room() >= lineH) {
    ctx.font = font(30, 500);
    ctx.fillStyle = SOFT;
    ctx.fillText(fitText(ctx, `With ${input.companions.join(', ')}`, innerW), PAD, y + 6);
  }

  // Footer.
  ctx.font = font(26, 600);
  ctx.fillStyle = SOFT;
  ctx.fillText('WhereWeWere', PAD, h - PAD - 26);
}

/** The canvas as a JPEG (or PNG for the clipboard). */
export function canvasBlob(canvas: HTMLCanvasElement, type: 'image/jpeg' | 'image/png'): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create the image'))), type, 0.92);
  });
}
