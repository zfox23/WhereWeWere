import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { PluginToy } from 'wwp-shared';
import { allToys } from '../src/plugins/registry';
import { ToyGate } from '../src/toyNeeds/ToyGate';
import { sourceLink } from '../src/toyNeeds/needs';
import { toysUsing } from '../src/toyNeeds/usedBy';
import { ToyFeeds } from '../src/toyNeeds/ToyFeeds';
import DataToys from '../src/pages/toys/DataToys';

const flights = allToys().find((t) => t.id === 'flights')!;
const band = allToys().find((t) => t.id === 'band')!;

const NO_FLIGHTS = {
  searches: { met: false, summary: 'None yet', level: { value: 0, min: 1, ideal: 100, unit: 'searches' } },
  'location-history': { met: true, summary: '12,000 points, Jan 2020 – Mar 2024' },
  checkins: { met: false, summary: 'None yet' },
  photos: { met: false, summary: 'Not connected' },
  tracks: { met: false, summary: 'None yet' },
  calendar: { met: false, summary: 'No calendars connected' },
  places: { met: false, summary: 'Nothing to place yet' },
};
const BAND_PARTLY = {
  plays: { met: true, summary: '9,000 plays over 30 months', level: { value: 30, min: 2, ideal: 24, unit: 'months' } },
  llm: { met: false, summary: 'Not connected' },
  places: { met: true, summary: '40 check-ins' },
  moods: { met: false, summary: 'None yet' },
  notes: { met: true, summary: '3 notes' },
  calendar: { met: true, summary: '1 calendar, 20 events' },
  media: { met: false, summary: 'None yet' },
  movement: { met: true, summary: '5 tracks, 0 workouts' },
  searches: { met: false, summary: 'None yet' },
  genres: { met: true, summary: '80% of plays have genres' },
  art: { met: true, summary: '10 of 12 albums have art' },
  previews: { met: false, summary: 'Found as you listen' },
};

function mockApi(responses: Record<string, unknown>, failing: string[] = []) {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input).replace(/^\/api\/v1/, '').split('?')[0];
    if (failing.includes(url)) return new Response(JSON.stringify({ error: 'x' }), { status: 500 });
    if (url in responses) return new Response(JSON.stringify(responses[url]), { status: 200 });
    return new Response(JSON.stringify({}), { status: 200 });
  }));
}

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname}</div>;
}

