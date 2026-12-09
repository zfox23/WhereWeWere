/**
 * Base URLs of a user's own services (Immich) that the server fetches with
 * the user's key. A user picks the URL, and shared reads make the server
 * fetch it on behalf of other people too, so it must be a plain http(s)
 * base: no credentials, query or fragment. (A `?` would turn the fixed API
 * path the server appends into a query string, letting the URL reach any
 * path on any host.) Private addresses stay allowed: Immich is usually on
 * the LAN.
 */

/** The cleaned base URL (no trailing slash), or null when it isn't one. */
export function normalizeServiceUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (!text || /[?#\s]/.test(text)) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}
