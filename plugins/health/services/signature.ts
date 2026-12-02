/**
 * Health plugin — webhook signatures (pure).
 */

import crypto from 'crypto';

export function sha256Hex(bytes: Buffer | string): string {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

/** HMAC-SHA256 signature check, as `sha256=<hex>` over the raw body, in constant time. */
export function signatureMatches(secret: string, rawBody: Buffer, presented: string | undefined): boolean {
  if (!presented) return false;
  const expected = Buffer.from(`sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`);
  const given = Buffer.from(presented.trim().toLowerCase());
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}
