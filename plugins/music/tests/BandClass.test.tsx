import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BandToy from '../ui/band/BandToy';
import { defaultCharacter } from '../band/state';
import { KITS } from '../band/catalog';
import type { BandMember, BandStats, BandView } from '../band/types';
import { ToyContext } from '../../../client/src/toyExport/ToyContext';
import { viewForExport } from '../ui/band/snapshot';
import { toys } from '../toys';

const getMock = vi.fn();
const patchMock = vi.fn();
const draftMock = vi.fn();
const segmentsMock = vi.fn();
const pickMock = vi.fn();
const addGuestMock = vi.fn();
const catalogMock = vi.fn();
vi.mock('../ui/band/api', () => ({
  bandApi: {
    get: () => getMock(),
    patchCharacter: (...a: unknown[]) => patchMock(...a),
    draft: (...a: unknown[]) => draftMock(...a),
    setSegments: (...a: unknown[]) => segmentsMock(...a),
    resetSegments: vi.fn(),
    pick: (...a: unknown[]) => pickMock(...a),
    addGuest: (...a: unknown[]) => addGuestMock(...a),
    setCatalog: (...a: unknown[]) => catalogMock(...a),
    patchGuest: vi.fn(),
    deleteGuest: vi.fn(),
    setTitle: vi.fn(async (b: object) => ({ title: null, subtitle: null, ...b })),
    job: vi.fn(async () => ({ id: 'j', status: 'completed' })),
    cancelJob: vi.fn(),
  },
}));

const stats = (artist: string, song: string): BandStats => ({
  plays: 120,
  hours: 6,
  songs: 30,
  artists: 9,
  days: 40,
  first_play: null,
  last_play: null,
  busiest_day: { date: '2019-03-02', plays: 31 },
  peak_hour: 22,
  top_songs: [{ song_key: `${song}|${artist}`, title: song, artists: [artist], album: null, plays: 14, art_id: null, preview: true, looked_up: true }],
  top_artists: [{ name: artist, plays: 60 }],
  top_albums: [],
  genres: [{ name: 'dream pop', plays: 50 }],
  new_artists: [{ name: artist, plays: 60 }],
});

const member = (id: string, from: string, to: string, kind: BandMember['kind'], name: string): BandMember => ({
  id,
  kind,
  from,
  to,
  stats: stats(`Artist ${id}`, `Song ${id}`),
  character: { ...defaultCharacter(id), name, ...(name ? { drafted_at: '2026-12-01T00:00:00Z' } : {}), sections: { who: `${name} hums in class.`, life: '', music: '', ending: '' } },
});

