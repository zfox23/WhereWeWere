/**
 * The layout Settings and Data share: a searchable sidebar of grouped
 * sections beside the open section on desktop; on phones the list, then the
 * section on its own page with a back control. The open section lives in the
 * URL (`?tab=`).
 */

import { useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import type { ConnectionStatus } from 'wwp-shared';
import { matchSection, type SectionMatch } from '../../pages/settings/settingsSearch';

type IconComponent = React.ElementType<{ size?: number; className?: string }>;

export interface SectionItem {
  value: string;
  label: string;
  icon: IconComponent;
  keywords: string[];
  /** A status dot after the label (Data > Connections). */
  status?: ConnectionStatus;
}

export interface SectionGroup {
  title: string;
  items: SectionItem[];
}

/** A section of the other page (Settings <-> Data) offered when the search matches it. */
export interface CrossLinkSource {
  /** e.g. 'Data'. */
  page: string;
  /** e.g. '/data'. */
  path: string;
  items: SectionItem[];
}

/** Set when drilling in from the section list, so Back can pop that entry. */
const FROM_LIST_STATE = 'sectionFromList';

/** Query string with section ids (`plugin:mood`, `connection:llm`) left readable. */
const readableSearch = (params: URLSearchParams) => params.toString().replace(/%3A/gi, ':');

/** The open section (`?tab=`) and moving between sections and the list. */
export function useSectionTab(isValid: (value: string | null) => boolean) {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const tabParam = searchParams.get('tab');
  const selectedTab = isValid(tabParam) ? tabParam : null;

  const selectTab = (tab: string) => {
    const params = new URLSearchParams(searchParams);
    params.set('tab', tab);
    // Drilling in from the list adds a history entry so the back gesture
    // returns to the list; switching between sections replaces it.
    const fromList = selectedTab === null;
    navigate(
      { search: `?${readableSearch(params)}`, hash: '' },
      { replace: !fromList, state: fromList ? { [FROM_LIST_STATE]: true } : null },
    );
  };

  const backToList = () => {
    const state = location.state as Record<string, unknown> | null;
    if (state?.[FROM_LIST_STATE]) {
      navigate(-1);
      return;
    }
    // Deep-linked straight into a section: going back in history would leave
    // the app, so swap the URL for the list instead.
    const params = new URLSearchParams(searchParams);
    params.delete('tab');
    const search = readableSearch(params);
    navigate({ search: search ? `?${search}` : '', hash: '' }, { replace: true });
  };

  return { selectedTab, selectTab, backToList };
}

const STATUS_DOT: Record<ConnectionStatus, { className: string; label: string }> = {
  connected: { className: 'bg-green-500', label: 'Connected' },
  off: { className: 'bg-gray-300 dark:bg-gray-600', label: 'Not set up' },
  error: { className: 'bg-red-500', label: 'Last sync failed' },
};

interface SectionedPageProps {
  title: string;
  groups: SectionGroup[];
  /** The section in the URL, or null for the list (phones) / landing (desktop). */
  selectedTab: string | null;
  /** The section highlighted and shown on desktop when none is selected. */
  activeTab: string | null;
  onSelect: (tab: string) => void;
  onBack: () => void;
  /** The open section. */
  body: ReactNode;
  /** Shown above the list on phones when no section is open. */
  listTop?: ReactNode;
  searchPlaceholder: string;
  crossLinks?: CrossLinkSource;
}

export function SectionedPage({
  title, groups, selectedTab, activeTab, onSelect, onBack, body, listTop, searchPlaceholder, crossLinks,
}: SectionedPageProps) {
  const [query, setQuery] = useState('');

  const filteredGroups = useMemo(
    () => groups
      .map((g) => ({
        ...g,
        items: g.items
          .map((item) => ({ item, match: matchSection(item, query) }))
          .filter(({ match }) => match.matches),
      }))
      .filter((g) => g.items.length > 0),
    [groups, query],
  );
  // The other page's sections, only while searching.
  const crossMatches = useMemo(
    () => (crossLinks && query.trim()
      ? crossLinks.items
        .map((item) => ({ item, match: matchSection(item, query) }))
        .filter(({ match }) => match.matches)
      : []),
    [crossLinks, query],
  );
  const activeItem = groups.flatMap((g) => g.items).find((i) => i.value === activeTab);
  const firstMatch = filteredGroups[0]?.items[0]?.item;

  return (
    <div className="space-y-6 max-w-4xl">
      <h1 className={`text-2xl font-bold text-gray-900 dark:text-gray-100 ${selectedTab ? 'hidden md:block' : ''}`}>
        {title}
      </h1>

      <div className="md:grid md:grid-cols-[14rem_minmax(0,1fr)] md:gap-6 md:items-start">
        <div className={`${selectedTab ? 'hidden md:block' : ''} md:sticky md:top-20 space-y-4`}>
          {!selectedTab && listTop && <div className="md:hidden">{listTop}</div>}
          <nav
            aria-label={`${title} sections`}
            className="md:max-h-[calc(100vh-6rem)] md:overflow-y-auto bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-2 space-y-3"
          >
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && firstMatch) {
                    e.preventDefault();
                    onSelect(firstMatch.value);
                  } else if (e.key === 'Escape') {
                    setQuery('');
                  }
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="w-full pl-9 pr-8 py-2 rounded-xl text-sm bg-white/70 dark:bg-gray-800/70 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {filteredGroups.length === 0 && (
              <p className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">
                Nothing in {title} matches “{query.trim()}”.
              </p>
            )}

            {filteredGroups.map((group) => (
              <div key={group.title}>
                <h2 className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  {group.title}
                </h2>
                <ul className="space-y-0.5">
                  {group.items.map(({ item, match }) => (
                    <li key={item.value}>
                      <NavButton item={item} match={match} current={item.value === activeTab} onSelect={onSelect} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            {crossLinks && crossMatches.length > 0 && (
              <div>
                <h2 className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  Found in {crossLinks.page}
                </h2>
                <ul className="space-y-0.5">
                  {crossMatches.map(({ item, match }) => (
                    <li key={item.value}>
                      <Link
                        to={`${crossLinks.path}?tab=${item.value}`}
                        className="w-full flex items-center gap-3 px-3 py-3 md:py-2 rounded-xl text-sm font-medium text-gray-700 md:text-gray-600 dark:text-gray-300 md:dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700/50"
                      >
                        <item.icon size={16} className="shrink-0" />
                        <span className="flex-1 min-w-0">
                          <span className="block truncate">{crossLinks.page} › {item.label}</span>
                          {match.hint && (
                            <span className="block truncate text-xs font-normal text-gray-500 dark:text-gray-400">{match.hint}</span>
                          )}
                        </span>
                        <ArrowUpRight size={14} className="shrink-0 text-gray-400" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </nav>
        </div>

        <div className={`${selectedTab ? '' : 'hidden md:block'} min-w-0 space-y-6`}>
          {selectedTab && (
            <div className="md:hidden flex items-center gap-2">
              <button
                type="button"
                onClick={onBack}
                className="flex items-center gap-1 -ml-2 px-2 py-1.5 rounded-lg text-sm font-medium text-primary-700 dark:text-primary-400 hover:bg-gray-100/60 dark:hover:bg-gray-800/60"
              >
                <ChevronLeft size={18} />
                {title}
              </button>
              {activeItem && (
                <span className="flex items-center gap-2 text-lg font-semibold text-gray-900 dark:text-gray-100 min-w-0">
                  <activeItem.icon size={18} />
                  <span className="truncate">{activeItem.label}</span>
                </span>
              )}
            </div>
          )}
          {body}
        </div>
      </div>
    </div>
  );
}

function NavButton({ item, match, current, onSelect }: {
  item: SectionItem;
  match: SectionMatch;
  current: boolean;
  onSelect: (tab: string) => void;
}) {
  const { value, label, icon: Icon, status } = item;
  return (
    <button
      type="button"
      onClick={() => onSelect(value)}
      aria-current={current ? 'page' : undefined}
      className={`w-full flex items-center gap-3 px-3 py-3 md:py-2 rounded-xl text-sm font-medium text-left transition-all border ${current
        ? 'md:bg-primary-50 md:dark:bg-primary-900/30 md:border-primary-300 md:dark:border-primary-700 md:text-primary-700 md:dark:text-primary-400 md:shadow-sm border-transparent text-gray-700 dark:text-gray-300'
        : 'border-transparent text-gray-700 md:text-gray-600 dark:text-gray-300 md:dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700/50'
        }`}
    >
      <Icon size={16} className="shrink-0" />
      <span className="flex-1 min-w-0">
        <span className="block truncate">{label}</span>
        {match.hint && (
          <span className="block truncate text-xs font-normal text-gray-500 dark:text-gray-400">{match.hint}</span>
        )}
      </span>
      {status && (
        <span
          role="img"
          aria-label={STATUS_DOT[status].label}
          title={STATUS_DOT[status].label}
          className={`shrink-0 w-2 h-2 rounded-full ${STATUS_DOT[status].className}`}
        />
      )}
      <ChevronRight size={16} className="shrink-0 text-gray-400 md:hidden" />
    </button>
  );
}
