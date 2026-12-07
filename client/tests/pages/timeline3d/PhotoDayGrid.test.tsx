import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GHOST_CLICK_MS, PhotoDayGrid } from '../../../src/pages/timeline3d/PhotoDayGrid';

const photos = ['a', 'b', 'c'].map((id) => ({ id, thumbhash: null, originalFileName: `${id}.jpg`, localDateTime: '2026-12-05T10:00:00.000Z' }));

describe('PhotoDayGrid', () => {
  afterEach(cleanup);

  it("shows the day's photos, the tapped one highlighted, each opening in Immich", () => {
    const onClose = vi.fn();
    render(<PhotoDayGrid dateLabel="Saturday, December 5, 2026" photos={photos} highlight="b" immichUrl="https://photos.example" onClose={onClose} />);
    expect(screen.getByRole('dialog', { name: 'Photos from Saturday, December 5, 2026' })).toBeTruthy();
    const links = screen.getAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      'https://photos.example/photos/a',
      'https://photos.example/photos/b',
      'https://photos.example/photos/c',
    ]);
    expect(links[1].getAttribute('aria-current')).toBe('true');
    expect(links[0].getAttribute('aria-current')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('without Immich configured, photos are just images', () => {
    render(<PhotoDayGrid dateLabel="x" photos={photos} highlight="a" immichUrl={null} onClose={() => {}} />);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(screen.getAllByRole('img')).toHaveLength(3);
  });

  it("ignores the tap's own click landing on a photo as the grid opens, but not later taps", () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(10_000);
    render(<PhotoDayGrid dateLabel="x" photos={photos} highlight="b" immichUrl="https://photos.example" onClose={() => {}} />);
    const link = screen.getAllByRole('link')[1];
    // The click that follows the opening tap: not followed.
    expect(fireEvent.click(link)).toBe(false);
    now.mockReturnValue(10_000 + GHOST_CLICK_MS + 1);
    expect(fireEvent.click(link)).toBe(true);
    now.mockRestore();
  });
});
