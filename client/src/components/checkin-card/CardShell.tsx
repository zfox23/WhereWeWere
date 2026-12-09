import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import type { SharePerson } from '../../api/client';
import { OwnerDot } from '../../sharing/OwnerDot';

/**
 * Content a card host (the Home timeline) wants shown at the bottom of every
 * card, whatever type it is — e.g. what was playing at the time. Cards render
 * it by using `CardShell`; they need no per-type code.
 */
export const CardFooterContext = createContext<ReactNode>(null);

/**
 * Set by a host showing someone else's check-in (shared with you): the
 * card then carries their initial dot in its corner.
 */
export const CardOwnerContext = createContext<SharePerson | null>(null);

interface CardShellProps {
  children: ReactNode;
  compact?: boolean;
}

export function CardShell({ children, compact = false }: CardShellProps) {
  const footer = useContext(CardFooterContext);
  const owner = useContext(CardOwnerContext);
  return (
    <div
      className={`group relative bg-white/60 dark:bg-gray-900/60 border border-white/40 dark:border-gray-700/40 shadow-sm shadow-black/3 hover:shadow-md transition-all ${
        compact ? 'rounded-xl p-2.5' : 'rounded-2xl p-4'
      }`}
    >
      {owner && (
        <OwnerDot
          person={owner}
          size={compact ? 14 : 18}
          className={`absolute z-10 ${compact ? '-top-1 -left-1' : '-top-1.5 -left-1.5'}`}
        />
      )}
      {children}
      {footer}
    </div>
  );
}
