import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { NowPlayingCard } from '../../../src/pages/timeline3d/NowPlayingCard';

const song = (key: string, plays: number) => ({ songKey: key, title: `Song ${key}`, artists: ['Band', 'Guest'], album: null, plays, artId: null, preview: true });

describe('NowPlayingCard', () => {
  afterEach(cleanup);

  it("shows each song in the mix with its artist and the week's plays, as strong as it sounds", () => {
    render(<NowPlayingCard playing={[{ song: song('a', 12), weight: 0.9 }, { song: song('b', 1), weight: 0.4 }]} />);
    const a = screen.getByRole('button', { name: /Song a by Band, Guest/ });
    expect(a.textContent).toContain('12 plays this week');
    expect(screen.getByRole('button', { name: /Song b/ }).textContent).toContain('1 play this week');
    expect((screen.getByRole('button', { name: /Song b/ }) as HTMLElement).style.opacity).toBe('0.4');
  });

  it('shows nothing when nothing plays', () => {
    const { container } = render(<NowPlayingCard playing={[]} />);
    expect(container.textContent).toBe('');
  });
});
