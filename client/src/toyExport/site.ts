/**
 * Data Toy exports as a folder of files, to put on a web server: a small
 * index.html, the page's own code (built by vite.toy-site.config.ts), what was
 * recorded of the toy, and each picture and sound by itself, fetched when it's
 * wanted. Unlike the single file (html.ts) it can run web workers; and unlike
 * that, it doesn't work when opened straight from a disk.
 */

import { slugOf } from './html';
import type { ToyExportBundle } from './mode';
import { crc32, zip, type ZipEntry } from './zip';

/** The link in index.html to what was recorded. */
export const DATA_ELEMENT_ID = 'wwp-toy-data';

/** files.json, beside the built code: what there is, and what a page needs first. Paths from the site's root. */
export interface SiteRuntime {
  files: string[];
  entry: string;
  /** Styles and scripts wanted straight away. */
  css: string[];
  js: string[];
  /** And for each plugin's toys. */
  plugins: Record<string, { css: string[]; js: string[] }>;
}

/** How a link to the page is shown, and where it will be. */
export interface SiteAbout {
  title: string;
  description: string;
  /** Its address online, if known: pictures in link previews need the whole of it. */
  address: string | null;
  /** Code of the owner's own for the page's <head>. */
  head?: string;
}

/** Whether it's something a <head> can hold: text, or a tag that's never closed, would spoil the page. */
export function fitsInHead(code: string): boolean {
  const doc = new DOMParser().parseFromString(`<!DOCTYPE html><html><head>${code}\n<meta name="wwp-end"></head><body></body></html>`, 'text/html');
  return !!doc.querySelector('head > meta[name="wwp-end"]') && !doc.body.childNodes.length;
}

const EXTENSIONS: Record<string, string> = {
  'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/m4a': 'm4a', 'audio/aac': 'aac', 'audio/mpeg': 'mp3',
  'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/avif': 'avif', 'image/svg+xml': 'svg',
};

/** A name by what's in it: the same file always has the same address, and a changed one never does. */
export function fileNameFor(bytes: Uint8Array, type: string): string {
  const ext = EXTENSIONS[type.split(';')[0].trim().toLowerCase()] ?? 'bin';
  return `${crc32(bytes).toString(16).padStart(8, '0')}${bytes.length.toString(36)}.${ext}`;
}

/** An address as typed, as the folder it is; null when it isn't one. */
export function siteAddress(typed: string): string | null {
  const t = typed.trim();
  if (!t) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null;
    const path = u.pathname.replace(/\/index\.html?$/i, '/');
    return `${u.origin}${path.endsWith('/') ? path : `${path}/`}`;
  } catch {
    return null;
  }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function buildSiteHtml({ about, runtime, plugin, data, picture, path }: { /** The toy's own route, where the page opens. */ path?: string; about: SiteAbout; runtime: SiteRuntime; plugin?: string; data: string; picture: string | null }): string {
  const own = (plugin && runtime.plugins[plugin]) || { css: [], js: [] };
  const all = (k: 'css' | 'js') => [...new Set([...runtime[k], ...own[k]])];
  const at = (path: string) => (about.address ? `${about.address}${path}` : path);
  const meta = (name: string, value: string | null, by = 'property') => (value ? [`<meta ${by}="${name}" content="${esc(value)}" />`] : []);
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="UTF-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    `<title>${esc(about.title)}</title>`,
    '<meta name="generator" content="WhereWeWere" />',
    // For whoever's given the address, not for whoever searches.
    '<meta name="robots" content="noindex" />',
    ...meta('description', about.description, 'name'),
    ...meta('og:type', 'website'),
    ...meta('og:title', about.title),
    ...meta('og:description', about.description),
    ...meta('og:url', about.address),
    ...(picture ? [...meta('og:image', at(picture)), ...meta('og:image:width', '1200'), ...meta('og:image:height', '630'), ...meta('twitter:card', 'summary_large_image', 'name')] : []),
    ...all('css').map((f) => `<link rel="stylesheet" href="./${f}" />`),
    ...all('js').map((f) => `<link rel="modulepreload" href="./${f}" />`),
    `<link rel="preload" as="fetch" crossorigin="anonymous" id="${DATA_ELEMENT_ID}" href="./${esc(data)}" />`,
    '<style>html{background:#15131b;color:#d6d3d1}#root>p{padding:40px;font-family:sans-serif;text-align:center}</style>',
    // (Where it opens is its address from the first: going there would count as another page seen.)
    ...(path && /^[\w/-]+$/.test(path) ? [`<script>if(!location.hash)history.replaceState(null,'','#${path}')</script>`] : []),
    // (Scripts that wait for the page run in order. The page's own is first, so that it never waits for somebody else's server.)
    `<script type="module" src="./${runtime.entry}"></script>`,
    ...(about.head?.trim() ? [about.head.trim()] : []),
    '</head>',
    '<body>',
    '<div id="root"><noscript><p>This page needs JavaScript.</p></noscript></div>',
    `<script>if(location.protocol==='file:')document.getElementById('root').innerHTML='<p>This page has to be on a web server to run. Upload its whole folder to one, and open it there.</p>'</script>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

/** The files a toy's pictures and sounds become, as they're recorded. */
export class SiteFiles {
  private readonly byPath = new Map<string, Uint8Array<ArrayBuffer>>();
  /** Keeps a file, and says where. */
  add(bytes: Uint8Array<ArrayBuffer>, type: string): string {
    const path = `media/${fileNameFor(bytes, type)}`;
    this.byPath.set(path, bytes);
    return path;
  }
  get entries(): ZipEntry[] {
    return [...this.byPath].map(([path, bytes]) => ({ path, bytes }));
  }
}

/** Everything, in a ZIP file with the one folder in it. */
export function buildSiteZip(o: { bundle: ToyExportBundle; media: SiteFiles; code: ZipEntry[]; runtime: SiteRuntime; about: SiteAbout; plugin?: string; picture: Uint8Array<ArrayBuffer> | null }): Blob {
  const text = (s: string) => new TextEncoder().encode(s);
  const recorded = text(JSON.stringify(o.bundle));
  const data = `data/${crc32(recorded).toString(16).padStart(8, '0')}.json`;
  const picture = o.picture && `media/preview-${fileNameFor(o.picture, 'image/png')}`;
  const folder = slugOf(o.bundle.title) || 'toy';
  const files: ZipEntry[] = [
    { path: 'index.html', bytes: text(buildSiteHtml({ about: o.about, runtime: o.runtime, plugin: o.plugin, data, picture, path: o.bundle.path })) },
    { path: data, bytes: recorded },
    ...o.code,
    ...o.media.entries,
    ...(picture ? [{ path: picture, bytes: o.picture! }] : []),
  ];
  return zip(files.map((f) => ({ ...f, path: `${folder}/${f.path}` })), new Date(o.bundle.exportedAt));
}
