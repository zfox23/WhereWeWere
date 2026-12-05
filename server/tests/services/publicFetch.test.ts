import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:dns/promises', () => ({
  lookup: vi.fn(async (host: string) => {
    const table: Record<string, string> = {
      'image.tmdb.org': '18.160.10.1',
      'internal.example': '192.168.1.20',
      'sneaky.example': '127.0.0.1',
    };
    return [{ address: table[host] ?? '93.184.216.34', family: 4 }];
  }),
}));

import { fetchPublic, isNonPublicAddress } from '../../src/services/publicFetch';

describe('isNonPublicAddress', () => {
  it('flags private, loopback, link-local and odd addresses', () => {
    for (const a of ['127.0.0.1', '10.1.2.3', '172.20.0.5', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', 'nonsense']) {
      expect(isNonPublicAddress(a), a).toBe(true);
    }
    for (const a of ['8.8.8.8', '172.32.0.1', '2606:4700::1111', '::ffff:8.8.8.8']) {
      expect(isNonPublicAddress(a), a).toBe(false);
    }
  });
});

describe('fetchPublic', () => {
  afterEach(() => vi.unstubAllGlobals());

  const ok = (type = 'image/jpeg') =>
    new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': type } });

  it('fetches an image from a public host', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ok()));
    const r = await fetchPublic('https://image.tmdb.org/t/p/w342/x.jpg', { typePrefix: 'image/', maxBytes: 10 });
    expect(r.contentType).toBe('image/jpeg');
    expect(r.body.length).toBe(3);
  });

  it('refuses private hosts, IPs and other schemes without fetching', async () => {
    const f = vi.fn(async () => ok());
    vi.stubGlobal('fetch', f);
    for (const url of ['http://internal.example/a.png', 'http://127.0.0.1:3001/x', 'http://[::1]/x', 'file:///etc/passwd', 'http://169.254.169.254/latest']) {
      await expect(fetchPublic(url, { typePrefix: 'image/', maxBytes: 10 }), url).rejects.toThrow();
    }
    expect(f).not.toHaveBeenCalled();
  });

  it('re-checks redirects', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 302, headers: { location: 'http://sneaky.example/admin' } })),
    );
    await expect(fetchPublic('https://image.tmdb.org/a.jpg', { typePrefix: 'image/', maxBytes: 10 })).rejects.toThrow('Host is not public');
  });

  it('rejects non-images and oversized bodies', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ok('text/html')));
    await expect(fetchPublic('https://image.tmdb.org/a', { typePrefix: 'image/', maxBytes: 10 })).rejects.toThrow();
    vi.stubGlobal('fetch', vi.fn(async () => ok()));
    await expect(fetchPublic('https://image.tmdb.org/a', { typePrefix: 'image/', maxBytes: 2 })).rejects.toThrow('Too large');
  });
});
