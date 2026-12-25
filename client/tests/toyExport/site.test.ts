import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ToySnapshotContext } from 'wwp-shared';
import { exportFileName } from '../../src/toyExport/html';
import { installToySite } from '../../src/toyExport/install';
import { isToyExport, isToySite, toyAssetUrl, type ToyExportBundle } from '../../src/toyExport/mode';
import { DATA_ELEMENT_ID, SiteFiles, buildSiteHtml, buildSiteZip, fileNameFor, fitsInHead, siteAddress, type SiteRuntime } from '../../src/toyExport/site';
import { recordToy } from '../../src/toyExport/snapshot';
import { crc32, zip } from '../../src/toyExport/zip';

const text = (s: string) => new TextEncoder().encode(s) as Uint8Array<ArrayBuffer>;
const runtime: SiteRuntime = {
  files: ['app/site-1.js', 'app/start-2.js', 'app/start-2.css', 'app/kites-3.js', 'app/other-4.js'],
  entry: 'app/site-1.js', css: ['app/start-2.css'], js: ['app/site-1.js', 'app/start-2.js'],
  plugins: { sky: { css: ['app/start-2.css'], js: ['app/kites-3.js', 'app/start-2.js'] }, other: { css: [], js: ['app/other-4.js'] } },
};
const about = { title: 'Kites & <Strings>', description: '', address: null };

/** What an unzipper that isn't ours finds in it. */
async function unzipped(z: Blob): Promise<string> {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'toy-site-'));
  // (jsdom's Blob has no arrayBuffer.)
  const bytes = await new Promise<ArrayBuffer>((done) => { const r = new FileReader(); r.onload = () => done(r.result as ArrayBuffer); r.readAsArrayBuffer(z); });
  writeFileSync(path.join(dir, 'a.zip'), Buffer.from(bytes));
  execFileSync('python3', ['-I', '-c', 'import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; z.extractall(sys.argv[2])', path.join(dir, 'a.zip'), dir]);
  return dir;
}

