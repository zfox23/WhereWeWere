/**
 * Fetching a URL a user supplied (e.g. a media cover) without letting it
 * reach this server's own network: only http(s), only hosts that resolve to
 * public addresses, redirects re-checked hop by hop, a timeout and a size
 * cap.
 */

import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const MAX_REDIRECTS = 3;

/** True for loopback, private, link-local, CGNAT, multicast and other non-public addresses. */
export function isNonPublicAddress(address: string): boolean {
  const v = isIP(address);
  if (v === 4) {
    const [a, b] = address.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  if (v === 6) {
    const lower = address.toLowerCase();
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower);
    if (mapped) return isNonPublicAddress(mapped[1]);
    return (
      lower === '::' ||
      lower === '::1' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe8') ||
      lower.startsWith('fe9') ||
      lower.startsWith('fea') ||
      lower.startsWith('feb') ||
      lower.startsWith('ff')
    );
  }
  return true;
}

async function assertPublicUrl(raw: string): Promise<URL> {
  const url = new URL(raw);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Only http(s) URLs');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
  if (addresses.length === 0 || addresses.some(isNonPublicAddress)) throw new Error('Host is not public');
  return url;
}

export interface PublicFetchResult {
  contentType: string;
  body: Buffer;
}

/**
 * GET a public URL. Rejects (throws) for non-public hosts, non-2xx
 * responses, a content type not starting with `typePrefix`, or a body over
 * `maxBytes`.
 */
export async function fetchPublic(
  raw: string,
  opts: { typePrefix: string; maxBytes: number; timeoutMs?: number },
): Promise<PublicFetchResult> {
  let url = await assertPublicUrl(raw);
  const signal = AbortSignal.timeout(opts.timeoutMs ?? 10_000);
  for (let hop = 0; ; hop++) {
    const response = await fetch(url, { redirect: 'manual', signal });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location || hop >= MAX_REDIRECTS) throw new Error('Too many redirects');
      url = await assertPublicUrl(new URL(location, url).toString());
      continue;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.startsWith(opts.typePrefix)) throw new Error('Unexpected content type');
    if (Number(response.headers.get('content-length') ?? 0) > opts.maxBytes) throw new Error('Too large');
    const body = Buffer.from(await response.arrayBuffer());
    if (body.length > opts.maxBytes) throw new Error('Too large');
    return { contentType, body };
  }
}
