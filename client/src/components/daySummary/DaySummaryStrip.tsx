import type React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Sparkles } from 'lucide-react';
import type { DaySummaryStrip as StripData } from '../../api/client';
import { getClientPlugin } from '../../plugins/registry';
import { orderedPlugins } from './pluginOrder';

type IconComponent = React.ElementType<{ size?: number; className?: string }>;

/** The slim summary row under a timeline date header; opens /summary/:date. */
export function DaySummaryStrip({ date, strip, dateLabel }: { date: string; strip: StripData | undefined; dateLabel: string }) {
  if (!strip) return null;
  const chips = orderedPlugins(strip.plugins).flatMap(({ id, summary }) =>
    summary.stats.filter((s) => s.strip).map((stat) => ({ pluginId: id, stat })),
  );
  return (
    <div className="ml-[5px] border-l-2 border-gray-200 dark:border-gray-700 pl-3 pb-2">
      <Link
        to={`/summary/${date}`}
        className="group flex items-start gap-2 rounded-lg px-2 py-1.5 -mx-2 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-100/80 dark:hover:bg-gray-800/60 transition-colors"
        aria-label={`Open the summary of ${dateLabel}`}
        data-testid="day-summary-strip"
      >
        <div className="min-w-0 flex-1">
          {chips.length > 0 ? (
            <ul className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {chips.map(({ pluginId, stat }) => {
                const plugin = getClientPlugin(pluginId);
                const Icon = plugin?.client.icon as IconComponent | undefined;
                return (
                  <li key={`${pluginId}-${stat.key}`} className="inline-flex items-center gap-1 whitespace-nowrap">
                    {Icon && <Icon size={12} className={plugin?.client.iconColor ?? 'text-gray-400'} />}
                    <span>{stat.display}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <span className="text-gray-400 dark:text-gray-500">Nothing logged</span>
          )}
          {strip.narrative && (
            <p className="mt-1 flex items-start gap-1 text-gray-500 dark:text-gray-400 italic">
              <Sparkles size={11} className="mt-0.5 shrink-0 text-primary-400" aria-hidden />
              <span>{strip.narrative}</span>
            </p>
          )}
        </div>
        <ChevronRight size={14} className="mt-0.5 shrink-0 text-gray-300 group-hover:text-primary-500 transition-colors" aria-hidden />
      </Link>
    </div>
  );
}
