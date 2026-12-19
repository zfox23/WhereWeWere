import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Home from '../../src/pages/Home';

const timelineListMock = vi.fn();
const photosAroundMock = vi.fn();
const theirPhotosMock = vi.fn();
const ownPhotosMock = vi.fn();
const myPhotosOnTheirsMock = vi.fn();

const OWNER = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', username: 'sam', display_name: null };
const share = {
  id: 'share-1',
  owner: OWNER,
  all_types: false,
  checkin_types: ['mood'],
  share_immich: true,
  show_checkins: true,
  show_photos: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

vi.mock('../../src/contexts/AuthContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/contexts/AuthContext')>();
  return { ...actual, useAuth: () => ({ user: { id: 'me-id', username: 'me' } }) };
});

vi.mock('../../src/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/client')>();
  return {
    ...actual,
    timeline: { ...actual.timeline, list: (...args: unknown[]) => timelineListMock(...args) },
    settings: { ...actual.settings, get: () => Promise.resolve({ immich_url: 'http://my-immich' }), update: () => Promise.resolve({}) },
    musicListening: { around: () => Promise.resolve({}) },
    weather: { forDates: () => Promise.resolve({ days: {} }) },
    immich: { ...actual.immich, photosForCheckins: (...args: unknown[]) => ownPhotosMock(...args) },
    sharing: {
      ...actual.sharing,
      list: () => Promise.resolve({ outgoing: [], incoming: [share] }),
      photosAround: (...args: unknown[]) => photosAroundMock(...args),
      photosForCheckins: (...args: unknown[]) => theirPhotosMock(...args),
      photosMine: (...args: unknown[]) => myPhotosOnTheirsMock(...args),
    },
  };
});
vi.mock('../../src/plugins/api', () => ({
  plugins: { settings: { get: () => Promise.resolve({}) } },
}));

const MINE = '11111111-1111-4111-8111-111111111111';
const THEIRS = '22222222-2222-4222-8222-222222222222';
const mood = (id: string, userId: string, at: string) => ({
  type: 'mood',
  id,
  user_id: userId,
  checked_in_at: at,
  created_at: at,
  timezone: 'UTC',
  mood: 4,
  notes: null,
  activities: [],
});

