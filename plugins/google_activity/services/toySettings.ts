/**
 * Google Activity — the Flights toy's saved settings (plugin setting
 * `flights_toy`): the user's prose for each section and their choice of
 * "home" route. Shared by the server (validation) and the client.
 */

export interface FlightsToySettings {
  /** Section id -> the user's text (Markdown, with {placeholders}). */
  prose: Record<string, string>;
  /** The home route as its two places' labels ("San Francisco|Lisbon"), or null for the most searched. */
  home_route: string | null;
}

export const MAX_PROSE_CHARS = 6000;
const SECTION_ID = /^[a-z][a-z0-9_]{0,39}$/;

export function validateFlightsToySettings(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'Expected an object';
  const v = value as Record<string, unknown>;
  if (v.prose !== undefined) {
    if (!v.prose || typeof v.prose !== 'object' || Array.isArray(v.prose)) return 'prose must be an object';
    const entries = Object.entries(v.prose as Record<string, unknown>);
    if (entries.length > 40) return 'Too many sections';
    for (const [k, text] of entries) {
      if (!SECTION_ID.test(k)) return `Unknown section ${k.slice(0, 40)}`;
      if (typeof text !== 'string') return 'Section text must be text';
      if (text.length > MAX_PROSE_CHARS) return `A section can hold at most ${MAX_PROSE_CHARS} characters`;
    }
  }
  if (v.home_route !== undefined && v.home_route !== null && (typeof v.home_route !== 'string' || v.home_route.length > 300)) {
    return 'home_route must be text';
  }
  return null;
}

export function readFlightsToySettings(value: unknown): FlightsToySettings {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const prose: Record<string, string> = {};
  if (v.prose && typeof v.prose === 'object') {
    for (const [k, text] of Object.entries(v.prose as Record<string, unknown>)) if (typeof text === 'string') prose[k] = text;
  }
  return { prose, home_route: typeof v.home_route === 'string' && v.home_route ? v.home_route : null };
}
