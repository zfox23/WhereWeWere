import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GoogleTimelineImportSection } from '../ui/GoogleTimelineImportSection';

const api = vi.hoisted(() => ({
  upload: vi.fn(),
  startImport: vi.fn(),
  discard: vi.fn(),
  job: vi.fn(),
  cancelJob: vi.fn(),
  history: vi.fn(),
  deleteHistory: vi.fn(),
}));

vi.mock('../ui/googleTimelineApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../ui/googleTimelineApi')>()),
  googleTimeline: api,
}));

vi.mock('../../../client/src/utils/slugify', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../client/src/utils/slugify')>()),
  deviceTimezone: () => 'America/New_York',
}));

const row = (index: number, extra: Record<string, unknown> = {}) => ({
  index,
  checked_in_at: '2024-10-02T13:00:00.000Z',
  ended_at: '2024-10-02T14:30:00.000Z',
  timezone: 'America/New_York',
  local_date: '2024-10-02',
  name: `Place ${index}`,
  address: '28-01 24th Ave, Queens, NY 11102, USA',
  place_id: `P${index}`,
  venue: null,
  duplicate: null,
  selected_default: false,
  file: 'Semantic Location History/2024/2024_OCTOBER.json',
  ...extra,
});

const preview = (rows: ReturnType<typeof row>[], extra: Record<string, unknown> = {}) => ({
  upload: { id: 'up-1', filename: 'takeout-20241209T130510Z-001.zip', bytes: 3 * 1024 * 1024, created_at: '2026-12-09T00:00:00Z' },
  formats: ['takeout-records', 'takeout-semantic'],
  files: [],
  other_files: ['Settings.json'],
  export_date: '2024-12-09',
  first: '2024-09-11T00:05:39.462Z',
  last: '2024-10-03T13:47:08.999Z',
  raw_points: 28,
  kept_points: 18,
  inaccurate_points: 0,
  unusable_items: 0,
  visits: 5,
  trips: { WALKING: 1, IN_SUBWAY: 1 },
  existing_history: 0,
  visits_home_work: 2,
  visits_unnamed: 0,
  rows,
  existing_archive_note_id: null,
  ...extra,
});

const done = <T,>(result: T) => ({ id: 'j', status: 'completed', progress: {}, result, error: null });
const zip = () => new File(['PK'], 'takeout-20241209T130510Z-001.zip', { type: 'application/zip' });

function renderIt() {
  return render(<MemoryRouter><GoogleTimelineImportSection /></MemoryRouter>);
}

