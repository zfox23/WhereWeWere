/**
 * Data (user menu > Data): where data comes into WhereWeWere. Connections to
 * services, file imports grouped by plugin, and managing what's stored
 * (jobs, backups, timestamp fixes, starting over).
 */

import { useEffect, useMemo, useState } from 'react';
import type { ConnectionStatus } from 'wwp-shared';
import { usePageTitle } from '../utils/pageTitle';
import { SectionedPage, useSectionTab } from '../components/sectionedPage/SectionedPage';
import { allConnections, buildDataGroups, importPlugins, MANAGE_SECTIONS } from './data/dataNav';
import { buildSettingsGroups } from './settings/settingsNav';
import { useAuth } from '../contexts/AuthContext';
import { JobsSection } from './data/manage/JobsSection';
import { BackupRestoreSection } from './data/manage/BackupRestoreSection';
import { TimestampReconciliationSection } from './data/manage/TimestampReconciliationSection';
import { StartOverSection } from './data/manage/StartOverSection';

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

function Landing() {
  return (
    <div className="bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-6 space-y-2">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Bring your data in</h2>
      <p className="text-sm text-gray-600 dark:text-gray-400">
        <strong>Connections</strong> link WhereWeWere to services that send or lend it data as you go.{' '}
        <strong>Import</strong> takes exports you download from other apps, grouped by check-in type.{' '}
        <strong>Manage</strong> has jobs, backups and the danger zone.
      </p>
    </div>
  );
}

export default function Data() {
  usePageTitle('Data');
  const { user } = useAuth();
  const isAdmin = user?.is_admin === true;
  const { selectedTab, selectTab, backToList } = useSectionTab(isDataTab);
  const statuses = useConnectionStatuses();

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
    if (!selectedTab) return <Landing />;
    const [kind, id] = selectedTab.split(/:(.*)/s);
    if (kind === 'connection') {
      const connection = CONNECTIONS.find((c) => c.id === id);
      if (!connection) return null;
      const Connection = connection.component as unknown as React.ComponentType;
      return <Connection key={connection.id} />;
    }
    if (kind === 'import') {
      const plugin = IMPORT_PLUGINS.find((p) => p.id === id);
      if (!plugin) return null;
      return (
        <div key={plugin.id} className="space-y-6">
          {(plugin.client.importers ?? []).map((importer) => {
            const Importer = importer.component as unknown as React.ComponentType<{ onImported?: () => void }>;
            return <Importer key={importer.id} />;
          })}
        </div>
      );
    }
    if (id === 'jobs') return <JobsSection refreshKey={0} />;
    if (id === 'backup') return <BackupRestoreSection />;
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
      body={renderBody()}
    />
  );
}