afterEach(() => {
  delete window.__WWW_TOY_EXPORT__;
  document.head.innerHTML = document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('a ZIP file', () => {
  it('is one that other programs can read', async () => {
    expect(crc32(text('123456789'))).toBe(0xcbf43926);
    const dir = await unzipped(zip([{ path: 'a/né.txt', bytes: text('hello') }, { path: 'a/b/empty', bytes: text('') }]));
    expect(readFileSync(path.join(dir, 'a/né.txt'), 'utf8')).toBe('hello');
    expect(readFileSync(path.join(dir, 'a/b/empty'))).toHaveLength(0);
  });
});

describe('a toy as a folder', () => {
  it('records files beside the page, by what’s in them, and answers from there', async () => {
    const media = new SiteFiles();
    const fetcher = (async (u: string) =>
      u.endsWith('/kites') ? new Response('{"n":1}') : new Response(u.includes('song') ? 'la la' : 'pixels', { headers: { 'Content-Type': u.includes('song') ? 'audio/mp4' : 'image/webp' } })) as unknown as typeof fetch;
    const pictures: unknown[] = [];
    const chosen: boolean[] = [];
    const bundle = await recordToy(
      { id: 'kites', path: '/toys/kites', title: 'Kites', snapshot: async (ctx: ToySnapshotContext) => {
        await ctx.json('/kites');
        await Promise.all([ctx.asset('/api/v1/song?k=1'), ctx.asset('/api/v1/a.webp'), ctx.asset('/api/v1/b.webp')]);
        ctx.alias('/api/v1/a.webp?size=large', '/api/v1/a.webp');
        chosen.push(ctx.choice('others'), ctx.choice('never-asked'));
        ctx.picture(new Blob(['png']));
      } },
      undefined, fetcher, { choices: { others: true }, keep: (b, t) => media.add(b, t), onPicture: (p) => pictures.push(p) },
    );
    expect([chosen, pictures.length]).toEqual([[true, false], 1]);
    // The same picture twice is one file.
    expect(media.entries.map((e) => e.path.split('.').at(-1)).sort()).toEqual(['m4a', 'webp']);

    const dir = await unzipped(buildSiteZip({ bundle, media, runtime, about, plugin: 'sky', picture: text('png'), code: runtime.files.map((p) => ({ path: p, bytes: text(p) })) }));
    const at = (p: string) => path.join(dir, 'kites', p);
    const html = readFileSync(at('index.html'), 'utf8');
    // Everything the page names is there.
    for (const [, f] of html.matchAll(/(?:href|src)="\.\/([^"]+)"/g)) expect(readFileSync(at(f)).length).toBeGreaterThan(0);
    expect(html).toContain("replaceState(null,'','#/toys/kites')");
    expect(html).toContain('app/kites-3.js');
    expect(html).not.toContain('app/other-4.js');

    // As the page does it.
    document.head.innerHTML = html.slice(html.indexOf('<head>') + 6, html.indexOf('</head>')).replace(/<link rel="(stylesheet|modulepreload)[^>]*>/g, '');
    const link = document.getElementById(DATA_ELEMENT_ID) as HTMLLinkElement;
    const data = readFileSync(at(link.getAttribute('href')!), 'utf8');
    const real = window.fetch;
    window.fetch = vi.fn(async () => new Response(data)) as never;
    try {
      const installed: ToyExportBundle = await installToySite();
      expect(installed.toy).toBe('kites');
      expect([isToyExport(), isToySite()]).toEqual([true, true]);
      const song = toyAssetUrl('/api/v1/song?k=1');
      expect(song.startsWith(new URL('media/', window.location.href).href)).toBe(true);
      expect(readFileSync(at(song.slice(song.indexOf('media/'))), 'utf8')).toBe('la la');
      expect(toyAssetUrl('/api/v1/a.webp?size=large')).toBe(toyAssetUrl('/api/v1/b.webp'));
      expect(await (await window.fetch('/api/v1/kites')).json()).toEqual({ n: 1 });
      expect((await window.fetch('/api/v1/other')).status).toBe(404);
    } finally {
      window.fetch = real;
    }
  });

  it('says so when its data didn’t come with it', async () => {
    await expect(installToySite()).rejects.toThrow('Was the whole folder uploaded?');
  });

  it('tells messages what it is, and search engines to leave it be', () => {
    const page = (address: string | null) => buildSiteHtml({ about: { ...about, description: 'Up "high"', address }, runtime, data: 'data/x.json', picture: 'media/p.png' });
    const html = page('https://a.example/kites/');
    expect(html).toContain('<title>Kites &amp; &lt;Strings&gt;</title>');
    expect(html).toContain('<meta property="og:image" content="https://a.example/kites/media/p.png" />');
    expect(html).toContain('<meta property="og:description" content="Up &quot;high&quot;" />');
    expect(html).toContain('<meta name="robots" content="noindex" />');
    expect(page(null)).not.toContain('og:url');
  });

  it('has the owner’s own code in its head, after the page’s, or none', () => {
    const code = '<script defer src="https://stats.example/script.js" data-website-id="w"></script>\n<script defer src="https://stats.example/recorder.js" data-website-id="w"></script>';
    const page = (head?: string) => new DOMParser().parseFromString(buildSiteHtml({ about: { ...about, head }, runtime, data: 'data/x.json', picture: null }), 'text/html');
    expect([...page(code).querySelectorAll('head script')].map((s) => s.getAttribute('src'))).toEqual(['./app/site-1.js', 'https://stats.example/script.js', 'https://stats.example/recorder.js']);
    expect(page().querySelectorAll('[data-website-id]')).toHaveLength(0);
    expect([code, '<!-- hi -->', '<meta name="a" content="b">', '<script>let a = "<p>"</script>'].map(fitsInHead)).toEqual([true, true, true, true]);
    expect(['hello', '<script defer src="x">', '<p>hi</p>', '<style>a{}'].map(fitsInHead).filter(Boolean)).toHaveLength(0);
  });

  it('knows an address, however it’s typed', () => {
    for (const t of ['https://a.example/kites/', 'a.example/kites', ' https://a.example/kites/index.html ', 'https://a.example/kites/?x=1#/toys/kites']) expect(siteAddress(t)).toBe('https://a.example/kites/');
    for (const t of ['', 'kites', 'javascript:alert(1)', 'ftp://a.example/', 'not an address.']) expect(siteAddress(t)).toBeNull();
  });

  it('names files for their content', () => {
    expect(fileNameFor(text('x'), 'image/JPEG; q=1')).toMatch(/^[0-9a-f]{8}1\.jpg$/);
    expect(fileNameFor(text('x'), '')).toMatch(/\.bin$/);
    expect(exportFileName('Band Class', 'sam', new Date(2026, 11, 24, 1, 2, 3).toISOString(), 'zip')).toBe('band-class-sam-2026-12-24-010203.zip');
  });
});
