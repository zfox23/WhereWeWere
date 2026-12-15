/**
 * Pick a mood's icon for each of the three packs. Every pack has a "level
 * default" choice (null), so a new mood starts with its level's icons and a
 * changed icon can always go back.
 */

import { useState } from 'react';
import { Search } from 'lucide-react';
import { MoodIcon, MOOD_COLORS } from './MoodIcons';
import {
  EMOJI_SUGGESTIONS,
  MOOD_ICON_PACKS,
  NATURE_ICONS,
  ROUNDED_ICONS,
  type MoodIconPack,
} from './moodIconLibrary';

export interface MoodIcons {
  icon_emoji: string | null;
  icon_lucide: string | null;
  icon_nature: string | null;
}

const FIELD: Record<MoodIconPack, keyof MoodIcons> = {
  emoji: 'icon_emoji',
  lucide: 'icon_lucide',
  nature: 'icon_nature',
};

/** Spaces between words of an icon name, for search and tooltips. */
const words = (name: string) => name.replace(/([a-z])([A-Z0-9])/g, '$1 $2');

/** True when `text` is a single emoji-ish grapheme (or a short sequence). */
function looksLikeEmoji(text: string): boolean {
  return /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(text) && text.length <= 32;
}

export function MoodIconPicker({
  level,
  icons,
  onChange,
  initialPack = 'emoji',
}: {
  level: number;
  icons: MoodIcons;
  onChange: (icons: MoodIcons) => void;
  initialPack?: MoodIconPack;
}) {
  const [pack, setPack] = useState<MoodIconPack>(initialPack);
  const [search, setSearch] = useState('');
  const [custom, setCustom] = useState('');
  const field = FIELD[pack];
  const current = icons[field];
  const set = (value: string | null) => onChange({ ...icons, [field]: value });

  const tile = (active: boolean) =>
    `flex items-center justify-center w-10 h-10 rounded-lg border transition-colors ${
      active
        ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30 ring-1 ring-primary-500'
        : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800'
    }`;

  const lineSet = pack === 'nature' ? NATURE_ICONS : ROUNDED_ICONS;
  const q = search.trim().toLowerCase();
  const lineNames = Object.keys(lineSet).filter((name) => !q || words(name).toLowerCase().includes(q));

  return (
    <div className="space-y-3">
      <div className="flex gap-1.5" role="tablist" aria-label="Icon pack">
        {MOOD_ICON_PACKS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={pack === value}
            onClick={() => { setPack(value); setSearch(''); }}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
              pack === value
                ? 'bg-primary-50 dark:bg-primary-900/30 border-primary-300 dark:border-primary-700 text-primary-700 dark:text-primary-400'
                : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'
            }`}
          >
            <MoodIcon mood={level} option={icons} pack={value} size={16} />
            {label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => set(null)}
          className={`${tile(current === null)} w-auto px-2 gap-1.5 text-xs text-gray-600 dark:text-gray-300`}
          title="The level's default icon"
        >
          <MoodIcon mood={level} pack={pack} size={18} />
          Level default
        </button>
      </div>

      {pack === 'emoji' ? (
        <>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const value = custom.trim();
              if (looksLikeEmoji(value)) { set(value); setCustom(''); }
            }}
          >
            <input
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="Type or paste any emoji"
              className="input flex-1"
              aria-label="Custom emoji"
            />
            <button type="submit" className="btn-secondary text-sm" disabled={!looksLikeEmoji(custom.trim())}>
              Use
            </button>
          </form>
          <div className="flex flex-wrap gap-1.5">
            {EMOJI_SUGGESTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => set(emoji)}
                className={`${tile(current === emoji)} text-xl`}
                aria-label={`Emoji ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <label className="relative block">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 z-10 -translate-y-1/2 text-gray-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search icons"
              className="input pl-8"
              aria-label="Search icons"
            />
          </label>
          <div className="flex flex-wrap gap-1.5 max-h-56 overflow-y-auto">
            {lineNames.map((name) => {
              const Icon = lineSet[name];
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => set(name)}
                  className={tile(current === name)}
                  title={words(name)}
                  aria-label={words(name)}
                >
                  <Icon size={20} className={MOOD_COLORS[level]} />
                </button>
              );
            })}
            {lineNames.length === 0 && (
              <p className="text-xs text-gray-500 py-2">No icons match &ldquo;{search}&rdquo;.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
