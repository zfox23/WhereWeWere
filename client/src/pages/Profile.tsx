import { useEffect, useRef, useState } from 'react';
import { Brain, HeartHandshake, Sparkles, Users } from 'lucide-react';
import { allClientPlugins } from '../plugins/registry';
import { AutoProfileTab } from '../plugins/autoProfileTab';
import { ReflectTab } from '../components/ReflectTab';
import { FutureTab } from '../components/future/FutureTab';
import { CompanionsTab } from '../components/CompanionsTab';
import { TogetherTab } from '../sharing/TogetherTab';
import { useIncomingShares } from '../sharing/useIncomingShares';
import { usePageTitle } from '../utils/pageTitle';
import { useAuth } from '../contexts/AuthContext';
import type { CheckinTypeClient } from 'wwp-shared';

/**
 * Tabs contributed by check-in plugins. A plugin that ships a `profileTab`
 * gets a tab keyed `plugin:<id>`; the others fall back to the auto count tab.
 * Displays in the same order as floating action button order
 */
const PROFILE_PLUGINS = allClientPlugins().slice().sort((a, b) => (a.client.fabOrder ?? 100) - (b.client.fabOrder ?? 100));;

function renderPluginTab(plugin: CheckinTypeClient, userId: string) {
  const Tab = plugin.client.profileTab;
  return Tab ? <Tab userId={userId} /> : <AutoProfileTab pluginId={plugin.id} />;
}

export default function Profile() {
  // Plugin profile tabs still take a userId prop (PluginProfileTabProps); the
  // server scopes everything to the session regardless.
  const { user } = useAuth();
  const { shares } = useIncomingShares();
  type ProfileTab = 'reflect' | 'future' | 'companions' | 'together' | `plugin:${string}`;

  const isProfileTab = (value: string | null): value is ProfileTab => {
    if (!value) return false;
    if (value === 'reflect' || value === 'future' || value === 'companions' || value === 'together') {
      return true;
    }
    if (value.startsWith('plugin:')) {
      return PROFILE_PLUGINS.some((p) => `plugin:${p.id}` === value);
    }
    return false;
  };

  const getTabFromLocation = (): ProfileTab => {
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    if (isProfileTab(tabParam)) return tabParam;
    // Default to the location tab when that plugin exists, otherwise the first
    // available tab (the page used to render blank without the location plugin).
    if (PROFILE_PLUGINS.some((p) => p.id === 'location')) return 'plugin:location';
    return PROFILE_PLUGINS.length > 0 ? `plugin:${PROFILE_PLUGINS[0].id}` : 'reflect';
  };

  const [activeTab, setActiveTab] = useState<ProfileTab>(getTabFromLocation);
  // Skip the param-strip on the initial render so a deep link to a tab with
  // its filter params (e.g. ?tab=plugin:mood&moodsWeek=...) isn't cleared
  // before that tab reads its params.
  const didStripParamsRef = useRef(false);

  const tabTitleMap: Record<string, string> = {
    reflect: 'Profile: Reflect',
    future: 'Profile: My Future',
    companions: 'Profile: Companions',
    together: 'Profile: Together',
    ...Object.fromEntries(PROFILE_PLUGINS.map((p) => [`plugin:${p.id}`, `Profile: ${p.strings.profileTab}`])),
  };
  usePageTitle(tabTitleMap[activeTab] ?? 'Profile');

  useEffect(() => {
    const syncTabFromLocation = () => {
      setActiveTab(getTabFromLocation());
    };

    syncTabFromLocation();
    window.addEventListener('popstate', syncTabFromLocation);
    window.addEventListener('hashchange', syncTabFromLocation);

    return () => {
      window.removeEventListener('popstate', syncTabFromLocation);
      window.removeEventListener('hashchange', syncTabFromLocation);
    };
  }, []);

  useEffect(() => {
    if (!didStripParamsRef.current) {
      didStripParamsRef.current = true;
      return;
    }
    const url = new URL(window.location.href);
    let changed = false;

    if (url.searchParams.get('tab') !== activeTab) {
      url.searchParams.set('tab', activeTab);
      changed = true;
    }
    // Strip every tab-scoped filter param (the active tab re-syncs its own
    // on mount). Kept generic so plugins' URL params don't have to be listed
    // here — only the reserved `tab` key is preserved.
    for (const key of Array.from(url.searchParams.keys())) {
      if (key === 'tab') continue;
      url.searchParams.delete(key);
      changed = true;
    }

    if (changed) {
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }, [activeTab]);

  const tabButtonClass = (active: boolean) =>
    `flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${active
      ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm'
      : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
      }`;

  const renderBody = () => {
    if (activeTab === 'reflect') return <ReflectTab />;
    if (activeTab === 'future') return <FutureTab />;
    if (activeTab === 'companions') return <CompanionsTab />;
    if (activeTab === 'together') return <TogetherTab />;
    const plugin = PROFILE_PLUGINS.find((p) => `plugin:${p.id}` === activeTab);
    if (plugin) return renderPluginTab(plugin, user?.id ?? '');
    return null;
  };

  return (
    <div className="space-y-6">

      {/* Tab bar */}
      <div className="flex gap-1 bg-gray-100 dark:bg-gray-800/60 rounded-xl p-1 w-fit max-w-full overflow-x-auto" role="tablist" aria-label="Profile tabs">
        {PROFILE_PLUGINS.map((plugin) => {
          const Icon = plugin.client.icon as React.ElementType<{ size?: number; className?: string }>;
          const key = `plugin:${plugin.id}`;
          return (
            <button
              key={key}
              onClick={() => setActiveTab(key as ProfileTab)}
              className={tabButtonClass(activeTab === key)}
              role="tab"
              aria-selected={activeTab === key}
              aria-controls={`tabpanel-${key}`}
              id={`tab-${key}`}
            >
              <Icon size={14} className={plugin.client.iconColor} />
              {plugin.strings.profileTab}
            </button>
          );
        })}
        <button
          onClick={() => setActiveTab('reflect')}
          className={tabButtonClass(activeTab === 'reflect')}
          role="tab"
          aria-selected={activeTab === 'reflect'}
          aria-controls="tabpanel-reflect"
          id="tab-reflect"
        >
          <Brain size={14} />
          Reflect
        </button>
        <button
          onClick={() => setActiveTab('future')}
          className={tabButtonClass(activeTab === 'future')}
          role="tab"
          aria-selected={activeTab === 'future'}
          aria-controls="tabpanel-future"
          id="tab-future"
        >
          <Sparkles size={14} />
          My Future
        </button>
        <button
          onClick={() => setActiveTab('companions')}
          className={tabButtonClass(activeTab === 'companions')}
          role="tab"
          aria-selected={activeTab === 'companions'}
          aria-controls="tabpanel-companions"
          id="tab-companions"
        >
          <Users size={14} />
          Companions
        </button>
        {((shares?.length ?? 0) > 0 || activeTab === 'together') && (
          <button
            onClick={() => setActiveTab('together')}
            className={tabButtonClass(activeTab === 'together')}
            role="tab"
            aria-selected={activeTab === 'together'}
            aria-controls="tabpanel-together"
            id="tab-together"
          >
            <HeartHandshake size={14} />
            Together
          </button>
        )}
      </div>

      <div
        role="tabpanel"
        id={`tabpanel-${activeTab}`}
        aria-labelledby={`tab-${activeTab}`}
        tabIndex={0}
      >
        {renderBody()}
      </div>
    </div>
  );
}
