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

/** "01/14 - 03/15" (month/year); one month alone when it starts and ends in it. */
export function numSpan(from: string, to: string): string {
  const one = (d: string) => `${d.slice(5, 7)}/${d.slice(2, 4)}`;
  return from.slice(0, 7) === to.slice(0, 7) ? one(from) : `${one(from)} - ${one(to)}`;
}

/** A student's first name ("Wren" for "Wren Hollis"). */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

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

/** A student's top song with a preview: the one an exported page carries for them. */
export const songOf = (m: BandMember): string | null => m.stats.top_songs.find((t) => t.preview)?.song_key ?? null;

/** A fresh shuffle for this visit: pass it to playlistOf. */
export const newVisitSeed = (): number => (Math.random() * 2 ** 32) >>> 0;

/** A 32-bit hash of `s`, mixed with `seed` (FNV-1a, then a final avalanche). */
function seededHash(s: string, seed: number): number {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * The student's songs with previews, in this visit's shuffled order (every
 * song equally likely anywhere). A song whose preview turns up mid-visit
 * slots into its place without reshuffling the rest.
 */
export const playlistOf = (m: BandMember, seed: number): string[] =>
  m.stats.top_songs
    .filter((t) => t.preview)
    .map((t) => ({ key: t.song_key, h: seededHash(t.song_key, seed) }))
    .sort((a, b) => a.h - b.h || (a.key < b.key ? -1 : 1))
    .map((t) => t.key);
