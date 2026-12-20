/**
 * One section of the user's words in the Flights toy. Shows their text (with
 * {placeholders} filled in); until they write it, the section's prompt in a
 * dashed box (only while writing). Editing happens in place.
 */

import { useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { PenLine } from 'lucide-react';
import { MAX_PROSE_CHARS } from '../../services/toySettings';
import { PLACEHOLDERS, fillPlaceholders, type ProseSection } from './prose';

interface Props {
  section: ProseSection;
  text: string | undefined;
  values: Record<string, string>;
  /** Writing mode: prompts and edit buttons show. */
  writing: boolean;
  onSave: (text: string) => Promise<void>;
  /** How the finished text looks (e.g. a heading). */
  render?: (filled: string) => React.ReactNode;
  className?: string;
}

function Markdown({ text }: { text: string }) {
  return (
    <ReactMarkdown
      components={{
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noreferrer" className="underline decoration-slate-500 underline-offset-2 hover:decoration-slate-200">
            {children}
          </a>
        ),
        p: ({ children }) => <p className="mb-4 last:mb-0">{children}</p>,
        strong: ({ children }) => <strong className="font-semibold text-slate-50">{children}</strong>,
        em: ({ children }) => <em className="text-[#e0b25a] not-italic">{children}</em>,
      }}
    >
      {text}
    </ReactMarkdown>
  );
}

export function ProseBlock({ section, text, values, writing, onSave, render, className }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const areaRef = useRef<HTMLTextAreaElement | null>(null);
  const written = text?.trim() ? text : null;

  const start = () => {
    setDraft(text ?? '');
    setError(null);
    setEditing(true);
    setTimeout(() => areaRef.current?.focus(), 0);
  };

  const save = async (value: string) => {
    setSaving(true);
    setError(null);
    try {
      await onSave(value.trim());
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const insert = (name: string) => {
    const el = areaRef.current;
    const token = `{${name}}`;
    if (!el) {
      setDraft((d) => d + token);
      return;
    }
    const startPos = el.selectionStart ?? draft.length;
    const endPos = el.selectionEnd ?? draft.length;
    const next = draft.slice(0, startPos) + token + draft.slice(endPos);
    setDraft(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(startPos + token.length, startPos + token.length);
    }, 0);
  };

  if (editing) {
    return (
      <div className={`rounded-xl border border-white/15 bg-slate-900/70 p-4 space-y-3 font-sans ${className ?? ''}`}>
        <div className="text-xs uppercase tracking-[0.18em] text-slate-400">{section.label}</div>
        <p className="text-sm text-slate-400 italic">{fillPlaceholders(section.prompt, values)}</p>
        {section.kind === 'line' ? (
          <input
            ref={areaRef as unknown as React.Ref<HTMLInputElement>}
            value={draft}
            maxLength={300}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void save(draft);
              if (e.key === 'Escape') setEditing(false);
            }}
            className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#3d8fe6]"
            aria-label={section.label}
          />
        ) : (
          <textarea
            ref={areaRef}
            value={draft}
            maxLength={MAX_PROSE_CHARS}
            rows={7}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setEditing(false);
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void save(draft);
            }}
            className="w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-[15px] leading-relaxed text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#3d8fe6]"
            aria-label={section.label}
          />
        )}
        <details className="text-xs text-slate-400">
          <summary className="cursor-pointer select-none hover:text-slate-200">
            Live numbers you can use ({'{'}name{'}'}) · **bold**, *gold*, [links](https://…)
          </summary>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {PLACEHOLDERS.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => insert(p.name)}
                title={`${p.description}: ${values[p.name] ?? ''}`}
                className="rounded-full border border-white/10 bg-slate-950 px-2 py-0.5 font-mono text-[11px] text-slate-300 hover:border-[#3d8fe6] hover:text-white"
              >
                {`{${p.name}}`} <span className="font-sans text-slate-500">{values[p.name]}</span>
              </button>
            ))}
          </div>
        </details>
        {error && <p className="text-xs text-red-400">{error}</p>}
        <div className="flex items-center justify-end gap-3 text-sm">
          {written && (
            <button type="button" onClick={() => void save('')} disabled={saving} className="mr-auto text-slate-500 hover:text-red-400">
              Clear
            </button>
          )}
          <button type="button" onClick={() => setEditing(false)} className="text-slate-400 hover:text-slate-200">Cancel</button>
          <button
            type="button"
            onClick={() => void save(draft)}
            disabled={saving}
            className="rounded-lg bg-[#3d8fe6] px-3 py-1.5 font-medium text-white hover:bg-[#5aa0ee] disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    );
  }

  if (!written) {
    if (section.fallback && !writing) return <div className={className}>{render ? render(section.fallback) : section.fallback}</div>;
    if (!writing) return null;
    return (
      <button
        type="button"
        onClick={start}
        className={`group block w-full text-left rounded-xl border border-dashed border-white/20 hover:border-[#3d8fe6]/70 bg-white/[0.02] p-4 font-sans transition-colors ${className ?? ''}`}
      >
        <span className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-slate-500 group-hover:text-slate-300">
          <PenLine size={13} /> Write: {section.label}
        </span>
        <span className="mt-1.5 block text-sm italic text-slate-400">{fillPlaceholders(section.prompt, values)}</span>
      </button>
    );
  }

  const filled = fillPlaceholders(written, values);
  return (
    <div className={`group relative ${className ?? ''}`}>
      {render ? render(filled) : <Markdown text={filled} />}
      {writing && (
        <button
          type="button"
          onClick={start}
          className="absolute -right-2 -top-2 rounded-full border border-white/10 bg-slate-900/90 p-1.5 text-slate-400 opacity-70 hover:text-white hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity"
          aria-label={`Edit ${section.label}`}
        >
          <PenLine size={13} />
        </button>
      )}
    </div>
  );
}
