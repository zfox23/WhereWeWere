import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SceneOptions } from '../../../src/pages/timeline3d/scene/TimelineScene';

const { timelineListMock, proximityMock, dayPhotosMock, myDayPhotosMock, sceneInstances, FakeScene } = vi.hoisted(() => {
  const instances: { opts: SceneOptions; items: unknown[]; lanes: unknown[]; groups: unknown[]; zoomBy: ReturnType<typeof vi.fn>; goNow: ReturnType<typeof vi.fn> }[] = [];
  class Fake {
    opts: SceneOptions;
    items: unknown[] = [];
    lanes: unknown[] = [];
    zoomBy = vi.fn();
    goNow = vi.fn();
    goTo = vi.fn();
    scrollBy = vi.fn();
    setDrift = vi.fn();
    setPrivate = vi.fn();
    dispose = vi.fn();
    constructor(_host: HTMLElement, opts: SceneOptions) {
      this.opts = opts;
      instances.push(this);
    }
    groups: unknown[] = [];
    setLanes(l: unknown[], g: unknown[] = []) {
      this.lanes = l;
      this.groups = g;
    }
    setGroupPhotos = vi.fn();
    setGroupPhotosVisible = vi.fn();
    setItems(i: unknown[]) {
      this.items = i;
    }
    setExtras() {}
    setEnergy = vi.fn();
    setSkyConditions = vi.fn();
    setPhotos = vi.fn();
    setPhotosVisible = vi.fn();
    setPhotoBorderColor = vi.fn();
    enterXR = vi.fn(() => Promise.resolve());
    refreshExtras() {}
    refreshDayCaptions() {}
    visibleRange() {
      return { aheadMs: 3 * 86_400_000, behindMs: 86_400_000 };
    }
  }
  return {
    timelineListMock: vi.fn(),
    proximityMock: vi.fn(),
    dayPhotosMock: vi.fn(() => Promise.resolve({ enabled: true, assets: [] })),
    myDayPhotosMock: vi.fn(() => Promise.resolve({ enabled: false, assets: [] })),
    sceneInstances: instances,
    FakeScene: Fake,
  };
});

vi.mock('../../../src/pages/timeline3d/scene/TimelineScene', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/pages/timeline3d/scene/TimelineScene')>();
  return { ...actual, TimelineScene: FakeScene };
});
vi.mock('../../../src/contexts/AuthContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/contexts/AuthContext')>();
  return { ...actual, useAuth: () => ({ user: { id: ME, username: 'me' } }) };
});

const ME = 'me-id';
const SAM = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', username: 'sam', display_name: 'Sam' };
const sharedOverride = { photos: false };
const SHARE_BASE = {
  id: 'share-1',
  owner: SAM,
  all_types: false,
  checkin_types: ['location'],
  share_immich: false,
  show_checkins: true,
  show_photos: false,
  // Sam's own choice in Settings > Display > 3D Timeline.
  lane_colors: { theme: 'custom', custom: { location: '#123456' } },
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};
vi.mock('../../../src/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/client')>();
  return {
    ...actual,
    timeline: { ...actual.timeline, list: (...args: unknown[]) => timelineListMock(...args) },
    sharing: {
      ...actual.sharing,
      list: () =>
        Promise.resolve({
          outgoing: [],
          incoming: [{ ...SHARE_BASE, share_immich: sharedOverride.photos, show_photos: sharedOverride.photos }],
        }),
      proximity: (...args: unknown[]) => proximityMock(...args),
      photosForCheckins: () => Promise.resolve({}),
      dayPhotos: (_owner: string, date: string) => dayPhotosMock(date),
    },
    settings: { ...actual.settings, get: () => Promise.resolve({}), update: () => Promise.resolve({}) },
    weather: {
      ...actual.weather,
      day: (date: string) =>
        Promise.resolve({
          date, final: true, code: 61, tmax: 12, tmin: 7, precip: 1, rain: 1, snow: 0, wind_max: 10, gust_max: 20,
          humidity_mean: 80, sunrise: null, sunset: null, uv_max: 1, hourly: [], latitude: 40.7, longitude: -74, place: 'New York',
        }),
      forDates: (dates: string[]) =>
        Promise.resolve({
          enabled: true,
          days: Object.fromEntries(
            dates.map((d) => [d, {
              final: true, code: 61, tmax: 12, tmin: 7, precip: 1, rain: 1, snow: 0, wind_max: null,
              gust_max: null, humidity_mean: null, sunrise: null, sunset: null, uv_max: null,
            }]),
          ),
        }),
    },
    daySummaries: {
      ...actual.daySummaries,
      photos: (date: string) => myDayPhotosMock(date),
      energy: () => Promise.resolve({ days: { '2026-12-03': { score: 0.9, parts: {} } } }),
    },
  };
});
vi.mock('../../../../plugins/health/ui/api', () => ({
  health: { series: () => Promise.resolve({ metric: 'heart_rate', kind: 'measured', points: [] }) },
}));
vi.mock('../../../src/plugins/api', () => ({
  plugins: { settings: { get: () => Promise.resolve({}) } },
}));