describe('GoogleTimelineImportSection', () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    api.history.mockResolvedValue({ points: 0, visits: 0, first: null, last: null });
    api.discard.mockResolvedValue(undefined);
  });
  afterEach(cleanup);

  it('previews, ticks only existing venues, toggles all/none, and imports with the archive kept', async () => {
    api.upload.mockResolvedValue({ upload: preview([]).upload, job_id: 'scan-1' });
    api.job.mockImplementation(async (id: string) =>
      id === 'scan-1'
        ? done(preview([
          row(0, { name: 'Mighty Oak Roasters', venue: { id: 'v1', name: 'Mighty Oak Roasters' }, selected_default: true }),
          row(1, { name: 'Brand New Bar' }),
          row(2, { name: 'Overlapping Deli', duplicate: 'overlap' }),
        ]))
        : done({ history_points_added: 18, history_visits_added: 5, history_already_there: 0, checkins_imported: 1, checkins_skipped: 0, venues_created: 0, archive_note_id: 'note-1' }),
    );
    api.startImport.mockResolvedValue({ job_id: 'import-1' });
    renderIt();

    await userEvent.upload(screen.getByLabelText('Google Timeline export (.zip or .json)'), zip());
    await screen.findByText('Brand New Bar');
    expect(screen.getByText('18 history points (of 28 raw)')).toBeTruthy();
    expect(screen.getByText('2 at Home/Work (history only)')).toBeTruthy();
    expect(screen.getByText('2 trips')).toBeTruthy();
    expect(screen.getByText(/At your venue “Mighty Oak Roasters”/)).toBeTruthy();
    expect(screen.getByText('New venue')).toBeTruthy();
    expect(screen.getByText('You have a check-in nearby then')).toBeTruthy();

    const oak = screen.getByLabelText('Check in at Mighty Oak Roasters on 2024-10-02') as HTMLInputElement;
    const bar = screen.getByLabelText('Check in at Brand New Bar on 2024-10-02') as HTMLInputElement;
    const deli = screen.getByLabelText('Check in at Overlapping Deli on 2024-10-02') as HTMLInputElement;
    expect([oak.checked, bar.checked, deli.checked, deli.disabled]).toEqual([true, false, false, true]);

    // All, then none, then pick one back.
    const all = screen.getByLabelText('Import all or none of the named places as location check-ins') as HTMLInputElement;
    await userEvent.click(all);
    expect([oak.checked, bar.checked, deli.checked]).toEqual([true, true, false]);
    await userEvent.click(all);
    expect([oak.checked, bar.checked]).toEqual([false, false]);
    await userEvent.click(oak);

    // The archive box starts unticked.
    const keep = screen.getByLabelText(/Keep the export as a note/) as HTMLInputElement;
    expect(keep.checked).toBe(false);
    await userEvent.click(keep);
    await userEvent.click(screen.getByRole('button', { name: 'Import history + 1 check-in + keep the export' }));

    await screen.findByText(/Added 18 points and 5 visits/);
    expect(api.startImport).toHaveBeenCalledWith('up-1', { selected: [0], keepArchive: true, timezone: 'America/New_York' });
    expect(screen.getByRole('link', { name: 'a new note' }).getAttribute('href')).toBe('/notes/note-1');
  });

  it('imports just the history when nothing is ticked, and says why a phone export has no places', async () => {
    api.upload.mockResolvedValue({ upload: preview([]).upload, job_id: 'scan-1' });
    api.job.mockImplementation(async (id: string) =>
      id === 'scan-1'
        ? done(preview([], { formats: ['device-ios'], visits_unnamed: 4 }))
        : done({ history_points_added: 3, history_visits_added: 4, history_already_there: 0, checkins_imported: 0, checkins_skipped: 0, venues_created: 0, archive_note_id: null }),
    );
    api.startImport.mockResolvedValue({ job_id: 'import-1' });
    renderIt();
    await userEvent.upload(screen.getByLabelText('Google Timeline export (.zip or .json)'), zip());
    await screen.findByText(/the phone export has no place names/);
    await userEvent.click(screen.getByRole('button', { name: 'Import history' }));
    await screen.findByText(/Added 3 points and 4 visits/);
    expect(api.startImport).toHaveBeenCalledWith('up-1', { selected: [], keepArchive: false, timezone: 'America/New_York' });
  });

  it('shows a failed read, and discards the upload on cancel', async () => {
    api.upload.mockResolvedValueOnce({ upload: preview([]).upload, job_id: 'scan-1' });
    api.job.mockResolvedValueOnce({ id: 'scan-1', status: 'failed', progress: {}, result: null, error: 'This doesn’t look like a Google Timeline export' });
    renderIt();
    await userEvent.upload(screen.getByLabelText('Google Timeline export (.zip or .json)'), zip());
    await screen.findByText(/doesn’t look like a Google Timeline export/);

    api.upload.mockResolvedValueOnce({ upload: preview([]).upload, job_id: 'scan-2' });
    api.job.mockResolvedValueOnce(done(preview([row(0)])));
    await userEvent.upload(screen.getByLabelText('Google Timeline export (.zip or .json)'), zip());
    await screen.findByText('Place 0');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(api.discard).toHaveBeenCalledWith('up-1');
    expect(screen.queryByText('Place 0')).toBeNull();
  });

  it('shows the history you have and deletes it after confirming', async () => {
    api.history
      .mockResolvedValueOnce({
        points: 1200,
        visits: 30,
        first: '2024-09-11T00:00:00Z',
        last: '2024-10-03T00:00:00Z',
        sources: [{ source: 'google-records', points: 1200, visits: 30, first: '2024-09-11T00:00:00Z', last: '2024-10-03T00:00:00Z' }],
      })
      .mockResolvedValue({ points: 0, visits: 0, first: null, last: null, sources: [] });
    api.deleteHistory.mockResolvedValue({ deleted: 1230 });
    renderIt();
    await screen.findByText(/1,200 points and 30 visits, 2024-09-11 to 2024-10-03/);
    await userEvent.click(screen.getByRole('button', { name: 'Delete location history' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete location history' }));
    await waitFor(() => expect(api.deleteHistory).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText(/1,200 points/)).toBeNull());
    expect(api.deleteHistory).toHaveBeenCalledWith(undefined);
    // One source: no per-source delete.
    expect(screen.queryByRole('button', { name: /Delete this source/ })).toBeNull();
  });

  it('breaks history down by source and deletes just one', async () => {
    api.history
      .mockResolvedValueOnce({
        points: 1500,
        visits: 40,
        first: '2020-01-01T00:00:00Z',
        last: '2024-10-03T00:00:00Z',
        sources: [
          { source: 'google-records', points: 1200, visits: 0, first: '2020-01-01T00:00:00Z', last: '2024-10-03T00:00:00Z' },
          { source: 'google-semantic', points: 300, visits: 40, first: '2021-05-01T00:00:00Z', last: '2024-09-30T00:00:00Z' },
        ],
      })
      .mockResolvedValue({
        points: 1200,
        visits: 0,
        first: '2020-01-01T00:00:00Z',
        last: '2024-10-03T00:00:00Z',
        sources: [{ source: 'google-records', points: 1200, visits: 0, first: '2020-01-01T00:00:00Z', last: '2024-10-03T00:00:00Z' }],
      });
    api.deleteHistory.mockResolvedValue({ deleted: 340 });
    renderIt();
    await screen.findByText('Google Takeout: Semantic Location History');
    expect(screen.getByText('Google Takeout: raw locations')).toBeTruthy();
    expect(screen.getByText(/300 points and 40 visits, 2021-05-01 to 2024-09-30/)).toBeTruthy();

    const semantic = 'Delete this source: Google Takeout: Semantic Location History';
    await userEvent.click(screen.getByRole('button', { name: semantic }));
    await screen.findByText(/Delete everything from Google Takeout: Semantic Location History\?/);
    await userEvent.click(screen.getByRole('button', { name: semantic }));
    await waitFor(() => expect(api.deleteHistory).toHaveBeenCalledWith('google-semantic'));
    await waitFor(() => expect(screen.queryByText('Google Takeout: Semantic Location History')).toBeNull());
  });
});
