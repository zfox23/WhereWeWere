import { DEFAULT_EMOJI, lineIconFor, normalizePack } from './moodIconLibrary';
import type { MoodOption } from './moodOptions';

/** Built-in level names; prefer levelName()/optionFor() from moodOptions for the user's. */
export const MOOD_LABELS = ['', 'Awful', 'Bad', 'Meh', 'Good', 'Excellent'];

export const MOOD_COLORS = [
  '',
  'text-red-500',
  'text-orange-500',
  'text-yellow-500',
  'text-lime-500',
  'text-green-500',
];

export const MOOD_BG_COLORS = [
  '',
  'bg-red-50 dark:bg-red-900/20',
  'bg-orange-50 dark:bg-orange-900/20',
  'bg-yellow-50 dark:bg-yellow-900/20',
  'bg-lime-50 dark:bg-lime-900/20',
  'bg-green-50 dark:bg-green-900/20',
];

export const MOOD_RING_COLORS = ['', 'ring-red-400', 'ring-orange-400', 'ring-yellow-400', 'ring-lime-400', 'ring-green-400'];

/** Just the icon fields of a mood (a draft in the editor works too). */
type MoodIconFields = Pick<MoodOption, 'icon_emoji' | 'icon_lucide' | 'icon_nature'>;

/**
 * A mood's icon in `pack`: the mood's own icon for that pack when it has one,
 * else its level's default. Line icons take the level's colour.
 */
export function MoodIcon({
  mood,
  pack = 'emoji',
  size = 24,
  option,
}: {
  mood: number;
  pack?: string;
  size?: number;
  option?: MoodIconFields | null;
}) {
  if (mood < 1 || mood > 5) return null;
  const p = normalizePack(pack);

  if (p === 'emoji') {
    return <span style={{ fontSize: size * 0.9, lineHeight: 1 }}>{option?.icon_emoji || DEFAULT_EMOJI[mood]}</span>;
  }

  const Icon = lineIconFor(p, p === 'nature' ? option?.icon_nature : option?.icon_lucide, mood);
  if (!Icon) return null;
  return <Icon size={size} className={MOOD_COLORS[mood]} />;
}

export function MoodIconRow({ pack = 'emoji', size = 24 }: { pack?: string; size?: number }) {
  return (
    <div className="flex flex-wrap justify-center items-center gap-2">
      {[1, 2, 3, 4, 5].map((m) => (
        <MoodIcon key={m} mood={m} pack={pack} size={size} />
      ))}
    </div>
  );
}
