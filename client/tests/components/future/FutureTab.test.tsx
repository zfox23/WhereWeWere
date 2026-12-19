import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FutureTab, pollDelay } from '../../../src/components/future/FutureTab';
import { groupForecasts } from '../../../src/components/future/ForecastList';
import * as client from '../../../src/api/client';
import type { FutureForecast, FutureForecastSummary } from '../../../src/api/client';

const futureApi = vi.hoisted(() => ({
  status: vi.fn(),
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  regenerate: vi.fn(),
  remove: vi.fn(),
  lookback: vi.fn(),
}));

vi.mock('../../../src/api/client', async (importOriginal) => {
  const mod = (await importOriginal()) as typeof client;
  return { ...mod, future: futureApi };
});

const summary = (over: Partial<FutureForecastSummary> = {}): FutureForecastSummary => ({
  id: 'f1', parent_id: null, horizon: 'week', tone: 'coach', note: null, period_from: '2026-12-19', period_to: '2026-12-25',
  timezone: 'UTC', status: 'done', phase: null, error: null, headline: 'A steady week', model: 'local-model',
  lookback_status: null, lookback_error: null, lookback_final: null, lookback_at: null,
  created_at: '2026-12-19T10:00:00Z', completed_at: '2026-12-19T10:02:00Z', ...over,
});

const forecast: FutureForecast = {
  ...summary(),
  result: {
    headline: 'A steady week',
    agenda: [
      { key: '2026-12-19', label: 'Sat Dec 19', items: [] },
      {
        key: '2026-12-21',
        label: 'Mon Dec 21',
        items: [
          { kind: 'event', event_id: 'e1', plugin: 'calendar', date: '2026-12-21', time: '14:00', end_time: '15:00', all_day: false, last_date: null, title: 'Dentist', location: '12 Main St', calendar: 'Personal', note: 'Leave early' },
          { kind: 'likely', date: '2026-12-21', time: null, title: 'Gym', reason: 'Most Mondays', match: null },
        ],
      },
    ],
    possibilities: [{ title: 'Snow day', detail: 'Maybe.', likelihood: 'wildcard' }],
    feelings: { summary: 'Mostly calm.', curve: [{ key: '2026-12-19', label: 'Sat Dec 19', mood: 3.5, energy: 0.5, note: null, estimated: false }] },
    mindful: [{ title: 'Rest', detail: 'Early nights.' }],
  },
  lookback: null,
  meta: null,
};

function renderTab() {
  return render(
    <MemoryRouter>
      <FutureTab />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  Object.values(futureApi).forEach((fn) => fn.mockReset());
});
afterEach(() => cleanup());

describe('FutureTab', () => {
  it('explains what is missing and keeps the button off', async () => {
    futureApi.status.mockResolvedValue({ llm_configured: true, has_calendars: false, running_id: null, lookback_running_id: null });
    futureApi.list.mockResolvedValue([]);
    renderTab();
    expect(await screen.findByText(/Use in forecast/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings → Calendar' })).toHaveAttribute('href', '/settings?tab=plugin:calendar');
    expect(screen.getByRole('button', { name: /See my future/ })).toBeDisabled();
  });

  it('shows the latest forecast with real events, likely routines and advice', async () => {
    futureApi.status.mockResolvedValue({ llm_configured: true, has_calendars: true, running_id: null, lookback_running_id: null });
    futureApi.list.mockResolvedValue([summary()]);
    futureApi.get.mockResolvedValue(forecast);
    renderTab();
    expect(await screen.findByText('Leave early')).toBeInTheDocument();
    expect(screen.getAllByText('A steady week').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Dentist' })).toHaveAttribute('href', '/calendar/events/e1');
    expect(screen.getByText('Most Mondays')).toBeInTheDocument();
    expect(screen.getByText('Snow day')).toBeInTheDocument();
    expect(screen.getByText('Early nights.')).toBeInTheDocument();
    expect(screen.getByText('Show 1 empty days')).toBeInTheDocument();
  });

  it('starts a forecast with the chosen options and the browser zone', async () => {
    futureApi.status.mockResolvedValue({ llm_configured: true, has_calendars: true, running_id: null, lookback_running_id: null });
    futureApi.list.mockResolvedValue([]);
    futureApi.create.mockResolvedValue({ id: 'f2' });
    futureApi.get.mockResolvedValue({ ...forecast, id: 'f2', status: 'generating', phase: 'writing', result: null });
    renderTab();
    await userEvent.click(await screen.findByRole('radio', { name: 'Next month' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Blunt friend' }));
    await userEvent.type(screen.getByLabelText(/Anything it should know/), 'Exams');
    await userEvent.click(screen.getByRole('button', { name: /See my future/ }));
    await waitFor(() =>
      expect(futureApi.create).toHaveBeenCalledWith({ horizon: 'month', tone: 'blunt', note: 'Exams', timezone: expect.any(String) }),
    );
    expect(await screen.findByText('Writing your forecast…')).toBeInTheDocument();
  });

  it('deletes only after the inline confirmation', async () => {
    futureApi.status.mockResolvedValue({ llm_configured: true, has_calendars: true, running_id: null, lookback_running_id: null });
    futureApi.list.mockResolvedValueOnce([summary()]).mockResolvedValue([]);
    futureApi.get.mockResolvedValue(forecast);
    futureApi.remove.mockResolvedValue(undefined);
    const confirmSpy = vi.spyOn(window, 'confirm');
    renderTab();
    await userEvent.click(await screen.findByRole('button', { name: 'Delete forecast' }));
    expect(futureApi.remove).not.toHaveBeenCalled();
    const strip = screen.getByRole('alert');
    await userEvent.click(within(strip).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(futureApi.remove).toHaveBeenCalledWith('f1'));
    expect(confirmSpy).not.toHaveBeenCalled();
  });
});

describe('helpers', () => {
  it('polls every 3 s for a minute, then slower, capped', () => {
    expect(pollDelay(0)).toBe(3000);
    expect(pollDelay(59_000)).toBe(3000);
    expect(pollDelay(120_000)).toBe(7000);
    expect(pollDelay(3_600_000)).toBe(15_000);
  });

  it('groups versions under their first forecast, newest family first', () => {
    const groups = groupForecasts([
      summary({ id: 'b2', parent_id: 'b', created_at: '2026-12-19T12:00:00Z' }),
      summary({ id: 'c', created_at: '2026-12-19T11:00:00Z' }),
      summary({ id: 'b', created_at: '2026-12-18T10:00:00Z' }),
    ]);
    expect(groups.map((g) => g.map((f) => f.id))).toEqual([['b', 'b2'], ['c']]);
  });
});
