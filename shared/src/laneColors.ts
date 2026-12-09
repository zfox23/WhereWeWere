/**
 * 3D Timeline lane colours (Settings > Display > 3D Timeline), stored per user
 * in `user_settings.lane_colors` and sent along with every share they own, so
 * a partner's track shows in the colours they picked.
 *
 *   { theme: 'pastel' }                                   a preset palette
 *   { theme: 'custom', custom: { food: '#ff8800', ... } } hex per lane id
 *
 * 'default' (or nothing stored) colours each lane by its check-in type (the
 * plugin's icon colour, which follows the app theme). Any lane a palette
 * doesn't name, such as a check-in type added later, falls back to that too.
 */

export const LANE_THEMES = ['default', 'pastel', 'vivid', 'colorblind', 'earth', 'ocean', 'sunset', 'custom'] as const;
export type LaneTheme = (typeof LANE_THEMES)[number];

export interface LaneColors {
  theme: LaneTheme;
  /** Only for 'custom': lane id -> '#rrggbb'. */
  custom?: Record<string, string>;
}

export const DEFAULT_LANE_COLORS: LaneColors = { theme: 'default' };

/** Lane ids are check-in type ids plus 'photos' and 'heart_rate'. */
const LANE_ID = /^[a-z][a-z0-9_-]{0,39}$/;
const HEX = /^#[0-9a-f]{6}$/;
const MAX_CUSTOM_LANES = 64;

/** '#ABC', 'abc', '#AABBCC' -> '#aabbcc'; null when it isn't a hex colour. */
export function normalizeHex(input: string): string | null {
  const s = input.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(s)) return `#${[...s].map((c) => c + c).join('')}`;
  if (/^[0-9a-f]{6}$/.test(s)) return `#${s}`;
  return null;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Strict: what the settings API accepts. */
export function validateLaneColors(input: unknown): { ok: true; value: LaneColors } | { ok: false; error: string } {
  if (!isPlainObject(input)) return { ok: false, error: 'lane_colors must be an object' };
  const theme = input.theme;
  if (typeof theme !== 'string' || !(LANE_THEMES as readonly string[]).includes(theme)) {
    return { ok: false, error: `lane_colors.theme must be one of: ${LANE_THEMES.join(', ')}` };
  }
  if (theme !== 'custom') return { ok: true, value: { theme: theme as LaneTheme } };
  const raw = input.custom ?? {};
  if (!isPlainObject(raw)) return { ok: false, error: 'lane_colors.custom must be an object of lane id to hex colour' };
  const entries = Object.entries(raw);
  if (entries.length > MAX_CUSTOM_LANES) return { ok: false, error: `lane_colors.custom has more than ${MAX_CUSTOM_LANES} lanes` };
  const custom: Record<string, string> = {};
  for (const [lane, color] of entries) {
    if (!LANE_ID.test(lane)) return { ok: false, error: `lane_colors.custom has an invalid lane id "${lane}"` };
    if (typeof color !== 'string' || !HEX.test(color)) {
      return { ok: false, error: `lane_colors.custom.${lane} must be a hex colour like #a1b2c3` };
    }
    custom[lane] = color;
  }
  return { ok: true, value: { theme: 'custom', custom } };
}

/** Lenient: a stored or shared value; anything unusable reads as the default. */
export function normalizeLaneColors(input: unknown): LaneColors {
  if (!isPlainObject(input)) return DEFAULT_LANE_COLORS;
  if (input.theme === 'custom' && isPlainObject(input.custom)) {
    const custom: Record<string, string> = {};
    for (const [lane, color] of Object.entries(input.custom)) {
      if (LANE_ID.test(lane) && typeof color === 'string' && HEX.test(color)) custom[lane] = color;
    }
    return { theme: 'custom', custom };
  }
  const v = validateLaneColors(input);
  return v.ok ? v.value : DEFAULT_LANE_COLORS;
}
