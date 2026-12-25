/** WhereWeWere as Band Class's host: the package is tested in its own repo; this is the join. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../../../client/src/App';
import { ToyContext } from '../../../client/src/toyExport/ToyContext';
import BandClass, { snapshot } from '../ui/bandHost';
import { toys } from '../toys';
import { Route, Routes } from 'react-router-dom';

const stats = {
  plays: 9, hours: 1, songs: 1, artists: 1, days: 1, first_play: null, last_play: null, busiest_day: null, peak_hour: null,
  top_songs: [{ song_key: 'song|one', title: 'Song', artists: ['Someone'], album: 'LP', album_ref: 'lp', plays: 9, art_id: null, preview: false, looked_up: true }],
  top_artists: [], top_albums: [], genres: [], new_artists: [],
};
const character = { name: 'Wren Hollis', title: '', instrument: 'drums', look: { extras: [], colours: {}, form: 'person' }, scene: { kit: 'cabin', modifiers: [] }, rounds: { haunts: [], company: [], held: null, edited: false }, moods: [], headings: {}, details: [], blurb: '', highlights: [], data: '', sections: { who: 'Hums.', life: '', music: '', ending: '' }, note: '', captions: [], told: [], interview: null, mix: [], edited: [], drafted_at: null, draft_error: null };
const klass = (over: object = {}) => ({
  access: 'owner', owner: { id: 'me', handle: 'me', name: 'Me' }, stories: true, others: 0,
  state: { title: null, subtitle: null, segments: null, characters: {}, guests: [], cast: [], cast_only: false, open_notes: false, catalog: {}, lore: null },
  default_title: 'Room 2019', first_month: null, last_month: null, detected: [], custom_segments: false,
  members: [{ id: 'e-1', kind: 'era', from: '2019-01-01', to: '2019-06-30', stats, character }],
  llm_configured: true, draft_job_id: null, ...over,
});

function answer(responses: Record<string, unknown>) {
  const asked: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    asked.push(url);
    return url in responses ? new Response(JSON.stringify(responses[url]), { status: 200 }) : new Response('{"error":"no"}', { status: 404 });
  }));
  return asked;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Band Class in WhereWeWere', () => {
  it('asks our server, links into our pages and offers our Export', async () => {
    answer({ '/api/v1/music/band': klass(), '/api/v1/music/band/notes/me': [] });
    const at = (path: string) =>
      render(
        <MemoryRouter initialEntries={[path]}>
          <ToyContext.Provider value={toys[0]}>
            <Routes>
              <Route path="/toys/band/*" element={<BandClass />} />
            </Routes>
          </ToyContext.Provider>
        </MemoryRouter>,
      );
    at('/toys/band');
    expect(await screen.findByRole('heading', { name: 'Room 2019' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Band Camp/ })).toHaveAttribute('href', '/toys/band/camp');
    cleanup();
    at('/toys/band/e-1');
    expect(await screen.findByRole('link', { name: 'Song' })).toHaveAttribute('href', '/music/song?key=song%7Cone');
    expect(screen.getByRole('link', { name: 'Someone' })).toHaveAttribute('href', '/music/artist?name=Someone');
    expect(screen.getByTitle(/Open these months in Home/)).toHaveAttribute('href', '/?from=2019-01-01&to=2019-06-30');
  });

  it('opens a shared link without signing in, or even asking who it is', async () => {
    const asked = answer({ '/api/v1/music/band-open/tok': klass({ access: 'link', owner: { id: '', handle: '', name: 'Zed' }, others: 3 }) });
    render(
      <MemoryRouter initialEntries={['/room/tok']}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/3 other musicians are here/, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/toys/band/people');
    expect(asked.every((u) => u.startsWith('/api/v1/music/band-open/'))).toBe(true);
  });

  it('exports by the paths the exported page will ask for', async () => {
    const responded: string[] = [];
    await snapshot({
      get: async (path: string) => {
        expect(path).toBe('/music/band');
        return klass() as never;
      },
      respond: (path: string) => void responded.push(path),
      asset: async () => false,
      alias: () => {},
      extra: () => {},
      progress: () => {},
      choice: () => false,
      picture: () => {},
      json: async () => null,
    });
    expect(responded).toEqual(['/music/band']);
  });
});
