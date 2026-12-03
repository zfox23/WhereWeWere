import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TimeSeriesChart } from '../../../src/components/charts/TimeSeriesChart';

// 600 wide (the viewBox), plot from x=40 to x=590: one hour across, from 03:00 UTC.
const FROM = '2026-10-04T03:00:00Z';
const TO = '2026-10-04T04:00:00Z';
const points = [
  { at: '2026-10-04T03:00:00Z', value: 60, min: 55, max: 66 },
  { at: '2026-10-04T03:05:00Z', value: 58.4, min: 58.4, max: 58.4 },
  // A gap: nothing between 03:05 and 03:50.
  { at: '2026-10-04T03:50:00Z', value: 70 },
];
const xFor = (minutes: number) => 40 + (minutes / 60) * 550;

function setup() {
  render(<TimeSeriesChart points={points} from={FROM} to={TO} timezone="UTC" color="#ef4444" unit="bpm" label="Heart rate" />);
  const svg = screen.getByRole('img', { name: 'Heart rate' });
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 600, height: 150, right: 600, bottom: 150, x: 0, y: 0, toJSON: () => ({}) });
  return svg;
}

afterEach(cleanup);

describe('TimeSeriesChart scrubbing', () => {
  it('shows the reading under a mouse and clears on leaving', () => {
    const svg = setup();
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.pointerMove(svg, { clientX: xFor(1), pointerType: 'mouse' });
    const popup = screen.getByRole('status');
    expect(popup.textContent).toContain('3:00 AM');
    expect(popup.textContent).toContain('60 bpm');
    expect(popup.textContent).toContain('Range 55–66 bpm');
    expect(screen.getByTestId('chart-guide')).toBeTruthy();
    // No range when min and max are the same.
    fireEvent.pointerMove(svg, { clientX: xFor(5), pointerType: 'mouse' });
    expect(screen.getByRole('status').textContent).toBe('3:05 AM58 bpm');
    fireEvent.pointerLeave(svg, { pointerType: 'mouse' });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('says so in a gap', () => {
    const svg = setup();
    fireEvent.pointerMove(svg, { clientX: xFor(30), pointerType: 'mouse' });
    expect(screen.getByRole('status').textContent).toBe('3:30 AMNo reading');
  });

  it('follows a finger only while it is held down', () => {
    const svg = setup();
    fireEvent.pointerMove(svg, { clientX: xFor(50), pointerType: 'touch', buttons: 0 });
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.pointerDown(svg, { clientX: xFor(1), pointerType: 'touch', buttons: 1 });
    expect(screen.getByRole('status').textContent).toContain('60 bpm');
    fireEvent.pointerMove(svg, { clientX: xFor(50), pointerType: 'touch', buttons: 1 });
    expect(screen.getByRole('status').textContent).toContain('70 bpm');
    fireEvent.pointerUp(svg, { pointerType: 'touch' });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('ignores the axis labels left of the plot', () => {
    const svg = setup();
    fireEvent.pointerMove(svg, { clientX: 10, pointerType: 'mouse' });
    expect(screen.queryByRole('status')).toBeNull();
  });
});