function view(over: Partial<BandView> = {}): BandView {
  return {
    state: { title: null, subtitle: null, segments: null, characters: {}, guests: [], catalog: {} },
    default_title: 'Room 2019',
    first_month: '2019-01',
    last_month: '2019-12',
    detected: [],
    custom_segments: false,
    members: [
      member('e-2019-01', '2019-01-01', '2019-04-30', 'era', 'Wren Hollis'),
      member('e-2019-05', '2019-05-01', '2019-07-31', 'interlude', ''),
      member('e-2019-08', '2019-08-01', '2019-12-31', 'era', ''),
    ],
    llm_configured: true,
    draft_job_id: null,
    ...over,
  };
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/toys/band/*" element={<BandToy />} />
      </Routes>
    </MemoryRouter>,
  );

describe('Band Class', () => {
  beforeEach(() => {
    getMock.mockResolvedValue(view());
    // Like the server: nested fields merge into the stored ones.
    patchMock.mockImplementation(async (_id: string, p: any) => {
      const c = { ...defaultCharacter('e-2019-01'), name: 'Wren Hollis' };
      return { ...c, ...p, scene: { ...c.scene, ...p.scene }, look: { ...c.look, ...p.look }, sections: { ...c.sections, ...p.sections } };
    });
    draftMock.mockResolvedValue({ job: { id: 'j1' } });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('seats each era with its name and months, and sends quiet stretches to the hallway', async () => {
    renderAt('/toys/band');
    expect(await screen.findByRole('heading', { name: 'Room 2019' })).toBeInTheDocument();
    const wren = screen.getByRole('link', { name: /Wren Hollis/ });
    // On the floor: the first name and the months, short; the link keeps the whole name.
    expect(wren).toHaveTextContent(/^Wren01\/19 - 04\/19$/);
    expect(wren).toHaveAccessibleName('Wren Hollis, Jan ’19 – Apr ’19');
    expect(screen.getByRole('link', { name: /Student 2/ })).toHaveTextContent('08/19 - 12/19');
    expect(screen.getByText('In the hallway')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Click to listen/ })).toBeInTheDocument();
    // One student isn't written yet.
    await userEvent.click(screen.getByRole('button', { name: 'Write 2 new' }));
    expect(draftMock).toHaveBeenCalledWith({ ids: undefined, onlyNew: true });
  });

  it('on a phone, puts Write, Edit and Export in a menu', async () => {
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 390, height: 760, top: 0, left: 0, right: 390, bottom: 760, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
    try {
      renderAt('/toys/band');
      const more = await screen.findByRole('button', { name: /More: write, edit, export/ });
      expect(screen.getByRole('link', { name: /Wren Hollis/ })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Edit', hidden: true })).not.toBeVisible();
      await userEvent.click(more);
      expect(screen.getByRole('button', { name: 'Edit' })).toBeVisible();
      await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
      // Choosing one closes the menu.
      await waitFor(() => expect(screen.getByRole('button', { name: 'Done editing', hidden: true })).not.toBeVisible());
    } finally {
      rect.mockRestore();
    }
  });

  it('shows no details card on hover', async () => {
    renderAt('/toys/band');
    const wren = await screen.findByRole('link', { name: /Wren Hollis/ });
    wren.focus();
    fireEvent.pointerEnter(wren, { pointerType: 'mouse' });
    expect(screen.queryByText('Mostly Artist e-2019-01 (60 plays)')).not.toBeInTheDocument();
  });

  it('starts listening at the first student, alone', async () => {
    const made: string[] = [];
    class QuietAudio {
      volume = 0;
      paused = true;
      loop = false;
      preload = '';
      constructor(public src: string) {
        made.push(src);
      }
      play() {
        this.paused = false;
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
      addEventListener() {}
    }
    vi.stubGlobal('Audio', QuietAudio);
    try {
      renderAt('/toys/band');
      await userEvent.click(await screen.findByRole('button', { name: /Click to listen/ }));
      await waitFor(() => expect(made).toHaveLength(1));
      expect(made[0]).toContain(new URLSearchParams({ song_key: 'Song e-2019-01|Artist e-2019-01' }).toString());
      await new Promise((r) => setTimeout(r, 300));
      expect(made).toHaveLength(1);
      await userEvent.click(screen.getByRole('button', { name: /Listening/ }));
    } finally {
      vi.unstubAllGlobals();
      localStorage.removeItem('wwp.band.sound');
    }
  });

  /** A stand-in <audio> that only records what it's asked to play. */
  const quietAudio = (made: { src: string; paused: boolean }[]) =>
    class QuietAudio {
      volume = 0;
      paused = true;
      loop = false;
      preload = '';
      currentTime = 5;
      duration = 30;
      constructor(public src: string) {
        made.push(this);
      }
      play() {
        this.paused = false;
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
      addEventListener() {}
    };

  it('on a student page, a song’s button pauses it when it’s playing, and another crossfades to its song', async () => {
    const two = view();
    const wren = two.members[0];
    wren.stats.top_songs = [
      wren.stats.top_songs[0],
      { ...wren.stats.top_songs[0], song_key: 'Other|Artist e-2019-01', title: 'Other' },
    ];
    getMock.mockResolvedValue(two);
    const made: { src: string; paused: boolean }[] = [];
    vi.stubGlobal('Audio', quietAudio(made));
    try {
      renderAt('/toys/band/e-2019-01');
      // Sound off: a play button turns it on, starting at that song.
      await userEvent.click(await screen.findByRole('button', { name: 'Play a preview of Other' }));
      expect(screen.getByRole('button', { name: /Their mix/ })).toBeInTheDocument();
      expect(made.at(-1)!.src).toContain('song_key=Other');
      expect(await screen.findByRole('button', { name: 'Pause Other' })).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Pause Other' }));
      expect(made.at(-1)!.paused).toBe(true);
      await userEvent.click(await screen.findByRole('button', { name: 'Carry on with Other' }));
      expect(made.at(-1)!.paused).toBe(false);
      // Another song: it starts, and its button becomes the pause.
      await userEvent.click(screen.getByRole('button', { name: 'Play a preview of Song e-2019-01' }));
      expect(made.at(-1)!.src).toContain('song_key=Song+e-2019-01');
      expect(await screen.findByRole('button', { name: 'Pause Song e-2019-01' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Play a preview of Other' })).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
      localStorage.removeItem('wwp.band.sound');
    }
  });

  it('opening a student from the classroom keeps their song playing, where it was', async () => {
    const made: { src: string; paused: boolean }[] = [];
    vi.stubGlobal('Audio', quietAudio(made));
    try {
      renderAt('/toys/band');
      await userEvent.click(await screen.findByRole('button', { name: /Click to listen/ }));
      await waitFor(() => expect(made).toHaveLength(1));
      await new Promise((r) => setTimeout(r, 200)); // heard
      await userEvent.click(screen.getByRole('link', { name: /Wren Hollis/ }));
      expect(await screen.findByText('Wren Hollis hums in class.')).toBeInTheDocument();
      // No new song, the same one still going, and its button is the pause.
      expect(await screen.findByRole('button', { name: 'Pause Song e-2019-01' })).toBeInTheDocument();
      expect(made).toHaveLength(1);
      expect(made[0].paused).toBe(false);
    } finally {
      vi.unstubAllGlobals();
      localStorage.removeItem('wwp.band.sound');
    }
  });

  it('opens a student page: story, songs with play buttons, and the margin note', async () => {
    renderAt('/toys/band/e-2019-01');
    expect(await screen.findByText('Wren Hollis')).toBeInTheDocument();
    expect(screen.getByText('Wren Hollis hums in class.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play a preview of Song e-2019-01' })).toBeInTheDocument();
    // Songs, artists, genres and the busiest day open their pages in the app.
    expect(screen.getByRole('link', { name: 'Song e-2019-01' })).toHaveAttribute('href', '/music/song?key=Song+e-2019-01%7CArtist+e-2019-01');
    expect(screen.getAllByRole('link', { name: 'Artist e-2019-01' })[0]).toHaveAttribute('href', '/music/artist?name=Artist+e-2019-01');
    expect(screen.getByRole('link', { name: 'dream pop' })).toHaveAttribute('href', '/music/genre?name=dream+pop');
    expect(screen.getByRole('link', { name: /Mar 2, 2019/ })).toHaveAttribute('href', '/summary/2019-03-02');
    const note = screen.getByRole('textbox', { name: 'Margin note' });
    await userEvent.type(note, 'Our first flat.');
    note.blur();
    await waitFor(() => expect(patchMock).toHaveBeenCalledWith('e-2019-01', { note: 'Our first flat.' }));
  });

  it('edits in place and redrafts one section on request', async () => {
    renderAt('/toys/band/e-2019-01');
    await screen.findByText('Wren Hollis');
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const name = screen.getByDisplayValue('Wren Hollis');
    await userEvent.clear(name);
    await userEvent.type(name, 'Juniper Vale');
    name.blur();
    await waitFor(() => expect(patchMock).toHaveBeenCalledWith('e-2019-01', { name: 'Juniper Vale' }));
    await userEvent.click(screen.getAllByRole('button', { name: /redraft/ })[0]);
    expect(draftMock).toHaveBeenCalledWith({ ids: ['e-2019-01'], fields: ['who'], force: true });
    await userEvent.selectOptions(screen.getByLabelText('Room'), 'lighthouse');
    expect(patchMock).toHaveBeenCalledWith('e-2019-01', { scene: { kit: 'lighthouse' } });
  });

  it('picks any part of a look, and up to two more accessories', async () => {
    renderAt('/toys/band/e-2019-01');
    await screen.findByText('Wren Hollis');
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    await userEvent.selectOptions(screen.getByLabelText('Body type'), 'round');
    expect(patchMock).toHaveBeenCalledWith('e-2019-01', { look: { build: 'round' } });
    await userEvent.selectOptions(screen.getByLabelText('Design'), 'custom');
    expect(patchMock).toHaveBeenCalledWith('e-2019-01', { look: { model: 'custom' } });
    await userEvent.click(screen.getByRole('button', { name: 'Freckles' }));
    expect(patchMock).toHaveBeenCalledWith('e-2019-01', { look: { extras: ['freckles'] } });
  });

  it('restyles the class from the edit tools, once confirmed', async () => {
    renderAt('/toys/band');
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    await userEvent.click(screen.getByRole('button', { name: 'Restyle the class' }));
    expect(draftMock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Restyle' }));
    expect(draftMock).toHaveBeenCalledWith({ fields: ['look'] });
  });

  it('asks for the LLM when there is none, and says when there is no music', async () => {
    getMock.mockResolvedValue(view({ llm_configured: false }));
    renderAt('/toys/band');
    expect(await screen.findByRole('link', { name: 'Set up the LLM to write the class' })).toHaveAttribute('href', '/data?tab=connection:llm');
    cleanup();
    getMock.mockResolvedValue(view({ members: [], first_month: null, last_month: null }));
    renderAt('/toys/band');
    expect(await screen.findByText('No music yet, so nobody has enrolled.')).toBeInTheDocument();
  });

  it('adds a guest from songs played in an era, then has the LLM write them', async () => {
    pickMock.mockResolvedValue({
      songs: [{ song_key: 'tide|lumen', title: 'Tide', artist: 'Lumen', plays: 9 }],
      artists: [{ name: 'Lumen', plays: 12 }],
    });
    const guest = { ...member('g-abc', '2019-01-01', '2019-04-30', 'guest', ''), guest: { id: 'g-abc', from: '2019-01-01', to: '2019-04-30', songs: ['tide|lumen'], artists: [] } };
    addGuestMock.mockResolvedValue({ id: 'g-abc', view: view({ members: [...view().members, guest] }) });
    renderAt('/toys/band');
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add a guest performer' }));
    await waitFor(() => expect(pickMock).toHaveBeenCalledWith('2019-01-01', '2019-04-30', ''));
    const add = screen.getByRole('button', { name: 'Add guest' });
    expect(add).toBeDisabled();
    await userEvent.click(await screen.findByRole('checkbox', { name: /Tide/ }));
    await userEvent.click(add);
    expect(addGuestMock).toHaveBeenCalledWith({ from: '2019-01-01', to: '2019-04-30', songs: ['tide|lumen'], artists: [] });
    await waitFor(() => expect(draftMock).toHaveBeenCalledWith({ ids: ['g-abc'] }));
    expect(await screen.findByText('Guest performers')).toBeInTheDocument();
  });

  it('switches a kit off for the LLM and renames another', async () => {
    catalogMock.mockImplementation(async (catalog: object) => ({ catalog }));
    renderAt('/toys/band');
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    await userEvent.click(screen.getByRole('button', { name: /Kits/ }));
    expect(screen.getByText(`${KITS.length} of ${KITS.length} on for the LLM. You can still pick any of them by hand on a student’s page.`)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Let the LLM choose Beach' }));
    expect(catalogMock).toHaveBeenLastCalledWith({ kits: { beach: { off: true } } });
    await userEvent.click(screen.getByRole('tab', { name: 'Instruments' }));
    const name = screen.getByRole('textbox', { name: 'Name for Flute' });
    await userEvent.type(name, 'Recorder');
    name.blur();
    await waitFor(() => expect(catalogMock).toHaveBeenLastCalledWith({ kits: { beach: { off: true } }, instruments: { flute: { label: 'Recorder' } } }));
  });

  it('mutes and unmutes with the M key, but not while typing', async () => {
    class QuietAudio {
      volume = 0;
      paused = true;
      loop = false;
      preload = '';
      src = '';
      play() {
        this.paused = false;
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
      addEventListener() {}
    }
    vi.stubGlobal('Audio', QuietAudio);
    try {
      renderAt('/toys/band/e-2019-01');
      await screen.findByRole('button', { name: /Click to listen/ });
      await userEvent.keyboard('m');
      expect(screen.getByRole('button', { name: /Their mix/ })).toHaveAttribute('aria-pressed', 'true');
      await userEvent.click(screen.getByRole('textbox', { name: 'Margin note' }));
      await userEvent.keyboard('m');
      expect(screen.getByRole('button', { name: /Their mix/ })).toHaveAttribute('aria-pressed', 'true');
      (document.activeElement as HTMLElement).blur();
      await userEvent.keyboard('M');
      expect(screen.getByRole('button', { name: /Click to listen/ })).toHaveAttribute('aria-pressed', 'false');
    } finally {
      vi.unstubAllGlobals();
      localStorage.removeItem('wwp.band.sound');
    }
  });

  it('has a volume slider at half, shared by the classroom and a student’s page', async () => {
    localStorage.removeItem('wwp.band.volume');
    renderAt('/toys/band');
    const slider = await screen.findByRole('slider', { name: 'Volume' });
    expect(slider).toHaveValue('50');
    fireEvent.change(slider, { target: { value: '30' } });
    expect(screen.getByText('30%')).toBeInTheDocument();
    cleanup();
    renderAt('/toys/band/e-2019-01');
    expect(await screen.findByRole('slider', { name: 'Volume' })).toHaveValue('30');
    expect(screen.getByRole('button', { name: /Click to listen/ })).toBeInTheDocument();
    localStorage.removeItem('wwp.band.volume');
  });

  it('on a touch screen, the first tap on a student picks them and the second opens them', async () => {
    renderAt('/toys/band');
    const wren = await screen.findByRole('link', { name: /Wren Hollis/ });
    fireEvent.pointerDown(wren, { pointerType: 'touch', clientX: 5, clientY: 5 });
    fireEvent.click(wren);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByRole('heading', { name: 'Room 2019' })).toBeInTheDocument();
    expect(screen.queryByText('Wren Hollis hums in class.')).not.toBeInTheDocument();
    fireEvent.pointerDown(wren, { pointerType: 'touch', clientX: 5, clientY: 5 });
    fireEvent.click(wren);
    expect(await screen.findByText('Wren Hollis hums in class.')).toBeInTheDocument();
  });
});

describe('Band Class, exported', () => {
  beforeEach(() => {
    getMock.mockResolvedValue(view());
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    delete window.__WWW_TOY_EXPORT__;
  });

  const exported = () => {
    window.__WWW_TOY_EXPORT__ = {
      bundle: { v: 1, toy: 'band', path: '/toys/band', title: 'Band Class', exportedAt: '2026-12-21T12:00:00Z', responses: {}, assets: {}, aliases: {}, extra: {} },
      assetUrl: () => undefined,
    };
  };
  const inApp = (path: string) =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <ToyContext.Provider value={toys[0]}>
          <Routes>
            <Route path="/toys/band/*" element={<BandToy />} />
          </Routes>
        </ToyContext.Provider>
      </MemoryRouter>,
    );

  it('offers Export on the classroom only', async () => {
    inApp('/toys/band');
    expect(await screen.findByRole('button', { name: 'Export' })).toBeInTheDocument();
    cleanup();
    inApp('/toys/band/e-2019-01');
    expect(await screen.findByText('Wren Hollis')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Export' })).not.toBeInTheDocument();
  });

  it('is read-only: no editing, writing or exporting, and says where it came from', async () => {
    exported();
    renderAt('/toys/band');
    expect(await screen.findByRole('heading', { name: 'Room 2019' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Click to listen/ })).toBeInTheDocument();
    for (const name of [/Edit/, /Write/, /Export/]) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    const line = screen.getByText(/^made with/);
    expect(line).toHaveTextContent('made with WhereWeWere · exported Dec 21, 2026 · inspired by misslivirose’s band');
    expect(screen.getByRole('link', { name: 'WhereWeWere' })).toHaveAttribute('href', 'https://github.com/zfox23/WhereWeWere');
    expect(screen.getByRole('link', { name: 'band' })).toHaveAttribute('href', 'https://github.com/misslivirose/band');
    expect(screen.queryByText(/Each student is an era/)).not.toBeInTheDocument();
  });

  it('shows a student’s margin note as text, and no links into the app', async () => {
    exported();
    const v = view();
    v.members[0].character.note = 'Our first flat.';
    getMock.mockResolvedValue(v);
    renderAt('/toys/band/e-2019-01');
    expect(await screen.findByText('Our first flat.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByText(/These months on Home/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit|Redraft|Write/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play a preview of Song e-2019-01' })).toBeInTheDocument();
  });

  it('leaves out an empty margin note', async () => {
    exported();
    renderAt('/toys/band/e-2019-08');
    expect(await screen.findByText(/Student 2 of 2/)).toBeInTheDocument();
    expect(screen.queryByText(/Margin note/)).not.toBeInTheDocument();
  });

  it('keeps previews only for the songs carried, and no job or draft errors', () => {
    const v = view({ draft_job_id: 'j9' });
    v.members[0].character.draft_error = 'timed out';
    v.members[0].stats.top_songs.push({ ...v.members[0].stats.top_songs[0], song_key: 'Other|Someone', title: 'Other' });
    const out = viewForExport(v, new Set(['Song e-2019-01|Artist e-2019-01']));
    expect(out.draft_job_id).toBeNull();
    expect(out.members[0].character.draft_error).toBeNull();
    expect(out.members[0].stats.top_songs.map((s) => s.preview)).toEqual([true, false]);
    expect(out.members[2].stats.top_songs[0].preview).toBe(false);
    // The class it came from is untouched.
    expect(v.members[0].stats.top_songs[1].preview).toBe(true);
  });
});
