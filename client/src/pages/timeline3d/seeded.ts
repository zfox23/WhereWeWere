/**
 * A small deterministic hash in [0, 1), for choices that must come out the
 * same every time for the same thing (a gem's twist, which side a photo
 * sits on, a photo's rank among its day's).
 */
export function hash01(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
