/**
 * How people who share with you are shown: a name and a colour of their
 * own, used for the small initial dot on their check-ins and photos and for
 * their track in the 3D view.
 */

import type { SharePerson } from '../api/client';

/** Distinct, mid-brightness colours that read on light and dark backgrounds. */
const PALETTE = ['#e11d48', '#7c3aed', '#0891b2', '#d97706', '#16a34a', '#db2777', '#2563eb', '#ea580c'];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A person's colour: stable for their account id. */
export function personColor(id: string): string {
  return PALETTE[hash(id) % PALETTE.length];
}

/** Display name, falling back to the username. */
export function personName(person: Pick<SharePerson, 'username' | 'display_name'>): string {
  return person.display_name?.trim() || person.username;
}

/** The letter shown in their dot. */
export function personInitial(person: Pick<SharePerson, 'username' | 'display_name'>): string {
  return Array.from(personName(person))[0]?.toUpperCase() ?? '?';
}
