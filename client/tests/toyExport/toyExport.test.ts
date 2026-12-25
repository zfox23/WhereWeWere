import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ToySnapshotContext } from 'wwp-shared';
import { BUNDLE_ELEMENT_ID, buildExportHtml, exportFileName, scriptSafeJs } from '../../src/toyExport/html';
import { installToyExport, requestKey, unpack } from '../../src/toyExport/install';
import { isToyExport, toyAssetUrl, toyExportExtra, type ToyExportBundle } from '../../src/toyExport/mode';
import { recordToy } from '../../src/toyExport/snapshot';

const bundle = (over: Partial<ToyExportBundle> = {}): ToyExportBundle => ({
  v: 1,
  toy: 'kites',
  path: '/toys/kites',
  title: 'Kites',
  exportedAt: '2026-03-04T05:06:07.000Z',
  responses: {},
  assets: {},
  aliases: {},
  extra: {},
  ...over,
});

const PAGE = 'https://someone.example.io/my-toys/kites.html';

/** A server for recordToy: JSON by path, files by URL. */
function server(routes: Record<string, { status?: number; json?: unknown; bytes?: number[]; type?: string }>) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const r = routes[String(input)];
    if (!r) return new Response('not found', { status: 404 });
    if (r.bytes) return new Response(new Uint8Array(r.bytes), { status: r.status ?? 200, headers: { 'Content-Type': r.type ?? 'image/webp' } });
    return new Response(JSON.stringify(r.json), { status: r.status ?? 200, headers: { 'Content-Type': 'application/json' } });
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

afterEach(() => {
  delete window.__WWW_TOY_EXPORT__;
  document.body.innerHTML = '';
});

describe('the exported HTML', () => {
  it('inlines the code, styles and bundle without letting any of them close their element early', () => {
    const html = buildExportHtml({
      bundle: bundle({ title: 'Kites & <Strings>', extra: { note: '</script><script>alert(1)</script>' } }),
      js: 'const s = "</script>"; const c = "<!-- x";',
      css: '.a::after{content:"</style>"}',
    });
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('<title>Kites &amp; &lt;Strings&gt;</title>');
    expect(html.match(/<\/script>/g)).toHaveLength(2); // the bundle's and the code's own
    expect(html.match(/<\/style>/g)).toHaveLength(1);
    document.documentElement.innerHTML = html.replace('<!DOCTYPE html>', '');
    const data = document.getElementById(BUNDLE_ELEMENT_ID)!;
    expect(JSON.parse(data.textContent!).extra.note).toBe('</script><script>alert(1)</script>');
  });

  it('keeps escaped code meaning the same', () => {
    const js = 'globalThis.__t = ["</script>", /<!--/.test("a<!--") && "<!--", "<\\/SCRIPT"]';
    // eslint-disable-next-line no-new-func
    new Function(scriptSafeJs(js))();
    expect((globalThis as unknown as { __t: string[] }).__t).toEqual(['</script>', '<!--', '</SCRIPT']);
  });

  it('names the file after the toy, whose it is, and the time where they are', () => {
    const at = new Date(2026, 11, 21, 15, 4, 7).toISOString();
    expect(exportFileName('Band Class', 'Sam_R.2', at)).toBe('band-class-sam-r-2-2026-12-21-150407.html');
    expect(exportFileName('Room ’14 — Élan!', 'sam', at)).toBe('room-14-elan-sam-2026-12-21-150407.html');
    expect(exportFileName('★', null, at)).toBe('toy-2026-12-21-150407.html');
  });
});

describe('keeping a file under another address', () => {
  it('embeds it where the page will look, and nowhere else', async () => {
    const fetcher = server({ '/api/v1/a/private-id': { bytes: [1, 2] } });
    const out = await recordToy({ id: 'k', path: '/k', title: 'K', snapshot: async (ctx: ToySnapshotContext) => void (await ctx.asset('/api/v1/a/private-id', '/api/v1/a/p1')) }, undefined, fetcher);
    expect(Object.keys(out.assets)).toEqual(['/api/v1/a/p1']);
  });
});

describe('unpacking an export', () => {
  const made: Blob[] = [];
  const makeUrl = (b: Blob) => {
    made.push(b);
    return `blob:fake/${made.length}`;
  };

  it('answers recorded API requests wherever the file is hosted, and nothing else from the API', async () => {
    const x = unpack(
      bundle({ responses: { '/api/v1/kites?year=2020': { status: 200, body: '{"n":3}' }, '/api/v1/broken': { status: 500, body: '{"error":"no"}' } } }),
      PAGE,
      makeUrl,
    );
    const ok = x.answer('/api/v1/kites?year=2020') as Response;
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ n: 3 });
    expect((x.answer('https://someone.example.io/api/v1/kites?year=2020') as Response).status).toBe(200);
    expect((x.answer('/api/v1/broken') as Response).status).toBe(500);
    const missing = x.answer('/api/v1/other') as Response;
    expect(missing.status).toBe(404);
    expect(x.answer('https://elsewhere.example.org/x.js')).toBe('pass');
    // Not even another site's API.
    expect(x.answer('https://stats.example.org/api/send')).toBe('pass');
    expect(x.answer('blob:fake/1')).toBe('pass');
  });

  it('turns embedded files into object URLs once, on first use, and follows aliases', async () => {
    made.length = 0;
    const x = unpack(
      bundle({
        assets: { '/img/a.webp': { type: 'image/webp', data: btoa('abc') } },
        aliases: { '/img/a.webp?size=large': '/img/a.webp' },
      }),
      PAGE,
      makeUrl,
    );
    expect(made).toHaveLength(0);
    const url = x.assetUrl('/img/a.webp');
    expect(url).toBe('blob:fake/1');
    expect(x.assetUrl('/img/a.webp?size=large')).toBe(url);
    expect(x.assetUrl('/img/b.webp')).toBeUndefined();
    expect(made).toHaveLength(1);
    expect(made[0].type).toBe('image/webp');
    expect(made[0].size).toBe(3);
  });

  it('keys requests by path and query only', () => {
    expect(requestKey('/a/b?c=d', PAGE)).toBe('/a/b?c=d');
    expect(requestKey('https://someone.example.io/a/b?c=d', PAGE)).toBe('/a/b?c=d');
    expect(requestKey('https://x.example/a/b?c=d', PAGE)).toBeNull();
    expect(requestKey('data:text/plain,hi', PAGE)).toBeNull();
  });
});

