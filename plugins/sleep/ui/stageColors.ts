/** Sleep stage groups, top to bottom as the hypnogram draws them, with their colours. */
export const STAGE_ROWS: { key: 'awake' | 'rem' | 'light' | 'deep'; label: string; color: string; stages: string[] }[] = [
  { key: 'awake', label: 'Awake', color: '#f59e0b', stages: ['awake', 'awake_in_bed', 'out_of_bed'] },
  { key: 'rem', label: 'REM', color: '#38bdf8', stages: ['rem'] },
  { key: 'light', label: 'Light', color: '#818cf8', stages: ['light', 'sleeping', 'unknown'] },
  { key: 'deep', label: 'Deep', color: '#4338ca', stages: ['deep'] },
];

export const STAGE_COLOR = Object.fromEntries(STAGE_ROWS.map((r) => [r.key, r.color])) as Record<'awake' | 'rem' | 'light' | 'deep', string>;

export function formatMinutes(total: number): string {
  const minutes = Math.round(total);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
