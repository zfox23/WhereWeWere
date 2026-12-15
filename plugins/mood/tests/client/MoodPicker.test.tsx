import { MemoryRouter } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MoodCheckInPage from '../../ui/MoodCheckIn';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  get: vi.fn(),
  groups: vi.fn(),
  settingsGet: vi.fn(),
  request: vi.fn(),
}));

vi.mock('../../ui/api', () => ({
  moodCheckins: { create: mocks.create, update: vi.fn(), get: mocks.get, delete: vi.fn() },
  moodActivities: { groups: mocks.groups },
}));
vi.mock('../../../../client/src/plugins/api', () => ({
  plugins: { settings: { get: mocks.settingsGet } },
}));
vi.mock('../../../../client/src/api/client', () => ({ request: mocks.request, apiFetch: vi.fn() }));

const option = (id: string, name: string, level: number, extra: Record<string, unknown> = {}) => ({
  id, name, level, default_level: id.startsWith('d') ? level : null,
  icon_emoji: null, icon_lucide: null, icon_nature: null, display_order: 0, hidden: false, ...extra,
});

// Excellent first, a custom "Sad" right after "Bad", and "Meh" hidden.
const MOODS = [
  option('d5', 'Excellent', 5),
  option('d4', 'Good', 4),
  option('d3', 'Meh', 3, { hidden: true }),
  option('d2', 'Bad', 2),
  option('c1', 'Sad', 2, { icon_emoji: '😭' }),
  option('d1', 'Awful', 1),
];

function renderPage(path = '/mood-check-in') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <MoodCheckInPage />
    </MemoryRouter>,
  );
}

describe('Mood picker with custom moods', () => {
  beforeEach(() => {
    for (const m of Object.values(mocks)) m.mockReset();
    mocks.groups.mockResolvedValue([]);
    mocks.settingsGet.mockResolvedValue({});
    mocks.create.mockResolvedValue({ id: 'm1' });
    mocks.request.mockResolvedValue(MOODS);
  });
  afterEach(cleanup);

  it('shows visible moods in order, and number keys pick by position', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('Sad')).toBeTruthy());
    const names = screen.getAllByRole('button').map((b) => b.textContent ?? '');
    const picker = names.filter((n) => /^(.*?)(Excellent|Good|Meh|Bad|Sad|Awful)\d$/.test(n));
    expect(picker.map((n) => n.replace(/^\D*?(Excellent|Good|Meh|Bad|Sad|Awful)(\d)$/, '$1$2'))).toEqual([
      'Excellent1', 'Good2', 'Bad3', 'Sad4', 'Awful5',
    ]);
    expect(screen.getByText('😭')).toBeTruthy();

    fireEvent.keyDown(window, { key: '4' });
    fireEvent.keyDown(document.body, { key: 'Enter', ctrlKey: true });
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ mood: 2, mood_option_id: 'c1' }));
  });

  it('sends no option id for a default mood', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('Sad')).toBeTruthy());
    fireEvent.click(screen.getByText('Good'));
    fireEvent.keyDown(document.body, { key: 'Enter', ctrlKey: true });
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1));
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ mood: 4, mood_option_id: null }));
  });

  it("keeps a hidden mood selectable when editing a check-in that uses it", async () => {
    mocks.get.mockResolvedValue({
      id: 'x', mood: 3, mood_option_id: null, note: null, checked_in_at: '2026-01-01T10:00:00Z', activities: [],
    });
    renderPage('/mood-check-in?edit=x');
    await waitFor(() => expect(screen.getByText('Meh')).toBeTruthy());
  });
});
