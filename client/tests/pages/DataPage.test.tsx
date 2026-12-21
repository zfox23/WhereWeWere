import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AuthProvider } from '../../src/contexts/AuthContext';
import { AuthGate } from '../../src/components/AuthGate';
import Data from '../../src/pages/Data';

const ME = {
  id: 'me-id',
  username: 'zach',
  display_name: null,
  is_admin: false,
  must_change_password: false,
  created_at: '2026-01-01T00:00:00Z',
};

function mockApi(overrides: Record<string, unknown> = {}) {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input).replace(/^\/api\/v1/, '').split('?')[0];
    const method = (init?.method ?? 'GET').toUpperCase();
    if (url === '/auth/me') return new Response(JSON.stringify(ME), { status: 200 });
    if (url in overrides) return new Response(JSON.stringify(overrides[url]), { status: 200 });
    return new Response(JSON.stringify(method === 'GET' && url.endsWith('s') ? [] : {}), { status: 200 });
  }));
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

function renderData(path = '/data', overrides?: Record<string, unknown>) {
  mockApi(overrides);
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <AuthGate>
          <Data />
          <LocationProbe />
        </AuthGate>
      </AuthProvider>
    </MemoryRouter>,
  );
}

const nav = async () => screen.findByRole('navigation', { name: 'Data sections' });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Data page', () => {
  it('groups connections, importers and management', async () => {
    renderData();
    const n = await nav();
    for (const heading of ['Connections', 'Import', 'Manage']) {
      expect(within(n).getByRole('heading', { name: heading })).toBeInTheDocument();
    }
    // One entry per service, the app's own and the plugins'.
    for (const name of ['Dawarich', 'Immich', 'LLM', 'Mealie', 'Strava', 'Multi-scrobbler', 'Spotify', 'Plex', 'Steam', 'TMDB', 'Calendars', 'Sleep as Android', 'Health Connect']) {
      expect(within(n).getByRole('button', { name })).toBeInTheDocument();
    }
    // Plugins with file importers.
    for (const name of ['Google Activity', 'Music', 'SCUBA']) {
      expect(within(n).getByRole('button', { name: new RegExp(name) })).toBeInTheDocument();
    }
    expect(within(n).getByRole('button', { name: 'Backup & Restore' })).toBeInTheDocument();
  });

  it('shows each connection\'s status', async () => {
    renderData('/data', {
      '/settings': { dawarich_url: 'https://d.example', dawarich_api_key: 'k', immich_url: null, immich_api_key: null },
      '/food/mealie/status': { configured: true, reachable: false, error: 'down' },
    });
    const n = await nav();
    const dawarich = within(n).getByRole('button', { name: /Dawarich/ });
    expect(await within(dawarich).findByRole('img', { name: 'Connected' })).toBeInTheDocument();
    const immich = within(n).getByRole('button', { name: /Immich/ });
    expect(await within(immich).findByRole('img', { name: 'Not set up' })).toBeInTheDocument();
    const mealie = within(n).getByRole('button', { name: /Mealie/ });
    expect(await within(mealie).findByRole('img', { name: 'Last sync failed' })).toBeInTheDocument();
  });

  it('opens a plugin\'s importers', async () => {
    const user = userEvent.setup();
    renderData('/data', { '/google-activity/summary': { products: [] } });
    await user.click(within(await nav()).getByRole('button', { name: 'Google Activity' }));
    expect(await screen.findByRole('heading', { name: /Import Google Flights activity/ })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/data?tab=import:google_activity');
  });

  it('opens a connection from a deep link', async () => {
    renderData('/data?tab=connection:dawarich', { '/settings': { dawarich_url: 'https://d.example', dawarich_api_key: 'k' } });
    expect(await screen.findByDisplayValue('https://d.example')).toBeInTheDocument();
  });

  it('finds importers by source and file type', async () => {
    const user = userEvent.setup();
    renderData();
    await user.type(await screen.findByRole('searchbox', { name: 'Search data' }), 'takeout');
    const n = await nav();
    expect(within(n).getByRole('button', { name: /Google Activity/ })).toBeInTheDocument();
    expect(within(n).getByRole('button', { name: /Location/ })).toBeInTheDocument();
    expect(within(n).queryByRole('button', { name: /Mealie/ })).not.toBeInTheDocument();
  });

  it('links to Settings for what lives there', async () => {
    const user = userEvent.setup();
    renderData();
    await user.type(await screen.findByRole('searchbox', { name: 'Search data' }), 'wallpaper');
    const n = await nav();
    expect(within(n).getByRole('link', { name: /Settings › Display/ })).toHaveAttribute('href', '/settings?tab=display');
  });
});
