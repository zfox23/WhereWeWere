import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NoteCheckIn from '../ui/NoteCheckIn';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  tags: vi.fn(),
  uploadFiles: vi.fn(),
  removeFile: vi.fn(),
}));

vi.mock('../ui/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../ui/api')>()),
  notes: api,
}));

vi.mock('../../../client/src/api/client', () => ({
  companions: { names: vi.fn().mockResolvedValue([]), photoUrl: () => '' },
  settings: { get: vi.fn().mockResolvedValue({}) },
}));

vi.mock('../../../client/src/utils/slugify', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../client/src/utils/slugify')>()),
  deviceTimezone: () => 'America/Chicago',
}));

const DRAFT_KEY = 'wwp:notes:draft:new';

function renderForm(props: Partial<Parameters<typeof NoteCheckIn>[0]> = {}) {
  const onCreated = vi.fn();
  render(
    <MemoryRouter>
      <NoteCheckIn onCreated={onCreated} onUpdated={vi.fn()} {...props} />
    </MemoryRouter>,
  );
  return { onCreated };
}

describe('NoteCheckIn', () => {
  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    api.tags.mockResolvedValue([{ id: 't1', name: 'Journaling', color: '#2a78d6', note_count: 3, word_count: 10, last_used_at: null }]);
    window.localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('saves the note in the chosen zone with tags', async () => {
    api.create.mockResolvedValue({ id: 'n1' });
    const { onCreated } = renderForm({ dateParam: '2017-10-15' });
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Night with Jason' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Note' }), { target: { value: '# Hello' } });
    await userEvent.click(screen.getByRole('button', { name: 'Add tags' }));
    expect(screen.getByLabelText('Tags')).toHaveFocus();
    await userEvent.type(screen.getByLabelText('Tags'), 'Dream Journal{Enter}');
    await userEvent.click(screen.getByRole('button', { name: /^Date and time:/ }));
    fireEvent.change(screen.getByLabelText('Time zone'), { target: { value: 'Asia/Tokyo' } });
    await userEvent.click(screen.getByRole('button', { name: /Save note/ }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('n1'), { timeout: 3000 });
    expect(api.create).toHaveBeenCalledWith({
      title: 'Night with Jason',
      body: '# Hello',
      checked_in_at: '2017-10-15T11:00:00.000Z', // 20:00 in Tokyo
      checkin_timezone: 'Asia/Tokyo',
      tags: ['Dream Journal'],
      companions: [],
    });
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it('saves a note that is only a file, then attaches the file to it', async () => {
    api.create.mockResolvedValue({ id: 'n1' });
    api.uploadFiles.mockResolvedValue([{ id: 'f1', note_id: 'n1', filename: 'export.zip', mime: 'application/zip', bytes: 2, sha256: 'x', position: 0, created_at: '' }]);
    const { onCreated } = renderForm();
    const file = new File(['PK'], 'export.zip', { type: 'application/zip' });
    await userEvent.upload(screen.getByLabelText('Attach files'), file);
    expect(screen.getByText('export.zip')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Save note/ }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('n1'), { timeout: 3000 });
    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ title: null, body: '', pending_files: true }));
    expect(api.uploadFiles).toHaveBeenCalledWith('n1', [file]);
  });

  it('keeps a new note saved when its files fail, and retries without creating it twice', async () => {
    api.create.mockResolvedValue({ id: 'n1' });
    api.update.mockResolvedValue({ id: 'n1' });
    api.uploadFiles.mockRejectedValueOnce(new Error('A file is larger than 500 MB')).mockResolvedValueOnce([]);
    const { onCreated } = renderForm();
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'With a file' } });
    await userEvent.upload(screen.getByLabelText('Attach files'), new File(['x'], 'big.bin'));
    await userEvent.click(screen.getByRole('button', { name: /Save note/ }));
    expect(await screen.findByText(/The note is saved, but its files weren't updated: A file is larger than 500 MB/)).toBeTruthy();
    expect(onCreated).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: /Save note/ }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('n1'), { timeout: 3000 });
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(api.update).toHaveBeenCalledWith('n1', expect.objectContaining({ title: 'With a file' }));
  });

  it('removes files marked for removal when an edited note is saved', async () => {
    api.get.mockResolvedValue({
      id: 'n9', title: 'Old', body: '', checked_in_at: '2024-01-01T12:00:00.000Z', checkin_timezone: 'UTC', tags: [], companions: [],
      files: [{ id: 'f9', note_id: 'n9', filename: 'old.pdf', mime: 'application/pdf', bytes: 2048, sha256: 'x', position: 0, created_at: '' }],
    });
    api.update.mockResolvedValue({ id: 'n9' });
    api.removeFile.mockResolvedValue({ id: 'f9' });
    renderForm({ editId: 'n9' });
    await userEvent.click(await screen.findByRole('button', { name: 'Remove old.pdf' }));
    expect(screen.getByText('Removed on save')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Save changes/ }));
    await waitFor(() => expect(api.removeFile).toHaveBeenCalledWith('f9'));
  });

  it('refuses an invalid zone or an empty note', async () => {
    renderForm();
    await userEvent.click(screen.getByRole('button', { name: /Save note/ }));
    expect(await screen.findByText(/Write something/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /^Date and time:/ }));
    const tz = screen.getByLabelText('Time zone');
    await userEvent.clear(tz);
    await userEvent.type(tz, 'Mars/Base');
    fireEvent.change(screen.getByRole('textbox', { name: 'Note' }), { target: { value: 'x' } });
    await userEvent.click(screen.getByRole('button', { name: /Save note/ }));
    expect(await screen.findByText(/valid time zone/)).toBeTruthy();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('autosaves a draft (people too) and restores it, with an undo', async () => {
    renderForm();
    fireEvent.change(screen.getByRole('textbox', { name: 'Note' }), { target: { value: 'Unsaved thoughts' } });
    await userEvent.click(screen.getByRole('button', { name: 'Add people' }));
    await userEvent.type(screen.getByLabelText(/Here with/), 'Jason{Enter}');
    await waitFor(() => expect(window.localStorage.getItem(DRAFT_KEY)).toContain('Jason'), { timeout: 2000 });
    expect(screen.getByText(/Draft saved/)).toBeTruthy();
    cleanup();

    renderForm();
    expect((screen.getByRole('textbox', { name: 'Note' }) as HTMLTextAreaElement).value).toBe('Unsaved thoughts');
    expect(screen.getByText('Jason')).toBeTruthy();
    expect(screen.getByText(/Restored your draft/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect((screen.getByRole('textbox', { name: 'Note' }) as HTMLTextAreaElement).value).toBe('');
    expect(screen.queryByText('Jason')).toBeNull();
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it('keeps a changed date in the draft, but not an untouched "now"', async () => {
    renderForm();
    fireEvent.change(screen.getByRole('textbox', { name: 'Note' }), { target: { value: 'x' } });
    await waitFor(() => expect(window.localStorage.getItem(DRAFT_KEY)).toContain('"when":null'), { timeout: 2000 });
    await userEvent.click(screen.getByRole('button', { name: /^Date and time:/ }));
    fireEvent.change(screen.getByLabelText('Date & Time'), { target: { value: '2020-02-02T10:30' } });
    await waitFor(() => expect(window.localStorage.getItem(DRAFT_KEY)).toContain('2020-02-02T10:30'), { timeout: 2000 });
    cleanup();

    renderForm();
    expect(screen.getByRole('button', { name: /^Date and time:/ }).textContent).toMatch(/Feb 2, 2020/);
  });

  it('restores a draft over the note being edited', async () => {
    window.localStorage.setItem('wwp:notes:draft:n5', JSON.stringify({ title: 'Old', body: 'Edited body', tags: [], companions: [], when: null, savedAt: 1 }));
    api.get.mockResolvedValue({
      id: 'n5', title: 'Old', body: 'Saved body', checked_in_at: '2024-01-01T12:00:00.000Z', checkin_timezone: 'UTC', tags: [], companions: [],
    });
    renderForm({ editId: 'n5' });
    expect(await screen.findByText(/Restored your draft/)).toBeTruthy();
    expect((screen.getByRole('textbox', { name: 'Note' }) as HTMLTextAreaElement).value).toBe('Edited body');
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect((screen.getByRole('textbox', { name: 'Note' }) as HTMLTextAreaElement).value).toBe('Saved body');
  });

  it('attaches a video as a plain file, not as audio', async () => {
    renderForm();
    await userEvent.upload(screen.getByLabelText('Attach files'), new File(['v'], 'clip.webm', { type: 'video/webm' }));
    expect(screen.getByRole('list', { name: 'Files attached to this note' })).toHaveTextContent('clip.webm');
  });

  it('asks before deleting, inline, without a browser popup', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    api.get.mockResolvedValue({
      id: 'n7', title: 'Bye', body: '', checked_in_at: '2024-01-01T12:00:00.000Z', checkin_timezone: 'UTC', tags: [], companions: [],
    });
    api.remove.mockResolvedValue({});
    renderForm({ editId: 'n7' });
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(screen.getByText(/Delete this note\? This cannot be undone/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(api.remove).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: /Delete note/ }));
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith('n7'));
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('works when storage is blocked', async () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    renderForm();
    fireEvent.change(screen.getByRole('textbox', { name: 'Note' }), { target: { value: 'still fine' } });
    await new Promise((r) => setTimeout(r, 600));
    expect(screen.queryByText(/Restored your draft/)).toBeNull();
    spy.mockRestore();
    set.mockRestore();
  });

  it('continues a list on Enter and previews markdown', async () => {
    renderForm();
    const editor = screen.getByRole('textbox', { name: 'Note' }) as HTMLTextAreaElement;
    await userEvent.type(editor, '- one{Enter}two');
    expect(editor.value).toBe('- one\n- two');
    await userEvent.click(screen.getByRole('tab', { name: /Preview/ }));
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['one', 'two']);
  });

  it('keeps the stored instant and zone when editing other fields', async () => {
    api.get.mockResolvedValue({
      id: 'n1', title: 'Old', body: 'Body', checked_in_at: '2017-10-15T11:00:00.000Z', checkin_timezone: 'Asia/Tokyo',
      source: 'manual', source_filename: null, word_count: 1, created_at: '', updated_at: '',
      tags: [{ id: 't1', name: 'Journaling', color: '#2a78d6' }], companions: [], themes: [],
    });
    api.update.mockResolvedValue({});
    renderForm({ editId: 'n1' });
    const title = await screen.findByLabelText('Title');
    await userEvent.click(screen.getByRole('button', { name: /^Date and time:/ }));
    expect((screen.getByLabelText('Date & Time') as HTMLInputElement).value).toBe('2017-10-15T20:00');
    await userEvent.clear(title);
    await userEvent.type(title, 'New');
    await userEvent.click(screen.getByRole('button', { name: /Save changes/ }));
    await waitFor(() => expect(api.update).toHaveBeenCalled());
    expect(api.update.mock.calls[0][1]).toMatchObject({
      title: 'New', checked_in_at: '2017-10-15T11:00:00.000Z', checkin_timezone: 'Asia/Tokyo', tags: ['Journaling'],
    });
  });
});
