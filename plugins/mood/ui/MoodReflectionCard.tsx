/**
 * Mood "this day in previous years" reflection card.
 *
 * Rendered by the core ReflectTab's generic plugin `reflectionCard` slot for
 * reflection entries of type 'mood'. The typed payload arrives in `item.data`
 * (built by the server's `reflectionBranch`).
 */

import type { PluginReflectionCardProps } from 'wwp-shared';
import { MOOD_COLORS, MoodIcon } from './MoodIcons';
import { optionFor, useMoodOptions } from './moodOptions';
import { pluginDetailPath } from '../../../client/src/plugins/registry';
import { ReflectionCard } from '../../../client/src/components/reflection/ReflectionCard';

export function MoodReflectionCard({ item }: PluginReflectionCardProps) {
  const data = (item.data ?? {}) as Record<string, unknown>;
  const mood = typeof data.mood === 'number' ? data.mood : null;
  const moodTimezone = typeof data.mood_timezone === 'string' ? data.mood_timezone : null;
  const moodOptions = useMoodOptions();
  const option = mood && mood >= 1 && mood <= 5
    ? optionFor(moodOptions, mood, typeof data.mood_option_id === 'string' ? data.mood_option_id : null)
    : null;
  const label = option?.name ?? 'Mood check-in';
  const detailPath = pluginDetailPath(item.type, item.id);

  return (
    <ReflectionCard
      to={detailPath}
      icon={mood ? <MoodIcon mood={mood} option={option} pack="emoji" size={13} /> : undefined}
      title={label}
      titleClassName={mood ? `font-medium ${MOOD_COLORS[mood]}` : undefined}
      note={item.note}
      checkedInAt={item.checked_in_at}
      timezone={moodTimezone}
    />
  );
}
