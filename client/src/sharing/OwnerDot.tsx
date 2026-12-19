import type { SharePerson } from '../api/client';
import { personColor, personInitial, personName } from './people';

/**
 * A small dot with someone's initial in their colour: marks a check-in or
 * photo as theirs (shared with you) rather than your own.
 */
export function OwnerDot({
  person,
  size = 18,
  className = '',
  anonymous = false,
  self = false,
}: {
  person: SharePerson;
  size?: number;
  className?: string;
  /** Just their colour: no initial or name (privacy mode). */
  anonymous?: boolean;
  /** It's you (your photo on someone else's card): "Yours". */
  self?: boolean;
}) {
  const name = anonymous ? 'someone else' : personName(person);
  const label = self ? 'Yours' : `Shared by ${name}`;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold leading-none text-white ring-2 ring-white/90 dark:ring-gray-900/90 shadow-sm ${className}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.55), backgroundColor: personColor(person.id) }}
    >
      {anonymous ? null : personInitial(person)}
    </span>
  );
}
