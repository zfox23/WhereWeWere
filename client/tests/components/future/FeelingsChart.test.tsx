import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { FeelingsChart } from '../../../src/components/future/FeelingsChart';
import type { FutureCurvePoint, FutureLookback } from '../../../src/api/client';

afterEach(() => cleanup());

const curve: FutureCurvePoint[] = [
  { key: '2026-12-19', label: 'Sat Dec 19', mood: 3.8, energy: 0.6, note: 'Party', estimated: false },
  { key: '2026-12-20', label: 'Sun Dec 20', mood: 3.2, energy: 0.3, note: null, estimated: true },
  { key: '2026-12-21', label: 'Mon Dec 21', mood: null, energy: null, note: null, estimated: true },
];

const lookback = {
  curve: [{ key: '2026-12-19', mood: 4.4, energy: 0.8, days: 1 }],
} as unknown as FutureLookback;

describe('FeelingsChart', () => {
  it('draws mood and energy as two charts with a table view', async () => {
    render(<FeelingsChart curve={curve} />);
    expect(screen.getByRole('img', { name: 'Mood forecast' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Energy forecast' })).toBeInTheDocument();
    expect(screen.queryByText('Actual')).not.toBeInTheDocument();
    await userEvent.click(screen.getByText('Show as a table'));
    expect(screen.getByRole('cell', { name: '3.8 · good' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '30%' })).toBeInTheDocument();
  });

  it('adds the actual line and columns after a look-back', async () => {
    render(<FeelingsChart curve={curve} lookback={lookback} />);
    expect(screen.getByText('Actual')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Mood forecast and actual' })).toBeInTheDocument();
    await userEvent.click(screen.getByText('Show as a table'));
    expect(screen.getByRole('columnheader', { name: 'Actual mood' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '4.4 · good' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '80%' })).toBeInTheDocument();
  });
});
