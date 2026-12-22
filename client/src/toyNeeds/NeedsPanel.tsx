/**
 * What a Data Toy is made from: its needs by tier with live counts, links to
 * where each comes in, and a drop zone. Files the toy uses are imported
 * right here, in the importer's own preview-and-confirm; files for other
 * parts of WhereWeWere can be sent on to the Data page.
 */

import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, CheckCircle2, Circle, Sparkles } from 'lucide-react';
import type { FileSample, PluginImporterProps, PluginToy, ToyNeed, ToyNeedStatus } from 'wwp-shared';
import { DropOverlay, DropZone, QueueStrip, ReviewDialog, UnsupportedHelp } from '../pages/data/drop/DropUi';
import { collectDropped, type DroppedEntry } from '../pages/data/drop/collectDropped';
import { buildQueue, matchFiles, targetLabel, type DropTarget, type FileMatch, type QueueJob } from '../pages/data/drop/routing';
import { handOffToData } from '../pages/data/drop/pendingDrop';
import { importPlugins } from '../pages/data/dataNav';
import { isToyTarget, sourceLink, TIERS, type NeedStatuses } from './needs';

const CARD = 'bg-white/70 dark:bg-gray-900/70 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/5';

function LevelBar({ level }: { level: NonNullable<ToyNeedStatus['level']> }) {
  const ideal = Math.max(level.ideal, 1);
  const pct = Math.min(1, level.value / ideal) * 100;
  const minPct = Math.min(1, level.min / ideal) * 100;
  const label = `${level.value.toLocaleString('en-US')} of ${level.ideal.toLocaleString('en-US')} ${level.unit}`;
  return (
    <div className="mt-2 space-y-1">
      <div className="relative h-1.5 rounded-full bg-gray-200 dark:bg-gray-700" role="meter" aria-label={label}
        aria-valuemin={0} aria-valuemax={level.ideal} aria-valuenow={level.value}>
        <div className={`absolute inset-y-0 left-0 rounded-full ${level.value >= level.min ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${pct}%` }} />
        {level.min > 0 && level.min < level.ideal && (
          <div className="absolute -top-0.5 -bottom-0.5 w-px bg-gray-500 dark:bg-gray-400" style={{ left: `${minPct}%` }} />
        )}
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Needs {level.min.toLocaleString('en-US')} {level.unit}; best with {level.ideal.toLocaleString('en-US')}+.
      </p>
    </div>
  );
}

function NeedRow({ need, status }: { need: ToyNeed; status: ToyNeedStatus | undefined }) {
  const met = status?.met === true;
  const links = need.sources.map(sourceLink).filter((l): l is NonNullable<typeof l> => !!l);
  const icon = met
    ? <CheckCircle2 size={18} className="text-emerald-500" aria-label="Have it" />
    : need.tier === 'required'
      ? <AlertCircle size={18} className="text-amber-500" aria-label="Missing" />
      : <Circle size={18} className="text-gray-300 dark:text-gray-600" aria-label="Not yet" />;
  return (
    <li className="flex gap-3 py-3" data-need={need.id}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{need.title}</h4>
          <span className={`text-xs ${met ? 'text-emerald-700 dark:text-emerald-400' : 'text-gray-500 dark:text-gray-400'}`}>
            {status?.summary ?? '…'}
          </span>
        </div>
        <p className="text-sm text-gray-600 dark:text-gray-400">{need.adds}</p>
        {need.howTo && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{need.howTo}</p>}
        {status?.level && <LevelBar level={status.level} />}
        {links.length > 0 && (
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
            {links.map((l) => (
              <Link key={l.label} to={l.href} className="text-primary-600 dark:text-primary-400 hover:underline">{l.label}</Link>
            ))}
          </p>
        )}
      </div>
    </li>
  );
}

