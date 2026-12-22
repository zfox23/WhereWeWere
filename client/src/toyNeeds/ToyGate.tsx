/**
 * In front of every Data Toy page (App's toy routes). When a Required need
 * isn't met, the toy's needs page takes its place: what the toy is made
 * from, what's there so far, and a drop zone to bring it in. When the toy
 * works but could be better, a small chip on its landing page opens the
 * same list. Exported toys skip all of this, and so do a toy's pages that
 * need none of it (`openTo`).
 */

import { Fragment, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Sparkles, X } from 'lucide-react';
import type { PluginToy } from 'wwp-shared';
import { isToyExport } from '../toyExport/mode';
import { ToyShell } from '../toyExport/ToyShell';
import { NeedsPanel } from './NeedsPanel';
import { readiness, useToyNeeds, type NeedStatuses } from './needs';

/** Shown instead of the toy until its Required needs are met. */
export function ToyNeedsPage({ toy, statuses, onChanged }: { toy: PluginToy; statuses: NeedStatuses; onChanged: () => void }) {
  const Icon = toy.icon;
  const { missingRequired } = readiness(toy, statuses);
  return (
    <ToyShell className="bg-gray-50 dark:bg-gray-950">
      <header className="relative text-white" style={{ background: toy.cardBackground ?? 'linear-gradient(135deg, #1e293b, #0f172a)' }}>
        <div className="mx-auto max-w-3xl px-6 py-10 sm:py-14 space-y-2">
          {Icon && <Icon size={36} className="text-white/80" />}
          <h1 className="text-3xl font-semibold drop-shadow">{toy.title}</h1>
          <p className="max-w-xl text-white/85 drop-shadow">{toy.description}</p>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 sm:px-6 py-8 space-y-6">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">What {toy.title} is made from</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Before it can start, {toy.title} needs: {missingRequired.map((n) => n.title).join(', ')}.
            Everything under “Better with” and “Best with” makes it richer; bring in what you have.
          </p>
        </div>
        <NeedsPanel toy={toy} statuses={statuses} onChanged={onChanged} />
      </main>
    </ToyShell>
  );
}

/** A quiet chip on a working toy: "Better with N more" → the needs in a dialog. */
function NeedsChip({ toy, statuses, missing, onChanged }: {
  toy: PluginToy;
  statuses: NeedStatuses;
  missing: number;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed left-3 bottom-3 z-40 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-3 py-1.5 text-xs text-white/80 backdrop-blur hover:bg-black/60 hover:text-white"
      >
        <Sparkles size={13} /> Better with {missing} more source{missing === 1 ? '' : 's'}
      </button>
      {open && (
        <div className="fixed inset-0 z-[1100] flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:p-8" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-label={`What ${toy.title} is made from`}
            className="w-full max-w-2xl rounded-2xl bg-gray-50 dark:bg-gray-950 p-5 sm:p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">What {toy.title} is made from</h2>
                <p className="text-sm text-gray-600 dark:text-gray-400">Bring in more and the toy gets richer. Drop files here or anywhere on the page.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="p-1 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                <X size={18} />
              </button>
            </div>
            <NeedsPanel toy={toy} statuses={statuses} onChanged={onChanged} />
          </div>
        </div>
      )}
    </>
  );
}

export function ToyGate({ toy, children }: { toy: PluginToy; children: React.ReactNode }) {
  const { pathname } = useLocation();
  const open = toy.openTo?.includes(pathname.slice(toy.path.length + 1).split('/')[0]) ?? false;
  const active = !isToyExport() && (toy.needs?.length ?? 0) > 0;
  const { statuses, error, reload } = useToyNeeds(toy.id, active);
  // Bumped after an import from the chip, so the toy loads its data again.
  const [version, setVersion] = useState(0);

  // One shape whichever page it is: going between them keeps the toy as it was.
  const shown = (chip: React.ReactNode) => (
    <>
      <Fragment key={version}>{children}</Fragment>
      {chip}
    </>
  );
  if (!active || error) return shown(null);
  if (open && (!statuses || readiness(toy, statuses).missingRequired.length)) return shown(null);
  if (!statuses) return null;
  const { missingRequired, missingExtras } = readiness(toy, statuses);
  if (missingRequired.length) return <ToyNeedsPage toy={toy} statuses={statuses} onChanged={() => void reload()} />;

  const onLanding = pathname.replace(/\/+$/, '') === toy.path;
  return shown(
    onLanding && missingExtras.length > 0 && (
      <NeedsChip
        toy={toy}
        statuses={statuses}
        missing={missingExtras.length}
        onChanged={() => { void reload(); setVersion((v) => v + 1); }}
      />
    ),
  );
}
