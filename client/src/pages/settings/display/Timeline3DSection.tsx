/**
 * Settings > Display > 3D Timeline: how the 3D view's lanes are coloured.
 * A preset palette, or Custom: a hex colour per lane, which a space-separated
 * paste fills in lane order. Saved to the account (user_settings.lane_colors)
 * and sent with each share, so people you share with see your track in these
 * colours too.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Box } from 'lucide-react';
import { normalizeHex, normalizeLaneColors, type LaneColors, type LaneTheme } from 'wwp-shared';
import { settings } from '../../../api/client';
import {
  LANE_THEME_OPTIONS,
  parsePastedColors,
  resolveLaneColors,
  useLaneList,
} from '../../timeline3d/laneColors';
import { DisplaySection } from './DisplaySection';
import { OptionPicker } from './OptionPicker';

const INPUT =
  'rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500';

/** Hex edits are saved this long after the last keystroke. */
const SAVE_DELAY_MS = 600;

export function Timeline3DSection() {
  const lanes = useLaneList();
  const [choice, setChoice] = useState<LaneColors | null>(null);
  /** Per-lane text as typed (may be mid-edit or invalid); Custom only. */
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [paste, setPaste] = useState('');
  const [pasteNote, setPasteNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let live = true;
    settings
      .get()
      .then((s) => live && setChoice(normalizeLaneColors(s.lane_colors)))
      .catch(() => live && setChoice({ theme: 'default' }));
    return () => {
      live = false;
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, []);

  const resolved = useMemo(() => resolveLaneColors(lanes, choice), [lanes, choice]);

  const save = (next: LaneColors, delay = 0) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const run = () =>
      settings
        .update({ lane_colors: next })
        .then(() => setError(null))
        .catch((err) => setError(err instanceof Error ? err.message : 'Failed to save the lane colours.'));
    if (delay) saveTimer.current = setTimeout(run, delay);
    else void run();
  };

  const pickTheme = (theme: LaneTheme) => {
    if (!choice || theme === choice.theme) return;
    // Custom starts from the colours you were looking at.
    const next: LaneColors = theme === 'custom' ? { theme, custom: { ...resolved } } : { theme };
    setChoice(next);
    setDrafts({});
    setPasteNote(null);
    save(next);
  };

  const setLane = (id: string, text: string, delay = SAVE_DELAY_MS) => {
    setDrafts((d) => ({ ...d, [id]: text }));
    const hex = normalizeHex(text);
    if (!hex || !choice) return;
    const next: LaneColors = { theme: 'custom', custom: { ...resolved, ...choice.custom, [id]: hex } };
    setChoice(next);
    save(next, delay);
  };

  const applyPaste = () => {
    if (!choice) return;
    const { colors, invalid } = parsePastedColors(paste, normalizeHex);
    if (colors.length === 0) {
      setPasteNote(invalid.length ? `No hex colours found (couldn't read: ${invalid.join(' ')}).` : 'Paste some hex colours first.');
      return;
    }
    const custom = { ...resolved, ...choice.custom };
    lanes.slice(0, colors.length).forEach((l, i) => (custom[l.id] = colors[i]));
    const next: LaneColors = { theme: 'custom', custom };
    setChoice(next);
    setDrafts({});
    save(next);
    const notes = [`Coloured ${Math.min(colors.length, lanes.length)} of ${lanes.length} lanes.`];
    if (colors.length > lanes.length) notes.push(`Ignored ${colors.length - lanes.length} extra.`);
    if (invalid.length) notes.push(`Skipped what isn't a hex colour: ${invalid.join(' ')}.`);
    setPasteNote(notes.join(' '));
  };

  const theme = choice?.theme ?? 'default';
  const label = LANE_THEME_OPTIONS.find((o) => o.id === theme)?.label;

  return (
    <DisplaySection id="timeline3d" title="3D Timeline" icon={Box} summary={label} defaultOpen={false}>
      {!choice ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">Loading…</p>
      ) : (
        <>
          <OptionPicker
            label="Lane colours"
            hint="People you share with see your track in these colours, and you see theirs in the colours they chose. Moods still tint the Mood lane."
            options={LANE_THEME_OPTIONS}
            value={theme}
            onChange={pickTheme}
            columns={4}
            renderPreview={(option) => {
              const colors =
                option.id === 'custom' && theme !== 'custom'
                  ? null
                  : resolveLaneColors(lanes, option.id === theme ? choice : { theme: option.id });
              return (
                <div className="flex h-5 w-full gap-px overflow-hidden rounded-md bg-gray-900 p-0.5" aria-hidden="true">
                  {colors
                    ? lanes.map((l) => <span key={l.id} className="flex-1 rounded-[2px]" style={{ backgroundColor: colors[l.id] }} />)
                    : <span className="flex-1 text-center text-[10px] leading-4 text-gray-400">#hex</span>}
                </div>
              );
            }}
          />

          {theme === 'custom' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="lane-colors-paste" className="block text-sm font-semibold text-gray-700 dark:text-gray-300">
                  Paste colours
                </label>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Hex colours separated by spaces, in lane order (left to right, as below). A shorter list colours the first lanes.
                </p>
                <div className="flex gap-2">
                  <input
                    id="lane-colors-paste"
                    type="text"
                    value={paste}
                    onChange={(e) => setPaste(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && applyPaste()}
                    placeholder="#a3e635 #fde68a #fdba74 …"
                    spellCheck={false}
                    className={`${INPUT} min-w-0 flex-1 font-mono text-sm`}
                  />
                  <button type="button" onClick={applyPaste} className="btn-secondary">
                    Apply
                  </button>
                </div>
                {pasteNote && <p className="text-xs text-gray-600 dark:text-gray-400">{pasteNote}</p>}
              </div>

              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {lanes.map((l) => {
                  const Icon = l.icon;
                  const color = resolved[l.id];
                  const text = drafts[l.id] ?? color;
                  const invalid = normalizeHex(text) === null;
                  return (
                    <li key={l.id} className="flex items-center gap-2">
                      <input
                        type="color"
                        value={color}
                        onChange={(e) => setLane(l.id, e.target.value, SAVE_DELAY_MS)}
                        aria-label={`${l.title} colour picker`}
                        className="h-8 w-8 shrink-0 cursor-pointer rounded border border-gray-300 bg-transparent p-0 dark:border-gray-600"
                      />
                      <Icon size={14} style={{ color }} />
                      <span className="min-w-0 flex-1 truncate text-sm text-gray-700 dark:text-gray-300">{l.title}</span>
                      <input
                        type="text"
                        value={text}
                        onChange={(e) => setLane(l.id, e.target.value)}
                        aria-label={`${l.title} hex colour`}
                        aria-invalid={invalid}
                        spellCheck={false}
                        className={`${INPUT} w-24 px-2 py-1 font-mono text-xs ${invalid ? 'border-red-400 dark:border-red-500' : ''}`}
                      />
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{error}</p>}
        </>
      )}
    </DisplaySection>
  );
}
