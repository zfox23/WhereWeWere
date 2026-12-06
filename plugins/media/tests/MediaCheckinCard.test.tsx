import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MediaCheckinCard from '../ui/MediaCheckinCard';
import type { MediaCheckIn } from '../ui/types';

vi.mock('../../../client/src/api/client', () => ({
  companions: { names: vi.fn().mockResolvedValue([]) },
}));
vi.mock('../../../client/src/components/CompanionName', () => ({
  CompanionPhoto: () => null,
}));

function checkin(overrides: Partial<MediaCheckIn> = {}): MediaCheckIn {
  return {
    id: 'c1',
    user_id: 'u1',
    media_item_id: 'm1',
    season_number: null,
    episode_number: null,
    episode_title: null,
    checkin_type: 'completed',
    rating: null,
    raw_score: null,
    notes: null,
    checked_in_at: '2026-03-04T21:12:00Z',
    checkin_timezone: 'UTC',
    external_event_id: null,
    time_played_minutes: null,
    companions: [],
    created_at: '2026-03-04T21:12:00Z',
    updated_at: '2026-03-04T21:12:00Z',
    ...overrides,
  };
}

function renderCard(c: MediaCheckIn, subtype: 'movie' | 'tv_show' | 'game' = 'movie') {
  const onUpdate = vi.fn().mockResolvedValue(undefined);
  const onDelete = vi.fn().mockResolvedValue(undefined);
  render(
    <ul>
      <MediaCheckinCard checkin={c} subtype={subtype} homeUrl="/" onUpdate={onUpdate} onDelete={onDelete} />
    </ul>,
  );
  return { onUpdate, onDelete };
}

afterEach(cleanup);

describe('MediaCheckinCard', () => {
  it('shows add buttons only for empty fields', () => {
    renderCard(checkin({ notes: 'Loved it', companions: ['Alex'] }), 'tv_show');
    expect(screen.getByText('Loved it')).toBeTruthy();
    expect(screen.getByText('Alex')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /note/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /with…/ })).toBeNull();
    expect(screen.getByRole('button', { name: /episode/ })).toBeTruthy();
  });

  it('saves a rating immediately when a star is tapped', async () => {
    const user = userEvent.setup();
    const { onUpdate } = renderCard(checkin());
    await user.click(screen.getByRole('radio', { name: '3 stars' }));
    expect(onUpdate).toHaveBeenCalledWith({ rating: 3 });
  });

  it('saves the status when the pill changes', async () => {
    const user = userEvent.setup();
    const { onUpdate } = renderCard(checkin());
    await user.selectOptions(screen.getByLabelText('Check-in type'), 'dropped');
    expect(onUpdate).toHaveBeenCalledWith({ checkin_type: 'dropped' });
  });

  it('removes a companion from its chip', async () => {
    const user = userEvent.setup();
    const { onUpdate } = renderCard(checkin({ companions: ['Alex', 'Sam'] }));
    await user.click(screen.getByRole('button', { name: 'Remove Alex' }));
    expect(onUpdate).toHaveBeenCalledWith({ companions: ['Sam'] });
  });

  it('adds a companion from the "with…" button', async () => {
    const user = userEvent.setup();
    const { onUpdate } = renderCard(checkin());
    await user.click(screen.getByRole('button', { name: /with…/ }));
    await user.type(screen.getByLabelText('Here with (companion names)'), 'Jordan{Enter}');
    expect(onUpdate).toHaveBeenCalledWith({ companions: ['Jordan'] });
  });

  it('edits notes and saves', async () => {
    const user = userEvent.setup();
    const { onUpdate } = renderCard(checkin());
    await user.click(screen.getByRole('button', { name: /note/ }));
    await user.type(screen.getByLabelText('Notes'), 'Great finale');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onUpdate).toHaveBeenCalledWith({ notes: 'Great finale' });
    await waitFor(() => expect(screen.queryByLabelText('Notes')).toBeNull());
  });

  it('edits time played for games', async () => {
    const user = userEvent.setup();
    const { onUpdate } = renderCard(checkin({ time_played_minutes: 90 }), 'game');
    await user.click(screen.getByRole('button', { name: '1h 30m played' }));
    const hours = screen.getByLabelText('Hours');
    await user.clear(hours);
    await user.type(hours, '2');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onUpdate).toHaveBeenCalledWith({ time_played_minutes: 150 });
  });

  it('does not resend an unchanged date', async () => {
    const user = userEvent.setup();
    const { onUpdate } = renderCard(checkin());
    await user.click(screen.getByTitle('Change date & time'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onUpdate).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Date & time')).toBeNull();
  });

  it('shows the error and keeps the editor open when saving fails', async () => {
    const user = userEvent.setup();
    const { onUpdate } = renderCard(checkin());
    onUpdate.mockRejectedValueOnce(new Error('Server said no'));
    await user.click(screen.getByRole('button', { name: /note/ }));
    await user.type(screen.getByLabelText('Notes'), 'x');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Server said no')).toBeTruthy();
    expect(screen.getByLabelText('Notes')).toBeTruthy();
  });

  it('confirms on the card before deleting', async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, 'confirm');
    const { onDelete } = renderCard(checkin());
    await user.click(screen.getByTitle('Delete check-in'));
    expect(screen.getByText(/Delete this check-in\?/)).toBeTruthy();
    expect(onDelete).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText(/Delete this check-in\?/)).toBeNull();

    await user.click(screen.getByTitle('Delete check-in'));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('shows the error when deleting fails', async () => {
    const user = userEvent.setup();
    const { onDelete } = renderCard(checkin());
    onDelete.mockRejectedValueOnce(new Error('Could not delete'));
    await user.click(screen.getByTitle('Delete check-in'));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Could not delete')).toBeTruthy();
  });
});
