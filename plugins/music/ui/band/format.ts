/**
 * Band Class — words and numbers for the page.
 */

import type { BandMember, BandStats } from './api';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Mar ’14" from YYYY-MM or YYYY-MM-DD. */
export function shortMonth(d: string): string {
  return `${MONTHS[Number(d.slice(5, 7)) - 1]} ’${d.slice(2, 4)}`;
}

/** "Jan ’14 – Mar ’15"; one month alone when it starts and ends in it. */
export function shortSpan(from: string, to: string): string {
  return from.slice(0, 7) === to.slice(0, 7) ? shortMonth(from) : `${shortMonth(from)} – ${shortMonth(to)}`;
}

/** "March 2014 – June 2015" (or a day span for a guest). */
export function longSpan(from: string, to: string, days = false): string {
  const fmt = (d: string) =>
    new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { ...(days ? { day: 'numeric' } : {}), month: 'long', year: 'numeric', timeZone: 'UTC' });
  return fmt(from) === fmt(to) ? fmt(from) : `${fmt(from)} – ${fmt(to)}`;
}

export const n = (v: number) => v.toLocaleString('en-US');

export function hourLabel(h: number): string {
  const ampm = h < 12 ? 'am' : 'pm';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}${ampm}`;
}

/** A few short facts for the hover card. */
export function highlights(s: BandStats): string[] {
  const out: string[] = [];
  if (s.top_artists[0]) out.push(`Mostly ${s.top_artists[0].name} (${n(s.top_artists[0].plays)} plays)`);
  if (s.top_songs[0]) out.push(`On repeat: “${s.top_songs[0].title}” ×${n(s.top_songs[0].plays)}`);
  if (s.new_artists.length) out.push(`Found ${s.new_artists.slice(0, 2).map((a) => a.name).join(' and ')}`);
  if (s.genres.length) out.push(s.genres.slice(0, 3).map((g) => g.name).join(' · '));
  return out;
}

export const displayName = (m: BandMember, index: number) =>
  m.character.name || (m.kind === 'interlude' ? 'Interlude' : m.kind === 'guest' ? 'Guest performer' : `Student ${index + 1}`);

/** Home, filtered to these days. */
export const homeLink = (from: string, to: string) => `/?from=${from}&to=${to}`;

/** The art the student's colours come from. */
export const artIdOf = (m: BandMember): string | null => m.stats.top_albums.find((a) => a.art_id)?.art_id ?? m.stats.top_songs.find((t) => t.art_id)?.art_id ?? null;

/** The song a student plays in the classroom. */
export const songOf = (m: BandMember): string | null => m.stats.top_songs.find((t) => t.preview)?.song_key ?? null;
