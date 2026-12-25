/** On a Data page section: which Data Toys it feeds. */

import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { toysUsing } from './usedBy';

export function ToyFeeds({ tab }: { tab: string }) {
  const toys = toysUsing(tab);
  if (toys.length === 0) return null;
  return (
    <p className="text-sm text-gray-600 dark:text-gray-400 flex flex-wrap items-center gap-x-1.5 gap-y-1">
      <Sparkles size={14} className="text-primary-500" />
      Used by {toys.length === 1 ? 'the Data Toy' : 'Data Toys'}
      {toys.map((toy, i) => (
        <span key={toy.id}>
          <Link to={toy.path} target="_blank" rel="noopener" className="font-medium text-primary-600 dark:text-primary-400 hover:underline">{toy.title}</Link>
          {i < toys.length - 1 ? ',' : ''}
        </span>
      ))}
    </p>
  );
}
