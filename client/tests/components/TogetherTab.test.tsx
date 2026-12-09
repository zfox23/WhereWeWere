import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatDuration, TogetherTab } from '../../src/sharing/TogetherTab';

const togetherMock = vi.fn();
vi.mock('../../src/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/client')>();
  return { ...actual, sharing: { ...actual.sharing, together: (...a: unknown[]) => togetherMock(...a) } };
});

const H = 3_600_000;
const T = Date.UTC(2026, 10, 15, 12);
const sam = { id: 'o1', username: 'sam', display_name: 'Sam' };

afterEach(() => {
  cleanup();
  togetherMock.mockReset();
});

describe('Profile → Together', () => {
  it('formats durations', () => {
    expect(formatDuration(45 * 60_000)).toBe('45 min');
    expect(formatDuration(3 * H + 20 * 60_000)).toBe('3 h 20 min');
    expect(formatDuration(12 * H)).toBe('12 h');
  });

  it('shows time together per person, and explains when nothing can be compared', async () => {
    togetherMock.mockResolvedValue({
      from: T - 60 * 24 * H,
      to: T,
      people: [
        {
          owner: sam, comparable: true, sources: { checkins: true, photos: true },
          total_ms: 5 * H, span_count: 2, day_count: 2,
          longest: { start: T - 4 * H, end: T, place: 'Cafe', closest: 10 },
          places: [{ name: 'Cafe', count: 2, total_ms: 5 * H }],
          by_month: [{ month: '2026-11', ms: 5 * H }],
          recent: [{ start: T - 4 * H, end: T, place: 'Cafe', closest: 10 }],
        },
        {
          owner: { id: 'o2', username: 'jo', display_name: null }, comparable: false, sources: { checkins: false, photos: false },
          total_ms: 0, span_count: 0, day_count: 0, longest: null, places: [], by_month: [], recent: [],
        },
      ],
    });
    render(<MemoryRouter><TogetherTab /></MemoryRouter>);
    expect(await screen.findByText('5 h')).toBeTruthy();
    expect(screen.getAllByText('Cafe').length).toBeGreaterThan(0);
    expect(screen.getByRole('listitem', { name: /Nov.*5 h/ })).toBeTruthy();
    expect(screen.getByText(/jo doesn't share location check-ins, photos or location history/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: '30 days' }));
    expect(togetherMock).toHaveBeenCalledTimes(2);
  });
});