function renderToy(toy: PluginToy, path = toy.path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={`${toy.path}/*`} element={<ToyGate toy={toy}><div>THE TOY</div></ToyGate>} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('toy manifests', () => {
  it('declare a required need and sources that exist on the Data page', () => {
    for (const toy of [flights, band]) {
      const needs = toy.needs ?? [];
      expect(needs.some((n) => n.tier === 'required'), toy.id).toBe(true);
      expect(new Set(needs.map((n) => n.id)).size, toy.id).toBe(needs.length);
      for (const n of needs) {
        if (n.tier === 'automatic') expect(n.sources, `${toy.id}/${n.id}`).toEqual([]);
        else expect(n.sources.length, `${toy.id}/${n.id}`).toBeGreaterThan(0);
        for (const s of n.sources) expect(sourceLink(s), `${toy.id}/${n.id}: ${s}`).not.toBeNull();
      }
    }
  });

  it('tells the Data page which toys each section feeds', () => {
    expect(toysUsing('import:google_activity').map((t) => t.id).sort()).toEqual(['band', 'flights']);
    expect(toysUsing('import:music').map((t) => t.id)).toEqual(['band']);
    expect(toysUsing('connection:calendars').map((t) => t.id).sort()).toEqual(['band', 'flights']);
    expect(toysUsing('connection:mealie')).toEqual([]);
  });
});

describe('ToyGate', () => {
  it('shows what a toy is made from instead of the toy when a required need is missing', async () => {
    mockApi({ '/toys/flights/needs': NO_FLIGHTS });
    renderToy(flights);
    expect(await screen.findByRole('heading', { name: 'What Flights is made from' })).toBeInTheDocument();
    expect(screen.queryByText('THE TOY')).not.toBeInTheDocument();
    expect(screen.getByText(/Before it can start, Flights needs: Google Flights searches/)).toBeInTheDocument();

    const needs = screen.getByRole('region', { name: 'Needs' });
    expect(needs).toHaveTextContent('Google Takeout › My Activity › Flights');
    expect(within(needs).getByRole('link', { name: 'Data › Import › Google Activity › Google Flights activity' }))
      .toHaveAttribute('href', '/data?tab=import:google_activity');
    expect(within(needs).getByRole('meter', { name: '0 of 100 searches' })).toBeInTheDocument();

    const better = screen.getByRole('region', { name: 'Better with' });
    expect(better).toHaveTextContent('12,000 points, Jan 2020 – Mar 2024');
    expect(screen.getByRole('region', { name: 'Best with' })).toHaveTextContent('Not connected');
    expect(screen.getByRole('region', { name: 'Looked up automatically' })).toHaveTextContent('Places on the globe');
    expect(screen.getByText('Drop your exports here to bring Flights to life')).toBeInTheDocument();
  });

  it('shows the toy with a chip that opens the list when it could be better', async () => {
    mockApi({ '/toys/band/needs': BAND_PARTLY });
    renderToy(band);
    expect(await screen.findByText('THE TOY')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Better with 4 more sources' }));
    const dialog = screen.getByRole('dialog', { name: 'What Band Class is made from' });
    expect(within(dialog).getByRole('region', { name: 'Better with' })).toHaveTextContent('An LLM');
    expect(within(dialog).getByRole('link', { name: 'Data › Connections › LLM' })).toHaveAttribute('href', '/data?tab=connection:llm');
  });

  it('keeps the chip to the toy\'s landing page', async () => {
    mockApi({ '/toys/band/needs': BAND_PARTLY });
    renderToy(band, '/toys/band/some-student');
    expect(await screen.findByText('THE TOY')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Better with/ })).not.toBeInTheDocument();
  });

  it('lets pages that need none of it through, without the required data', async () => {
    const none = { ...BAND_PARTLY, plays: { met: false, summary: 'None yet', level: { value: 0, min: 2, ideal: 24, unit: 'months' } } };
    mockApi({ '/toys/band/needs': none });
    renderToy(band, '/toys/band/camp/abc');
    expect(await screen.findByText('THE TOY')).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByText('THE TOY')).toBeInTheDocument();
    cleanup();
    renderToy(band, '/toys/band/e-2019-01');
    expect(await screen.findByText(/What Band Class is made from/)).toBeInTheDocument();
  });

  it('never blocks a toy when the check fails', async () => {
    mockApi({}, ['/toys/flights/needs']);
    renderToy(flights);
    expect(await screen.findByText('THE TOY')).toBeInTheDocument();
  });

  it('imports a dropped file the toy uses right on the toy, and sends others to Data', async () => {
    mockApi({
      '/toys/flights/needs': NO_FLIGHTS,
      '/google-activity/summary': { products: [] },
      '/google-activity/import/preview': {
        filename: 'MyActivity.html', bytes: 10, files: ['MyActivity.html'], time_label: null, export_timezone: 'UTC',
        existing_archive_note_id: null, total: 0, selected: 0, duplicate_count: 0, fallback_count: 0, error_count: 0,
        counts: { searches: 0, views: 0 }, rows: [],
      },
    });
    renderToy(flights);
    const [input] = await screen.findAllByLabelText('Choose files to import');
    const html = '<html><body><div class="outer-cell mdl-cell"><p>Flights</p></div></body></html>';
    await userEvent.setup({ applyAccept: false }).upload(input, [
      new File([html], 'MyActivity.html', { type: 'text/html' }),
      new File(['full_date,date,weekday,time,mood,activities,note_title,note\n'], 'daylio.csv'),
    ]);
    expect(await screen.findByRole('status')).toHaveTextContent('Importing: Google Activity › Google Flights activity');
    expect(screen.getByText(/daylio\.csv isn't used by Flights/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Import on the Data page/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/data');
  });
});

describe('Data Toys gallery and Data page', () => {
  it('shows each toy\'s readiness on its card', async () => {
    mockApi({ '/toys/flights/needs': NO_FLIGHTS, '/toys/band/needs': BAND_PARTLY });
    render(<MemoryRouter><DataToys /></MemoryRouter>);
    expect(await screen.findByTestId('toy-readiness-flights')).toHaveTextContent('Needs: Google Flights searches');
    expect(await screen.findByTestId('toy-readiness-band')).toHaveTextContent('Ready · better with 4 more');
  });

  it('says which toys a Data section feeds', () => {
    render(<MemoryRouter><ToyFeeds tab="connection:calendars" /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Flights' })).toHaveAttribute('href', '/toys/flights');
    expect(screen.getByRole('link', { name: 'Flights' })).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link', { name: 'Band Class' })).toHaveAttribute('href', '/toys/band');
  });
});
