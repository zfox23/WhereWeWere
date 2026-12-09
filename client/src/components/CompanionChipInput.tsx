import { Plus } from 'lucide-react';
import { companions } from '../api/client';
import ChipInput from './ChipInput';
import { CompanionPhoto } from './CompanionName';
import { OwnerDot } from '../sharing/OwnerDot';
import { personName } from '../sharing/people';
import { useTogetherAt } from '../sharing/useTogetherAt';

interface CompanionChipInputProps {
  /** Currently selected companion names. */
  value: string[];
  onChange: (names: string[]) => void;
  disabled?: boolean;
  /**
   * When the check-in is (ISO or ms): people who share with you and were
   * with you then are offered as companions.
   */
  at?: string | number | null;
  /** Where you are at `at` (a check-in being written at a venue). */
  coords?: { lat: number; lng: number } | null;
}

const loadCompanionNames = (q: string) => companions.names(q || undefined, 50);
const companionPhoto = (name: string) => <CompanionPhoto name={name} size={14} />;

/**
 * "Here With…" chip input, shared by every check-in type that implements
 * companions. Autocompletes from previously-entered companion names (via the
 * core's /companions/names endpoint — the name pool is shared across all
 * companion-aware check-in types).
 */
export default function CompanionChipInput({ value, onChange, disabled = false, at, coords }: CompanionChipInputProps) {
  const together = useTogetherAt(at, coords);
  const taken = new Set(value.map((v) => v.trim().toLowerCase()));
  const offers = together.filter((p) => !taken.has(personName(p.owner).toLowerCase()));
  return (
    <div className="space-y-1.5">
      <ChipInput
        value={value}
        onChange={onChange}
        disabled={disabled}
        loadSuggestions={loadCompanionNames}
        renderIcon={companionPhoto}
        placeholder="Who were you with?"
        ariaLabel="Here with (companion names)"
      />
      {offers.length > 0 && !disabled && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
          <span>You were together then:</span>
          {offers.map((p) => {
            const name = personName(p.owner);
            return (
              <button
                key={p.owner.id}
                type="button"
                onClick={() => onChange([...value, name])}
                title={p.place ? `Both near ${p.place}` : 'From what they share with you'}
                className="inline-flex items-center gap-1 rounded-full border border-gray-200 dark:border-gray-700 bg-white/70 dark:bg-gray-800/70 py-0.5 pl-0.5 pr-2 font-medium text-gray-700 dark:text-gray-200 hover:border-primary-400"
              >
                <OwnerDot person={p.owner} size={16} />
                <Plus size={12} />
                {name}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
