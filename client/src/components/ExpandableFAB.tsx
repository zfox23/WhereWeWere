import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { allClientPlugins } from '../plugins/registry';

/** Check-in plugins that should appear in the expandable FAB, by fabOrder. */
export const FAB_PLUGINS = allClientPlugins().filter((p) => !p.client.noCheckIn).slice().sort((a, b) => (a.client.fabOrder ?? 100) - (b.client.fabOrder ?? 100));

/** The floating "+" button that opens a menu of new check-in types. */
export default function ExpandableFAB() {
  const [expanded, setExpanded] = useState(false);

  return (
    <>
      <div
        className={`fixed inset-0 z-30 m-0 bg-black/20 backdrop-blur-sm transition-opacity duration-200 ${expanded ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={() => setExpanded(false)}
      />

      <div className={`fixed bottom-36 md:bottom-24 right-4 md:right-6 z-40 flex flex-col-reverse gap-3 items-end transition-all duration-200 ease-out ${expanded ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-2 pointer-events-none'}`} aria-hidden={!expanded}>
          {FAB_PLUGINS.map((plugin) => {
            const Icon = plugin.client.icon as React.ElementType<{ size?: number; className?: string }>;
            return (
              <Link
                key={plugin.id}
                to={plugin.client.checkInPath}
                onClick={() => setExpanded(false)}
                className={`flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-all text-sm font-medium ${expanded ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1'}`}
                style={{ transitionDelay: expanded ? '80ms' : '0ms' }}
                tabIndex={expanded ? 0 : -1}
              >
                <Icon size={18} className={plugin.client.iconColor} />
                {plugin.strings.title}
                {plugin.client.hotkey && (
                  <kbd className="ml-1 text-xs font-mono bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 px-1 py-0.5 rounded border border-gray-200 dark:border-gray-600">{plugin.client.hotkey.toUpperCase()}</kbd>
                )}
              </Link>
            );
          })}
      </div>

      <button
        onClick={() => setExpanded(!expanded)}
        className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-40 w-14 h-14 bg-linear-to-br from-primary-500 to-primary-700 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-primary-500/30 hover:shadow-lg hover:shadow-primary-500/50 hover:scale-105 transition-all"
        aria-label={expanded ? "Close new check-in menu" : "Open new check-in menu"}
        aria-expanded={expanded}
      >
        <Plus
          size={24}
          className="transition-transform duration-200"
          style={{ transform: expanded ? 'rotate(45deg)' : 'none' }}
        />
      </button>
    </>
  );
}
