import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { groupUpcoming, summaryLine, UpcomingStrip, type UpcomingEvent } from '../ui/UpcomingStrip';
import { addDays, localDateString } from '../ui/format';

const api = vi.hoisted(() => ({ upcoming: vi.fn(), sharedUpcoming: vi.fn() }));
vi.mock('../ui/api', async (importOriginal) => {
  const mod = (await importOriginal()) as Record<string, unknown>;
  return { ...mod, calendarApi: api };
});

const today = localDateString(new Date());

function timed(id: string, title: string, dayOffset: number, hour: number): UpcomingEvent {
  const start = new Date();
  start.setDate(start.getDate() + dayOffset);
  start.setHours(hour, 0, 0, 0);
  return {
    id, source_id: 's', calendar: 'Personal', color: '#0ea5e9', title, description: null, location: null,
    starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 3_600_000).toISOString(),
    all_day: false, start_date: null, end_date: null, timezone: null, recurring: false, status: null, attendance: null,
  };
}

function allDay(id: string, title: string, from: string, toExclusive: string): UpcomingEvent {
  return { ...timed(id, title, 0, 0), all_day: true, start_date: from, end_date: toExclusive, starts_at: `${from}T00:00:00Z`, ends_at: `${toExclusive}T00:00:00Z` };
}

beforeEach(() => {
  localStorage.clear();
  api.upcoming.mockReset();
  api.sharedUpcoming.mockReset();
});
afterEach(() => cleanup());

describe('groupUpcoming / summaryLine', () => {
  it('puts all-day events on exactly the dates they cover', () => {
    const tomorrow = addDays(today, 1);
    const groups = groupUpcoming([allDay('a', 'Trip', tomorrow, addDays(tomorrow, 2))], today);
    expect(groups.map(([d]) => d)).toEqual([tomorrow, addDays(tomorrow, 1)]);
  });

  it('summarises the next event and how many more', () => {
    const groups = groupUpcoming([timed('a', 'Dentist', 1, 14), timed('b', 'Gym', 2, 7), timed('c', 'Far away', 30, 9)], today);
    const line = summaryLine(groups, today);
    expect(line).toMatch(/Dentist/);
    expect(line).toMatch(/1 more this week/);
    expect(summaryLine([], today)).toBe('Nothing planned this week');
  });
});

describe('UpcomingStrip', () => {
  it('shows mine and a sharer\'s events, collapsed until opened', async () => {
    api.upcoming.mockResolvedValue([timed('a', 'Dentist', 1, 14)]);
    api.sharedUpcoming.mockResolvedValue([timed('b', 'Concert', 2, 20)]);
    render(
      <MemoryRouter>
        <UpcomingStrip showMine sharers={[{ id: 'u2', username: 'bee', display_name: 'Bee' }]} />
      </MemoryRouter>,
    );
    const toggle = await screen.findByRole('button', { expanded: false });
    expect(toggle).toHaveTextContent(/Dentist/);
    expect(api.sharedUpcoming).toHaveBeenCalledWith('u2', expect.any(Date), expect.any(Date));
    await userEvent.click(toggle);
    expect(screen.getByRole('button', { expanded: true })).toBeInTheDocument();
    expect(screen.getByText('Concert')).toBeInTheDocument();
    expect(localStorage.getItem('www.calendar.upcoming.expanded')).toBe('1');
  });

  it('renders nothing when there is nothing planned or a load fails', async () => {
    api.upcoming.mockRejectedValue(new Error('down'));
    const { container } = render(
      <MemoryRouter>
        <UpcomingStrip showMine sharers={[]} />
      </MemoryRouter>,
    );
    await waitFor(() => expect(api.upcoming).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
