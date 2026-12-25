/**
 * Data Toy exports, in the app: run a toy's `snapshot` and collect what it
 * records into the bundle an exported file carries (see mode.ts).
 */

import type { PluginToy, ToySnapshotContext } from 'wwp-shared';
import type { ToyExportBundle } from './mode';

const API_BASE = '/api/v1';
/** Files fetched at once. */
const PARALLEL = 6;

function base64Of(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** A tiny semaphore: at most `n` tasks at once. */
function limiter(n: number) {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async <T>(task: () => Promise<T>): Promise<T> => {
    // A finished task hands its slot straight to the next one waiting.
    if (active >= n) await new Promise<void>((resolve) => waiting.push(resolve));
    else active++;
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  };
}

export interface RecordOptions {
  /** What was chosen of the toy's `exportChoices`, by id. */
  choices?: Record<string, boolean>;
  /** Keeps a file somewhere other than in the bundle, and says where. */
  keep?: (bytes: Uint8Array<ArrayBuffer>, type: string) => string;
  /** Given a picture of the toy, if it has one to give. */
  onPicture?: (png: { arrayBuffer(): Promise<ArrayBuffer> }) => void;
}

export async function recordToy(
  toy: Pick<PluginToy, 'id' | 'path' | 'title' | 'snapshot'>,
  onProgress: (message: string) => void = () => {},
  fetcher: typeof fetch = (...args) => fetch(...args),
  o: RecordOptions = {},
): Promise<ToyExportBundle> {
  const bundle: ToyExportBundle = {
    v: 1,
    toy: toy.id,
    path: toy.path,
    title: toy.title,
    exportedAt: new Date().toISOString(),
    responses: {},
    assets: {},
    aliases: {},
    extra: {},
  };
  const limit = limiter(PARALLEL);
  const pending = new Map<string, Promise<boolean>>();
  let files = 0;

  const ctx: ToySnapshotContext = {
    async get<T>(path: string): Promise<T> {
      const res = await fetcher(`${API_BASE}${path}`, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(`Couldn't load ${path} (${res.status})`);
      return (await res.json()) as T;
    },
    async json<T>(path: string, transform?: (body: T) => T): Promise<T | null> {
      const key = `${API_BASE}${path}`;
      let res: Response;
      try {
        res = await fetcher(key, { credentials: 'same-origin' });
      } catch {
        bundle.responses[key] = { status: 503, body: JSON.stringify({ error: 'Not available when this was exported' }) };
        return null;
      }
      const text = await res.text();
      if (!res.ok) {
        bundle.responses[key] = { status: res.status, body: text };
        return null;
      }
      let body = JSON.parse(text) as T;
      if (transform) body = transform(body);
      bundle.responses[key] = { status: res.status, body: JSON.stringify(body) };
      return body;
    },
    respond(path, body) {
      bundle.responses[`${API_BASE}${path}`] = { status: 200, body: JSON.stringify(body) };
    },
    asset(url, as = url) {
      const key = `${url}\n${as}`;
      let p = pending.get(key);
      if (!p) {
        p = limit(async () => {
          try {
            const res = await fetcher(url, { credentials: 'same-origin' });
            if (!res.ok) return false;
            const blob = await res.blob();
            const type = blob.type || res.headers.get('Content-Type') || 'application/octet-stream';
            const bytes = new Uint8Array(await blob.arrayBuffer());
            bundle.assets[as] = o.keep ? { type, file: o.keep(bytes, type) } : { type, data: base64Of(bytes) };
            files++;
            onProgress(`${files} file${files === 1 ? '' : 's'}`);
            return true;
          } catch {
            return false;
          }
        });
        pending.set(key, p);
      }
      return p;
    },
    alias(url, target) {
      if (url !== target) bundle.aliases[url] = target;
    },
    extra(key, value) {
      bundle.extra[key] = value;
    },
    progress: onProgress,
    choice: (id) => o.choices?.[id] ?? false,
    picture: (png) => o.onPicture?.(png),
  };

  await toy.snapshot(ctx);
  await Promise.all(pending.values());
  return bundle;
}
