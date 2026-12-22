/**
 * Data (user menu > Data): where data comes into WhereWeWere. Connections to
 * services, file imports grouped by plugin, and managing what's stored
 * (jobs, backups, timestamp fixes, starting over).
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ConnectionStatus, PluginImporterProps } from 'wwp-shared';
import { usePageTitle } from '../utils/pageTitle';
import { SectionedPage, useSectionTab } from '../components/sectionedPage/SectionedPage';
import { allConnections, buildDataGroups, importPlugins, MANAGE_SECTIONS } from './data/dataNav';
import { buildSettingsGroups } from './settings/settingsNav';
import { useAuth } from '../contexts/AuthContext';
import { JobsSection } from './data/manage/JobsSection';
import { BackupRestoreSection } from './data/manage/BackupRestoreSection';
import { TimestampReconciliationSection } from './data/manage/TimestampReconciliationSection';
import { StartOverSection } from './data/manage/StartOverSection';
import { collectDropped, type DroppedEntry } from './data/drop/collectDropped';
import { buildQueue, matchFiles, type DropTarget, type FileMatch, type QueueJob } from './data/drop/routing';
import { DropOverlay, DropZone, FormatsTable, MobileImportStart, QueueStrip, ReviewDialog } from './data/drop/DropUi';
import { takePendingDrop } from './data/drop/pendingDrop';
import { ToyFeeds } from '../toyNeeds/ToyFeeds';

const CONNECTIONS = allConnections();
const IMPORT_PLUGINS = importPlugins();

function isDataTab(value: string | null): boolean {
  if (!value) return false;
  const [kind, id] = value.split(/:(.*)/s);
  if (kind === 'connection') return CONNECTIONS.some((c) => c.id === id);
  if (kind === 'import') return IMPORT_PLUGINS.some((p) => p.id === id);
  if (kind === 'manage') return MANAGE_SECTIONS.some((m) => m.id === id);
  return false;
}

/** Resolves every connection's status dot once per visit. */
function useConnectionStatuses(): Record<string, ConnectionStatus> {
  const [statuses, setStatuses] = useState<Record<string, ConnectionStatus>>({});
  useEffect(() => {
    let cancelled = false;
    for (const c of CONNECTIONS) {
      if (!c.status) continue;
      c.status()
        .catch((): ConnectionStatus => 'off')
        .then((s) => {
          if (!cancelled) setStatuses((prev) => ({ ...prev, [c.id]: s }));
        });
    }
    return () => { cancelled = true; };
  }, []);
  return statuses;
}

/** Dropped files on their way through detection, review and the queue. */
function useDropFlow(selectTab: (tab: string) => void) {
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<FileMatch[] | null>(null);
  const [queue, setQueue] = useState<QueueJob[]>([]);
  const [current, setCurrent] = useState(0);
  const [doneJobs, setDoneJobs] = useState<Set<string>>(new Set());

  const start = useCallback((chosen: { file: File; targets: DropTarget[] }[]) => {
    const jobs = buildQueue(chosen);
    setReview(null);
    setQueue(jobs);
    setCurrent(0);
    setDoneJobs(new Set());
    if (jobs[0]) selectTab(jobs[0].target.tab);
  }, [selectTab]);

  const handleEntries = useCallback(async (entries: DroppedEntry[]) => {
    if (entries.length === 0) return;
    setBusy(true);
    try {
      const matches = await matchFiles(entries);
      // Straight through when every file has exactly one importer.
      if (matches.every((m) => m.targets.length === 1)) {
        start(matches.map((m) => ({ file: m.entry.file, targets: m.targets })));
      } else {
        setReview(matches);
      }
    } finally {
      setBusy(false);
    }
  }, [start]);

  const handleDrop = useCallback((data: DataTransfer) => {
    collectDropped(data).then(handleEntries).catch((err) => console.error('Could not read the dropped files:', err));
  }, [handleEntries]);

  const job: QueueJob | undefined = queue[current];
  const next = () => {
    const n = queue[current + 1];
    if (!n) return;
    setCurrent(current + 1);
    selectTab(n.target.tab);
  };
  const close = () => { setQueue([]); setCurrent(0); };
  const markDone = (id: string) => setDoneJobs((prev) => new Set(prev).add(id));

  return { busy, review, setReview, start, handleEntries, handleDrop, queue, current, job, next, close, markDone, doneJobs };
}

