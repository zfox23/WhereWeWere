/**
 * The details of one route, opened by clicking it on the globe: the trips
 * taken on it, the trips looked at, and every day it was searched. Dates open
 * Home filtered to them in a new tab: a search day on its own, a trip from
 * its departure to its return. (In an exported copy there's no Home: plain
 * dates.)
 */

import { useEffect, useMemo } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { FlightsModel, FlightsToyTrips, TakenTrip, ToyPlace } from '../api';
import { tripsOnRoute } from './prose';
import { isToyExport } from '../../../../client/src/toyExport/mode';

const fmt = (iso: string, year = true) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' });
const fmtDay = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

function span(from: string, to: string | null): string {
  if (!to || to === from) return fmt(from);
  return from.slice(0, 4) === to.slice(0, 4) ? `${fmt(from, false)} – ${fmt(to)}` : `${fmt(from)} – ${fmt(to)}`;
}

/** Home, filtered to these dates (inclusive). */
function homeLink(from: string, to: string | null): string {
  return `/?from=${from}&to=${to && to >= from ? to : from}`;
}

function DateLink({ from, to, children, title }: { from: string; to: string | null; children: React.ReactNode; title: string }) {
  if (isToyExport()) return <span className="text-slate-100">{children}</span>;
  return (
    <a
      href={homeLink(from, to)}
      target="_blank"
      rel="noopener noreferrer"
      title={title}
      className="group inline-flex items-center gap-1 text-slate-100 underline decoration-slate-600 underline-offset-2 hover:decoration-slate-200"
    >
      {children}
      <ExternalLink size={11} className="text-slate-500 group-hover:text-slate-300" />
    </a>
  );
}

function evidenceLine(t: TakenTrip): string {
  const bits: string[] = [];
  if (t.evidence.sightings) bits.push(`seen there ${t.evidence.sightings}× (${t.evidence.kinds.join(', ')})`);
  if (t.evidence.calendar.length) bits.push(`calendar: ${t.evidence.calendar.join('; ')}`);
  return bits.join(' · ');
}

interface Props {
  routeKey: string;
  model: FlightsModel;
  tripsData: FlightsToyTrips | null;
  tripsError: string | null;
  placeById: Map<string, ToyPlace>;
  onClose: () => void;
}

export function RoutePanel({ routeKey, model, tripsData, tripsError, placeById, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const route = model.routes.find((r) => r.key === routeKey);
  const label = (id: string) => placeById.get(id)?.label ?? id;

  const days = useMemo(() => model.threads.filter((t) => t.route === routeKey).sort((a, b) => b.date.localeCompare(a.date)), [model, routeKey]);
  const byYear = useMemo(() => {
    const m = new Map<string, typeof days>();
    for (const d of days) {
      const y = d.date.slice(0, 4);
      m.set(y, [...(m.get(y) ?? []), d]);
    }
    return [...m.entries()];
  }, [days]);
  const lookedAt = useMemo(() => {
    if (!route) return [];
    const taken = new Map((tripsData?.verdicts ?? []).map((v) => [v.key, v.taken]));
    return model.candidates
      .filter((c) => (c.origin === route.a && c.dest === route.b) || (c.origin === route.b && c.dest === route.a))
      .map((c) => ({ ...c, taken: taken.get(c.key) ?? null }))
      .sort((a, b) => b.depart.localeCompare(a.depart));
  }, [model, route, tripsData]);

  if (!route) return null;
  const trips = tripsData ? tripsOnRoute(tripsData.trips, route.a, route.b).sort((a, b) => b.depart.localeCompare(a.depart)) : [];

  return (
    <aside
      className="absolute inset-x-0 bottom-0 top-1/3 sm:top-0 sm:left-auto sm:w-[380px] z-20 flex flex-col border-t sm:border-t-0 sm:border-l border-white/10 bg-slate-950/90 backdrop-blur-md font-sans text-sm text-slate-300 shadow-2xl"
      aria-label={`${label(route.a)} to ${label(route.b)}`}
    >
      <header className="flex items-start gap-3 border-b border-white/10 px-5 py-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-slate-50" style={{ fontFamily: "Fraunces, Georgia, serif" }}>
            {label(route.a)} ↔ {label(route.b)}
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {route.searches.toLocaleString()} search{route.searches === 1 ? '' : 'es'} on {route.days.toLocaleString()} day{route.days === 1 ? '' : 's'},{' '}
            {span(route.first, route.last)}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-slate-400 hover:bg-white/10 hover:text-white">
          <X size={16} />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
        <section>
          <h3 className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-slate-400">
            <span className="inline-block h-1 w-4 rounded bg-[#c8912a]" /> Trips taken
          </h3>
          {!tripsData ? (
            <p className="text-xs text-slate-500">{tripsError ? `Couldn't work out trips: ${tripsError}` : 'Working out your trips…'}</p>
          ) : trips.length === 0 ? (
            <p className="text-xs text-slate-500">None found in your check-ins, tracks, photos, location history or calendars.</p>
          ) : (
            <ul className="space-y-2.5">
              {trips.map((t) => (
                <li key={t.id}>
                  <DateLink from={t.depart} to={t.return} title="Open these days on Home (new tab)">
                    {span(t.depart, t.return)}
                  </DateLink>
                  <span className="ml-2 text-slate-400">
                    {label(t.origin)} → {label(t.dest)}
                  </span>
                  {evidenceLine(t) && <div className="mt-0.5 text-xs text-slate-500">{evidenceLine(t)}</div>}
                </li>
              ))}
            </ul>
          )}
        </section>

        {lookedAt.length > 0 && (
          <section>
            <h3 className="mb-2 text-xs uppercase tracking-[0.16em] text-slate-400">Trips looked at</h3>
            <ul className="space-y-1.5">
              {lookedAt.map((c) => (
                <li key={c.key} className="flex flex-wrap items-baseline gap-x-2">
                  <DateLink from={c.depart} to={c.return} title="Open these days on Home (new tab)">
                    {span(c.depart, c.return)}
                  </DateLink>
                  <span className="text-slate-400">
                    {label(c.origin)} → {label(c.dest)}
                    {c.return ? ' and back' : ''}
                  </span>
                  <span className="text-xs text-slate-500">
                    {c.searches} search{c.searches === 1 ? '' : 'es'}, first {fmt(c.first_searched)}
                    {c.taken ? ' · taken' : ''}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h3 className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-slate-400">
            <span className="inline-block h-0.5 w-4 rounded bg-[#3d8fe6]" /> Days searched
          </h3>
          <div className="space-y-3">
            {byYear.map(([year, list]) => (
              <div key={year}>
                <div className="mb-1 text-xs font-medium text-slate-500">{year}</div>
                <ul className="grid grid-cols-2 gap-x-3 gap-y-1">
                  {list.map((d) => (
                    <li key={d.date} className="flex items-baseline gap-1.5">
                      <DateLink from={d.date} to={d.date} title="Open this day on Home (new tab)">
                        {fmtDay(d.date)}
                      </DateLink>
                      {d.searches > 1 && <span className="text-xs text-slate-500">×{d.searches}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </div>
    </aside>
  );
}
