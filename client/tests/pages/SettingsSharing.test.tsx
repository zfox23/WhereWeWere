import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describeShare, SharingTab } from '../../src/pages/settings/SharingTab';
import type { IncomingShare, OutgoingShare } from '../../src/api/client';

const outgoing: OutgoingShare = {
  id: 'out-1',
  grantee: { id: 'g1', username: 'alex', display_name: 'Alex' },
  all_types: false,
  checkin_types: ['mood'],
  share_immich: true,
  grantee_showing: false,
  active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const incoming: IncomingShare = {
  id: 'in-1',
  owner: { id: 'o1', username: 'sam', display_name: null },
  all_types: true,
  checkin_types: ['mood', 'music'],
  share_immich: true,
  show_checkins: false,
  show_photos: false,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const bandPeople = (sharing: boolean) => ({
  me: { id: 'me', handle: 'me', name: 'Me' },
  sharing,
  given: [{ id: 'i1', person: { id: 'g1', handle: 'alex', name: 'Alex' }, status: 'accepted', at: '', open: sharing }],
  received: [],
  link: null,
});

function mockApi() {
  const calls: { method: string; url: string; body: unknown }[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input).replace(/^\/api\/v1/, '');
    const method = (init?.method ?? 'GET').toUpperCase();
    calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (method === 'GET' && url === '/sharing') {
      return new Response(JSON.stringify({ outgoing: [outgoing], incoming: [incoming] }), { status: 200 });
    }
    if (url === '/music/band/people') return new Response(JSON.stringify(bandPeople(false)), { status: 200 });
    if (url === '/music/band/people/sharing') return new Response(JSON.stringify(bandPeople(JSON.parse(String(init!.body)).on)), { status: 200 });
    if (method === 'POST') return new Response(JSON.stringify({ id: 'new' }), { status: 201 });
    return new Response(null, { status: 204 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Settings → Sharing', () => {
  it('describes what a share covers', () => {
    expect(describeShare({ all_types: true, checkin_types: [], share_immich: true })).toBe('All check-ins and Immich photos');
    expect(describeShare({ all_types: false, checkin_types: [], share_immich: true })).toBe('Immich photos');
    expect(describeShare({ all_types: true, checkin_types: [], share_immich: true, share_location_history: true })).toBe('All check-ins, Immich photos and location history');
  });

  it('lists who you share with and who shares with you', async () => {
    mockApi();
    render(<SharingTab immichConfigured />, { wrapper: MemoryRouter });
    expect(await screen.findByText('Alex')).toBeTruthy();
    expect(screen.getByText(/haven't switched it on yet/)).toBeTruthy();
    // The incoming person carries their initial dot.
    expect(screen.getAllByRole('img', { name: 'Shared by sam' }).length).toBeGreaterThan(0);
  });

  it('turns on showing their check-ins', async () => {
    const calls = mockApi();
    render(<SharingTab immichConfigured />, { wrapper: MemoryRouter });
    const toggle = await screen.findByRole('switch', { name: /Show their check-ins/ });
    await userEvent.click(toggle);
    expect(calls).toContainEqual({ method: 'PATCH', url: '/sharing/incoming/in-1', body: { show_checkins: true } });
  });

  it('shares chosen types with a username', async () => {
    const calls = mockApi();
    render(<SharingTab immichConfigured />, { wrapper: MemoryRouter });
    await screen.findByText('Alex');
    const form = screen.getByLabelText('Their username').closest('form')!;
    const share = within(form).getByRole('button', { name: /Share/ });
    expect((share as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(screen.getByLabelText('Their username'), 'jo');
    await userEvent.click(within(form).getByLabelText('Mood'));
    await userEvent.click(share);
    expect(calls).toContainEqual({
      method: 'POST',
      url: '/sharing/outgoing',
      body: { username: 'jo', all_types: false, checkin_types: ['mood'], share_immich: false, share_location_history: false },
    });
  });

  it('asks before stopping a share', async () => {
    const calls = mockApi();
    render(<SharingTab immichConfigured />, { wrapper: MemoryRouter });
    await screen.findByText('Alex');
    await userEvent.click(screen.getByRole('button', { name: /Stop sharing/ }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    const confirm = screen.getAllByRole('button', { name: /Stop sharing/ }).at(-1)!;
    await userEvent.click(confirm);
    expect(calls).toContainEqual({ method: 'DELETE', url: '/sharing/outgoing/out-1', body: undefined });
  });

  it('has a switch of its own for Band Class, off until turned on', async () => {
    const calls = mockApi();
    render(<SharingTab immichConfigured={false} />, { wrapper: MemoryRouter });
    const box = await screen.findByRole('checkbox', { name: /Let the people I’ve invited into my classroom/ });
    expect(box).not.toBeChecked();
    expect(screen.getByText('Alex could visit if you switched this on.')).toBeInTheDocument();
    await userEvent.click(box);
    expect(await screen.findByText('Alex can visit.')).toBeInTheDocument();
    expect(calls.at(-1)).toEqual({ method: 'PUT', url: '/music/band/people/sharing', body: { on: true } });
    expect(screen.getByRole('link', { name: /Invites and the link/ })).toHaveAttribute('href', '/toys/band/people');
  });
});
