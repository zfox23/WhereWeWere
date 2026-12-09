import { cleanup, render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CompanionChipInput from '../../src/components/CompanionChipInput';

const companionNamesMock = vi.fn();
const settingsGetMock = vi.fn();
const togetherAtMock = vi.fn();
vi.mock('../../src/api/client', () => ({
  sharing: {
    togetherAt: (...args: unknown[]) => togetherAtMock(...args),
    list: () => Promise.resolve({ outgoing: [], incoming: [{ id: 's1', owner: { id: 'o1', username: 'sam', display_name: 'Sam' } }] }),
  },
  companions: {
    names: (...args: unknown[]) => companionNamesMock(...args),
    photoUrl: (name: string) => `/api/v1/immich/person-photo?name=${encodeURIComponent(name)}`,
  },
  // No immich_* keys by default → companion photos stay hidden.
  settings: { get: () => settingsGetMock() },
}));

// Mirror the real endpoint's behavior: names are substring-filtered (case-
// insensitively) by the query server-side.
function setCompanionNames(names: string[]) {
  companionNamesMock.mockImplementation(
    (q?: string) =>
      names.filter((n) => !q || n.toLowerCase().includes(q.toLowerCase())),
  );
}

beforeEach(() => {
  companionNamesMock.mockReset();
  setCompanionNames([]);
  settingsGetMock.mockReset();
  settingsGetMock.mockResolvedValue({});
});

afterEach(() => {
  cleanup();
});

function renderInput(props: { value?: string[] } = {}) {
  const onChange = vi.fn();
  render(<CompanionChipInput value={props.value ?? []} onChange={onChange} />);
  return { onChange, input: screen.getByLabelText('Here with (companion names)') };
}

describe('CompanionChipInput', () => {
  it('renders selected names as removable chips', () => {
    renderInput({ value: ['Ada', 'Grace'] });
    expect(screen.getByText('Ada')).toBeTruthy();
    expect(screen.getByText('Grace')).toBeTruthy();
  });

  it('removes a chip when its X button is clicked', async () => {
    const { onChange } = renderInput({ value: ['Ada', 'Grace'] });
    await userEvent.click(screen.getByRole('button', { name: 'Remove Ada' }));
    expect(onChange).toHaveBeenCalledWith(['Grace']);
  });

  it('commits typed text as a chip on Enter', async () => {
    const { onChange, input } = renderInput();
    await userEvent.type(input, 'Linus{Enter}');
    expect(onChange).toHaveBeenCalledWith(['Linus']);
  });

  it('Enter commits the typed text, not the first suggestion, until the user arrows into the list', async () => {
    setCompanionNames(['Alice']);
    const { onChange, input } = renderInput();
    await userEvent.type(input, 'Al');
    await waitFor(() => expect(screen.getByRole('option', { name: 'Alice' })).toBeTruthy());
    await userEvent.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith(['Al']);
  });

  it('Enter commits the highlighted suggestion after ArrowDown', async () => {
    setCompanionNames(['Alice']);
    const { onChange, input } = renderInput();
    await userEvent.type(input, 'Al');
    await waitFor(() => expect(screen.getByRole('option', { name: 'Alice' })).toBeTruthy());
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenCalledWith(['Alice']);
  });

  it('autocompletes from previously-entered names after the debounce', async () => {
    setCompanionNames(['Ada', 'Adam', 'Grace']);
    const { input } = renderInput({ value: [] });
    await userEvent.type(input, 'ad');
    await waitFor(() => expect(companionNamesMock).toHaveBeenCalledWith('ad', 50), { timeout: 1000 });
    await waitFor(() => expect(screen.getByRole('option', { name: 'Ada' })).toBeTruthy());
    // "Ada" and "Adam" both match "ad".
    expect(screen.getAllByRole('option').length).toBe(2);
  });

  it('excludes already-selected names from suggestions (case-insensitive)', async () => {
    setCompanionNames(['ada', 'brian']);
    renderInput({ value: ['Ada'] });
    const input = screen.getByLabelText('Here with (companion names)');
    await userEvent.type(input, 'a');
    await waitFor(() => expect(screen.queryByText('ada')).toBeNull(), { timeout: 1000 });
    await waitFor(() => expect(screen.getByRole('option', { name: 'brian' })).toBeTruthy());
  });

  it('removes the last chip with Backspace on an empty field', async () => {
    const { onChange } = renderInput({ value: ['Ada', 'Grace'] });
    const input = screen.getByLabelText('Here with (companion names)');
    await userEvent.click(input);
    await userEvent.keyboard('{Backspace}');
    expect(onChange).toHaveBeenCalledWith(['Ada']);
  });

  it('does not duplicate a name that already exists (case-insensitive)', async () => {
    const { onChange, input } = renderInput({ value: ['Ada'] });
    await userEvent.type(input, 'ada{Enter}');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('offers people who share with you and were with you then', async () => {
    togetherAtMock.mockResolvedValue({
      people: [{ owner: { id: 'o1', username: 'sam', display_name: 'Sam' }, place: 'Cafe', closest: 20 }],
    });
    const onChange = vi.fn();
    render(
      <CompanionChipInput value={['Ada']} onChange={onChange} at="2025-03-01T12:00:00Z" coords={{ lat: 51.5, lng: -0.1 }} />,
    );
    const offer = await screen.findByRole('button', { name: /Sam/ }, { timeout: 2000 });
    expect(togetherAtMock).toHaveBeenCalledWith(Date.parse('2025-03-01T12:00:00Z'), { lat: 51.5, lng: -0.1 });
    await userEvent.click(offer);
    expect(onChange).toHaveBeenCalledWith(['Ada', 'Sam']);
  });

  it("doesn't offer someone already listed", async () => {
    togetherAtMock.mockResolvedValue({ people: [{ owner: { id: 'o1', username: 'sam', display_name: 'Sam' }, place: null, closest: 20 }] });
    render(<CompanionChipInput value={['sam']} onChange={vi.fn()} at="2025-03-02T12:00:00Z" />);
    await waitFor(() => expect(togetherAtMock).toHaveBeenCalled(), { timeout: 2000 });
    expect(screen.queryByText(/You were together then/)).toBeNull();
  });
});
