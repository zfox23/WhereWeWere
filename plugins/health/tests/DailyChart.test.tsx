import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DailyChart } from '../ui/DailyChart';

const DATES = ['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04'];
// Four days across the plot from x=44 to x=590 of 600.
const dayX = (i: number) => 44 + (i + 0.5) * ((600 - 44 - 10) / 4);
const box = (svg: Element) => {
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 600, height: 160, right: 600, bottom: 160, x: 0, y: 0, toJSON: () => ({}) });
};

afterEach(cleanup);

describe('DailyChart scrubbing', () => {
  it('shows a day of steps, and says so for a day without', () => {
    render(
      <DailyChart
        dates={DATES}
        values={[{ date: '2026-10-01', value: 8421 }, { date: '2026-10-03', value: 12000 }]}
        kind="bars"
        color="#10b981"
        label="Steps per day"
        format={(v) => `${v.toLocaleString('en-US')} steps`}
        zeroBased
      />,
    );
    const svg = screen.getByRole('img', { name: 'Steps per day' });
    box(svg);
    fireEvent.pointerMove(svg, { clientX: dayX(0), pointerType: 'mouse' });
    expect(screen.getByRole('status').textContent).toBe('Thu, Oct 1, 20268,421 steps');
    fireEvent.pointerMove(svg, { clientX: dayX(1), pointerType: 'mouse' });
    expect(screen.getByRole('status').textContent).toContain('No data');
  });

  it('shows the average and range of a heart rate day while a finger is down', () => {
    render(
      <DailyChart
        dates={DATES}
        values={[{ date: '2026-10-02', value: 68, low: 48, high: 131 }]}
        kind="range"
        color="#ef4444"
        label="Heart rate per day"
        format={(v) => `${Math.round(v)} bpm`}
      />,
    );
    const svg = screen.getByRole('img', { name: 'Heart rate per day' });
    box(svg);
    fireEvent.pointerDown(svg, { clientX: dayX(1), pointerType: 'touch', buttons: 1 });
    expect(screen.getByRole('status').textContent).toContain('Avg 68 bpm · 48 bpm–131 bpm');
    fireEvent.pointerUp(svg, { pointerType: 'touch' });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('snaps a line to the nearest measured day', () => {
    render(
      <DailyChart
        dates={DATES}
        values={[{ date: '2026-10-04', value: 72.4 }]}
        kind="line"
        color="#6366f1"
        label="Weight"
        format={(v) => `${v} kg`}
      />,
    );
    const svg = screen.getByRole('img', { name: 'Weight' });
    box(svg);
    fireEvent.pointerMove(svg, { clientX: dayX(1), pointerType: 'mouse' });
    expect(screen.getByRole('status').textContent).toBe('Sun, Oct 4, 202672.4 kg');
  });
});
