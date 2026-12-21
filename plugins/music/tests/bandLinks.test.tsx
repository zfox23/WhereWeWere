/** Band Class links into the app: real links there, plain text in an exported copy. */
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

const exported = vi.hoisted(() => ({ on: false }));
vi.mock('../../../client/src/toyExport/mode', async (orig) => ({
  ...(await orig<object>()),
  isToyExport: () => exported.on,
}));

import { AppLink, ArtistList, albumTo } from '../ui/band/links';

const view = () =>
  render(
    <MemoryRouter>
      <AppLink to={albumTo('abc', null)}>The Album</AppLink>
      <ArtistList names={['One', 'Two']} />
      <AppLink to={albumTo(null, null)}>No album</AppLink>
    </MemoryRouter>,
  );

describe('band links', () => {
  afterEach(() => {
    cleanup();
    exported.on = false;
  });

  it('links albums and each artist in the app; nothing to link stays text', () => {
    view();
    expect(screen.getByRole('link', { name: 'The Album' })).toHaveAttribute('href', '/music/album?ref=abc');
    expect(screen.getByRole('link', { name: 'Two' })).toHaveAttribute('href', '/music/artist?name=Two');
    expect(screen.queryByRole('link', { name: 'No album' })).toBeNull();
  });

  it('is plain text in an exported copy', () => {
    exported.on = true;
    view();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(screen.getByText('The Album')).toBeInTheDocument();
  });
});
