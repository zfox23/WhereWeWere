import type React from 'react';
import type { PluginDaySummary } from 'wwp-shared';
import { getClientPlugin } from '../../plugins/registry';
import { MINUTES_PER_DAY, clampToDay, formatClock, hourLabel, minutesIntoDay } from './dayMath';

type IconComponent = React.ElementType<{ size?: number; className?: string }>;

const TICKS = [0, 3, 6, 9, 12, 15, 18, 21, 24];

/** The day from midnight to midnight, one row per plugin with events. */
export function HourStrip({
  date,
  plugins,
  colors,
}: {
  date: string;
  plugins: { id: string; summary: PluginDaySummary }[];
  colors: Record<string, string>;
}) {
  const rows = plugins.filter((p) => (p.summary.events?.length ?? 0) > 0);
  if (rows.length === 0) return null;
  const pct = (minutes: number) => `${(clampToDay(minutes) / MINUTES_PER_DAY) * 100}%`;

  return (
    <div className="space-y-1.5" role="list" aria-label="The day hour by hour">
      {rows.map(({ id, summary }) => {
        const plugin = getClientPlugin(id);
        const Icon = plugin?.client.icon as IconComponent | undefined;
        const color = colors[id];
        return (
          <div key={id} className="flex items-center gap-2" role="listitem" aria-label={plugin?.strings.title ?? id}>
            <div className="w-5 shrink-0 flex justify-center" title={plugin?.strings.title ?? id}>
              {Icon && <Icon size={14} className={plugin?.client.iconColor} />}
            </div>
            <div className="relative h-5 flex-1 rounded bg-gray-100 dark:bg-gray-800/70">
              {TICKS.slice(1, -1).map((h) => (
                <div key={h} className="absolute top-0 bottom-0 w-px bg-gray-200 dark:bg-gray-700/70" style={{ left: `${(h / 24) * 100}%` }} />
              ))}
              {summary.events!.map((e, i) => {
                const start = minutesIntoDay(e.at, e.timezone, date);
                const title = `${formatClock(e.at, e.timezone)}${e.end ? `–${formatClock(e.end, e.timezone)}` : ''} · ${e.label}`;
                if (e.end) {
                  const end = minutesIntoDay(e.end, e.timezone, date);
                  if (end < 0 || start > MINUTES_PER_DAY) return null;
                  const left = clampToDay(start);
                  const width = Math.max(clampToDay(end) - left, 4);
                  return (
                    <div
                      key={i}
                      title={title}
                      className="absolute top-1 bottom-1 rounded-sm opacity-80"
                      style={{ left: pct(left), width: `${(width / MINUTES_PER_DAY) * 100}%`, backgroundColor: color }}
                    />
                  );
                }
                if (start < 0 || start > MINUTES_PER_DAY) return null;
                return (
                  <div
                    key={i}
                    title={title}
                    className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white dark:ring-gray-900"
                    style={{ left: pct(start), backgroundColor: color }}
                  />
                );
              })}
            </div>
          </div>
        );
      })}
      <div className="flex items-center gap-2" aria-hidden>
        <div className="w-5 shrink-0" />
        <div className="relative h-4 flex-1 text-[10px] text-gray-400 dark:text-gray-500">
          {TICKS.map((h) => (
            <span
              key={h}
              className={`absolute ${h === 0 ? '' : h === 24 ? '-translate-x-full' : '-translate-x-1/2'}`}
              style={{ left: `${(h / 24) * 100}%` }}
            >
              {hourLabel(h)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
