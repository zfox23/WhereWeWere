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

describe('Data page drop zone', () => {
  const choose = async (files: File[]) => {
    // The desktop zone and the phone's button are both rendered; CSS shows one.
    const [input] = await screen.findAllByLabelText('Choose files to import');
    await userEvent.setup({ applyAccept: false }).upload(input, files);
  };
  const html = '<html><body><div class="outer-cell mdl-cell"><p>Flights</p></div></body></html>';
  const preview = {
    filename: 'MyActivity.html', bytes: 10, files: ['MyActivity.html'], time_label: null, export_timezone: 'UTC',
    existing_archive_note_id: null, total: 0, selected: 0, duplicate_count: 0, fallback_count: 0, error_count: 0,
    counts: { searches: 0, views: 0 }, rows: [],
  };

  it('lists what it can import on the landing view', async () => {
    renderData();
    const formats = (await screen.findAllByRole('heading', { name: 'What can I import?' }))[0].parentElement!;
    expect(formats).toHaveTextContent('Google Takeout › My Activity › Flights');
    expect(formats).toHaveTextContent('GPX / TCX files');
  });

  it('hands a recognized file straight to its importer, already loaded', async () => {
    renderData('/data', { '/google-activity/summary': { products: [] }, '/google-activity/import/preview': preview });
    await choose([new File([html], 'MyActivity.html', { type: 'text/html' })]);
    const strip = await screen.findByRole('status');
    expect(strip).toHaveTextContent('Importing: Google Activity');
    expect(strip).toHaveTextContent('MyActivity.html');
    expect(screen.getByTestId('location')).toHaveTextContent('/data?tab=import:google_activity');
    // The importer previewed the dropped file itself; nothing was imported.
    const calls = (fetch as unknown as { mock: { calls: [RequestInfo | URL, RequestInit?][] } }).mock.calls;
    expect(calls.some(([u]) => String(u).includes('/google-activity/import/preview'))).toBe(true);
    expect(calls.some(([u, init]) => String(u).endsWith('/google-activity/import') && init?.method === 'POST')).toBe(false);
  });

  it('works through several imports one at a time', async () => {
    renderData('/data', { '/tracks/preview': { name: 'Ride', activity_type: 'Ride', started_at: '2026-01-01T10:00:00Z', ended_at: '2026-01-01T11:00:00Z', distance_m: 1000, elapsed_time_s: 3600, point_count: 2, duplicate: null },
      '/import/notes/preview': { total: 0, selected: 0, fallback_count: 0, duplicate_count: 0, rows: [] },
    });
    await choose([
      new File(['<?xml version="1.0"?><gpx version="1.1"></gpx>'], 'ride.gpx'),
      new File(['# Day'], 'day.md'),
    ]);
    const strip = await screen.findByRole('status');
    expect(strip).toHaveTextContent('Import 1 of 2');
    await userEvent.click(within(strip).getByRole('button', { name: /Skip to next/ }));
    expect(await screen.findByRole('status')).toHaveTextContent('Import 2 of 2');
    expect(screen.getByTestId('location')).toHaveTextContent('/data?tab=import:notes');
  });

  it('asks which importers to use when several read a file, and says what it can\'t read', async () => {
    renderData();
    await choose([
      new File(['hello'], 'mystery.xyz'),
      new File(['# Day'], 'day.md'),
    ]);
    const dialog = await screen.findByRole('dialog', { name: 'Import files' });
    expect(dialog).toHaveTextContent('day.md');
    expect(within(dialog).getByRole('checkbox', { name: /^Note ›/ })).toBeChecked();
    expect(dialog).toHaveTextContent("can't import mystery.xyz yet");
    expect(dialog).toHaveTextContent('import-data-export');
    expect(dialog).toHaveTextContent('create-checkin-plugin');
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /^Note ›/ }));
    expect(within(dialog).getByRole('button', { name: /Continue/ })).toBeDisabled();
  });

  it('only explains when nothing is recognized', async () => {
    renderData();
    await choose([new File(['hello'], 'mystery.xyz')]);
    const dialog = await screen.findByRole('dialog', { name: 'Import files' });
    expect(within(dialog).getByRole('heading', { name: 'Nothing to import' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Copy request' })).toBeInTheDocument();
  });
});