beforeEach(() => {
  myPhotosOnTheirsMock.mockResolvedValue({});
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  }));
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('Home with shared data', () => {
  it("asks for the sharer's check-ins, marks them, and mixes in their photos", async () => {
    timelineListMock.mockResolvedValue([
      mood(MINE, 'me-id', '2024-05-01T12:00:00Z'),
      mood(THEIRS, OWNER.id, '2024-05-01T11:00:00Z'),
    ]);
    ownPhotosMock.mockResolvedValue({ [MINE]: [] });
    photosAroundMock.mockResolvedValue({
      [MINE]: [{ id: '33333333-3333-4333-8333-333333333333', thumbhash: null, originalFileName: 'near-me.jpg' }],
    });
    theirPhotosMock.mockResolvedValue({ [THEIRS]: [] });

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="*" element={<Home />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => expect(timelineListMock).toHaveBeenCalled());
    expect(timelineListMock.mock.calls[0][0]).toMatchObject({ users: `me,${OWNER.id}` });

    const theirCard = await waitFor(() => {
      const el = document.querySelector(`[data-timeline-id="${THEIRS}"]`) as HTMLElement | null;
      expect(el).toBeTruthy();
      return el!;
    });
    expect(within(theirCard).getAllByRole('img', { name: 'Shared by sam' }).length).toBeGreaterThan(0);
    const myCard = document.querySelector(`[data-timeline-id="${MINE}"]`) as HTMLElement;
    // Their photo taken around my check-in shows on mine, with their dot.
    await waitFor(() => expect(within(myCard).getByAltText('near-me.jpg')).toBeTruthy());
    expect(within(myCard).getAllByRole('img', { name: 'Shared by sam' }).length).toBe(1);

    expect(photosAroundMock).toHaveBeenCalledWith(OWNER.id, [MINE]);
    expect(theirPhotosMock).toHaveBeenCalledWith(OWNER.id, [THEIRS]);
    // My own Immich is only asked about my own check-ins.
    expect(ownPhotosMock).toHaveBeenCalledWith([MINE]);
  });

  it('hides your own check-ins from the URL and puts your photos on their cards, marked as yours', async () => {
    timelineListMock.mockResolvedValue([mood(THEIRS, OWNER.id, '2024-05-01T11:00:00Z')]);
    theirPhotosMock.mockResolvedValue({ [THEIRS]: [] });
    myPhotosOnTheirsMock.mockResolvedValue({
      [THEIRS]: [{ id: '44444444-4444-4444-8444-444444444444', thumbhash: null, originalFileName: 'mine-with-sam.jpg' }],
    });
    render(
      <MemoryRouter initialEntries={['/?hide=me.checkins']}>
        <Routes>
          <Route path="*" element={<Home />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(timelineListMock).toHaveBeenCalled());
    // Only theirs is asked for.
    expect(timelineListMock.mock.calls[0][0]).toMatchObject({ users: OWNER.id });
    const theirCard = await waitFor(() => {
      const el = document.querySelector(`[data-timeline-id="${THEIRS}"]`) as HTMLElement | null;
      expect(el).toBeTruthy();
      return el!;
    });
    await waitFor(() => expect(within(theirCard).getByAltText('mine-with-sam.jpg')).toBeTruthy());
    expect(within(theirCard).getAllByRole('img', { name: 'Yours' })).toHaveLength(1);
    expect(myPhotosOnTheirsMock).toHaveBeenCalledWith(OWNER.id, [THEIRS]);
    // Counts as a filter, with a pill.
    expect(screen.getByText('Hiding your check-ins')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Your check-ins' })[0].getAttribute('aria-pressed')).toBe('false');
  });

  it('loads nothing when everyone\'s check-ins are hidden', async () => {
    timelineListMock.mockResolvedValue([]);
    render(
      <MemoryRouter initialEntries={[`/?hide=me.checkins,${OWNER.id}.checkins`]}>
        <Routes>
          <Route path="*" element={<Home />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Hiding your check-ins')).toBeTruthy();
    expect(screen.getByText("Hiding sam's check-ins")).toBeTruthy();
    expect(timelineListMock).not.toHaveBeenCalled();
  });

  it('switches in the filter sheet change the URL, not your saved settings', async () => {
    timelineListMock.mockResolvedValue([]);
    const setViewSpy = vi.fn();
    const { default: userEvent } = await import('@testing-library/user-event');
    const { sharing } = await import('../../src/api/client');
    (sharing as unknown as { setView: unknown }).setView = setViewSpy;
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="*" element={<Home />} />
        </Routes>
      </MemoryRouter>,
    );
    const [photos] = await screen.findAllByRole('button', { name: "sam's photos" });
    await userEvent.click(photos);
    expect(await screen.findByText("Hiding sam's photos")).toBeTruthy();
    expect(screen.getAllByRole('button', { name: "sam's photos" })[0].getAttribute('aria-pressed')).toBe('false');
    expect(setViewSpy).not.toHaveBeenCalled();
  });

  it('shows the "Shared with me" filter section', async () => {
    timelineListMock.mockResolvedValue([]);
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="*" element={<Home />} />
        </Routes>
      </MemoryRouter>,
    );
    expect((await screen.findAllByRole('button', { name: "sam's check-ins" })).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: "sam's photos" })[0].getAttribute('aria-pressed')).toBe('true');
  });

  it('shows a photo that is also in your own Immich once, as theirs', async () => {
    const SAME = { id: '33333333-3333-4333-8333-333333333333', thumbhash: null, originalFileName: 'both.jpg' };
    timelineListMock.mockResolvedValue([mood(MINE, 'me-id', '2024-05-01T12:00:00Z')]);
    // Immich partner sharing: your own search returns their photo too.
    // (jsdom gives the strip no width, so it shows only its first photo: yours
    // would be first, without their dot, if it weren't left out.)
    ownPhotosMock.mockResolvedValue({ [MINE]: [SAME] });
    photosAroundMock.mockResolvedValue({ [MINE]: [SAME] });
    theirPhotosMock.mockResolvedValue({});
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="*" element={<Home />} />
        </Routes>
      </MemoryRouter>,
    );
    const card = await waitFor(() => {
      const el = document.querySelector(`[data-timeline-id="${MINE}"]`) as HTMLElement | null;
      expect(el).toBeTruthy();
      return el!;
    });
    await waitFor(() => expect(within(card).getAllByRole('img', { name: 'Shared by sam' })).toHaveLength(1));
    expect(within(card).getAllByAltText('both.jpg')).toHaveLength(1);
  });
});
