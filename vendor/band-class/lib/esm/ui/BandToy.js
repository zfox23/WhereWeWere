import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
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
import { bandHost } from './host';
import PeoplePage from './PeoplePage';
import { GraphicsMeter } from './Picture';
import StudentPage from './StudentPage';
import { BAND_BG, MONO } from './theme';
function Frame({ bare, children }) {
    const { Shell } = bandHost();
    return (_jsxs(Shell, { bare: bare, className: "text-stone-300", style: { background: BAND_BG, fontFamily: MONO }, credit: _jsxs(_Fragment, { children: ["inspired by misslivirose\u2019s", ' ', _jsx("a", { href: "https://github.com/misslivirose/band", target: "_blank", rel: "noopener noreferrer", className: "underline underline-offset-2", children: "band" })] }), children: [children, _jsx(GraphicsMeter, {})] }));
}
/** A class, whoever's: the room, and a page for each in it. */
function Class({ source }) {
    const band = useBandState(source);
    return (_jsx(BandContext.Provider, { value: band, children: _jsxs(Routes, { children: [_jsx(Route, { index: true, element: _jsx(ClassroomPage, {}) }), _jsx(Route, { path: ":id", element: _jsx(StudentPage, {}) })] }) }));
}
function Visit() {
    const { person = '' } = useParams();
    return _jsx(Class, { source: { kind: 'visit', personId: person } }, person);
}
function Camp() {
    const { campId = '' } = useParams();
    return _jsx(CampPage, {}, campId);
}
const MINE = { kind: 'mine' };
export function BandClass() {
    return (_jsx(Frame, { children: _jsxs(Routes, { children: [_jsx(Route, { path: "people", element: _jsx(PeoplePage, {}) }), _jsx(Route, { path: "camp", element: _jsx(CampsPage, {}) }), _jsx(Route, { path: "camp/:campId", element: _jsx(Camp, {}) }), _jsx(Route, { path: "visit/:person/*", element: _jsx(Visit, {}) }), _jsx(Route, { path: "*", element: _jsx(Class, { source: MINE }) })] }) }));
}
/** For a route ending in `:token/*`, outside whatever asks people to sign in. */
export function OpenClass() {
    const { token = '' } = useParams();
    return (_jsx(Frame, { bare: true, children: _jsx(Class, { source: { kind: 'link', token } }, token) }));
}
