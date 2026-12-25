import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PluginToy } from 'wwp-shared';
import { ExportDialog } from '../../src/toyExport/ExportDialog';

const toy = { id: 'kites', title: 'Kites', path: '/toys/kites', exportAs: 'folder', exportChoices: [{ id: 'others', label: 'With other people’s kites', on: true }, { id: 'strings', label: 'With the strings' }] } as unknown as PluginToy;

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('before a folder export', () => {
  it('starts from what the toy suggests, each time, and remembers what was typed', async () => {
    const got = vi.fn();
    render(<ExportDialog toy={toy} onExport={got} onClose={() => {}} />);
    await userEvent.click(screen.getByRole('checkbox', { name: /other people/ }));
    await userEvent.type(screen.getByLabelText(/Where it will be/), 'a.example/kites');
    await userEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(got).toHaveBeenLastCalledWith({ title: 'Kites', description: '', address: 'https://a.example/kites/', choices: { others: false, strings: false } });
    cleanup();
    render(<ExportDialog toy={toy} onExport={got} onClose={() => {}} />);
    expect(screen.getByRole('checkbox', { name: /other people/ })).toBeChecked();
    expect(screen.getByLabelText(/Where it will be/)).toHaveValue('a.example/kites');
    await userEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(got.mock.lastCall![0].choices).toEqual({ others: true, strings: false });
  });

  it('won’t go on with an address that isn’t one', async () => {
    const got = vi.fn();
    render(<ExportDialog toy={toy} onExport={got} onClose={() => {}} />);
    await userEvent.type(screen.getByLabelText(/Where it will be/), 'nowhere');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled();
    expect(got).not.toHaveBeenCalled();
  });
});
