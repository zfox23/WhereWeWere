import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DaySummaryDetail } from '../../src/api/client';

const dayMock = vi.fn();
const narrateMock = vi.fn();
const photosMock = vi.fn();

vi.mock('../../src/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/client')>();
  return {
    ...actual,
    daySummaries: {
      forDates: vi.fn(),
      day: (...args: unknown[]) => dayMock(...args),
      narrate: (...args: unknown[]) => narrateMock(...args),
      photos: (...args: unknown[]) => photosMock(...args),
    },
  };
});

import DaySummaryPage from '../../src/pages/DaySummary';

const DETAIL: DaySummaryDetail = {
  date: '2026-03-14',
  plugins: {
    music: {
      stats: [{ key: 'plays', label: 'songs', value: 30, display: '30 songs', baseline: 'sum', strip: true }],
      highlights: [{ title: 'Song One', subtitle: 'Band · 2 plays', href: '/music/song?key=x' }],
      events: [{ at: '2026-03-14T15:00:00Z', end: '2026-03-14T16:00:00Z', timezone: 'UTC', label: '30 songs' }],
      charts: [{ kind: 'bars', title: 'Top artists', bars: [{ label: 'Band', value: 20, display: '20 plays' }] }],
    },
  },
  comparisons: [{ plugin_id: 'music', key: 'plays', label: 'songs', value: 30, display: '30 songs', baseline: 10, baseline_days: 12 }],
  baseline_days: 30,
  narrative: null,
  llm_configured: true,
};

function renderPage(date = '2026-03-14') {
  return render(
    <MemoryRouter initialEntries={[`/summary/${date}`]}>
      <Routes>
        <Route path="/summary/:date" element={<DaySummaryPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('DaySummary page', () => {
  beforeEach(() => {
    dayMock.mockResolvedValue(DETAIL);
    photosMock.mockResolvedValue({ enabled: false, assets: [] });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('shows stats with comparisons, the hour strip and plugin sections', async () => {
    renderPage();
    expect(await screen.findByText('30 songs')).toBeInTheDocument();
    expect(dayMock).toHaveBeenCalledWith('2026-03-14');
    expect(screen.getByRole('heading', { name: 'Saturday, March 14, 2026' })).toBeInTheDocument();
    expect(screen.getByText('3.0× usual')).toBeInTheDocument();
    expect(screen.getByText('Hour by hour')).toBeInTheDocument();
    expect(screen.getByText('Top artists')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Song One/ })).toHaveAttribute('href', '/music/song?key=x');
    expect(screen.getByRole('link', { name: 'Previous day' })).toHaveAttribute('href', '/summary/2026-03-13');
    expect(screen.getByRole('link', { name: 'Next day' })).toHaveAttribute('href', '/summary/2026-03-15');
  });

  it('writes the one-liner on Summarize', async () => {
    narrateMock.mockResolvedValue({ text: 'You listened to a lot of Band.', generated_at: '2026-03-15T00:00:00Z' });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Summarize/ }));
    expect(await screen.findByText('You listened to a lot of Band.')).toBeInTheDocument();
    expect(narrateMock).toHaveBeenCalledWith('2026-03-14');
  });

  it('shows a narration error', async () => {
    narrateMock.mockRejectedValue(new Error('LLM down'));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Summarize/ }));
    await waitFor(() => expect(screen.getByText('LLM down')).toBeInTheDocument());
  });

  it('points to the LLM settings when none is set up', async () => {
    dayMock.mockResolvedValue({ ...DETAIL, llm_configured: false });
    renderPage();
    expect(await screen.findByRole('link', { name: 'Settings → Integrations' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Summarize/ })).not.toBeInTheDocument();
  });

  it('rejects an invalid date without fetching', () => {
    renderPage('2026-02-30');
    expect(screen.getByText(/isn't a valid date/)).toBeInTheDocument();
    expect(dayMock).not.toHaveBeenCalled();
  });
});
