/**
 * Loose text matching for names written by different hands: a calendar
 * event's "Dinner at Luigi's" against a check-in at "Luigi's Trattoria", a
 * forecast's "Gym" against a venue "Planet Fitness Gym". Case, accents and
 * punctuation don't count; small filler words are ignored.
 */

const STOPWORDS = new Set([
  'a', 'an', 'the', 'at', 'of', 'and', 'with', 'in', 'on', 'for', 'to', 'my', 'our', 'de', 'la', 'le', 'el', 'du',
  'des', 'der', 'die', 'das', 'und', 'et', 'y', 'by', 'from', 'w',
]);

/** Words too common in event and place names to tie two names together. */
const GENERIC = new Set([
  'meeting', 'call', 'appointment', 'appt', 'event', 'session', 'time', 'day', 'night', 'week', 'st', 'street', 'rd',
  'road', 'ave', 'avenue', 'blvd', 'suite', 'room', 'floor', 'inc', 'llc', 'ltd', 'co', 'the', 'new', 'old',
]);

/** Lowercase, accents and punctuation removed, single spaces. */
export function normalizeText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Meaningful words of a text. */
export function textTokens(value: string): string[] {
  return normalizeText(value)
    .split(' ')
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

/** Share of distinct words the two texts have in common (0..1). */
export function jaccard(a: string, b: string): number {
  const ta = new Set(textTokens(a));
  const tb = new Set(textTokens(b));
  if (ta.size === 0 || tb.size === 0) return 0;
  let common = 0;
  for (const t of ta) if (tb.has(t)) common++;
  return common / (ta.size + tb.size - common);
}

/** True when the shorter text's words all appear, in order, inside the longer one. */
export function containsPhrase(haystack: string, needle: string): boolean {
  const h = ` ${textTokens(haystack).join(' ')} `;
  const n = textTokens(needle).join(' ');
  if (n.length < 3) return false;
  return h.includes(` ${n} `);
}

/**
 * Share of the smaller name's distinctive words (4+ letters, not generic)
 * found in the other: "Dinner at Luigi's" and "Luigi's Trattoria" share
 * "luigis", half of the smaller's distinctive words.
 */
export function distinctiveOverlap(a: string, b: string): number {
  const pick = (v: string) => new Set(textTokens(v).filter((t) => t.length >= 4 && !GENERIC.has(t)));
  const ta = pick(a);
  const tb = pick(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let common = 0;
  for (const t of ta) if (tb.has(t)) common++;
  return common / Math.min(ta.size, tb.size);
}

/**
 * Whether two names plausibly mean the same thing: one contains the other
 * as a phrase (at least 3 characters), they share at least half their words,
 * or they share at least half the smaller one's distinctive words.
 */
export function textMatches(a: string | null | undefined, b: string | null | undefined, minJaccard = 0.5): boolean {
  if (!a || !b) return false;
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  if (containsPhrase(longer, shorter)) return true;
  if (jaccard(a, b) >= minJaccard) return true;
  return distinctiveOverlap(a, b) >= 0.5;
}