/** The needs, tier by tier. */
export function NeedsList({ toy, statuses }: { toy: PluginToy; statuses: NeedStatuses | null }) {
  const needs = toy.needs ?? [];
  return (
    <div className="space-y-4">
      {TIERS.map(({ tier, title, blurb }) => {
        const inTier = needs.filter((n) => n.tier === tier);
        if (inTier.length === 0) return null;
        return (
          <section key={tier} className={`${CARD} px-5 py-4`} aria-label={title}>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">{title}</h3>
            <p className="text-xs text-gray-400 dark:text-gray-500">{blurb}</p>
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {inTier.map((n) => <NeedRow key={n.id} need={n} status={statuses?.[n.id]} />)}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** Files dropped on the toy: the ones it uses are imported here, one importer at a time. */
function useToyDrop(toy: PluginToy, onChanged: () => void) {
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<FileMatch[] | null>(null);
  const [queue, setQueue] = useState<QueueJob[]>([]);
  const [current, setCurrent] = useState(0);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [elsewhere, setElsewhere] = useState<DroppedEntry[]>([]);
  const [unsupported, setUnsupported] = useState<FileSample[]>([]);
  const [imported, setImported] = useState<string[]>([]);

  const start = useCallback((chosen: { file: File; targets: DropTarget[] }[]) => {
    setReview(null);
    setQueue(buildQueue(chosen));
    setCurrent(0);
    setDone(new Set());
    setImported([]);
  }, []);

  const handleEntries = useCallback(async (entries: DroppedEntry[]) => {
    if (entries.length === 0) return;
    setBusy(true);
    try {
      const matches = await matchFiles(entries);
      const mine: FileMatch[] = [];
      const other: DroppedEntry[] = [];
      const none: FileSample[] = [];
      for (const m of matches) {
        const targets = m.targets.filter((t) => isToyTarget(toy, t));
        if (targets.length) mine.push({ ...m, targets });
        else if (m.targets.length) other.push(m.entry);
        else none.push(m.sample);
      }
      setElsewhere(other);
      setUnsupported(none);
      if (mine.length === 0) return;
      if (mine.every((m) => m.targets.length === 1)) start(mine.map((m) => ({ file: m.entry.file, targets: m.targets })));
      else setReview(mine);
    } finally {
      setBusy(false);
    }
  }, [toy, start]);

  const handleDrop = useCallback((data: DataTransfer) => {
    collectDropped(data).then(handleEntries).catch((err) => console.error('Could not read the dropped files:', err));
  }, [handleEntries]);

  const job: QueueJob | undefined = queue[current];
  const finish = (anyDone: boolean) => {
    setQueue([]);
    setCurrent(0);
    if (anyDone) onChanged();
  };
  const markDone = (id: string) => {
    const next = new Set(done).add(id);
    setDone(next);
    const j = queue.find((q) => q.id === id);
    if (j) setImported((prev) => [...prev, targetLabel(j.target)]);
    // The last import: show the toy (or the updated needs) straight away.
    if (current === queue.length - 1) finish(true);
  };
  const next = () => {
    if (queue[current + 1]) setCurrent(current + 1);
  };
  const close = () => finish(done.size > 0);

  return { busy, review, setReview, start, handleEntries, handleDrop, queue, current, job, done, markDone, next, close, elsewhere, unsupported, imported };
}

/** The needs list with a drop zone and inline importing. */
export function NeedsPanel({ toy, statuses, onChanged }: {
  toy: PluginToy;
  statuses: NeedStatuses | null;
  /** After an import here: re-check the needs (and reload the toy). */
  onChanged: () => void;
}) {
  const navigate = useNavigate();
  const drop = useToyDrop(toy, onChanged);
  const job = drop.job;

  const importer = useMemo(() => {
    if (!job) return null;
    const [pluginId, importerId] = job.target.key.split('/');
    return importPlugins().find((p) => p.id === pluginId)?.client.importers?.find((i) => i.id === importerId) ?? null;
  }, [job]);
  const Importer = importer?.component as unknown as React.ComponentType<PluginImporterProps> | undefined;

  return (
    <div className="space-y-6">
      <DropOverlay onEntriesDropped={drop.handleDrop} />
      {drop.review && (
        <ReviewDialog matches={drop.review} onCancel={() => drop.setReview(null)} onImport={drop.start} />
      )}

      {job && Importer ? (
        <div className="space-y-4">
          <QueueStrip queue={drop.queue} current={drop.current} done={drop.done.has(job.id)} onNext={drop.next} onClose={drop.close} />
          <Importer key={job.id} files={job.files} onImported={() => drop.markDone(job.id)} />
        </div>
      ) : (
        <DropZone
          onEntries={drop.handleEntries}
          busy={drop.busy}
          title={`Drop your exports here to bring ${toy.title} to life`}
          hint="Files the toy uses open here, so you can check what's in them before anything is imported."
        />
      )}

      {!job && drop.imported.length > 0 && (
        <p role="status" className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 size={16} /> Imported into {drop.imported.join(', ')}.
        </p>
      )}

      {drop.elsewhere.length > 0 && (
        <div className={`${CARD} p-4 text-sm text-gray-700 dark:text-gray-300 flex flex-wrap items-center justify-between gap-3`}>
          <span>
            <Sparkles size={14} className="inline mr-1.5 text-primary-500" />
            {drop.elsewhere.length === 1 ? `${drop.elsewhere[0].file.name} isn't` : `${drop.elsewhere.length} files aren't`} used
            by {toy.title}, but WhereWeWere can import {drop.elsewhere.length === 1 ? 'it' : 'them'}.
          </span>
          <button
            type="button"
            className="btn-secondary inline-flex items-center gap-1.5 text-xs"
            onClick={() => { handOffToData(drop.elsewhere); navigate('/data'); }}
          >
            Import on the Data page <ArrowRight size={14} />
          </button>
        </div>
      )}
      {drop.unsupported.length > 0 && <UnsupportedHelp samples={drop.unsupported} />}

      <NeedsList toy={toy} statuses={statuses} />
    </div>
  );
}
