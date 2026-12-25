/**
 * Data Toy exports: the single HTML file. The page's own code (the runtime
 * bundle built by vite.toy-export.config.ts), its styles and the recorded toy
 * all go inline, so the file needs nothing else to run.
 */

import type { ToyExportBundle } from './mode';

export const BUNDLE_ELEMENT_ID = 'wwp-toy-export';

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** JSON that can't end its <script> element early ("<" only appears escaped). */
export function scriptSafeJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/**
 * Inline JavaScript that can't end its <script> element early. "\x3C" reads
 * as "<" inside strings and regular expressions, where these sequences occur.
 */
export function scriptSafeJs(js: string): string {
  return js.replace(/<\/(script)/gi, '\\x3C/$1').replace(/<!--/g, '\\x3C!--');
}

export function scriptSafeCss(css: string): string {
  return css.replace(/<\/(style)/gi, '\\3C/$1');
}

export function buildExportHtml({ bundle, js, css }: { bundle: ToyExportBundle; js: string; css: string }): string {
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="UTF-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    `<title>${escapeHtml(bundle.title)}</title>`,
    '<meta name="generator" content="WhereWeWere" />',
    `<style>${scriptSafeCss(css)}</style>`,
    '</head>',
    '<body>',
    '<div id="root"></div>',
    `<script id="${BUNDLE_ELEMENT_ID}" type="application/json">${scriptSafeJson(bundle)}</script>`,
    `<script>${scriptSafeJs(js)}</script>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

export const slugOf = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

/**
 * The file name to save as (and so its address once it's online): the toy,
 * whose it is, and when, to the second by their own clock, e.g.
 * "flights-sam-2026-12-21-154207.html". In order of time when sorted by name.
 */
export function exportFileName(title: string, username: string | null | undefined, exportedAt: string, ext: 'html' | 'zip' = 'html'): string {
  const d = new Date(exportedAt);
  const two = (n: number) => String(n).padStart(2, '0');
  const day = [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join('-');
  const time = [d.getHours(), d.getMinutes(), d.getSeconds()].map(two).join('');
  return `${[slugOf(title) || 'toy', slugOf(username ?? ''), day, time].filter(Boolean).join('-')}.${ext}`;
}
