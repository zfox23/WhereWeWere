import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class — links from a student's page into the rest of the app: songs,
 * artists, albums, genres and days open their own pages there. In a copy with
 * no app behind it, and in somebody else's class (whose music isn't in one's
 * own app), they're plain text.
 */
import { useContext } from 'react';
import { Link } from 'react-router-dom';
import { bandHost, isExported } from './host';
import { BandContext } from './useBand';
const HOVER = 'hover:text-amber-100 hover:underline decoration-dotted underline-offset-2';
/** A link to `to` in the app (plain when there's nothing of one's own there). */
export function AppLink({ to, children, className = '', title }) {
    const theirs = useContext(BandContext)?.readOnly;
    if (!to || theirs || isExported())
        return _jsx("span", { className: className, children: children });
    return (_jsx(Link, { to: to, title: title, className: `${className} ${HOVER}`, children: children }));
}
const links = () => bandHost().links;
export const songTo = (songKey) => links()?.song(songKey) ?? null;
export const artistTo = (name) => links()?.artist(name) ?? null;
export const genreTo = (name) => links()?.genre(name) ?? null;
export const dayTo = (date) => links()?.day(date) ?? null;
/** An album's page, by its identity or its cover; null when there's neither. */
export const albumTo = (albumRef, artId) => links()?.album(albumRef, artId) ?? null;
/** Artists as separate links, comma separated. */
export function ArtistList({ names, className }) {
    return (_jsx(_Fragment, { children: names.map((a, i) => (_jsxs("span", { children: [i > 0 && ', ', _jsx(AppLink, { to: artistTo(a), className: className, children: a })] }, `${a}-${i}`))) }));
}