describe('recording a toy', () => {
  it('records what the toy asks for, as the page will see it', async () => {
    const fetcher = server({
      '/api/v1/kites': { json: { kites: 3, secret: 'x' } },
      '/api/v1/settings': { json: { kites_toy: { a: 1 }, other: 'private' } },
      '/api/v1/slow': { status: 503, json: { error: 'busy' } },
      '/img/sky.webp': { bytes: [1, 2, 3], type: 'image/webp' },
    });
    const progress: string[] = [];
    const b = await recordToy(
      {
        id: 'kites',
        path: '/toys/kites',
        title: 'Kites',
        snapshot: async (ctx: ToySnapshotContext) => {
          expect(await ctx.json('/kites')).toEqual({ kites: 3, secret: 'x' });
          await ctx.json<Record<string, unknown>>('/settings', (s) => ({ kites_toy: s.kites_toy }));
          expect(await ctx.json('/slow')).toBeNull();
          expect(await ctx.get('/kites')).toEqual({ kites: 3, secret: 'x' });
          await expect(ctx.get('/nope')).rejects.toThrow('404');
          ctx.respond('/made', { made: true });
          expect(await ctx.asset('/img/sky.webp')).toBe(true);
          expect(await ctx.asset('/img/sky.webp')).toBe(true); // once
          expect(await ctx.asset('/img/none.webp')).toBe(false);
          ctx.alias('/img/sky.webp?size=large', '/img/sky.webp');
          ctx.extra('beats', { a: [120, [0, 500]] });
        },
      },
      (m) => progress.push(m),
      fetcher,
    );
    expect(b.toy).toBe('kites');
    expect(JSON.parse(b.responses['/api/v1/settings'].body)).toEqual({ kites_toy: { a: 1 } });
    expect(b.responses['/api/v1/slow'].status).toBe(503);
    expect(JSON.parse(b.responses['/api/v1/made'].body)).toEqual({ made: true });
    expect(b.assets['/img/sky.webp']).toEqual({ type: 'image/webp', data: btoa(String.fromCharCode(1, 2, 3)) });
    expect(b.assets['/img/none.webp']).toBeUndefined();
    expect(b.aliases).toEqual({ '/img/sky.webp?size=large': '/img/sky.webp' });
    expect(b.extra).toEqual({ beats: { a: [120, [0, 500]] } });
    expect(fetcher.mock.calls.filter(([u]) => u === '/img/sky.webp')).toHaveLength(1);
    expect(progress).toContain('1 file');
  });

  it('round-trips: recorded, written into the HTML, then served by the installed file', async () => {
    const fetcher = server({ '/api/v1/kites': { json: { kites: [1, 2] } }, '/img/sky.webp': { bytes: [9, 8, 7, 6] } });
    const b = await recordToy(
      {
        id: 'kites',
        path: '/toys/kites',
        title: 'Kites',
        snapshot: async (ctx) => {
          await ctx.json('/kites');
          await ctx.asset('/img/sky.webp');
          ctx.extra('k', 42);
        },
      },
      undefined,
      fetcher,
    );
    const html = buildExportHtml({ bundle: b, js: '', css: '' });
    document.body.innerHTML = html.slice(html.indexOf('<div id="root">'), html.indexOf('</body>'));
    expect(isToyExport()).toBe(false);
    const created: Blob[] = [];
    const urlApi = URL as unknown as { createObjectURL?: (b: Blob) => string };
    const before = urlApi.createObjectURL;
    urlApi.createObjectURL = (blob: Blob) => {
      created.push(blob);
      return 'blob:test/sky';
    };
    const realFetch = window.fetch;
    try {
      installToyExport();
      expect(isToyExport()).toBe(true);
      expect(document.getElementById(BUNDLE_ELEMENT_ID)).toBeNull();
      expect(toyExportExtra<number>('k')).toBe(42);
      expect(await (await window.fetch('/api/v1/kites')).json()).toEqual({ kites: [1, 2] });
      expect((await window.fetch('/api/v1/anything-else')).status).toBe(404);
      expect(toyAssetUrl('/img/sky.webp')).toBe('blob:test/sky');
      expect(toyAssetUrl('/img/other.webp')).toBe('/img/other.webp');
      expect(created[0].size).toBe(4);
    } finally {
      window.fetch = realFetch;
      urlApi.createObjectURL = before;
    }
  });
});
