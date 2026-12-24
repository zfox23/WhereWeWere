import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ summary: vi.fn(), preview: vi.fn(), run: vi.fn() }));
vi.mock('../../plugins/google_activity/ui/api', () => ({
  googleActivity: { summary: api.summary },
  googleSearchImport: { preview: api.preview, run: api.run },
}));

import { SearchImportSection } from '../../plugins/google_activity/ui/SearchImportSection';

const PREVIEW = {
  filename: 'MyActivity.json', bytes: 5000, files: ['MyActivity.json'], time_label: null, export_timezone: 'America/New_York',
  existing_archive_note_id: null, total: 5, new_count: 4, already_imported: 1, repeats: 0, unreadable: 0, fallback_count: 0,
  counts: { searches: 3, visits: 2, ads: 1, places: 1, located: 1 },
  left_out: [{ label: 'Used Search', count: 2 }],
  years: [{ year: 2025, searches: 3, visits: 2 }],
  samples: [{ kind: 'search', text: 'lighthouse cafe', places: ['Lighthouse Cafe'], ad: false, checked_in_at: '2025-03-02T15:00:05.900Z', timezone: 'America/New_York' }],
};
const file = () => new File(['[]'], 'MyActivity.json', { type: 'application/json' });

async function pick() {
  render(<MemoryRouter><SearchImportSection /></MemoryRouter>);
  await userEvent.upload(screen.getByLabelText(/Search history: MyActivity/), file());
}

describe('SearchImportSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.summary.mockResolvedValue({ products: [] });
    api.preview.mockResolvedValue(PREVIEW);
    api.run.mockResolvedValue({ imported: { searches: 3, visits: 1 }, archive_note_id: 'n1' });
  });

  it('previews without importing, then imports and links the kept file', async () => {
    await pick();
    expect(await screen.findByText('lighthouse cafe')).toBeInTheDocument();
    expect(screen.getByText('1 already imported')).toBeInTheDocument();
    expect(screen.getByText(/“Used Search…” \(2\)/)).toBeInTheDocument();
    expect(api.run).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('checkbox', { name: /Keep the file as a note/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Import 4 entries + keep the file' }));
    expect(await screen.findByText(/Imported 3 searches and 1 visited page\./)).toBeInTheDocument();
    expect(api.run).toHaveBeenCalledWith(expect.any(File), { exportTimezone: 'America/New_York', keepArchive: true });
    expect(screen.getByRole('link', { name: 'a new note' })).toHaveAttribute('href', '/notes/n1');
  });

  it('offers only to keep the file when nothing is new', async () => {
    api.preview.mockResolvedValue({ ...PREVIEW, new_count: 0, already_imported: 5 });
    await pick();
    expect(await screen.findByRole('button', { name: 'Nothing new to import' })).toBeDisabled();
    await userEvent.click(screen.getByRole('checkbox', { name: /Keep the file as a note/ }));
    expect(screen.getByRole('button', { name: 'Keep the file as a note' })).toBeEnabled();
  });

  it('shows why a file was refused', async () => {
    api.preview.mockRejectedValue(new Error('No Google Search activity found.'));
    await pick();
    expect(await screen.findByText('No Google Search activity found.')).toBeInTheDocument();
  });
});
