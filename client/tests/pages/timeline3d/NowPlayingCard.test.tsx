import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NowPlayingCard } from '../../../src/pages/timeline3d/NowPlayingCard';
import { useSoundtrack, VOLUME_KEY } from '../../../src/pages/timeline3d/useSoundtrack';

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

  it('has a volume slider from 0 to 1 that reports changes', () => {
    const onVolume = vi.fn();
    render(<NowPlayingCard playing={[{ song: song('a', 2), weight: 1 }]} period="week" volume={0.5} onVolume={onVolume} />);
    const slider = screen.getByRole('slider', { name: 'Soundtrack volume' }) as HTMLInputElement;
    expect(slider.min).toBe('0');
    expect(slider.max).toBe('1');
    expect(slider.value).toBe('0.5');
    fireEvent.change(slider, { target: { value: '0.25' } });
    expect(onVolume).toHaveBeenCalledWith(0.25);
    // The slider isn't part of the Spotify button.
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('has no slider without a volume handler', () => {
    render(<NowPlayingCard playing={[{ song: song('a', 2), weight: 1 }]} period="week" />);
    expect(screen.queryByRole('slider')).toBeNull();
  });
});

describe('soundtrack volume', () => {
  afterEach(() => localStorage.clear());

  it('starts at full volume and remembers changes on this device', () => {
    const noCamera = () => null;
    const first = renderHook(() => useSoundtrack(noCamera, true));
    expect(first.result.current.volume).toBe(1);
    act(() => first.result.current.setVolume(0.3));
    expect(first.result.current.volume).toBe(0.3);
    expect(localStorage.getItem(VOLUME_KEY)).toBe('0.3');
    first.unmount();
    const again = renderHook(() => useSoundtrack(noCamera, true));
    expect(again.result.current.volume).toBe(0.3);
    act(() => again.result.current.setVolume(7));
    expect(again.result.current.volume).toBe(1);
  });
});
