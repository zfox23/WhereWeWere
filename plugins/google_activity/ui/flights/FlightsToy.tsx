/**
 * Data Toys › Flights: every Google Flights search as a thread on a globe,
 * the trips actually taken in gold, and the user's own words around them.
 * The toy owns its look: a dark page, a serif voice, blue for looking and
 * gold for going.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ChevronLeft, ChevronRight, Minus, PenLine, Play, Plus, RotateCcw } from 'lucide-react';
import '@fontsource/fraunces/400.css';
import '@fontsource/fraunces/700.css';
import '@fontsource/source-serif-4/400.css';
import '@fontsource/source-serif-4/400-italic.css';
import { usePageTitle } from '../../../../client/src/utils/pageTitle';
import { googleActivity, type FlightsToyData, type FlightsToySettings, type FlightsToyTrips, type ToyPlace } from '../api';
import { GlobeView, type GlobeHandle } from './GlobeView';
import { BACKGROUND, dayNumber, type GlobePlace, type GlobeThread, type GlobeTrip } from './globe';
import { ProseBlock } from './ProseBlock';
import { SECTION_BY_ID, pickHomeRoute, placeholderValues, routeChoiceKey } from './prose';
import { DaysChart, RouteTimeline } from './charts';
import { RoutePanel } from './RoutePanel';
import { ToyShell } from '../../../../client/src/toyExport/ToyShell';
import { ToyExportButton } from '../../../../client/src/toyExport/ToyExportButton';
import { isToyExport } from '../../../../client/src/toyExport/mode';

const SERIF = "'Source Serif 4', Georgia, ui-serif, serif";
const DISPLAY = "Fraunces, Georgia, ui-serif, serif";
const REPLAY_MS = 14_000;

const fmtDay = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const fmtShort = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const n = (v: number) => v.toLocaleString('en-US');

function Title({ text }: { text: string }) {
  return (
    <h2 className="text-3xl sm:text-4xl leading-tight text-slate-50" style={{ fontFamily: DISPLAY, fontWeight: 700 }}>
      {text}
    </h2>
  );
}

function Stat({ value, label, gold }: { value: string; label: string; gold?: boolean }) {
  return (
    <div className="border-l border-white/10 pl-4">
      <div className="text-3xl sm:text-4xl tabular-nums" style={{ fontFamily: DISPLAY, color: gold ? '#e0b25a' : '#f1f5f9' }}>
        {value}
      </div>
      <div className="mt-1 text-xs uppercase tracking-[0.16em] text-slate-400 font-sans">{label}</div>
    </div>
  );
}

export default function FlightsToy() {
  usePageTitle('Flights');
  // An exported copy is for reading: no writing mode, nothing to save to.
  const exported = isToyExport();
  const [data, setData] = useState<FlightsToyData | null>(null);
  const [settings, setSettings] = useState<FlightsToySettings>({ prose: {}, home_route: null });
  const [tripsData, setTripsData] = useState<FlightsToyTrips | null>(null);
  const [tripsError, setTripsError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [writing, setWriting] = useState<boolean | null>(null);
  const [reveal, setReveal] = useState(Infinity);
  const [dayIndex, setDayIndex] = useState<number | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<string | null>(null);
  const globe = useRef<GlobeHandle | null>(null);
  const dayGlobe = useRef<GlobeHandle | null>(null);
  const replayRef = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([googleActivity.flights(), googleActivity.toySettings()])
      .then(([d, s]) => {
        if (!alive) return;
        setData(d);
        setSettings(s);
        setWriting((w) => w ?? (!exported && Object.values(s.prose).every((t) => !t?.trim())));
      })
      .catch((err) => alive && setError(err instanceof Error ? err.message : 'Could not load your flight searches'));
    // Working out which trips were taken reads a lot of data: it comes after.
    googleActivity
      .trips()
      .then((t) => alive && setTripsData(t))
      .catch((err) => alive && setTripsError(err instanceof Error ? err.message : 'Could not work out your trips'));
    return () => {
      alive = false;
      if (replayRef.current) cancelAnimationFrame(replayRef.current);
    };
  }, []);

  const model = data?.model ?? null;
  const trips = useMemo(() => tripsData?.trips ?? [], [tripsData]);
  const placeById = useMemo(() => new Map((model?.places ?? []).map((p) => [p.id, p])), [model]);

  const globePlaces = useMemo<GlobePlace[]>(
    () => (model?.places ?? []).map((p) => ({ id: p.id, label: p.label, lat: p.lat, lng: p.lng, days: p.days })),
    [model],
  );
  const globeThreads = useMemo<GlobeThread[]>(
    () =>
      (model?.threads ?? []).map((t) => {
        const [a, b] = t.route.split('|');
        return { a, b, route: t.route, day: dayNumber(t.date) };
      }),
    [model],
  );
  const globeTrips = useMemo<GlobeTrip[]>(
    () => trips.map((t) => ({ id: t.id, a: t.origin, b: t.dest, day: dayNumber(t.depart) })),
    [trips],
  );
  const labelled = useMemo(
    () => [...(model?.places ?? [])].sort((a, b) => b.days - a.days).slice(0, 8).map((p) => p.id),
    [model],
  );

  const tripsByPlace = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of trips) m.set(t.dest, (m.get(t.dest) ?? 0) + 1);
    return m;
  }, [trips]);

  const describe = useCallback(
    (g: GlobePlace) => {
      const p = placeById.get(g.id);
      if (!p) return { title: g.label, lines: [] };
      const lines = [`${n(p.searches)} searches on ${n(p.days)} days`, `${n(p.routes)} route${p.routes === 1 ? '' : 's'}`];
      const went = tripsByPlace.get(p.id);
      if (went) lines.push(`${went} trip${went === 1 ? '' : 's'} there`);
      return { title: p.code && p.code !== p.label ? `${p.label} (${p.code})` : p.label, lines };
    },
    [placeById, tripsByPlace],
  );

  const routeByKey = useMemo(() => new Map((model?.routes ?? []).map((r) => [r.key, r])), [model]);
  const describeRoute = useCallback(
    (key: string) => {
      const r = routeByKey.get(key);
      const name = (id: string) => placeById.get(id)?.label ?? id;
      if (!r) return { title: key, lines: [] };
      const years = r.first.slice(0, 4) === r.last.slice(0, 4) ? r.first.slice(0, 4) : `${r.first.slice(0, 4)}–${r.last.slice(0, 4)}`;
      const lines = [`${n(r.searches)} search${r.searches === 1 ? '' : 'es'} on ${n(r.days)} day${r.days === 1 ? '' : 's'}, ${years}`];
      if (tripsData) {
        const taken = trips.filter((t) => (t.origin === r.a && t.dest === r.b) || (t.origin === r.b && t.dest === r.a)).length;
        lines.push(taken ? `${taken} trip${taken === 1 ? '' : 's'} taken` : 'No trips taken found');
      }
      return { title: `${name(r.a)} ↔ ${name(r.b)}`, lines };
    },
    [routeByKey, placeById, trips, tripsData],
  );
  const openRoute = useCallback(
    (key: string | null) => {
      setSelectedRoute(key);
      const r = key ? routeByKey.get(key) : null;
      const pts = r ? [placeById.get(r.a), placeById.get(r.b)].filter((p): p is ToyPlace => !!p) : [];
      if (pts.length) globe.current?.frame(pts, 900);
    },
    [routeByKey, placeById],
  );
  const closeRoute = useCallback(() => setSelectedRoute(null), []);

  const home = useMemo(() => (model ? pickHomeRoute(model, trips, settings.home_route) : null), [model, trips, settings.home_route]);
  const values = useMemo(() => (model ? placeholderValues(model, tripsData ? trips : null, home) : {}), [model, trips, tripsData, home]);

  const days = useMemo(() => model?.days ?? [], [model]);
  const busiestIndex = useMemo(() => {
    let best = 0;
    days.forEach((d, i) => {
      if (d.searches > days[best].searches) best = i;
    });
    return best;
  }, [days]);
  const currentDay = days[dayIndex ?? busiestIndex] ?? null;
  const currentIndex = dayIndex ?? busiestIndex;

  const homeDays = useMemo(() => {
    if (!model || !home) return [];
    return model.threads.filter((t) => t.route === home.key).map((t) => ({ date: t.date, searches: t.searches }));
  }, [model, home]);
  const homeTrips = useMemo(
    () =>
      (home?.trips ?? []).map((t) => ({
        id: t.id,
        depart: t.depart,
        return: t.return,
        label: `${placeById.get(t.origin)?.label ?? t.origin} → ${placeById.get(t.dest)?.label ?? t.dest}, ${fmtShort(t.depart)}${
          t.return ? ` – ${fmtShort(t.return)}` : ''
        }`,
      })),
    [home, placeById],
  );

  // Frame the day globe on the day's routes.
  useEffect(() => {
    if (!currentDay || !dayGlobe.current) return;
    const pts = currentDay.routes.flatMap((r) => r.split('|')).map((id) => placeById.get(id)).filter((p): p is ToyPlace => !!p);
    if (pts.length) dayGlobe.current.frame(pts, 900);
  }, [currentDay, placeById]);

  const saveProse = async (id: string, text: string) => {
    const next: FlightsToySettings = { ...settings, prose: { ...settings.prose, [id]: text } };
    if (!text) delete next.prose[id];
    setSettings(await googleActivity.saveToySettings(next));
  };
  const saveHomeRoute = async (key: string | null) => {
    setSettings(await googleActivity.saveToySettings({ ...settings, home_route: key }));
  };

  const replay = () => {
    if (!model?.stats.first || !model.stats.last) return;
    if (replayRef.current) cancelAnimationFrame(replayRef.current);
    const from = dayNumber(model.stats.first);
    const to = dayNumber(model.stats.last) + 1;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / REPLAY_MS);
      setReveal(k >= 1 ? Infinity : from + (to - from) * k);
      replayRef.current = k < 1 ? requestAnimationFrame(step) : null;
    };
    replayRef.current = requestAnimationFrame(step);
  };

  const prose = (id: string, opts: { title?: boolean; className?: string } = {}) => {
    const section = SECTION_BY_ID.get(id)!;
    return (
      <ProseBlock
        section={section}
        text={settings.prose[id]}
        values={values}
        writing={!!writing}
        onSave={(t) => saveProse(id, t)}
        render={opts.title ? (t) => <Title text={t} /> : undefined}
        className={opts.className}
      />
    );
  };

  const shell = (children: React.ReactNode) => (
    <ToyShell className="text-slate-300" style={{ background: BACKGROUND, fontFamily: SERIF }}>
      {children}
    </ToyShell>
  );

  if (error) return shell(<p className="p-10 text-center text-red-400 font-sans">{error}</p>);
  if (!model) return shell(<p className="p-10 text-center text-slate-500 font-sans">Loading your flight searches…</p>);
  if (model.stats.searches === 0)
    return shell(
      <div className="mx-auto max-w-lg px-6 py-24 text-center space-y-4">
        <Title text="Flights" />
        <p className="text-lg">No Google Flights searches yet.</p>
        {!exported && <p className="font-sans text-sm text-slate-400">
          Download <span className="text-slate-200">My Activity › Flights</span> from Google Takeout, then import it in{' '}
          <Link to="/data?tab=import:google_activity" className="text-[#7db6f0] underline underline-offset-2">Data › Import › Google Activity</Link>.
        </p>}
      </div>,
    );

  const s = model.stats;
  const routeOptions = model.routes.slice(0, 15);

  return shell(
    <>
      {/* Hero: the globe */}
      <section className="relative min-h-[520px]" style={{ height: 'calc(100vh - var(--toy-top))' }}>
        <GlobeView
          ref={globe}
          className="absolute inset-0"
          places={globePlaces}
          threads={globeThreads}
          trips={globeTrips}
          labelled={labelled}
          autoRotate
          reveal={reveal}
          describe={describe}
          describeRoute={describeRoute}
          onRouteClick={openRoute}
          selectedRoute={selectedRoute}
          ariaLabel={`Globe of ${n(s.searches)} flight searches between ${n(s.places)} places`}
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 p-6 sm:p-10">
          <div className="pointer-events-auto max-w-md space-y-4">
            {prose('title', { title: true })}
            {prose('lede', { className: 'text-lg leading-relaxed text-slate-300' })}
          </div>
        </div>
        <div className="absolute left-6 sm:left-10 bottom-6 font-sans text-xs text-slate-400 space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="inline-block h-[3px] w-6 rounded bg-[#7cbcf2]" /> A route searched on a day · click one for its dates
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-block h-1 w-6 rounded bg-[#c8912a]" />
            {tripsData ? `A trip taken (${n(trips.length)})` : tripsError ? 'Trips taken: unavailable' : 'Finding the trips you took…'}
          </div>
          {reveal !== Infinity && <div className="text-slate-200 tabular-nums">{fmtShort(new Date(reveal * 86_400_000).toISOString().slice(0, 10))}</div>}
        </div>
        <div className={`absolute right-4 bottom-6 flex flex-col gap-2 font-sans ${selectedRoute ? 'sm:right-[404px]' : 'sm:right-8'}`}>
          {[
            { label: 'Zoom in', icon: Plus, on: () => globe.current?.zoomBy(0.8) },
            { label: 'Zoom out', icon: Minus, on: () => globe.current?.zoomBy(1.25) },
            { label: 'Reset view', icon: RotateCcw, on: () => globe.current?.reset() },
            { label: 'Replay the searches in order', icon: Play, on: replay },
          ].map(({ label, icon: Icon, on }) => (
            <button
              key={label}
              type="button"
              onClick={on}
              aria-label={label}
              title={label}
              className="rounded-full border border-white/10 bg-slate-900/80 p-2.5 text-slate-300 hover:text-white hover:border-white/30"
            >
              <Icon size={16} />
            </button>
          ))}
        </div>
        {!exported && (
          <div className={`absolute right-4 top-5 flex items-center gap-2 font-sans text-xs ${selectedRoute ? 'max-sm:hidden sm:right-[404px]' : 'sm:right-8'}`}>
            <ToyExportButton className="rounded-full border border-white/10 bg-slate-900/80 px-3 py-1.5 text-slate-300 hover:text-white disabled:opacity-70" />
            <button
              type="button"
              onClick={() => setWriting((w) => !w)}
              className="flex items-center gap-1.5 rounded-full border border-white/10 bg-slate-900/80 px-3 py-1.5 text-slate-300 hover:text-white"
            >
              {writing ? <BookOpen size={14} /> : <PenLine size={14} />}
              {writing ? 'Read it' : 'Write'}
            </button>
          </div>
        )}
        {selectedRoute && (
          <RoutePanel
            routeKey={selectedRoute}
            model={model}
            tripsData={tripsData}
            tripsError={tripsError}
            placeById={placeById}
            onClose={closeRoute}
          />
        )}
      </section>

      <article className="mx-auto max-w-2xl px-6 pb-24 text-[17px] leading-[1.75]">
        {prose('intro', { className: 'pt-16' })}

        <div className="my-16 grid grid-cols-2 sm:grid-cols-3 gap-y-8 gap-x-4">
          <Stat value={n(s.searches)} label="Searches" />
          <Stat value={n(s.days)} label="Days of looking" />
          <Stat value={n(s.routes)} label="Routes" />
          <Stat value={n(s.places)} label="Places" />
          <Stat value={tripsData ? n(trips.length) : '…'} label="Trips taken" gold />
          <Stat value={s.first && s.last ? `${s.first.slice(0, 4)}–${s.last.slice(2, 4)}` : '—'} label="Years" />
        </div>

        {home && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-center gap-3 font-sans text-xs uppercase tracking-[0.18em] text-slate-400">
              <span>{home.from.label} → {home.to.label}</span>
              {writing && (
                <select
                  aria-label="Your route"
                  value={routeChoiceKey(model, home.key)}
                  onChange={(e) => void saveHomeRoute(e.target.value === routeChoiceKey(model, model.routes[0].key) ? null : e.target.value)}
                  className="rounded-md border border-white/15 bg-slate-950 px-2 py-1 normal-case tracking-normal text-slate-200"
                >
                  {routeOptions.map((r) => (
                    <option key={r.key} value={routeChoiceKey(model, r.key)}>
                      {placeById.get(r.a)?.label} ↔ {placeById.get(r.b)?.label} ({r.searches})
                    </option>
                  ))}
                </select>
              )}
            </div>
            {prose('home_title', { title: true })}
            {prose('home')}
            <figure className="rounded-xl border border-white/10 bg-white/[0.02] p-4 font-sans">
              <figcaption className="mb-2 text-sm text-slate-300">
                {home.from.label} ↔ {home.to.label}: {n(home.searches)} searches on {n(home.days)} days
                {tripsData ? `, ${n(home.trips.length)} trip${home.trips.length === 1 ? '' : 's'} taken` : ''}
              </figcaption>
              <RouteTimeline days={homeDays} trips={homeTrips} from={home.from.label} to={home.to.label} />
            </figure>
          </section>
        )}

        <section className="mt-20 space-y-6">
          {prose('days_title', { title: true })}
          {prose('days')}
          <figure className="rounded-xl border border-white/10 bg-white/[0.02] p-4 font-sans space-y-3">
            <figcaption className="text-sm text-slate-300">Searches per day · drag or click to look at a day</figcaption>
            <DaysChart days={days} value={currentIndex} onChange={setDayIndex} />
            {currentDay && (
              <div className="grid gap-4 sm:grid-cols-[1fr_260px] items-center">
                <GlobeView
                  ref={dayGlobe}
                  compact
                  className="h-64 sm:h-72"
                  places={globePlaces}
                  threads={globeThreads}
                  trips={globeTrips}
                  focusDay={dayNumber(currentDay.date)}
                  focusOnly
                  describe={describe}
                  ariaLabel={`Routes searched on ${fmtDay(currentDay.date)}`}
                />
                <div className="space-y-2 text-sm">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Previous day"
                      disabled={currentIndex <= 0}
                      onClick={() => setDayIndex(currentIndex - 1)}
                      className="rounded-full border border-white/10 p-1 text-slate-300 hover:text-white disabled:opacity-30"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label="Next day"
                      disabled={currentIndex >= days.length - 1}
                      onClick={() => setDayIndex(currentIndex + 1)}
                      className="rounded-full border border-white/10 p-1 text-slate-300 hover:text-white disabled:opacity-30"
                    >
                      <ChevronRight size={16} />
                    </button>
                    {currentIndex !== busiestIndex && (
                      <button type="button" onClick={() => setDayIndex(null)} className="ml-auto text-xs text-slate-400 hover:text-slate-200">
                        Busiest day
                      </button>
                    )}
                  </div>
                  <div className="text-slate-100 font-medium">{fmtDay(currentDay.date)}</div>
                  <div className="text-slate-400">
                    {n(currentDay.searches)} search{currentDay.searches === 1 ? '' : 'es'}
                    {currentIndex === busiestIndex ? ' · your busiest day' : ''}
                  </div>
                  <ul className="space-y-0.5 text-slate-300">
                    {currentDay.routes.slice(0, 8).map((r) => {
                      const [a, b] = r.split('|');
                      return (
                        <li key={r}>
                          {placeById.get(a)?.label ?? a} ↔ {placeById.get(b)?.label ?? b}
                        </li>
                      );
                    })}
                    {currentDay.routes.length > 8 && <li className="text-slate-500">and {currentDay.routes.length - 8} more</li>}
                  </ul>
                </div>
              </div>
            )}
            {s.gap_days > 0 && s.gap_from && s.gap_to && (
              <p className="text-xs text-slate-400">
                Longest stretch without a search: {n(s.gap_days)} days, {fmtShort(s.gap_from)} to {fmtShort(s.gap_to)}.
              </p>
            )}
          </figure>
        </section>

        {prose('closing', { className: 'mt-20' })}

        <footer className="mt-20 border-t border-white/10 pt-6 font-sans text-xs text-slate-500 space-y-2">
          {prose('footer')}
          <p>
            {n(s.searches)} searches from Google Flights{data && data.views ? ` (and ${n(data.views)} viewed flights, not drawn)` : ''}
            {s.unplaced ? `; ${n(s.unplaced)} couldn't be placed on the map` : ''}. Trips taken are worked out from your check-ins, tracks,
            photos, location history and calendars
            {tripsData ? ` (${n(tripsData.sources.sightings)} sightings, ${n(tripsData.sources.calendar_events)} calendar events)` : ''}.
            {tripsError ? ` Couldn't work out trips: ${tripsError}.` : ''} Airports from OurAirports; map from Natural Earth. Inspired by
            misslivirose's{' '}
            <a href="https://github.com/misslivirose/flights" target="_blank" rel="noreferrer" className="underline underline-offset-2">
              flights
            </a>
            .
          </p>
        </footer>
      </article>
    </>,
  );
}
