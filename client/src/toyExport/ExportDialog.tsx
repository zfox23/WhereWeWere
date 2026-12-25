/**
 * What's asked before a toy is exported as a folder: what to leave in, how a
 * link to it is to look, and where it will be. What's typed is remembered on
 * this device; what's ticked starts afresh each time. Code for the page's
 * <head> is kept with the account (PluginToy.exportHeadSetting).
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, X } from 'lucide-react';
import type { PluginToy } from 'wwp-shared';
import { plugins } from '../plugins/api';
import { fitsInHead, siteAddress, type SiteAbout } from './site';

export interface ExportAnswers extends SiteAbout {
  choices: Record<string, boolean>;
}

interface Typed {
  title: string;
  description: string;
  address: string;
}
const keyOf = (toy: PluginToy) => `wwp.toy-export.${toy.id}`;
function remembered(toy: PluginToy): Typed {
  const typed: Typed = { title: '', description: '', address: '' };
  try {
    const kept = JSON.parse(localStorage.getItem(keyOf(toy)) ?? '{}') as Record<string, unknown>;
    for (const k of Object.keys(typed) as (keyof Typed)[]) if (typeof kept[k] === 'string') typed[k] = kept[k];
  } catch {
    /* nothing kept */
  }
  return typed;
}

const FIELD = 'mt-1 w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-stone-50 placeholder:text-stone-500 focus:border-amber-300/60 focus:outline-none';

/** The code for the page's <head>, as it's kept with the account. */
function useHead(toy: PluginToy) {
  const key = toy.exportHeadSetting;
  const { pluginId } = toy as { pluginId?: string };
  const asks = !!key && !!pluginId;
  const [kept, setKept] = useState<string | null>(null);
  const [head, setHead] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>(asks ? 'loading' : 'ready');
  useEffect(() => {
    if (!key || !pluginId) return;
    let here = true;
    plugins.settings.get(pluginId).then(
      (s) => {
        if (!here) return;
        const was = typeof s[key] === 'string' ? s[key] : '';
        setKept(was);
        setHead(was);
        setState('ready');
      },
      () => here && setState('failed'),
    );
    return () => void (here = false);
  }, [key, pluginId]);
  const save = async () => {
    // (Left empty because it couldn't be read isn't emptied.)
    if (!key || !pluginId || head === (kept ?? '')) return;
    await plugins.settings.set(pluginId, { [key]: head });
    setKept(head);
  };
  return { asks, head, setHead, state, save };
}

export function ExportDialog({ toy, onExport, onClose }: { toy: PluginToy; onExport: (a: ExportAnswers) => void; onClose: () => void }) {
  const [typed, setTyped] = useState(() => remembered(toy));
  const [choices, setChoices] = useState<Record<string, boolean>>(() => Object.fromEntries((toy.exportChoices ?? []).map((c) => [c.id, !!c.on])));
  const box = useRef<HTMLFormElement | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, []);
  const code = useHead(toy);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const unfit = useMemo(() => !!code.head.trim() && !fitsInHead(code.head), [code.head]);
  const address = siteAddress(typed.address);
  const wrong = !!typed.address.trim() && !address;
  const type = (k: keyof Typed) => (e: React.ChangeEvent<HTMLInputElement>) => setTyped({ ...typed, [k]: e.target.value });
  const stuck = wrong || unfit || saving || code.state === 'loading';
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (stuck) return;
    try {
      localStorage.setItem(keyOf(toy), JSON.stringify(typed));
    } catch {
      /* private mode */
    }
    if (code.asks) {
      setSaving(true);
      setFailed(null);
      try {
        await code.save();
      } catch (err) {
        return setFailed(`The code couldn’t be saved: ${err instanceof Error ? err.message : 'something went wrong'}`);
      } finally {
        setSaving(false);
      }
    }
    onExport({ title: typed.title.trim() || toy.title, description: typed.description.trim(), address, choices, ...(code.head.trim() ? { head: code.head } : {}) });
  };
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 font-sans sm:items-center sm:p-6" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form ref={box} onSubmit={submit} role="dialog" aria-modal="true" aria-label={`Export ${toy.title}`} tabIndex={-1} className="max-h-[85dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-2xl border border-white/10 bg-[#15131b] p-5 text-xs text-stone-300 shadow-2xl outline-none sm:rounded-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-stone-50">Export {toy.title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 text-stone-400 hover:text-white">
            <X size={18} />
          </button>
        </div>
        <p className="text-sm">You’ll get a ZIP file with one folder in it. Upload that folder to a web server; it doesn’t open from your own disk. Anyone with its address can see everything in it.</p>
        {toy.exportChoices?.map((c) => (
          <label key={c.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-white/10 px-3 py-2.5 hover:border-white/30">
            <input type="checkbox" checked={!!choices[c.id]} onChange={(e) => setChoices({ ...choices, [c.id]: e.target.checked })} className="mt-0.5 accent-amber-300" />
            <span>
              <span className="block text-sm text-stone-50">{c.label}</span>
              {c.hint && <span className="block text-stone-400">{c.hint}</span>}
            </span>
          </label>
        ))}
        <fieldset className="space-y-3">
          <legend className="mb-2 text-[11px] uppercase tracking-[0.2em] text-stone-400">When someone’s sent the link</legend>
          <label className="block">
            Title
            <input value={typed.title} onChange={type('title')} placeholder={toy.title} maxLength={100} className={FIELD} />
          </label>
          <label className="block">
            A line about it (optional)
            <input value={typed.description} onChange={type('description')} maxLength={200} className={FIELD} />
          </label>
          <label className="block">
            Where it will be (optional; the picture in a message needs it)
            <input value={typed.address} onChange={type('address')} placeholder="https://example.com/band-class/" inputMode="url" autoCapitalize="none" autoCorrect="off" aria-invalid={wrong} className={FIELD} />
          </label>
          {wrong && (
            <p role="alert" className="text-red-300">
              That isn’t a web address.
            </p>
          )}
        </fieldset>
        {code.asks && (
          <label className="block">
            Code for the page’s &lt;head&gt;, such as a visitor counter’s (optional; saved to your account)
            <textarea value={code.head} onChange={(e) => code.setHead(e.target.value)} disabled={code.state === 'loading'} rows={4} maxLength={10_000} spellCheck={false} autoCapitalize="none" autoCorrect="off" aria-invalid={unfit} placeholder={'<script defer src="…"></script>'} className={`${FIELD} font-mono text-xs`} />
          </label>
        )}
        {code.state === 'failed' && (
          <p role="alert" className="text-amber-200">
            The code you saved couldn’t be loaded. If you export now, only what’s typed here goes in.
          </p>
        )}
        {unfit && (
          <p role="alert" className="text-red-300">
            That can’t go in a page’s &lt;head&gt;. Is a tag missing its end?
          </p>
        )}
        {failed && (
          <p role="alert" className="text-red-300">
            {failed}
          </p>
        )}
        <button type="submit" disabled={stuck} className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-300 px-4 py-2.5 text-sm font-semibold text-stone-900 hover:bg-amber-200 disabled:opacity-50">
          <Download size={16} /> Export
        </button>
      </form>
    </div>,
    document.body,
  );
}
