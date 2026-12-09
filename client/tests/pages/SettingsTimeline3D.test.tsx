import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const { getMock, updateMock } = vi.hoisted(() => ({ getMock: vi.fn(), updateMock: vi.fn() }));

vi.mock('../../src/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/client')>();
  return { ...actual, settings: { ...actual.settings, get: getMock, update: updateMock } };
});

import { Timeline3DSection } from '../../src/pages/settings/display/Timeline3DSection';
import { LANE_PALETTES } from '../../src/pages/timeline3d/laneColors';

function renderOpen() {
  localStorage.setItem('display-section-open:timeline3d', '1');
  return render(<Timeline3DSection />);
}

/** The lanes' hex boxes, left to right. */
function hexBoxes(): HTMLInputElement[] {
  return screen.getAllByRole('textbox').filter((el) => /hex colour$/.test(el.getAttribute('aria-label') ?? '')) as HTMLInputElement[];
}

describe('Settings → Display → 3D Timeline', () => {
  beforeEach(() => {
    localStorage.clear();
    getMock.mockReset();
    updateMock.mockReset();
    updateMock.mockResolvedValue({});
  });
  afterEach(cleanup);

  it('shows the saved theme and saves a new one', async () => {
    getMock.mockResolvedValue({ lane_colors: { theme: 'default' } });
    renderOpen();
    expect((await screen.findByRole('radio', { name: /By check-in type/ })).getAttribute('aria-checked')).toBe('true');
    await userEvent.click(screen.getByRole('radio', { name: /Pastel/ }));
    expect(updateMock).toHaveBeenCalledWith({ lane_colors: { theme: 'pastel' } });
    expect(screen.queryByLabelText('Paste colours')).toBeNull();
  });

  it('starts Custom from the theme you were on, in lane order: Photos first, Heart rate last', async () => {
    getMock.mockResolvedValue({ lane_colors: { theme: 'pastel' } });
    renderOpen();
    await userEvent.click(await screen.findByRole('radio', { name: /Custom/ }));
    const saved = updateMock.mock.calls[0][0].lane_colors;
    expect(saved.theme).toBe('custom');
    expect(saved.custom).toMatchObject(LANE_PALETTES.pastel);
    const boxes = hexBoxes();
    expect(boxes[0].getAttribute('aria-label')).toBe('Photos hex colour');
    expect(boxes[0].value).toBe(LANE_PALETTES.pastel.photos);
    expect(boxes[boxes.length - 1].getAttribute('aria-label')).toBe('Heart rate hex colour');
  });

  it('fills lanes in order from a space-separated paste, and says what it left out', async () => {
    getMock.mockResolvedValue({ lane_colors: { theme: 'custom', custom: { heart_rate: '#000000' } } });
    renderOpen();
    const field = await screen.findByLabelText('Paste colours');
    fireEvent.change(field, { target: { value: '#111111 222222 #ABC nope' } });
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
    const boxes = hexBoxes();
    expect(boxes.slice(0, 3).map((b) => b.value)).toEqual(['#111111', '#222222', '#aabbcc']);
    // Lanes past the paste keep what they had.
    expect(boxes[boxes.length - 1].value).toBe('#000000');
    expect(screen.getByText(/Coloured 3 of \d+ lanes\. Skipped what isn't a hex colour: nope\./)).toBeTruthy();
    const saved = updateMock.mock.calls.at(-1)![0].lane_colors;
    expect(saved.custom).toMatchObject({ photos: '#111111', heart_rate: '#000000' });
  });

  it('ignores extra pasted colours beyond the last lane', async () => {
    getMock.mockResolvedValue({ lane_colors: { theme: 'custom', custom: {} } });
    renderOpen();
    const field = await screen.findByLabelText('Paste colours');
    const n = hexBoxes().length;
    fireEvent.change(field, { target: { value: Array.from({ length: n + 2 }, () => '#123456').join(' ') } });
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByText(new RegExp(`Coloured ${n} of ${n} lanes\\. Ignored 2 extra\\.`))).toBeTruthy();
  });

  it('saves a typed hex once it is valid, and flags one that isn’t', async () => {
    getMock.mockResolvedValue({ lane_colors: { theme: 'custom', custom: {} } });
    renderOpen();
    await screen.findByLabelText('Paste colours');
    const photos = screen.getByLabelText('Photos hex colour') as HTMLInputElement;
    fireEvent.change(photos, { target: { value: '#12' } });
    expect(photos.getAttribute('aria-invalid')).toBe('true');
    fireEvent.change(photos, { target: { value: '#123456' } });
    expect(photos.getAttribute('aria-invalid')).toBe('false');
    await waitFor(() =>
      expect(updateMock).toHaveBeenCalledWith({ lane_colors: { theme: 'custom', custom: expect.objectContaining({ photos: '#123456' }) } }),
    );
    // Debounced: one save for the valid value, none for the partial one.
    expect(updateMock).toHaveBeenCalledTimes(1);
  });
});
