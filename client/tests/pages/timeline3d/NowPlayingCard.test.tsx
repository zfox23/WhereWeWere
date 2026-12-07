import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { NowPlayingCard } from '../../../src/pages/timeline3d/NowPlayingCard';

const song = (key: string, plays: number) => ({ songKey: key, title: `Song ${key}`, artists: ['Band', 'Guest'], album: null, plays, artId: null, preview: true, previewPending: false });

describe('NowPlayingCard', () => {
  afterEach(cleanup);

  it("shows one card, for the loudest song, with its artist and the period's plays", () => {
    render(<NowPlayingCard playing={[{ song: song('a', 12), weight: 0.9 }, { song: song('b', 1), weight: 0.4 }]} period="week" />);
    const cards = screen.getAllByRole('button');
    expect(cards).toHaveLength(1);
    expect(cards[0].getAttribute('aria-label')).toMatch(/Song a by Band, Guest/);
    expect(cards[0].textContent).toContain('12 plays that week');
  });

  it('changes its contents, not the card, when the song changes', () => {
    const { rerender } = render(<NowPlayingCard playing={[{ song: song('a', 12), weight: 1 }]} period="day" />);
    const card = screen.getByRole('button');
    rerender(<NowPlayingCard playing={[{ song: song('b', 1), weight: 1 }]} period="day" />);
    expect(screen.getByRole('button')).toBe(card);
    expect(card.textContent).toContain('Song b');
    expect(card.textContent).toContain('1 play that day');
  });

  it('shows nothing when nothing plays', () => {
    const { container } = render(<NowPlayingCard playing={[]} period="month" />);
    expect(container.textContent).toBe('');
  });
});