/** Brings the importer a queued file was handed to into view. */
const scrollIntoView = (el: HTMLDivElement | null) => {
  el?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
};

export default function Data() {
  usePageTitle('Data');
  const { user } = useAuth();
  const isAdmin = user?.is_admin === true;
  const { selectedTab, selectTab, backToList } = useSectionTab(isDataTab);
  const statuses = useConnectionStatuses();
  const drop = useDropFlow(selectTab);
  const job = drop.job;

  // Files a toy's drop zone sent here (ones that toy doesn't use).
  const { handleEntries } = drop;
  useEffect(() => {
    const pending = takePendingDrop();
    if (pending) void handleEntries(pending);
  }, [handleEntries]);

  const groups = useMemo(
    () => buildDataGroups().map((g) => ({
      ...g,
      items: g.items.map((item) => {
        const id = item.value.startsWith('connection:') ? item.value.slice('connection:'.length) : null;
        return id && statuses[id] ? { ...item, status: statuses[id] } : item;
      }),
    })),
    [statuses],
  );
  const crossLinks = useMemo(
    () => ({ page: 'Settings', path: '/settings', items: buildSettingsGroups(isAdmin).flatMap((g) => g.items) }),
    [isAdmin],
  );

  const renderBody = () => {
    if (!selectedTab) {
      return (
        <>
          <DropZone onEntries={drop.handleEntries} busy={drop.busy} />
          <FormatsTable />
        </>
      );
    }
    const [kind, id] = selectedTab.split(/:(.*)/s);
    if (kind === 'connection') {
      const connection = CONNECTIONS.find((c) => c.id === id);
      if (!connection) return null;
      const Connection = connection.component as unknown as React.ComponentType;
      return (
        <div key={connection.id} className="space-y-6">
          <ToyFeeds tab={selectedTab} />
          <Connection />
        </div>
      );
    }
    if (kind === 'import') {
      const plugin = IMPORT_PLUGINS.find((p) => p.id === id);
      if (!plugin) return null;
      return (
        <div key={plugin.id} className="space-y-6">
          <ToyFeeds tab={selectedTab} />
          {(plugin.client.importers ?? []).map((importer) => {
            const Importer = importer.component as unknown as React.ComponentType<PluginImporterProps>;
            const queued = job && job.target.key === `${plugin.id}/${importer.id}` ? job : null;
            return (
              <div key={queued ? `${importer.id}-${queued.id}` : importer.id} data-importer={importer.id} ref={queued ? scrollIntoView : undefined}>
                <Importer files={queued?.files} onImported={queued ? () => drop.markDone(queued.id) : undefined} />
              </div>
            );
          })}
        </div>
      );
    }
    if (id === 'jobs') return <JobsSection refreshKey={0} />;
    if (id === 'backup') {
      const queued = job?.target.key === 'manage/backup' ? job : null;
      return <BackupRestoreSection key={queued?.id ?? 'backup'} files={queued?.files} onImported={queued ? () => drop.markDone(queued.id) : undefined} />;
    }
    if (id === 'timestamps') return <TimestampReconciliationSection />;
    if (id === 'start-over') return <StartOverSection />;
    return null;
  };

  return (
    <SectionedPage
      title="Data"
      groups={groups}
      selectedTab={selectedTab}
      activeTab={selectedTab}
      onSelect={selectTab}
      onBack={backToList}
      searchPlaceholder="Search data"
      crossLinks={crossLinks}
      listTop={<MobileImportStart onEntries={drop.handleEntries} busy={drop.busy} />}
      body={(
        <>
          <DropOverlay onEntriesDropped={drop.handleDrop} />
          {drop.review && (
            <ReviewDialog matches={drop.review} onCancel={() => drop.setReview(null)} onImport={drop.start} />
          )}
          {job && selectedTab === job.target.tab && (
            <QueueStrip
              queue={drop.queue}
              current={drop.current}
              done={drop.doneJobs.has(job.id)}
              onNext={drop.next}
              onClose={drop.close}
            />
          )}
          {renderBody()}
        </>
      )}
    />
  );
}
