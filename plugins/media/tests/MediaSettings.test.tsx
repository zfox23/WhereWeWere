import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlexConnection, TmdbConnection } from '../ui/MediaSettings';

const mocks = vi.hoisted(() => ({
  token: vi.fn(),
  stats: vi.fn(),
  settingsGet: vi.fn(),
  settingsSet: vi.fn(),
}));

vi.mock('../ui/api', () => ({
  plexWebhook: { token: mocks.token, stats: mocks.stats },
}));

vi.mock('../../../client/src/plugins/api', () => ({
  plugins: { settings: { get: mocks.settingsGet, set: mocks.settingsSet } },
}));


describe('PlexConnection webhook URL', () => {
  beforeEach(() => {
    mocks.stats.mockResolvedValue({ count: 3 });
    mocks.settingsGet.mockResolvedValue({});
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('shows the per-user URL ending in the webhook token', async () => {
    mocks.token.mockResolvedValue({ token: 'abc123' });
    render(<PlexConnection />);
    expect(await screen.findByText(`${window.location.origin}/api/v1/webhook/plex/abc123`)).toBeTruthy();
    expect(screen.getByText(/Regenerating your webhook token in Account settings changes it/)).toBeTruthy();
    expect((screen.getByRole('button', { name: /copy/i }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('never shows a tokenless URL while the token is missing', async () => {
    mocks.token.mockRejectedValue(new Error('nope'));
    render(<PlexConnection />);
    expect(await screen.findByText('Could not load your webhook URL')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(/\/api\/v1\/webhook\/plex/)).toBeNull());
    expect((screen.getByRole('button', { name: /copy/i }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('TmdbConnection', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('saves only its own key, leaving the other media keys alone', async () => {
    mocks.settingsGet.mockResolvedValue({ tmdb_api_key: 'old', hardcover_api_key: 'keep' });
    mocks.settingsSet.mockResolvedValue({});
    const user = userEvent.setup();
    render(<TmdbConnection />);
    const input = await screen.findByLabelText('TMDB API key');
    await waitFor(() => expect((input as HTMLInputElement).value).toBe('old'));
    await user.clear(input);
    await user.type(input, 'new');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.settingsSet).toHaveBeenCalledWith('media', { tmdb_api_key: 'new' }));
  });
});
