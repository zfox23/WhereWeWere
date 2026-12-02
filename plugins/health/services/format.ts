/**
 * Health plugin — display helpers shared by the server and the client.
 */

/** "strength_training" -> "Strength training". */
export function humanizeExercise(name: string | null | undefined): string {
  if (!name) return 'Workout';
  const words = name.replace(/[_-]+/g, ' ').trim().toLowerCase();
  if (!words || words === 'other workout' || words === 'unknown') return 'Workout';
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A workout's label: its own title when the source gave one, else its type. */
export function workoutLabel(row: { title?: string | null; name?: string | null }): string {
  return row.title?.trim() || humanizeExercise(row.name);
}

/** Friendly name for a Health Connect source package. */
export function sourceName(pkg: string | null | undefined): string | null {
  if (!pkg) return null;
  const known: Record<string, string> = {
    'com.sec.android.app.shealth': 'Samsung Health',
    'com.urbandroid.sleep': 'Sleep as Android',
    'com.google.android.apps.fitness': 'Google Fit',
    'com.google.android.apps.healthdata': 'Health Connect',
    'com.strava': 'Strava',
  };
  return known[pkg] ?? pkg;
}

/** Gridlines for a heart rate chart: round tens around the data. */
export function heartRateScale(values: number[]): { min: number; max: number; ticks: number[] } {
  const lo = Math.floor(Math.min(...values) / 10) * 10;
  const hi = Math.ceil(Math.max(...values) / 10) * 10;
  const min = Math.max(0, lo);
  const max = Math.max(hi, min + 20);
  const step = max - min > 80 ? 40 : 20;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) ticks.push(v);
  return { min, max, ticks };
}
