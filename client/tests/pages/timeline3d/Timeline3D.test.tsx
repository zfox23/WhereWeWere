import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SceneOptions } from '../../../src/pages/timeline3d/scene/TimelineScene';

const { timelineListMock, sceneInstances, FakeScene } = vi.hoisted(() => {
  const instances: { opts: SceneOptions; items: unknown[]; lanes: unknown[]; zoomBy: ReturnType<typeof vi.fn>; goNow: ReturnType<typeof vi.fn>; setDrift: ReturnType<typeof vi.fn>; setPrivate: ReturnType<typeof vi.fn> }[] = [];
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
  return { timelineListMock: vi.fn(), sceneInstances: instances, FakeScene: Fake };
});

vi.mock('../../../src/pages/timeline3d/scene/TimelineScene', () => ({ TimelineScene: FakeScene }));
vi.mock('../../../src/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/client')>();
  return {
    ...actual,
    timeline: { ...actual.timeline, list: (...args: unknown[]) => timelineListMock(...args) },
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
      photos: () => Promise.resolve({ enabled: false, assets: [] }),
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

const location = {
  type: 'location',
  id: 'c1',
  user_id: 'u',
  checked_in_at: new Date(Date.now() - 3_600_000).toISOString(),
  created_at: new Date().toISOString(),
  notes: null,
  timezone: 'UTC',
  venue_name: 'Corner Café',
  data: null,
};

describe('Timeline3D', () => {
  let getContext: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    localStorage.clear();
    sceneInstances.length = 0;
    timelineListMock.mockReset();
    timelineListMock.mockResolvedValue([location]);
    getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockImplementation(((kind: string) => (kind.startsWith('webgl') ? {} : null)) as never);
  });
  afterEach(() => {
    cleanup();
    getContext.mockRestore();
  });

  it('loads check-ins around the camera and hands them to the scene', async () => {
    renderPage('/timeline-3d?q=coffee');
    expect(sceneInstances).toHaveLength(1);
    act(() => sceneInstances[0].opts.onCameraTime?.(Date.now() - 6 * 3_600_000));
    await waitFor(() => expect(timelineListMock).toHaveBeenCalled());
    expect(timelineListMock.mock.calls[0][0]).toMatchObject({ q: 'coffee', limit: '500' });
    await waitFor(() => expect(sceneInstances[0].items).toHaveLength(1));
    expect(sceneInstances[0].lanes.length).toBeGreaterThan(5);
  });

  it('opens a detail card for a picked check-in and closes it', async () => {
    renderPage();
    act(() => sceneInstances[0].opts.onCameraTime?.(Date.now() - 6 * 3_600_000));
    await waitFor(() => expect(sceneInstances[0].items).toHaveLength(1));
    act(() => sceneInstances[0].opts.onPick?.({ keys: ['location:c1'], x: 10, y: 10 }));
    expect(await screen.findByRole('dialog', { name: 'Check-in details' })).toBeTruthy();
    expect(screen.getAllByText('Corner Café').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('zoom and Now buttons drive the scene', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    fireEvent.click(screen.getByRole('button', { name: 'Now' }));
    expect(sceneInstances[0].zoomBy).toHaveBeenCalledWith(1.5);
    expect(sceneInstances[0].goNow).toHaveBeenCalled();
  });

  it('the 2D toggle goes back to Home keeping the filters, not the 3D place', () => {
    renderPage('/timeline-3d?q=coffee&at=2026-12-03T14:05&zoom=4');
    fireEvent.click(screen.getByRole('link', { name: 'Switch to the list timeline' }));
    expect(screen.getByTestId('path').textContent).toBe('/?q=coffee');
  });

  it('opens at the place in the URL, and keeps the place in the URL as the camera moves', async () => {
    renderPage('/timeline-3d?at=2026-12-03&zoom=4');
    expect(sceneInstances[0].opts.initialTime).toBe(new Date(2026, 11, 3, 12, 0).getTime());
    expect(sceneInstances[0].opts.initialZoom).toBe(4);
    const t = new Date(2026, 10, 20, 8, 30).getTime();
    act(() => sceneInstances[0].opts.onCameraTime?.(t));
    await waitFor(() => expect(screen.getByTestId('path').textContent).toBe('/timeline-3d?at=2026-11-20T08%3A30&zoom=4'));
  });

  it('the date in the top bar links to that day\'s summary', () => {
    renderPage();
    act(() => sceneInstances[0].opts.onCameraTime?.(new Date(2026, 10, 20, 8, 30).getTime()));
    fireEvent.click(screen.getByRole('link', { name: /Nov 20/ }));
    expect(screen.getByTestId('path').textContent).toBe('/summary/2026-11-20');
  });

  it('orders lanes left to right: notes, food, scuba, health, tracks, location, music, media, mood, sleep, google activity, heart rate', () => {
    renderPage();
    const lanes = sceneInstances[0].lanes as { id: string; bare?: boolean }[];
    expect(lanes.map((l) => l.id)).toEqual([
      'notes',
      'food',
      'scuba',
      'health',
      'tracks',
      'location',
      'music',
      'media',
      'mood',
      'sleep',
      'google_activity',
      'heart_rate',
    ]);
    expect(lanes.at(-1)!.bare).toBe(true);
    expect(lanes.filter((l) => l.bare)).toHaveLength(1);
  });

  it('has no lane chips along the bottom; the filter panel shows and hides lanes, remembered', () => {
    renderPage();
    expect(screen.queryByRole('group', { name: 'Lanes' })).toBeNull();
    const all = sceneInstances[0].lanes.length;
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const panel = screen.getByRole('dialog', { name: 'Filters' });
    // The heart rate line isn't a check-in type: it has its own toggle.
    fireEvent.click(within(panel).getByRole('button', { name: /Heart rate/ }));
    expect(sceneInstances[0].lanes).toHaveLength(all - 1);
    expect(JSON.parse(localStorage.getItem('timeline3d.hiddenLanes')!)).toEqual(['heart_rate']);
    cleanup();
    sceneInstances.length = 0;
    renderPage();
    expect(sceneInstances[0].lanes).toHaveLength(all - 1);
  });

  it('privacy mode, from the filter panel: the scene hides names and blurs photos, taps open nothing, not remembered', async () => {
    renderPage();
    const scene = sceneInstances[0];
    act(() => scene.opts.onCameraTime?.(Date.now() - 6 * 3_600_000));
    await waitFor(() => expect(scene.items).toHaveLength(1));
    expect(scene.setPrivate).toHaveBeenLastCalledWith(false);
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const panel = screen.getByRole('dialog', { name: 'Filters' });
    const toggle = within(panel).getByRole('button', { name: /Privacy mode/ });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(scene.setPrivate).toHaveBeenLastCalledWith(true);
    fireEvent.click(within(panel).getByRole('button', { name: 'Close filters' }));
    // A tap on a check-in opens nothing.
    act(() => scene.opts.onPick?.({ keys: ['location:c1'], x: 10, y: 10 }));
    expect(screen.queryByRole('dialog', { name: 'Check-in details' })).toBeNull();
    cleanup();
    sceneInstances.length = 0;
    renderPage();
    expect(sceneInstances[0].setPrivate).toHaveBeenLastCalledWith(false);
  });

  it('autoplay controls are hidden until switched on in the filter panel; play drifts at the chosen speed', () => {
    renderPage();
    expect(screen.queryByRole('group', { name: 'Autoplay' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const panel = screen.getByRole('dialog', { name: 'Filters' });
    fireEvent.click(within(panel).getByRole('button', { name: /Show play controls/ }));
    const bar = screen.getByRole('group', { name: 'Autoplay' });
    const scene = sceneInstances[0];
    expect(scene.setDrift).toHaveBeenLastCalledWith(0);
    fireEvent.click(within(bar).getByRole('button', { name: /Play/ }));
    // The default speed: 4 hours of timeline a second.
    expect(scene.setDrift).toHaveBeenLastCalledWith(4 * 3_600_000);
    fireEvent.change(within(bar).getByRole('slider', { name: 'Autoplay speed' }), { target: { value: '1' } });
    expect(scene.setDrift).toHaveBeenLastCalledWith(7 * 24 * 3_600_000);
    // Reaching the present stops it.
    act(() => scene.opts.onDriftEnd?.());
    expect(scene.setDrift).toHaveBeenLastCalledWith(0);
    expect(within(bar).getByRole('button', { name: /Play/ }).getAttribute('aria-pressed')).toBe('false');
    // P plays and pauses; the controls stay shown next time.
    fireEvent.keyDown(window, { key: 'p' });
    expect(scene.setDrift).toHaveBeenLastCalledWith(7 * 24 * 3_600_000);
    cleanup();
    sceneInstances.length = 0;
    renderPage();
    expect(screen.getByRole('group', { name: 'Autoplay' })).toBeTruthy();
  });

  it("the filter panel switches the weeks' soundtrack on and off, remembered", () => {
    const unlock = vi.fn();
    vi.stubGlobal('AudioContext', function AudioContext() {
      return {
        state: 'suspended',
        currentTime: 0,
        destination: {},
        createGain: () => ({ gain: { value: 0, setTargetAtTime() {} }, connect() {}, disconnect() {} }),
        resume: async () => unlock(),
        suspend: async () => {},
        close: async () => {},
      };
    });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const panel = screen.getByRole('dialog', { name: 'Filters' });
    const toggle = within(panel).getByRole('button', { name: /Play the top song/ });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    // Audio starts from the tap itself (browsers allow it only then).
    expect(unlock).toHaveBeenCalled();
    expect(localStorage.getItem('timeline3d.soundtrack')).toBe('on');
    fireEvent.click(toggle);
    expect(localStorage.getItem('timeline3d.soundtrack')).toBe('off');
    // M mutes and unmutes too.
    fireEvent.keyDown(window, { key: 'm' });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    fireEvent.keyDown(window, { key: 'm' });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    // Paused by the system (a phone's date picker): the next tap anywhere resumes it.
    fireEvent.keyDown(window, { key: 'm' });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    unlock.mockClear();
    fireEvent.pointerDown(document.body);
    expect(unlock).toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'm' });
    // The period: a week unless chosen otherwise, remembered.
    expect(within(panel).getByRole('radio', { name: 'Week' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(within(panel).getByRole('radio', { name: '3 days' }));
    expect(within(panel).getByRole('radio', { name: '3 days' }).getAttribute('aria-checked')).toBe('true');
    expect(localStorage.getItem('timeline3d.soundtrackPeriod')).toBe('3days');
    vi.unstubAllGlobals();
  });

  it('filter chips work like Home: from all, one chip shows only that lane', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const panel = screen.getByRole('dialog', { name: 'Filters' });
    fireEvent.click(within(panel).getByRole('button', { name: /Sleep/ }));
    expect((sceneInstances[0].lanes as { id: string }[]).map((l) => l.id)).toEqual(['sleep', 'heart_rate']);
    fireEvent.click(within(panel).getByRole('button', { name: 'All' }));
    expect(sceneInstances[0].lanes.length).toBeGreaterThan(5);
  });

  it('search in the filter panel goes in the URL and the timeline request', async () => {
    renderPage();
    act(() => sceneInstances[0].opts.onCameraTime?.(Date.now() - 6 * 3_600_000));
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.change(screen.getByLabelText('Search check-ins'), { target: { value: 'tacos' } });
    expect(screen.getByTestId('path').textContent).toBe('/timeline-3d?q=tacos');
    await waitFor(() => expect(timelineListMock.mock.calls.at(-1)?.[0]).toMatchObject({ q: 'tacos' }));
  });

  it('reloads the newest week when the tab comes back into view', async () => {
    renderPage();
    act(() => sceneInstances[0].opts.onCameraTime?.(Date.now() - 6 * 3_600_000));
    await waitFor(() => expect(timelineListMock).toHaveBeenCalled());
    const before = timelineListMock.mock.calls.length;
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    await waitFor(() => expect(timelineListMock.mock.calls.length).toBe(before + 1));
  });

  it('hands day energy to the scene once it loads', async () => {
    renderPage();
    act(() => sceneInstances[0].opts.onCameraTime?.(Date.now() - 6 * 3_600_000));
    const scene = sceneInstances[0] as unknown as { setEnergy: ReturnType<typeof vi.fn> };
    await waitFor(() => expect(scene.setEnergy).toHaveBeenCalled());
    expect(typeof scene.setEnergy.mock.calls[0][0]).toBe('function');
  });

  it("shows the camera day's weather as an icon in the top bar, opening the details", async () => {
    renderPage();
    act(() => sceneInstances[0].opts.onCameraTime?.(Date.now() - 6 * 3_600_000));
    const button = await screen.findByRole('button', { name: /^Rain, high 12°, low 7°/ });
    expect(button.textContent).toBe('12°/7°');
    expect(button.querySelector('svg')).toBeTruthy();
    fireEvent.click(button);
    const modal = await screen.findByRole('dialog', { name: /^Weather for / });
    expect(modal).toBeTruthy();
    // Keys belong to the modal while it's open: arrows don't move the timeline.
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect((sceneInstances[0] as unknown as { scrollBy: ReturnType<typeof vi.fn> }).scrollBy).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /^Weather for / })).toBeNull());
  });

  it('keyboard moves through time and Escape closes the filters', () => {
    renderPage();
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    fireEvent.keyDown(window, { key: 'PageUp' });
    fireEvent.keyDown(window, { key: 'Home' });
    const scene = sceneInstances[0] as unknown as { scrollBy: ReturnType<typeof vi.fn>; goNow: ReturnType<typeof vi.fn> };
    expect(scene.scrollBy.mock.calls).toEqual([[0.15], [-0.9]]);
    expect(scene.goNow).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    // Typing in the search box doesn't scroll.
    fireEvent.keyDown(screen.getByLabelText('Search check-ins'), { key: 'ArrowDown' });
    expect(scene.scrollBy).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Filters' })).toBeNull();
  });

  it('offers a headset view only where the device supports one, asking which when both', async () => {
    renderPage();
    expect(screen.queryByRole('button', { name: /headset|VR|mixed reality/ })).toBeNull();
    cleanup();
    sceneInstances.length = 0;

    Object.defineProperty(navigator, 'xr', {
      configurable: true,
      value: { isSessionSupported: async () => true },
    });
    try {
      renderPage();
      fireEvent.click(await screen.findByRole('button', { name: 'View in a headset' }));
      fireEvent.click(screen.getByRole('menuitem', { name: 'View in mixed reality' }));
      expect((sceneInstances[0] as unknown as { enterXR: ReturnType<typeof vi.fn> }).enterXR).toHaveBeenCalledWith('immersive-ar');
      expect(screen.queryByRole('menu')).toBeNull();
    } finally {
      Reflect.deleteProperty(navigator, 'xr');
    }
  });

  it('a VR-only device gets a direct VR button', async () => {
    Object.defineProperty(navigator, 'xr', {
      configurable: true,
      value: { isSessionSupported: async (mode: string) => mode === 'immersive-vr' },
    });
    try {
      renderPage();
      fireEvent.click(await screen.findByRole('button', { name: 'View in VR' }));
      expect((sceneInstances[0] as unknown as { enterXR: ReturnType<typeof vi.fn> }).enterXR).toHaveBeenCalledWith('immersive-vr');
    } finally {
      Reflect.deleteProperty(navigator, 'xr');
    }
  });

  it('falls back to a link when WebGL is unavailable', () => {
    getContext.mockImplementation((() => null) as never);
    renderPage();
    expect(sceneInstances).toHaveLength(0);
    expect(screen.getByText(/can't show the 3D timeline/)).toBeTruthy();
  });
});
