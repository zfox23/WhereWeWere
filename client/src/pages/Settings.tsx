import { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { settings } from '../api/client';
import { usePageTitle } from '../utils/pageTitle';
import { AccountTab } from './settings/AccountTab';
import { UsersTab } from './settings/UsersTab';
import { useAuth } from '../contexts/AuthContext';
import { DisplayTab } from './settings/DisplayTab';
import { NotificationsTab } from './settings/NotificationsTab';
import { SharingTab } from './settings/SharingTab';
import { CreditsTab } from './settings/CreditsTab';
import { SETTINGS_PLUGINS, CORE_SETTINGS_TABS, buildSettingsGroups } from './settings/settingsNav';
import { dataNavItems } from './data/dataNav';
import { SectionedPage, useSectionTab } from '../components/sectionedPage/SectionedPage';
import type { UserSettings } from '../types';
import type { CheckinTypeClient } from 'wwp-shared';

// `users` (account management) only exists for admins.
const isSettingsTab = (value: string | null, isAdmin: boolean): value is string => {
  if (!value) return false;
  if (value === 'users') return isAdmin;
  if ((CORE_SETTINGS_TABS as readonly string[]).includes(value)) return true;
  if (value.startsWith('plugin:')) {
    return SETTINGS_PLUGINS.some((p) => `plugin:${p.id}` === value);
  }
  return false;
};

export default function Settings() {
  usePageTitle('Settings');
  const { user } = useAuth();
  const isAdmin = user?.is_admin === true;
  const location = useLocation();

  const [data, setData] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const { selectedTab: tabFromUrl, selectTab, backToList } = useSectionTab((v) => isSettingsTab(v, isAdmin));
  // The section named in the URL, or null when none is (the section list on
  // mobile; Account on desktop, where the sidebar is always visible).
  const selectedTab =
    location.hash === '#mood-activities' && SETTINGS_PLUGINS.some((p) => p.id === 'mood')
      ? 'plugin:mood'
      : tabFromUrl;
  const activeTab = selectedTab ?? 'account';

  const groups = useMemo(() => buildSettingsGroups(isAdmin), [isAdmin]);
  const crossLinks = useMemo(() => ({ page: 'Data', path: '/data', items: dataNavItems() }), []);

  // The tabs copy their initial values into local state on mount; keep the
  // cached settings in sync with what they save so re-opening a tab shows the
  // saved values instead of the ones loaded at page start.
  const patchSettings = (patch: Partial<UserSettings>) =>
    setData((prev) => (prev ? { ...prev, ...patch } : prev));

  useEffect(() => {
    async function loadSettings() {
      try {
        const s = await settings.get();
        setData(s);
      } catch (err) {
        console.error('Failed to load settings:', err);
        setLoadError(err instanceof Error ? err.message : 'Failed to load settings');
      } finally {
        setLoading(false);
      }
    }
    loadSettings();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="animate-spin text-primary-600" size={32} />
      </div>
    );
  }

  const renderBody = () => {
    if (activeTab === 'account') {
      return <AccountTab />;
    }
    if (activeTab === 'users') {
      return isAdmin ? <UsersTab /> : null;
    }
    if (activeTab === 'display') {
      return data && (
        <DisplayTab
          initialDistanceUnit={data.distance_unit === 'imperial' ? 'imperial' : 'metric'}
          onSaved={patchSettings}
        />
      );
    }
    if (activeTab === 'notifications') {
      return <NotificationsTab />;
    }
    if (activeTab === 'sharing') {
      return <SharingTab immichConfigured={Boolean(data?.immich_url && data?.immich_api_key)} />;
    }
    if (activeTab === 'credits') {
      return <CreditsTab />;
    }
    const plugin: CheckinTypeClient | undefined = SETTINGS_PLUGINS.find((p) => `plugin:${p.id}` === activeTab);
    if (plugin?.client.settings) {
      // Plugin settings sections are self-contained (they read/write their own
      // plugin settings store), so render without core-injected props.
      const PluginSettings = plugin.client.settings as unknown as React.ComponentType;
      return <PluginSettings />;
    }
    return null;
  };

  return (
    <SectionedPage
      title="Settings"
      groups={groups}
      selectedTab={selectedTab}
      activeTab={activeTab}
      onSelect={selectTab}
      onBack={backToList}
      searchPlaceholder="Search settings"
      crossLinks={crossLinks}
      body={(
        <>
          {loadError && activeTab === 'display' && (
            <div className="text-sm text-red-600">
              Could not load your settings ({loadError}). Reload the page to edit them.
            </div>
          )}
          {renderBody()}
        </>
      )}
    />
  );
}
