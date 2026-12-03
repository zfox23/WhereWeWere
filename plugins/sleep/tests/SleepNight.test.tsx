import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SleepNight } from '../ui/SleepNight';

const nightMock = vi.fn();
vi.mock('../ui/api', () => ({ sleepEntries: { night: (...args: unknown[]) => nightMock(...args) } }));

const at = (hm: string) => `2026-10-04T${hm}:00.000Z`;
// 03:00-07:00 UTC; plot from x=40 to x=590 of 600.
const NIGHT = {
  from: at('03:00'),
  to: at('07:00'),
  session: {
    source: 'com.sec.android.app.shealth',
    started_at: at('03:00'),
    ended_at: at('07:00'),
    stages: [
      { stage: 'light', start_time: at('03:00'), end_time: at('04:00') },
      { stage: 'deep', start_time: at('04:00'), end_time: at('05:00') },
      // Samsung Health split the night here: no stages 05:00-05:30.
      { stage: 'rem', start_time: at('05:30'), end_time: at('07:00') },
    ],
    summary: { deep: 60, light: 60, rem: 90, awake: 0, other: 0 },
  },
  heart_rate: [
    { at: at('04:30'), avg: 52, min: 50, max: 55 },
    { at: at('06:00'), avg: 61, min: 61, max: 61 },
  ],
};
const xAt = (hours: number) => 40 + (hours / 4) * 550;
const box = (svg: Element) => {
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 600, height: 150, right: 600, bottom: 150, x: 0, y: 0, toJSON: () => ({}) });
};

async function setup() {
  nightMock.mockResolvedValue(NIGHT);
  render(<SleepNight id="n1" timezone="UTC" startedAt={at('03:00')} endedAt={at('07:00')} />);
  const stages = await screen.findByRole('img', { name: 'Sleep stages' });
  const hr = screen.getByRole('img', { name: 'Heart rate during the night' });
  box(stages);
  box(hr);
  return { stages, hr };
}

afterEach(cleanup);

describe('SleepNight scrubbing', () => {
  it('shows the moment on both charts from the hypnogram', async () => {
    const { stages } = await setup();
    fireEvent.pointerMove(stages, { clientX: xAt(1.5), pointerType: 'mouse' }); // 04:30
    const [stagePopup, hrPopup] = screen.getAllByRole('status');
    expect(stagePopup.textContent).toContain('4:30 AM');
    expect(stagePopup.textContent).toContain('Deep');
    expect(stagePopup.textContent).toContain('4:00 AM–5:00 AM · 1h');
    expect(hrPopup.textContent).toContain('52 bpm');
    expect(hrPopup.textContent).toContain('Range 50–55 bpm');
    fireEvent.pointerLeave(stages, { pointerType: 'mouse' });
    expect(screen.queryAllByRole('status')).toHaveLength(0);
  });

  it('shows the stage while a finger slides along the heart rate chart', async () => {
    const { hr } = await setup();
    fireEvent.pointerDown(hr, { clientX: xAt(3), pointerType: 'touch', buttons: 1 }); // 06:00
    const [stagePopup, hrPopup] = screen.getAllByRole('status');
    expect(within(stagePopup).getByText('REM')).toBeTruthy();
    expect(hrPopup.textContent).toContain('61 bpm');
    fireEvent.pointerMove(hr, { clientX: xAt(2.25), pointerType: 'touch', buttons: 1 }); // 05:15, between sessions
    expect(screen.getAllByRole('status')[0].textContent).toContain('No stage data');
    fireEvent.pointerUp(hr, { pointerType: 'touch' });
    expect(screen.queryAllByRole('status')).toHaveLength(0);
  });
});
