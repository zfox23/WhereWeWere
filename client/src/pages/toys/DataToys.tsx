/**
 * Data Toys: a portfolio of visualizations and interactive pieces made from
 * the data stored across WhereWeWere's plugins. Each toy comes from a plugin
 * (`client.toys`) and has its own page, which fills the window, so it opens in
 * a new tab.
 */

import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import type { PluginToy } from 'wwp-shared';
import { allToys } from '../../plugins/registry';
import { usePageTitle } from '../../utils/pageTitle';
import { readiness, useToyNeeds } from '../../toyNeeds/needs';

/** How ready a toy is: what it still needs, or what would make it better. */
function Readiness({ toy }: { toy: PluginToy }) {
  const { statuses } = useToyNeeds(toy.id, (toy.needs?.length ?? 0) > 0);
  if (!statuses) return null;
  const { missingRequired, missingExtras } = readiness(toy, statuses);
  const [text, tone] = missingRequired.length
    ? [`Needs: ${missingRequired.map((n) => n.title).join(', ')}`, 'bg-amber-400/90 text-amber-950']
    : missingExtras.length
      ? [`Ready · better with ${missingExtras.length} more`, 'bg-emerald-400/90 text-emerald-950']
      : ['Ready', 'bg-emerald-400/90 text-emerald-950'];
  return (
    <span data-testid={`toy-readiness-${toy.id}`} className={`absolute left-4 top-4 rounded-full px-2.5 py-1 text-xs font-medium shadow-sm ${tone}`}>
      {text}
    </span>
  );
}

function ToyCard({ toy }: { toy: PluginToy }) {
  const Icon = toy.icon;
  return (
    <li>
      <Link
        to={toy.path}
        target="_blank"
        rel="noopener"
        className="group block h-full rounded-2xl overflow-hidden border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/5 hover:shadow-lg transition-shadow"
      >
        <div className="h-36 relative" style={{ background: toy.cardBackground ?? 'linear-gradient(135deg, #1e293b, #0f172a)' }}>
          <Readiness toy={toy} />
          {Icon && <Icon size={44} className="absolute right-5 bottom-4 text-white/70" />}
        </div>
        <div className="p-4 bg-white/70 dark:bg-gray-900/70">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{toy.title}</h2>
            <ArrowRight size={18} className="text-gray-400 group-hover:translate-x-0.5 transition-transform" />
          </div>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{toy.description}</p>
        </div>
      </Link>
    </li>
  );
}

export default function DataToys() {
  usePageTitle('Data Toys');
  const toys = allToys();
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
          <Sparkles size={22} className="text-primary-500" /> Data Toys
        </h1>
        <p className="text-sm text-gray-600 dark:text-gray-400 max-w-2xl">
          Visualizations and things to play with, made from what you've kept in WhereWeWere. Only you can see them.
        </p>
      </header>
      {toys.length === 0 ? (
        <p className="text-sm text-gray-500">No toys yet.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {toys.map((toy) => <ToyCard key={toy.id} toy={toy} />)}
        </ul>
      )}
    </div>
  );
}
