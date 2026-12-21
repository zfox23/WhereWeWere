/**
 * Data Toy exports: what a toy's page asks to know whether it is running in
 * the app or inside an exported HTML file (see ToyExportButton and
 * runtime/main.tsx). In the app every helper here is a no-op.
 */

/** The recorded toy, as embedded in an exported file. */
export interface ToyExportBundle {
  v: 1;
  /** The toy's id and route, e.g. 'flights' and '/toys/flights'. */
  toy: string;
  path: string;
  title: string;
  /** ISO time of the export. */
  exportedAt: string;
  /** API answers by URL path + query, e.g. '/api/v1/music/band'. */
  responses: Record<string, { status: number; body: string }>;
  /** Embedded files by URL: MIME type and base64 bytes. */
  assets: Record<string, { type: string; data: string }>;
  /** URL → the URL whose embedded file answers it. */
  aliases: Record<string, string>;
  extra: Record<string, unknown>;
}

/** The bundle once the runtime has unpacked it. */
export interface InstalledToyExport {
  bundle: ToyExportBundle;
  /** The object URL of the file embedded for `url`, if there is one. */
  assetUrl(url: string): string | undefined;
}

declare global {
  interface Window {
    __WWW_TOY_EXPORT__?: InstalledToyExport;
  }
}

function installed(): InstalledToyExport | undefined {
  return typeof window === 'undefined' ? undefined : window.__WWW_TOY_EXPORT__;
}

/** Whether this page is an exported copy of a toy (no server, nothing to edit). */
export function isToyExport(): boolean {
  return !!installed();
}

/**
 * The URL to load a media file from: unchanged in the app; in an exported
 * file, the embedded copy (or the URL itself when it wasn't embedded).
 */
export function toyAssetUrl(url: string): string {
  return installed()?.assetUrl(url) ?? url;
}

/** Data a toy's snapshot stored with `ctx.extra(key, …)`; undefined in the app. */
export function toyExportExtra<T>(key: string): T | undefined {
  return installed()?.bundle.extra[key] as T | undefined;
}

/** When the export was made, in an exported file. */
export function toyExportedAt(): string | null {
  return installed()?.bundle.exportedAt ?? null;
}
