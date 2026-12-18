/**
 * A compact chip row for the note form: an icon, the chosen chips and a "+"
 * button. The "+" swaps in the full chip input (autocomplete and all) with the
 * caret already in it, and the row folds back once focus leaves an empty input.
 */

import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Plus, X } from 'lucide-react';

const DEFAULT_CHIP_CLASS = 'bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 border-primary-200 dark:border-primary-700';

interface ChipFieldProps {
  /** Leading icon for the row. */
  icon: ReactNode;
  /** Accessible name of the "+" button, e.g. "Add people". */
  addLabel: string;
  value: string[];
  onChange: (names: string[]) => void;
  /** How a chosen chip looks (icon and colors); the default palette otherwise. */
  chip?: (name: string) => { icon?: ReactNode; style?: CSSProperties };
  /** The full chip input, shown while adding. */
  editor: ReactNode;
  /** One-tap suggestions shown beside the "+" while folded. */
  extra?: ReactNode;
}

export function ChipField({ icon, addLabel, value, onChange, chip, editor, extra }: ChipFieldProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const input = () => ref.current?.querySelector('input') ?? null;

  const openEditor = () => {
    // Render synchronously so the focus lands inside the tap (phones only
    // raise the keyboard for a focus that happens in the user's gesture).
    flushSync(() => setOpen(true));
    input()?.focus();
  };

  const maybeClose = () => {
    // Wait a beat: tapping a suggestion blurs the input before its click lands.
    setTimeout(() => {
      const el = ref.current;
      if (!el || el.contains(document.activeElement)) return;
      if (input()?.value.trim()) return;
      setOpen(false);
    }, 200);
  };

  if (open) {
    return (
      <div className="flex items-start gap-2.5">
        <span className="mt-2.5 shrink-0 text-gray-400">{icon}</span>
        <div
          ref={ref}
          className="min-w-0 flex-1"
          onBlur={maybeClose}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !input()?.value) setOpen(false);
          }}
        >
          {editor}
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5">
      <span className="shrink-0 text-gray-400">{icon}</span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        {value.map((name, i) => {
          const look = chip?.(name) ?? {};
          return (
            <span
              key={`${name}-${i}`}
              style={look.style}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${look.style ? 'text-gray-800 dark:text-gray-100' : DEFAULT_CHIP_CLASS}`}
            >
              {look.icon}
              {name}
              <button type="button" aria-label={`Remove ${name}`} onClick={() => onChange(value.filter((_, j) => j !== i))} className="opacity-60 hover:opacity-100">
                <X size={12} />
              </button>
            </span>
          );
        })}
        <button
          type="button"
          onClick={openEditor}
          aria-label={addLabel}
          title={addLabel}
          className={`inline-flex h-7 items-center justify-center gap-1 rounded-full border border-dashed border-gray-300 dark:border-gray-600 text-xs text-gray-500 hover:border-primary-400 hover:text-primary-600 dark:hover:text-primary-300 ${
            value.length === 0 ? 'px-2.5' : 'w-7'
          }`}
        >
          <Plus size={14} />
          {value.length === 0 && <span aria-hidden>{addLabel}</span>}
        </button>
        {extra}
      </div>
    </div>
  );
}
