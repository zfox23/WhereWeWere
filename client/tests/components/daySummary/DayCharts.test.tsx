import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { DaySummaryChart } from 'wwp-shared';
import { DayChart } from '../../../src/components/daySummary/DayCharts';

const DATE = '2026-10-04';
// Plot from x=64 to x=588 of 600 across 24 hours.
const xAt = (hours: number) => 64 + (hours / 24) * (600 - 64 - 12);
const box = (svg: Element) => {
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 600, height: 150, right: 600, bottom: 150, x: 0, y: 0, toJSON: () => ({}) });
};

const heartRate: DaySummaryChart = {
  kind: 'line',
  title: 'Heart rate (bpm)',
  min: 40,
  max: 120,
  ticks: [40, 80, 120],
  dots: false,
  unit: 'bpm',
  points: [
    { at: `${DATE}T08:00:00Z`, timezone: 'UTC', value: 62 },
    { at: `${DATE}T08:05:00Z`, timezone: 'UTC', value: 71 },
    // Nothing from 08:05 to 14:00.
    { at: `${DATE}T14:00:00Z`, timezone: 'UTC', value: 95 },
  ],
};

const mood: DaySummaryChart = {
  kind: 'line',
  title: 'Mood through the day',
  min: 1,
  max: 5,
  valueLabels: { 1: 'awful', 2: 'bad', 3: 'meh', 4: 'good', 5: 'rad' },
  points: [
    { at: `${DATE}T09:00:00Z`, timezone: 'UTC', value: 4 },
    { at: `${DATE}T20:00:00Z`, timezone: 'UTC', value: 2 },
  ],
};

afterEach(cleanup);

describe('DayChart line scrubbing', () => {
  it('shows the heart rate under a mouse, and nothing across a gap', () => {
    render(<DayChart chart={heartRate} date={DATE} color="#ef4444" />);
    const svg = screen.getByRole('img', { name: 'Heart rate (bpm)' });
    box(svg);
    fireEvent.pointerMove(svg, { clientX: xAt(8 + 4 / 60), pointerType: 'mouse' });
    expect(screen.getByRole('status').textContent).toBe('8:05 AM71 bpm');
    fireEvent.pointerMove(svg, { clientX: xAt(11), pointerType: 'mouse' });
    expect(screen.getByRole('status').textContent).toBe('No reading');
    fireEvent.pointerLeave(svg, { pointerType: 'mouse' });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('follows a finger only while it is held down', () => {
    render(<DayChart chart={heartRate} date={DATE} color="#ef4444" />);
    const svg = screen.getByRole('img', { name: 'Heart rate (bpm)' });
    box(svg);
    fireEvent.pointerMove(svg, { clientX: xAt(14), pointerType: 'touch', buttons: 0 });
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.pointerDown(svg, { clientX: xAt(14), pointerType: 'touch', buttons: 1 });
    expect(screen.getByRole('status').textContent).toBe('2:00 PM95 bpm');
    fireEvent.pointerUp(svg, { pointerType: 'touch' });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('snaps to the nearest mood check-in with its label', () => {
    render(<DayChart chart={mood} date={DATE} color="#8b5cf6" />);
    const svg = screen.getByRole('img', { name: 'Mood through the day' });
    box(svg);
    fireEvent.pointerMove(svg, { clientX: xAt(17), pointerType: 'mouse' });
    expect(screen.getByRole('status').textContent).toBe('8:00 PMbad');
  });
});
