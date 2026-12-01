import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { DaySummaryStrip } from '../../../src/components/daySummary/DaySummaryStrip';

function renderStrip(strip: Parameters<typeof DaySummaryStrip>[0]['strip']) {
  return render(
    <MemoryRouter>
      <DaySummaryStrip date="2026-03-14" strip={strip} dateLabel="Saturday, March 14" />
    </MemoryRouter>,
  );
}

describe('DaySummaryStrip', () => {
  afterEach(cleanup);

  it('shows strip stats in plugin order and links to the day', () => {
    renderStrip({
      plugins: {
        music: { stats: [{ key: 'plays', label: 'songs', value: 3, display: '3 songs', strip: true }] },
        location: {
          stats: [
            { key: 'places', label: 'places', value: 2, display: '2 places', strip: true },
            { key: 'cities', label: 'cities', value: 2, display: '2 cities' },
          ],
        },
      },
      narrative: 'You wandered the park.',
    });
    const link = screen.getByRole('link', { name: 'Open the summary of Saturday, March 14' });
    expect(link).toHaveAttribute('href', '/summary/2026-03-14');
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toEqual(['2 places', '3 songs']);
    expect(screen.queryByText('2 cities')).not.toBeInTheDocument();
    expect(screen.getByText('You wandered the park.')).toBeInTheDocument();
  });

  it('still links an empty day', () => {
    renderStrip({ plugins: {}, narrative: null });
    expect(screen.getByText('Nothing logged')).toBeInTheDocument();
  });

  it('renders nothing before the data arrives', () => {
    const { container } = renderStrip(undefined);
    expect(container).toBeEmptyDOMElement();
  });
});
