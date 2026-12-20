/**
 * 3D Timeline lane colours: the lanes in their left-to-right order, the preset
 * palettes, and turning someone's choice (shared/src/laneColors.ts) into a
 * colour per lane. Settings > Display > 3D Timeline and the 3D view share it.
 */

import { useMemo, type ComponentType, type CSSProperties } from 'react';
import { Activity, Image as ImageIcon } from 'lucide-react';
import type { LaneColors, LaneTheme } from 'wwp-shared';
import { timelineClientPlugins } from '../../plugins/registry';
import { usePluginColors } from '../../components/daySummary/usePluginColors';
import { HEART_LANE, PHOTO_LANE } from './useTrackExtras';

/** The check-in type lanes, left to right (types not listed, added later, go at the far left). */
export const LANE_ORDER = ['notes', 'food', 'scuba', 'health', 'tracks', 'location', 'music', 'media', 'mood', 'sleep', 'google_activity'];
export const HEART_COLOR = '#ef4444';
export const PHOTO_COLOR = '#a3e635';
const FALLBACK = '#9ca3af';

/** A lane: a check-in type, or the heart rate line or the photos. */
export interface LegendLane {
  id: string;
  title: string;
  /** Its colour by check-in type (the default theme). */
  color: string;
  icon: ComponentType<{ size?: number; className?: string; style?: CSSProperties }>;
}

/**
 * Every lane, left to right: Photos, the check-in types, then Heart rate.
 * Colours are the default (by check-in type, following the app theme).
 */
export function useLaneList(): LegendLane[] {
  const plugins = useMemo(() => {
    const rank = (id: string) => LANE_ORDER.indexOf(id);
    return [...timelineClientPlugins()].sort((a, b) => rank(a.id) - rank(b.id));
  }, []);
  const colors = usePluginColors(
    plugins.map((p) => p.id),
    FALLBACK,
  );
  return useMemo(
    () => [
      { id: PHOTO_LANE, title: 'Photos', color: PHOTO_COLOR, icon: ImageIcon },
      ...plugins.map((p) => ({
        id: p.id,
        title: p.strings.title,
        color: colors[p.id] ?? FALLBACK,
        icon: p.client.icon as LegendLane['icon'],
      })),
      { id: HEART_LANE, title: 'Heart rate', color: HEART_COLOR, icon: Activity },
    ],
    [plugins, colors],
  );
}

export interface LaneThemeOption {
  id: LaneTheme;
  label: string;
  description: string;
}

export const LANE_THEME_OPTIONS: LaneThemeOption[] = [
  { id: 'default', label: 'By check-in type', description: 'Each lane in its check-in type’s colour (follows your app theme)' },
  { id: 'pastel', label: 'Pastel', description: 'Soft, light colours' },
  { id: 'vivid', label: 'Vivid', description: 'Saturated neon that glows against the dark' },
  { id: 'colorblind', label: 'Colorblind-safe', description: 'Okabe–Ito colours; a few repeat on lanes far apart' },
  { id: 'earth', label: 'Earth', description: 'Moss, clay, ochre and stone' },
  { id: 'ocean', label: 'Ocean', description: 'Teals, blues, seafoam and coral' },
  { id: 'sunset', label: 'Sunset', description: 'Golds, oranges, pinks and dusk purples' },
  { id: 'custom', label: 'Custom', description: 'Your own hex colour for each lane' },
];

type Preset = Exclude<LaneTheme, 'default' | 'custom'>;

/** Preset palettes by lane id. Lanes a palette doesn't name keep their by-type colour. */
export const LANE_PALETTES: Record<Preset, Record<string, string>> = {
  pastel: {
    photos: '#c5e8a4', notes: '#f6e7a1', food: '#f9c79c', scuba: '#a8e6e2', health: '#f4b6c2', tracks: '#b5e3b0',
    location: '#a9c8f5', music: '#c9b6f2', media: '#efb6e6', mood: '#e3cfae', sleep: '#c3cde6', google_activity: '#b8d6f5', heart_rate: '#f59c9c',
  },
  vivid: {
    photos: '#a3ff12', notes: '#ffe600', food: '#ff7a00', scuba: '#00e5ff', health: '#ff2e88', tracks: '#39ff14',
    location: '#2f7bff', music: '#b026ff', media: '#ff00d4', mood: '#ffb800', sleep: '#5b5bff', google_activity: '#00a2ff', heart_rate: '#ff1f3d',
  },
  colorblind: {
    photos: '#f0e442', notes: '#999999', food: '#e69f00', scuba: '#56b4e9', health: '#cc79a7', tracks: '#009e73',
    location: '#0072b2', music: '#d55e00', media: '#f0e442', mood: '#cc79a7', sleep: '#56b4e9', google_activity: '#0072b2', heart_rate: '#d55e00',
  },
  earth: {
    photos: '#9caf88', notes: '#d8c8a8', food: '#c8763c', scuba: '#5f8f8a', health: '#b5654a', tracks: '#6b8e4e',
    location: '#a9845a', music: '#c9a04b', media: '#8f6f8a', mood: '#d4a373', sleep: '#7c8aa0', google_activity: '#6f8fa8', heart_rate: '#a8473a',
  },
  ocean: {
    photos: '#9be7c4', notes: '#e0f2f1', food: '#ff9f80', scuba: '#00b4d8', health: '#f4a3b6', tracks: '#2ec4b6',
    location: '#0096c7', music: '#90e0ef', media: '#5e60ce', mood: '#caf0f8', sleep: '#3a6ea5', google_activity: '#48cae4', heart_rate: '#ff6f61',
  },
  sunset: {
    photos: '#ffd166', notes: '#fff1c1', food: '#ff8c42', scuba: '#f9a1bc', health: '#ef476f', tracks: '#f8961e',
    location: '#ff5d73', music: '#c77dff', media: '#9d4edd', mood: '#ffb4a2', sleep: '#6a4c93', google_activity: '#f4a261', heart_rate: '#d62828',
  },
};

/** Each lane's colour under `choice`; anything it doesn't name keeps its by-type colour. */
export function resolveLaneColors(lanes: Pick<LegendLane, 'id' | 'color'>[], choice: LaneColors | null | undefined): Record<string, string> {
  const theme = choice?.theme ?? 'default';
  const named = theme === 'custom' ? (choice?.custom ?? {}) : theme === 'default' ? {} : LANE_PALETTES[theme];
  return Object.fromEntries(lanes.map((l) => [l.id, named[l.id] ?? l.color]));
}

/**
 * Hex colours pasted in lane order ("#aaa #bbbbbb ccc", commas also work).
 * Returns the valid ones, normalized, and the tokens that weren't colours.
 */
export function parsePastedColors(text: string, normalize: (s: string) => string | null): { colors: string[]; invalid: string[] } {
  const colors: string[] = [];
  const invalid: string[] = [];
  for (const token of text.split(/[\s,;]+/).filter(Boolean)) {
    const hex = normalize(token);
    if (hex) colors.push(hex);
    else invalid.push(token);
  }
  return { colors, invalid };
}
