import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhotoDayGrid } from '../../../src/pages/timeline3d/PhotoDayGrid';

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
});
