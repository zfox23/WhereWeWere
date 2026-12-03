import { fireEvent } from '@testing-library/react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { expect, it } from 'vitest';
import { WaveChart } from '../ui/insights/WaveChart';

const days = (on: Record<number, number>) => Array.from({ length: 91 }, (_, i) => on[i] ?? 0);
const series = { first: '2024-01-01', names: ['trance', 'house'], bands: [days({ 9: 6, 69: 3 }), days({ 9: 2, 40: 4, 69: 3 })], other: days({ 9: 2, 69: 1 }) };

/**
 * A press right after the chart is drawn, before React has run its mount
 * effects, keeps its popup. (A hover reset running on mount used to wipe it,
 * which made the GenreWaveChart touch test flaky on CI.) The press is fired
 * from a MutationObserver: it runs after the commit, before passive effects.
 */
it('keeps a press made before the mount effects run', async () => {
  const g = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const actEnv = g.IS_REACT_ACT_ENVIRONMENT;
  g.IS_REACT_ACT_ENVIRONMENT = false;
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    const status = await new Promise<string | null | undefined>((resolve) => {
      const mo = new MutationObserver(() => {
        const svg = host.querySelector('svg[role="img"]');
        if (!svg) return;
        mo.disconnect();
        svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 600, height: 200, right: 600, bottom: 200, x: 0, y: 0, toJSON: () => ({}) });
        fireEvent.pointerDown(svg, { clientX: 300, clientY: 100, pointerType: 'touch', buttons: 1 });
        setTimeout(() => resolve(host.querySelector('[role="status"]')?.textContent), 50);
      });
      mo.observe(host, { childList: true, subtree: true });
      root.render(
        <MemoryRouter>
          <WaveChart series={series} base="month" ariaLabel={() => 'Plays'} otherLabel="Other" />
        </MemoryRouter>,
      );
    });
    expect(status).toContain('Feb 2024');
  } finally {
    root.unmount();
    host.remove();
    g.IS_REACT_ACT_ENVIRONMENT = actEnv;
  }
});
