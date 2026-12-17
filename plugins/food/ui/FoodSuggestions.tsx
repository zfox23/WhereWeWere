/**
 * Profile > Food > Suggestions: ask the configured LLM for a list of meal
 * ideas per meal type, from the Mealie library and recent meal history. In
 * Balanced and Switch it up it also invents a couple of brand-new dishes per
 * meal that aren't in Mealie. The list is inspiration, not a day-by-day plan.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Loader2, Sparkles, AlertCircle, Wand2 } from 'lucide-react';
import { MEAL_TYPES, MEAL_TYPE_LABELS, type MealType } from '../manifest';
import { food, mealieRecipeUrl, type MealieStatus, type Suggestion, type SuggestionResult, type Variety } from './api';

export const VARIETY_STOPS: { value: Variety; label: string; description: string }[] = [
  {
    value: 'comfort',
    label: 'Comfort rotation',
    description: 'Lean on the favorites you’ve been making lately. Repeats are welcome.',
  },
  {
    value: 'balanced',
    label: 'Balanced',
    description: 'Mix reliable favorites with good recipes you haven’t made in a while, nothing from the past week. Plus 2 brand-new dishes per meal.',
  },
  {
    value: 'adventurous',
    label: 'Switch it up',
    description: 'Something different: rarely or never-made recipes, varied cuisines, nothing from the last few weeks. Plus 2 brand-new dishes per meal.',
  },
];

const MAX_COUNT = 14;
const POLL_MS = 2000;

function todayLocal(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function SuggestionItem({ s, status }: { s: Suggestion; status: MealieStatus | null }) {
  const url = s.recipe_slug ? mealieRecipeUrl(status, s.recipe_slug) : null;
  return (
    <li className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white/70 dark:bg-gray-900/40 px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        {url ? (
          <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-gray-900 dark:text-gray-100 hover:text-primary-600">
            {s.title} <ExternalLink size={12} className="text-gray-400" />
          </a>
        ) : (
          <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">{s.title}</span>
        )}
        {s.kind === 'idea' && (
          <span className="rounded-full bg-amber-50 dark:bg-amber-900/30 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
            Not in Mealie
          </span>
        )}
      </div>
      {s.reason && <p className="text-sm text-gray-600 dark:text-gray-300">{s.reason}</p>}
    </li>
  );
}

export default function FoodSuggestions() {
  const [mealTypes, setMealTypes] = useState<MealType[]>(['dinner']);
  // Raw text while typing (clamping per keystroke turned "" + "3" into "13").
  const [countInput, setCountInput] = useState('7');
  const [varietyIndex, setVarietyIndex] = useState(1);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SuggestionResult | null>(null);
  const [status, setStatus] = useState<MealieStatus | null>(null);
  const cancelled = useRef(false);

  useEffect(() => {
    cancelled.current = false;
    food.mealieStatus().then(setStatus).catch(() => setStatus(null));
    return () => { cancelled.current = true; };
  }, []);

  const allSelected = mealTypes.length === MEAL_TYPES.length;
  const toggleMeal = (t: MealType) =>
    setMealTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  const toggleAll = () => setMealTypes(allSelected ? ['dinner'] : [...MEAL_TYPES]);
  const variety = VARIETY_STOPS[varietyIndex];
  const count = Math.max(1, Math.min(MAX_COUNT, parseInt(countInput, 10) || 1));

  const suggest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (running || mealTypes.length === 0) return;
    setRunning(true);
    setError(null);
    setResult(null);
    setElapsed(0);
    const started = Date.now();
    try {
      const { task_id } = await food.suggest({
        meal_types: mealTypes,
        count,
        today: todayLocal(),
        variety: variety.value,
      });
      for (;;) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        if (cancelled.current) return;
        setElapsed(Math.round((Date.now() - started) / 1000));
        const poll = await food.suggestStatus(task_id);
        if (poll.status === 'running') continue;
        if (poll.status === 'error') throw new Error(poll.error);
        setResult(poll.result);
        break;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get suggestions');
    } finally {
      if (!cancelled.current) setRunning(false);
    }
  };

  /** Results grouped by meal, in breakfast..snack order. */
  const byMeal = useMemo(() => {
    if (!result) return [];
    return MEAL_TYPES
      .map((meal) => ({
        meal,
        picks: result.suggestions.filter((s) => s.meal_type === meal),
        bonus: result.bonus.filter((s) => s.meal_type === meal),
      }))
      .filter((g) => g.picks.length > 0 || g.bonus.length > 0);
  }, [result]);

  const pill = (active: boolean) =>
    `rounded-full px-3.5 py-1.5 text-sm font-medium border transition-colors ${
      active
        ? 'bg-primary-600 border-primary-600 text-white'
        : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:border-primary-400'
    }`;

  return (
    <section className="bg-white/60 dark:bg-gray-900/60 rounded-2xl border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 p-5 space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
          <Sparkles size={18} className="text-orange-500" /> Suggestions
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Ideas for what to cook next, based on your recent meals and your Mealie recipes.
        </p>
      </div>

      <form onSubmit={suggest} className="space-y-5">
        <div>
          <span className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">Meals</span>
          <div className="flex flex-wrap gap-2">
            {MEAL_TYPES.map((t) => (
              <button key={t} type="button" aria-pressed={mealTypes.includes(t)} onClick={() => toggleMeal(t)} className={pill(mealTypes.includes(t))}>
                {MEAL_TYPE_LABELS[t]}
              </button>
            ))}
            <button type="button" aria-pressed={allSelected} onClick={toggleAll} className={pill(allSelected)}>
              All
            </button>
          </div>
        </div>

        <div className="max-w-[12rem]">
          <label htmlFor="food-suggest-count" className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">
            How many per meal
          </label>
          <input
            id="food-suggest-count"
            type="number"
            min={1}
            max={MAX_COUNT}
            value={countInput}
            onChange={(e) => setCountInput(e.target.value)}
            onBlur={() => setCountInput(String(count))}
            className="input"
          />
        </div>

        <div>
          <label htmlFor="food-suggest-variety" className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1.5">
            Comfort or variety?
          </label>
          <input
            id="food-suggest-variety"
            type="range"
            min={0}
            max={VARIETY_STOPS.length - 1}
            step={1}
            value={varietyIndex}
            onChange={(e) => setVarietyIndex(Number(e.target.value))}
            aria-valuetext={variety.label}
            className="w-full accent-primary-600"
          />
          <div className="mt-1 grid grid-cols-3 text-xs">
            {VARIETY_STOPS.map((stop, i) => (
              <button
                key={stop.value}
                type="button"
                onClick={() => setVarietyIndex(i)}
                className={`${i === 0 ? 'text-left' : i === VARIETY_STOPS.length - 1 ? 'text-right' : 'text-center'} ${
                  i === varietyIndex ? 'font-semibold text-primary-700 dark:text-primary-300' : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                {stop.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">{variety.description}</p>
        </div>

        <div className="flex items-center gap-3">
          <button type="submit" disabled={running || mealTypes.length === 0} className="btn-primary inline-flex items-center gap-2">
            {running ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
            {running ? 'Thinking…' : 'Suggest'}
          </button>
          {running && elapsed > 0 && <span className="text-xs text-gray-400">{elapsed}s</span>}
          {mealTypes.length === 0 && <span className="text-xs text-gray-500">Pick at least one meal.</span>}
        </div>
      </form>

      {error && (
        <div className="flex items-start gap-2 text-sm text-red-600 dark:text-red-400">
          <AlertCircle size={16} className="shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {result && (
        <div className="space-y-5">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {result.library_size} Mealie recipes considered.
            {status && !status.configured && (
              <>
                {' '}Connect Mealie in <Link to="/settings?tab=plugin:food" className="underline">Settings &gt; Food</Link> to get suggestions from your own recipes.
              </>
            )}
          </p>

          {byMeal.map(({ meal, picks, bonus }) => (
            <div key={meal}>
              <h3 className="text-sm font-semibold uppercase tracking-wide text-orange-600 dark:text-orange-400">
                {MEAL_TYPE_LABELS[meal]}
              </h3>
              {picks.length > 0 && (
                <ul className="mt-1.5 space-y-2">
                  {picks.map((s) => <SuggestionItem key={s.title} s={s} status={status} />)}
                </ul>
              )}
              {bonus.length > 0 && (
                <div className="mt-3">
                  <h4 className="flex items-center gap-1.5 text-xs font-medium text-violet-700 dark:text-violet-300">
                    <Wand2 size={13} /> Something new (not in Mealie)
                  </h4>
                  <ul className="mt-1.5 space-y-2">
                    {bonus.map((s) => <SuggestionItem key={s.title} s={s} status={status} />)}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