import Timeline3D from '../../../src/pages/timeline3d/Timeline3D';

function Probe() {
  const loc = useLocation();
  return <div data-testid="path">{loc.pathname}{loc.search}</div>;
}

function renderPage(url = '/timeline-3d') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Probe />
      <Routes>
        <Route path="/timeline-3d" element={<Timeline3D />} />
        <Route path="*" element={<div>other page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

const mine = {
  type: 'location',
  id: 'c1',
  user_id: ME,
  checked_in_at: new Date(Date.now() - 3_600_000).toISOString(),
  created_at: new Date().toISOString(),
  notes: null,
  timezone: 'UTC',
  venue_name: 'Corner Café',
  data: null,
};

const theirs = { ...mine, id: 'c2', user_id: SAM.id, venue_name: "Sam's Diner" };

type Group = { id: string; name: string; laneIds: string[]; gap: (t: number) => number };

describe('Timeline3D with people who share', () => {
  beforeEach(() => {
    localStorage.clear();
    sceneInstances.length = 0;
    timelineListMock.mockReset();
    timelineListMock.mockResolvedValue([mine, theirs]);
    const now = Date.now();
    proximityMock.mockReset();
    proximityMock.mockResolvedValue({
      samples: [{ t: now - 3_600_000, d: 20, dt: 60_000 }],
      together: [{ start: now - 2 * 3_600_000, end: now - 3_000_000, place: 'Cafe', closest: 20 }],
      sources: { a: { checkins: true, photos: true }, b: { checkins: true, photos: false } },
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((kind: string) => (kind.startsWith('webgl') ? {} : null)) as never);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("puts their check-ins on their own track beside yours, closer when together", async () => {
    renderPage();
    act(() => sceneInstances[0].opts.onCameraTime?.(Date.now() - 6 * 3_600_000));
    await waitFor(() => expect(timelineListMock.mock.calls.some((c) => c[0].users === `me,${SAM.id}`)).toBe(true));
    await waitFor(() => expect(sceneInstances[0].items).toHaveLength(2));
    const types = (sceneInstances[0].items as { type: string }[]).map((t) => t.type).sort();
    expect(types).toEqual([`@${SAM.id}/location`, 'location']);

    await waitFor(() => expect((sceneInstances[0].groups as Group[]).length).toBe(1));
    // Once their proximity loads, their track closes in while you were together.
    await waitFor(() => {
      const g = (sceneInstances[0].groups as Group[])[0];
      expect(g.gap(Date.now() - 1.5 * 3_600_000)).toBeLessThan(g.gap(Date.now() - 30 * 86_400_000));
    });
    const group = (sceneInstances[0].groups as Group[])[0];
    expect(group.name).toBe('Sam');
    // Only the types they share: location, on their side.
    expect(group.laneIds).toEqual([`@${SAM.id}/location`]);
    // Alongside while together, further out otherwise.
    expect(group.gap(Date.now() - 1.5 * 3_600_000)).toBeLessThan(group.gap(Date.now() - 30 * 86_400_000));
    expect(proximityMock).toHaveBeenCalledWith(ME, SAM.id, expect.any(Number), expect.any(Number));
  });

  it('swaps to their timeline: theirs in the middle, yours beside it', async () => {
    renderPage();
    act(() => sceneInstances[0].opts.onCameraTime?.(Date.now() - 6 * 3_600_000));
    fireEvent.click(await screen.findByRole('button', { name: /Whose timeline/ }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Sam's timeline/ }));
    await waitFor(() => expect(screen.getByTestId('path').textContent).toContain(`track=${SAM.id}`));
    await waitFor(() => {
      const types = (sceneInstances[0].items as { type: string }[]).map((t) => t.type).sort();
      expect(types).toEqual([`@${ME}/location`, 'location']);
    });
    const group = (sceneInstances[0].groups as Group[])[0];
    expect(group.name).toBe('You');
    // Their main track has only what they share.
    expect((sceneInstances[0].lanes as { id: string }[]).filter((l) => !l.id.startsWith('@')).map((l) => l.id)).toEqual(['location']);
  });

  it('colours your lanes your way and theirs the way they chose', async () => {
    const { settings } = await import('../../../src/api/client');
    vi.spyOn(settings, 'get').mockResolvedValue({ lane_colors: { theme: 'custom', custom: { location: '#abcdef' } } });
    renderPage();
    act(() => sceneInstances[0].opts.onCameraTime?.(Date.now() - 6 * 3_600_000));
    await waitFor(() => {
      const lanes = sceneInstances[0].lanes as { id: string; color: string }[];
      expect(lanes.find((l) => l.id === 'location')?.color).toBe('#abcdef');
      expect(lanes.find((l) => l.id === `@${SAM.id}/location`)?.color).toBe('#123456');
    });

    // On their timeline, their colours go in the middle and yours beside it.
    fireEvent.click(await screen.findByRole('button', { name: /Whose timeline/ }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Sam's timeline/ }));
    await waitFor(() => {
      const lanes = sceneInstances[0].lanes as { id: string; color: string }[];
      expect(lanes.find((l) => l.id === 'location')?.color).toBe('#123456');
      expect(lanes.find((l) => l.id === `@${ME}/location`)?.color).toBe('#abcdef');
    });
  });

  it('opens their check-in as shared, marked with their dot', async () => {
    renderPage();
    act(() => sceneInstances[0].opts.onCameraTime?.(Date.now() - 6 * 3_600_000));
    await waitFor(() => expect(sceneInstances[0].items).toHaveLength(2));
    act(() => sceneInstances[0].opts.onPick?.({ keys: ['location:c2'], x: 10, y: 10 }));
    const dialog = await screen.findByRole('dialog', { name: 'Check-in details' });
    expect(within(dialog).getAllByRole('img', { name: 'Shared by Sam' }).length).toBeGreaterThan(0);
    expect(within(dialog).getByRole('link', { name: /Open/ }).getAttribute('href')).toBe(`/shared/${SAM.id}/location/c2`);
  });

  it('shows why a track sits where it does with ?debug=proximity', async () => {
    renderPage('/timeline-3d?debug=proximity');
    act(() => sceneInstances[0].opts.onCameraTime?.(Date.now() - 1.5 * 3_600_000));
    const readout = await screen.findByRole('status', { name: 'Proximity debug' });
    await waitFor(() => expect(within(readout).getByText(/YES \(in a span\)/)).toBeTruthy());
    expect(within(readout).getByText(/depth 0\.0/)).toBeTruthy();
    expect(within(readout).getByText(/data: You check-ins \+ photos, Sam check-ins/)).toBeTruthy();
  });

  it('has no readout without the debug flag', async () => {
    renderPage();
    act(() => sceneInstances[0].opts.onCameraTime?.(Date.now() - 1.5 * 3_600_000));
    await waitFor(() => expect((sceneInstances[0].groups as Group[]).length).toBe(1));
    expect(screen.queryByRole('status', { name: 'Proximity debug' })).toBeNull();
  });

  it("leaves their photos out of yours when they're on their own track", async () => {
    const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    // Yesterday at noon, so the photo and the camera (three hours before it)
    // fall on the same day whatever time the test runs.
    const at = new Date();
    at.setDate(at.getDate() - 1);
    at.setHours(12, 0, 0, 0);
    const local = `${day(at)}T${String(at.getHours()).padStart(2, '0')}:00:00.000Z`;
    const photo = (id: string) => ({ id, thumbhash: null, originalFileName: `${id}.jpg`, localDateTime: local });
    // Your Immich returns their photo too (Immich partner sharing).
    myDayPhotosMock.mockImplementation((date: string) =>
      Promise.resolve({ enabled: true, assets: date === day(at) ? [photo('both'), photo('mine')] : [] }),
    );
    dayPhotosMock.mockImplementation((date: string) => Promise.resolve({ enabled: true, assets: date === day(at) ? [photo('both')] : [] }));
    const { settings } = await import('../../../src/api/client');
    vi.spyOn(settings, 'get').mockResolvedValue({ immich_url: 'http://immich' });
    sharedOverride.photos = true;
    const { refreshIncomingShares } = await import('../../../src/sharing/useIncomingShares');
    await refreshIncomingShares();
    try {
      renderPage();
      act(() => sceneInstances[0].opts.onCameraTime?.(at.getTime() - 3 * 3_600_000));
      const scene = sceneInstances[0] as unknown as { setPhotos: ReturnType<typeof vi.fn>; setGroupPhotos: ReturnType<typeof vi.fn> };
      await waitFor(() => {
        const groupCall = scene.setGroupPhotos.mock.calls.filter((c) => c[0] === SAM.id).at(-1);
        expect((groupCall?.[1] as { id: string }[] | null)?.map((p) => p.id)).toEqual(['both']);
      });
      await waitFor(() => {
        const mineCall = scene.setPhotos.mock.calls.at(-1)?.[0] as { id: string }[];
        expect(mineCall.map((p) => p.id)).toEqual(['mine']);
      });
    } finally {
      sharedOverride.photos = false;
      await refreshIncomingShares();
    }
  });
});
