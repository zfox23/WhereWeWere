/**
 * Data Toy exports, inside the exported file: unpack the embedded bundle and
 * answer the page's requests from it. Imported first by runtime/main.tsx, so
 * it runs before any toy module (some read their export data as they load).
 */

import { BUNDLE_ELEMENT_ID } from './html';
import type { InstalledToyExport, ToyExportBundle } from './mode';

/** A request's lookup key: path and query, whatever the page's own address. Null for blob:/data: URLs. */
export function requestKey(url: string, base: string): string | null {
  if (/^(blob|data):/i.test(url)) return null;
  try {
    const u = new URL(url, base);
    return u.pathname + u.search;
  } catch {
    return null;
  }
}

function bytesOf(base64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * The bundle, ready to answer: embedded files become object URLs the first
 * time they're asked for. `base` resolves relative URLs (the page's address).
 */
export function unpack(
  bundle: ToyExportBundle,
  base: string,
  makeUrl: (blob: Blob) => string = (b) => URL.createObjectURL(b),
): InstalledToyExport & { answer(url: string): Response | 'pass' | Promise<Response> } {
  // Everything by its normalized key, so '/x?a=b' and 'https://host/x?a=b' match.
  const norm = (url: string) => requestKey(url, base) ?? url;
  const assets = new Map(Object.entries(bundle.assets).map(([k, v]) => [norm(k), v]));
  const aliases = new Map(Object.entries(bundle.aliases).map(([k, v]) => [norm(k), norm(v)]));
  const responses = new Map(Object.entries(bundle.responses).map(([k, v]) => [norm(k), v]));
  const made = new Map<string, string>();

  const assetUrl = (url: string): string | undefined => {
    let key = norm(url);
    if (!assets.has(key)) key = aliases.get(key) ?? key;
    const asset = assets.get(key);
    if (!asset) return undefined;
    let out = made.get(key);
    if (!out) {
      out = makeUrl(new Blob([bytesOf(asset.data)], { type: asset.type }));
      made.set(key, out);
    }
    return out;
  };

  const answer = (url: string): Response | 'pass' | Promise<Response> => {
    const key = requestKey(url, base);
    if (key === null) return 'pass';
    const recorded = responses.get(key);
    if (recorded) {
      return new Response(recorded.body, { status: recorded.status, headers: { 'Content-Type': 'application/json' } });
    }
    const file = assetUrl(url);
    if (file) return 'pass';
    // Never reach a server for the API: it isn't there.
    if (key.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: 'Not part of this export' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
    }
    return 'pass';
  };

  return { bundle, assetUrl, answer };
}

/** Read the embedded bundle, publish it for mode.ts, and answer fetch() from it. */
export function installToyExport(): ToyExportBundle {
  const el = document.getElementById(BUNDLE_ELEMENT_ID);
  if (!el?.textContent) throw new Error('This file has no toy in it.');
  const bundle = JSON.parse(el.textContent) as ToyExportBundle;
  el.remove(); // (the browser can let go of the text)
  const x = unpack(bundle, window.location.href);
  window.__WWW_TOY_EXPORT__ = { bundle: x.bundle, assetUrl: x.assetUrl };
  const realFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const r = x.answer(url);
    if (r !== 'pass') return Promise.resolve(r);
    const file = x.assetUrl(url);
    return realFetch(file ?? input, file ? undefined : init);
  };
  return bundle;
}
