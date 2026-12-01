import { useMemo } from 'react';
import { useTheme } from '../../contexts/ThemeContext';
import { getClientPlugin } from '../../plugins/registry';
import { resolveTextColor } from './dayMath';

/** Each plugin's icon color as a CSS color (for SVG, map lines and canvas). */
export function usePluginColors(pluginIds: string[], fallback = '#6b7280'): Record<string, string> {
  const { resolvedThemeId } = useTheme();
  const key = pluginIds.join(',');
  return useMemo(
    () => Object.fromEntries(
      (key ? key.split(',') : []).map((id) => [id, resolveTextColor(getClientPlugin(id)?.client.iconColor, fallback)]),
    ),
    // resolvedThemeId: icon colors can change with the theme.
    [key, fallback, resolvedThemeId],
  );
}
