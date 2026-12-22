/**
 * API keys and other secrets are write-only: once saved, the server returns
 * them masked ("••••4f2a"). A masked value sent back means "unchanged", so a
 * form can save everything it shows without knowing the key.
 */

const MASK = '••••';
/** Shorter secrets show nothing: four characters would give too much away. */
const MIN_LENGTH_FOR_TAIL = 12;

/** What may be shown of a saved secret; null when there is none. */
export function maskSecret(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const v = value.trim();
  return v.length >= MIN_LENGTH_FOR_TAIL ? `${MASK}${v.slice(-4)}` : MASK;
}

export function isMaskedSecret(value: unknown): boolean {
  return typeof value === 'string' && value.startsWith(MASK);
}

/** The visible end of a masked secret ('' when none is shown). */
export function maskedTail(masked: string): string {
  return masked.slice(MASK.length);
}
