import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Band Class: each era of your listening as a student in a band class, drawn
 * in pixels, written by your LLM, and yours to edit; and what you do with
 * other people there. Inspired by misslivirose's "band"
 * (github.com/misslivirose/band).
 *
 *   <base>                       the classroom
 *   <base>/:id                   one student's (interlude's, guest's) page
 *   <base>/people                who may visit, whom one may, and the open link
 *   <base>/visit/:person[/:id]   somebody else's class
 *   <base>/sky                   the Search Constellation: one's own, or (in any class one's looking at, and an exported copy) a made-up one
 *   <base>/setup                 how one's own class is put together
 *   <base>/debug[/:kit]          every room, and one by itself to try out; never in an exported copy
 *   <base>/camp                  the camps one is at
 *   <base>/camp/:campId          Band Camp
 *
 * OpenClass is the page a link opens, for anyone: it stands on its own.
 */
import { Suspense, lazy } from 'react';
import { Route, Routes, useParams } from 'react-router-dom';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/600.css';
import '@fontsource/lora/400.css';
import '@fontsource/lora/400-italic.css';
import '@fontsource/caveat/400.css';
import { BandContext, useBandState } from './useBand';
import CampPage from './CampPage';
import CampsPage from './CampsPage';
import ClassroomPage from './ClassroomPage';
import { DebugRoom, DebugRooms } from './DebugPage';
import { bandHost, isExported } from './host';
import { Introduction } from './Introduction';
import { IntroWriter } from './IntroWriter';
import { useWritingIntro } from './introStore';
import PeoplePage from './PeoplePage';
import { GraphicsMeter } from './Picture';
import StudentPage from './StudentPage';
import { BAND_BG, MONO } from './theme';
function Frame({ bare, children }) {
    const { Shell } = bandHost();
    return (_jsxs(Shell, { bare: bare, className: "text-stone-300", style: { background: BAND_BG, fontFamily: MONO }, credit: _jsxs(_Fragment, { children: ["inspired by misslivirose\u2019s", ' ', _jsx("a", { href: "https://github.com/misslivirose/band", target: "_blank", rel: "noopener noreferrer", className: "underline underline-offset-2", children: "band" })] }), children: [children, _jsx(GraphicsMeter, {})] }));
}
const MINE = { kind: 'mine' };
// Loaded when it's gone to.
const SkyPage = lazy(() => import('./SkyPage'));
const SetupPage = lazy(() => import('./SetupPage'));
/** A class, whoever's: the room, and a page for each in it. */
function Class({ source }) {
    const band = useBandState(source);
    const writing = useWritingIntro() && !band.readOnly;
    // (What's left of the address: nobody, or whose page it is.)
    const member = (useParams()['*'] ?? '').split('/')[0] || null;
    return (_jsxs(BandContext.Provider, { value: band, children: [_jsxs(Routes, { children: [_jsx(Route, { index: true, element: _jsx(ClassroomPage, {}) }), _jsx(Route, { path: "sky", element: _jsx(Suspense, { fallback: null, children: _jsx(SkyPage, {}) }) }), _jsx(Route, { path: "setup", element: _jsx(Suspense, { fallback: null, children: _jsx(SetupPage, {}) }) }), _jsx(Route, { path: ":id", element: _jsx(StudentPage, {}) })] }), writing ? _jsx(IntroWriter, { member: member }) : _jsx(Introduction, { member: member })] }));
}
function Visit() {
    const { person = '' } = useParams();
    return _jsx(Class, { source: { kind: 'visit', personId: person } }, person);
}
function Camp() {
    const { campId = '' } = useParams();
    return _jsx(CampPage, {}, campId);
}
export function BandClass() {
    return (_jsx(Frame, { children: _jsxs(Routes, { children: [_jsx(Route, { path: "people", element: _jsx(PeoplePage, {}) }), _jsx(Route, { path: "camp", element: _jsx(CampsPage, {}) }), _jsx(Route, { path: "camp/:campId", element: _jsx(Camp, {}) }), !isExported() && _jsx(Route, { path: "debug", element: _jsx(DebugRooms, {}) }), !isExported() && _jsx(Route, { path: "debug/:kit", element: _jsx(DebugRoom, {}) }), _jsx(Route, { path: "visit/:person/*", element: _jsx(Visit, {}) }), _jsx(Route, { path: "*", element: _jsx(Class, { source: MINE }) })] }) }));
}
/** For a route ending in `:token/*`, outside whatever asks people to sign in. */
export function OpenClass() {
    const { token = '' } = useParams();
    return (_jsx(Frame, { bare: true, children: _jsx(Class, { source: { kind: 'link', token } }, token) }));
}
