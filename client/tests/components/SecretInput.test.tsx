import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { SecretInput } from '../../src/components/SecretInput';

function Form({ saved }: { saved: string }) {
  const [value, setValue] = useState(saved);
  return (
    <>
      <SecretInput value={value} onChange={setValue} label="API key" />
      <output>{value}</output>
      <button type="button" onClick={() => setValue('••••wxyz')}>Save</button>
    </>
  );
}

const value = () => screen.getByRole('status').textContent;

it('shows only the end of a saved key, and keeps it until a new one is typed', async () => {
  const user = userEvent.setup();
  render(<Form saved="••••4f2a" />);
  expect(screen.getByLabelText('API key')).toHaveValue('Saved, ends in 4f2a');

  await user.click(screen.getByRole('button', { name: 'Replace' }));
  expect(screen.getByLabelText('API key')).toHaveValue('');
  expect(value()).toBe('••••4f2a');
  await user.type(screen.getByLabelText('API key'), 'new');
  expect(value()).toBe('new');
  await user.clear(screen.getByLabelText('API key'));
  expect(value()).toBe('••••4f2a');

  await user.type(screen.getByLabelText('API key'), 'new-key-wxyz');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByLabelText('API key')).toHaveValue('Saved, ends in wxyz');

  await user.click(screen.getByRole('button', { name: 'Remove' }));
  expect(value()).toBe('');
});
