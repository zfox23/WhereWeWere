import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SleepStageStats } from '../ui/SleepStageStats';

const stagesMock = vi.fn();
vi.mock('../ui/api', () => ({ sleepStats: { stages: (...args: unknown[]) => stagesMock(...args) } }));

const metrics = (deep: number, rem: number, extra: Record<string, unknown> = {}) => ({
  stages: { deep, light: 200, rem, awake: 20, other: 10 },
  in_bed_minutes: 480,
  asleep_minutes: 420,
  efficiency: 0.875,
  latency_minutes: 12,
  awakenings: 2,
  waso_minutes: 18,
  onset: null,
  ...extra,
});
const night = (id: string, date: string, m: ReturnType<typeof metrics> | null, hr: { low: number; avg: number } | null) => ({
  id, date, started_at: `${date}T00:00:00Z`, ended_at: `${date}T08:00:00Z`, timezone: 'UTC', source: m ? 'com.sec.android.app.shealth' : null, metrics: m, hr,
});
// Oct 1-4: two staged nights, one older night without stages but with heart rate.
const DATA = {
  coverage: { nights: 3, staged: 2 },
  nights: [
    night('a', '2026-10-01', null, { low: 55, avg: 60 }),
    night('b', '2026-10-02', metrics(90, 60), { low: 50, avg: 58 }),
    night('c', '2026-10-04', metrics(60, 100, { awakenings: 4 }), null),
  ],
  typical: [
    { offset_minutes: 0, nights: 2, deep: 20, light: 10, rem: 0, awake: 0 },
    { offset_minutes: 15, nights: 2, deep: 10, light: 15, rem: 5, awake: 0 },
  ],
  typical_bin_minutes: 15,
};
const box = (svg: Element) => {
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 600, height: 160, right: 600, bottom: 160, x: 0, y: 0, toJSON: () => ({}) });
};
// Four days across a 550-wide plot starting at x=40.
const dayX = (i: number) => 40 + (i + 0.5) * (550 / 4);

async function setup(data: unknown = DATA) {
  stagesMock.mockResolvedValue(data);
  render(<MemoryRouter><SleepStageStats from="2026-10-01" to="2026-10-04" /></MemoryRouter>);
  return screen.findByText('Stages from 2 of 3 nights');
}

afterEach(cleanup);

describe('SleepStageStats', () => {
  it('averages the staged nights only', async () => {
    await setup();
    expect(stagesMock).toHaveBeenCalledWith('2026-10-01', '2026-10-04');
    // Deep 75m avg of 75+210+80+20 = 385 → 19%.
    expect(screen.getByText('1h 15m · 19%')).toBeTruthy();
    expect(screen.getByText('88%')).toBeTruthy();
    expect(screen.getByText('3.0')).toBeTruthy();
    expect(screen.getByText('12m')).toBeTruthy();
  });

  it('shows a night under the pointer on the stages chart', async () => {
    await setup();
    const chart = screen.getByRole('img', { name: 'Sleep stages per night' });
    box(chart);
    fireEvent.pointerMove(chart, { clientX: dayX(1), pointerType: 'mouse' });
    const popup = screen.getByRole('status');
    expect(popup.textContent).toContain('Fri, Oct 2, 2026');
    expect(popup.textContent).toContain('Deep1h 30m');
    expect(popup.textContent).toContain('Light3h 30m');
    expect(popup.textContent).toContain('Efficiency 88% · 2 awakenings');
    // A day without a night.
    fireEvent.pointerMove(chart, { clientX: dayX(2), pointerType: 'mouse' });
    expect(screen.getByRole('status').textContent).toContain('No data');
  });

  it('compares deep and REM with the usual night', async () => {
    await setup();
    const chart = screen.getByRole('img', { name: 'Deep and REM sleep per night' });
    box(chart);
    fireEvent.pointerDown(chart, { clientX: dayX(3), pointerType: 'touch', buttons: 1 });
    const text = screen.getByRole('status').textContent;
    expect(text).toContain('Deep1h · −15m vs usual');
    expect(text).toContain('REM1h 40m · +20m vs usual');
    fireEvent.pointerUp(chart, { pointerType: 'touch' });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows the typical night and overnight heart rate, older nights included', async () => {
    await setup();
    const typical = screen.getByRole('img', { name: /Typical night/ });
    box(typical);
    fireEvent.pointerMove(typical, { clientX: 40 + 550 * 0.75, pointerType: 'mouse' });
    expect(screen.getByRole('status').textContent).toContain('15m–30m after falling asleep');
    expect(screen.getByRole('status').textContent).toContain('Light50%');
    fireEvent.pointerLeave(typical, { pointerType: 'mouse' });

    const hr = screen.getByRole('img', { name: 'Overnight heart rate per night' });
    box(hr);
    fireEvent.pointerMove(hr, { clientX: dayX(0), pointerType: 'mouse' });
    expect(screen.getByRole('status').textContent).toContain('Lowest 55 bpm');
  });

  it('ranks the nights with the most deep sleep and REM, linked to each night', async () => {
    await setup();
    const deepList = screen.getByText('Most deep sleep').closest('div')!;
    const links = [...deepList.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/sleep-entries/b', '/sleep-entries/c']);
    const remList = screen.getByText('Most REM sleep').closest('div')!;
    expect([...remList.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['2026-10-04', '2026-10-02']);
  });

  it('lists the nights left out as implausible, with why, linked to each night', async () => {
    const leftOut = {
      ...night('d', '2026-10-03', null, null),
      source: 'com.urbandroid.sleep',
      implausible: [
        { code: 'deep_share', message: 'Deep sleep is 62% of the night (over 40%)' },
        { code: 'long_deep', message: '210 minutes of unbroken deep sleep (over 90)' },
      ],
    };
    stagesMock.mockResolvedValue({ ...DATA, coverage: { nights: 4, staged: 2, implausible: 1 }, nights: [...DATA.nights, leftOut] });
    render(<MemoryRouter><SleepStageStats from="2026-10-01" to="2026-10-04" /></MemoryRouter>);
    expect(await screen.findByText('Stages from 2 of 4 nights')).toBeTruthy();
    const summary = screen.getByText("1 night left out: stages that don't look like a real night");
    const list = summary.closest('details')!;
    expect(list.textContent).toContain('Deep sleep is 62% of the night (over 40%) · 210 minutes of unbroken deep sleep (over 90)');
    expect(list.querySelector('a')!.getAttribute('href')).toBe('/sleep-entries/d');
  });

  it('still says why when every night was left out', async () => {
    const leftOut = { ...night('d', '2026-10-03', null, null), implausible: [{ code: 'few_changes', message: '2 stage changes in 7h asleep (under 2 an hour)' }] };
    stagesMock.mockResolvedValue({ ...DATA, coverage: { nights: 1, staged: 0, implausible: 1 }, nights: [leftOut], typical: [] });
    render(<MemoryRouter><SleepStageStats from="2026-10-01" to="2026-10-04" /></MemoryRouter>);
    expect(await screen.findByText('No nights with usable stages in this period.')).toBeTruthy();
    expect(screen.getByText(/2 stage changes in 7h asleep/)).toBeTruthy();
  });

  it('renders nothing without stages or heart rate', async () => {
    stagesMock.mockResolvedValue({ ...DATA, coverage: { nights: 1, staged: 0 }, nights: [night('a', '2026-10-01', null, null)], typical: [] });
    const { container } = render(<MemoryRouter><SleepStageStats from="2026-10-01" to="2026-10-04" /></MemoryRouter>);
    await new Promise((r) => setTimeout(r, 0));
    expect(container.textContent).toBe('');
  });
});
