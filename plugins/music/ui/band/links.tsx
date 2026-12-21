/**
 * Band Class — links from a student's page into the rest of the app: songs,
 * artists, albums, genres and days open their own pages. An exported copy has
 * no app behind it, so there they're plain text.
 */

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { isToyExport } from '../../../../client/src/toyExport/mode';
import { albumPath, artistPath, genrePath, songPath } from '../links';

const HOVER = 'hover:text-amber-100 hover:underline decoration-dotted underline-offset-2';

/** A link to `to` in the app (plain, in an exported copy or without a target). */
export function AppLink({ to, children, className = '', title }: { to: string | null; children: ReactNode; className?: string; title?: string }) {
  if (!to || isToyExport()) return <span className={className}>{children}</span>;
  return (
    <Link to={to} title={title} className={`${className} ${HOVER}`}>
      {children}
    </Link>
  );
}

export const songTo = (songKey: string) => songPath(songKey);
export const artistTo = (name: string) => artistPath(name);
export const genreTo = (name: string) => genrePath(name);
export const dayTo = (date: string) => `/summary/${date}`;
/** An album's page, by its identity or its cover; null when there's neither. */
export const albumTo = (albumRef: string | null | undefined, artId: string | null | undefined) =>
  albumRef != null || artId ? albumPath({ albumRef, artId }) : null;

/** Artists as separate links, comma separated. */
export function ArtistList({ names, className }: { names: string[]; className?: string }) {
  return (
    <>
      {names.map((a, i) => (
        <span key={`${a}-${i}`}>
          {i > 0 && ', '}
          <AppLink to={artistTo(a)} className={className}>
            {a}
          </AppLink>
        </span>
      ))}
    </>
  );
}
