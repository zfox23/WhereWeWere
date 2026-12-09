import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LinkedInImportSection } from '../ui/LinkedInImportSection';

const api = vi.hoisted(() => ({ preview: vi.fn(), run: vi.fn() }));

vi.mock('../ui/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../ui/api')>()),
  linkedinImport: { preview: api.preview, run: api.run },
}));

vi.mock('../../../client/src/utils/slugify', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../client/src/utils/slugify')>()),
  deviceTimezone: () => 'America/Chicago',
}));

const row = (index: number, extra: Record<string, unknown> = {}) => ({
  index, kind: 'share', source_file: 'Shares.csv', title: 'Shared on LinkedIn', excerpt: `Post ${index}`,
  checked_in_at: '2026-09-17T16:21:48.000Z', timezone: 'America/Chicago', local_date: '2026-09-17', tz_source: 'history',
  duplicate: null, draft: false, selected_default: true, error: null, word_count: 12, ...extra,
});

const preview = (rows: ReturnType<typeof row>[], extra: Record<string, unknown> = {}) => ({
  filename: 'Complete_LinkedInDataExport_12-08-2026.zip', bytes: 480 * 1024, export_date: '2026-12-08', file_count: 56,
  existing_archive_note_id: null, default_tag: 'Imported from LinkedIn',
  total: rows.length, selected: rows.filter((r) => r.selected_default).length, fallback_count: 0,
  duplicate_count: rows.filter((r) => r.duplicate).length, skipped_reposts: 2,
  counts: { share: rows.filter((r) => r.kind === 'share').length, article: rows.filter((r) => r.kind === 'article').length, recommendation_received: 0, recommendation_given: 0 },
  rows, ...extra,
});

const zip = () => new File(['PK'], 'Complete_LinkedInDataExport_12-08-2026.zip', { type: 'application/zip' });

describe('LinkedInImportSection', () => {
  beforeEach(() => Object.values(api).forEach((fn) => fn.mockReset()));
  afterEach(cleanup);

  it('previews, lets rows and the tag change, and imports with the archive kept', async () => {
    api.preview.mockResolvedValue(preview([
      row(0),
      row(1, { duplicate: 'imported', selected_default: false }),
      row(2, { kind: 'article', title: 'On Values', source_file: 'Articles/Articles/values.html', draft: true }),
    ]));
    api.run.mockResolvedValue({ imported: 1, skipped: 2, imported_ids: ['a'], archive_note_id: 'arch-1' });
    const onImported = vi.fn();
    render(<MemoryRouter><LinkedInImportSection onImported={onImported} /></MemoryRouter>);

    const file = zip();
    await userEvent.upload(screen.getByLabelText('LinkedIn export (.zip)'), file);
    await screen.findByText('On Values');
    expect(api.preview).toHaveBeenCalledWith(file, 'America/Chicago');
    expect(screen.getByText('2 selected')).toBeTruthy();
    expect(screen.getByText('Already imported')).toBeTruthy();
    expect(screen.getByText(/Unpublished draft/)).toBeTruthy();
    expect(screen.getByText('2 reposts without your own text left out')).toBeTruthy();

    // The tag defaults to "Imported from LinkedIn" and can be changed; the archive box starts unticked.
    const tag = screen.getByLabelText('Tag for every imported note') as HTMLInputElement;
    expect(tag.value).toBe('Imported from LinkedIn');
    const keep = screen.getByRole('checkbox', { name: /Keep the export as a note/ }) as HTMLInputElement;
    expect(keep.checked).toBe(false);
    await userEvent.clear(tag);
    await userEvent.type(tag, 'LinkedIn');
    await userEvent.click(keep);

    await userEvent.click(screen.getByLabelText(/Import article from 2026-09-17: On Values/));
    await userEvent.click(screen.getByRole('button', { name: 'Import 1 note + keep the export' }));

    await waitFor(() => expect(api.run).toHaveBeenCalledWith(file, {
      fallbackTimezone: 'America/Chicago', selected: [0], tag: 'LinkedIn', keepArchive: true,
    }));
    expect(await screen.findByText(/Imported 1 note/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'a new note' }).getAttribute('href')).toBe('/notes/arch-1');
    expect(onImported).toHaveBeenCalled();
  });

  it('allows keeping only the export when nothing is ticked', async () => {
    api.preview.mockResolvedValue(preview([row(0, { duplicate: 'imported', selected_default: false })], { existing_archive_note_id: 'old' }));
    api.run.mockResolvedValue({ imported: 0, skipped: 1, imported_ids: [], archive_note_id: 'arch-2' });
    render(<MemoryRouter><LinkedInImportSection /></MemoryRouter>);
    await userEvent.upload(screen.getByLabelText('LinkedIn export (.zip)'), zip());
    await screen.findByText('Shared on LinkedIn');
    expect(screen.getByText(/This exact file is already attached to/)).toBeTruthy();

    const button = screen.getByRole('button', { name: 'Keep the export as a note' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByRole('checkbox', { name: /Keep the export as a note/ }));
    expect((button as HTMLButtonElement).disabled).toBe(false);
    await userEvent.click(button);
    await waitFor(() => expect(api.run).toHaveBeenCalledWith(expect.any(File), expect.objectContaining({ selected: [], keepArchive: true })));
  });

  it('shows why an upload was refused', async () => {
    api.preview.mockRejectedValue(new Error('This doesn’t look like a LinkedIn data export'));
    render(<MemoryRouter><LinkedInImportSection /></MemoryRouter>);
    await userEvent.upload(screen.getByLabelText('LinkedIn export (.zip)'), zip());
    expect(await screen.findByText(/doesn’t look like a LinkedIn data export/)).toBeTruthy();
  });
});
