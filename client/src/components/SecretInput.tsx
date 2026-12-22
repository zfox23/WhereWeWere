/**
 * An API key or other secret that's write-only once saved: the server returns
 * it masked, and the field then shows only its last characters, with Replace
 * and Remove. A form saves `value` as it is: masked means unchanged, '' means
 * removed.
 */

import { useEffect, useRef, useState } from 'react';
import { isMaskedSecret, maskedTail } from 'wwp-shared';

export function SecretInput({ value, onChange, id, label, placeholder, className = 'input' }: {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  /** Accessible name, when no visible <label> points at the field. */
  label?: string;
  placeholder?: string;
  className?: string;
}) {
  /** The masked value being replaced: what an empty field goes back to. */
  const [replacing, setReplacing] = useState<string | null>(null);
  const emitted = useRef(value);

  // The form put another value in (loaded or saved it): show that.
  useEffect(() => {
    if (value !== emitted.current) setReplacing(null);
    emitted.current = value;
  }, [value]);

  const emit = (next: string) => {
    emitted.current = next;
    onChange(next);
  };

  const masked = isMaskedSecret(value);
  if (masked && replacing === null) {
    const tail = maskedTail(value);
    return (
      <span className="flex items-center gap-2">
        <input
          id={id}
          aria-label={label}
          type="text"
          readOnly
          value={tail ? `Saved, ends in ${tail}` : 'Saved'}
          className={`${className} min-w-0 flex-1 opacity-70`}
        />
        <button type="button" onClick={() => setReplacing(value)} className="btn-secondary shrink-0 text-xs">Replace</button>
        <button type="button" onClick={() => emit('')} className="btn-secondary shrink-0 text-xs">Remove</button>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-2">
      <input
        id={id}
        aria-label={label}
        type="password"
        value={masked ? '' : value}
        onChange={(e) => emit(e.target.value || (replacing ?? ''))}
        placeholder={replacing !== null ? 'Enter the new one' : placeholder}
        autoComplete="off"
        spellCheck={false}
        autoFocus={replacing !== null}
        className={`${className} min-w-0 flex-1`}
      />
      {replacing !== null && (
        <button
          type="button"
          onClick={() => { emit(replacing); setReplacing(null); }}
          className="btn-secondary shrink-0 text-xs"
        >
          Keep the old one
        </button>
      )}
    </span>
  );
}

/** A secret as the server returned it after saving, else as it was typed. */
export function savedSecret(settings: unknown, key: string, typed: string): string {
  if (!settings || typeof settings !== 'object' || !(key in settings)) return typed;
  const value = (settings as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : '';
}
