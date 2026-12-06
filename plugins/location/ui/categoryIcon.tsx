/**
 * A venue category's icon as a component. Categories store either a named
 * icon (the defaults: 'coffee', 'utensils', 'umbrella-beach'…, or any of the
 * shared activity icons) or an emoji; anything else falls back to a map pin.
 */

import {
  Bed,
  Beer,
  Coffee,
  House,
  Landmark,
  MapPin,
  Plane,
  ShoppingBag,
  TrainFront,
  Umbrella,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import { resolveActivityIcon } from '../../../client/src/utils/icons';

/** The default categories' icon names (see the first migration) that the shared set lacks. */
const CATEGORY_ICONS: Record<string, LucideIcon> = {
  utensils: Utensils,
  coffee: Coffee,
  beer: Beer,
  home: House,
  'shopping-bag': ShoppingBag,
  landmark: Landmark,
  bed: Bed,
  plane: Plane,
  train: TrainFront,
  'umbrella-beach': Umbrella,
};

const EMOJI = /\p{Extended_Pictographic}/u;

export function CategoryIcon({ icon, size = 24 }: { icon: string | null | undefined; size?: number }) {
  const name = icon?.trim() ?? '';
  const Named = CATEGORY_ICONS[name.toLowerCase()] ?? resolveActivityIcon(name);
  if (Named) return <Named size={size} />;
  if (name && EMOJI.test(name)) return <span>{name}</span>;
  return <MapPin size={size} />;
}
