/// <reference types="@testing-library/jest-dom" />
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { TrackFilesImport } from '../ui/TrackFilesImport';

const apiMocks = vi.hoisted(() => ({ preview: vi.fn(), upload: vi.fn() }));

vi.mock('../ui/api', () => ({ tracks: { preview: apiMocks.preview, upload: apiMocks.upload } }));
vi.mock('../../../client/src/api/client', () => ({ settings: { get: vi.fn().mockResolvedValue({}) } }));

const preview = (name: string, duplicate: { id: string; name: string } | null = null) => ({
  name,
  activity_type: 'Cycling',
  started_at: '2026-01-01T10:00:00Z',
  ended_at: '2026-01-01T11:00:00Z',
  distance_m: 12000,
  elapsed_time_s: 3600,
  point_count: 100,
  duplicate,
});

describe('TrackFilesImport', () => {
  beforeEach(() => {
    apiMocks.preview.mockReset().mockImplementation(async (f: File) =>
      f.name === 'old.gpx' ? preview('Old ride', { id: 't1', name: 'Old ride' }) : preview('New ride'));
    apiMocks.upload.mockReset().mockResolvedValue({ id: 't2' });
  });
  afterEach(cleanup);

  it('previews dropped files, leaves ones already imported unticked, and imports the rest', async () => {
    const onImported = vi.fn();
    render(
      <TrackFilesImport
        files={[new File(['<gpx/>'], 'new.gpx'), new File(['<gpx/>'], 'old.gpx')]}
        onImported={onImported}
      />,
    );
    expect(await screen.findByText('New ride')).toBeInTheDocument();
    expect(await screen.findByText('Already imported as “Old ride”')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Import new.gpx' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Import old.gpx' })).not.toBeChecked();
    expect(apiMocks.upload).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: /Import 1 track/ }));
    expect(await screen.findByText(/Imported 1 track\./)).toBeInTheDocument();
    expect(apiMocks.upload).toHaveBeenCalledTimes(1);
    expect(apiMocks.upload.mock.calls[0][0].name).toBe('new.gpx');
    expect(onImported).toHaveBeenCalledTimes(1);
  });

  it('shows a file it could not read without offering to import it', async () => {
    apiMocks.preview.mockRejectedValueOnce(new Error('Invalid GPX: no track points'));
    render(<TrackFilesImport files={[new File(['<gpx/>'], 'broken.gpx')]} />);
    expect(await screen.findByText('Invalid GPX: no track points')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Import broken.gpx' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Import \d track/ })).not.toBeInTheDocument();
  });
});
