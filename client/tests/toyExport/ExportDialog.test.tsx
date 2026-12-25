import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PluginToy } from 'wwp-shared';
const settings = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock('../../src/plugins/api', () => ({ plugins: { settings } }));
import { ExportDialog } from '../../src/toyExport/ExportDialog';

const toy = { id: 'kites', title: 'Kites', path: '/toys/kites', exportAs: 'folder', exportChoices: [{ id: 'others', label: 'With other people’s kites', on: true }, { id: 'strings', label: 'With the strings' }] } as unknown as PluginToy;

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.resetAllMocks();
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

  describe('with code for the page’s head', () => {
    const counted = { ...toy, pluginId: 'sky', exportHeadSetting: 'kites_head' } as unknown as PluginToy;
    const box = () => screen.findByLabelText(/Code for the page/);
    const go = () => userEvent.click(screen.getByRole('button', { name: 'Export' }));

    it('isn’t asked for where the toy doesn’t', () => {
      render(<ExportDialog toy={toy} onExport={() => {}} onClose={() => {}} />);
      expect(screen.queryByLabelText(/Code for the page/)).not.toBeInTheDocument();
      expect(settings.get).not.toHaveBeenCalled();
    });

    it('starts from what the account has, and saves what’s new before exporting', async () => {
      settings.get.mockResolvedValue({ kites_head: '<meta name="a">' });
      settings.set.mockResolvedValue({});
      const got = vi.fn();
      render(<ExportDialog toy={counted} onExport={got} onClose={() => {}} />);
      await vi.waitFor(async () => expect(await box()).toHaveValue('<meta name="a">'));
      await go();
      expect(got.mock.lastCall![0].head).toBe('<meta name="a">');
      expect(settings.set).not.toHaveBeenCalled();
      await userEvent.type(await box(), '<script>');
      expect(screen.getByRole('alert')).toHaveTextContent('missing its end');
      expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled();
    });

    it('doesn’t export with code it couldn’t save, nor empty what it couldn’t read', async () => {
      settings.get.mockRejectedValue(new Error('no'));
      settings.set.mockRejectedValue(new Error('No connection'));
      const got = vi.fn();
      render(<ExportDialog toy={counted} onExport={got} onClose={() => {}} />);
      expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t be loaded');
      await go();
      expect([got.mock.calls.length, settings.set.mock.calls.length]).toEqual([1, 0]);
      await userEvent.type(await box(), '<meta name="b">');
      await go();
      expect(await screen.findByText(/No connection/)).toBeInTheDocument();
      expect(got).toHaveBeenCalledTimes(1);
      settings.set.mockResolvedValue({});
      await go();
      expect(settings.set).toHaveBeenLastCalledWith('sky', { kites_head: '<meta name="b">' });
      expect(got.mock.lastCall![0].head).toBe('<meta name="b">');
    });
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
