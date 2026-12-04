/**
 * The row of lane names at the bottom of the 3D timeline. Tapping one hides
 * or shows that lane.
 */

import type { ComponentType } from 'react';

export interface LegendLane {
  id: string;
  title: string;
  color: string;
  icon: ComponentType<{ size?: number; className?: string; style?: React.CSSProperties }>;
}

export function LaneLegend({
  lanes,
  hidden,
  onToggle,
}: {
  lanes: LegendLane[];
  hidden: Set<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <div className="flex gap-1.5 overflow-x-auto py-1" style={{ scrollbarWidth: 'none' }} role="group" aria-label="Lanes">
      {lanes.map((lane) => {
        const shown = !hidden.has(lane.id);
        const Icon = lane.icon;
        return (
          <button
            key={lane.id}
            type="button"
            aria-pressed={shown}
            onClick={() => onToggle(lane.id)}
            title={shown ? `Hide ${lane.title}` : `Show ${lane.title}`}
            className={`shrink-0 flex items-center gap-1.5 h-8 px-2.5 rounded-full border text-xs font-medium backdrop-blur-sm transition-colors ${
              shown ? 'border-white/20 bg-white/10 text-gray-100' : 'border-white/10 bg-black/30 text-gray-500 line-through'
            }`}
          >
            <Icon size={14} style={{ color: shown ? lane.color : undefined }} />
            {lane.title}
          </button>
        );
      })}
    </div>
  );
}
