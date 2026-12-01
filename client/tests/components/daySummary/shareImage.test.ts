import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SHARE_OPTIONS,
  visibleContent,
  wrapText,
  type ShareInput,
} from '../../../src/components/daySummary/shareImage';

const input: ShareInput = {
  date: '2026-03-14',
  dateTitle: 'March 14, 2026',
  dateSubtitle: 'Saturday',
  narrative: 'A day.',
  plugins: [
    {
      id: 'location',
      title: 'Location',
      color: 'red',
      stats: [{ key: 'places', label: 'places', value: 2, display: '2 places', strip: true }],
      events: [{ at: '2026-03-14T13:00:00Z', timezone: 'UTC', label: 'Cafe' }],
      highlights: [{ title: 'Corner Cafe', place: true }],
    },
    {
      id: 'mood',
      title: 'Mood',
      color: 'blue',
      stats: [{ key: 'avg_mood', label: 'mood', value: 4, display: 'Good', strip: true, personal: true }],
      events: [{ at: '2026-03-14T14:00:00Z', timezone: 'UTC', label: 'Good' }],
      highlights: [{ title: 'Good', subtitle: 'tired', personal: true }],
    },
    {
      id: 'music',
      title: 'Music',
      color: 'green',
      stats: [
        { key: 'plays', label: 'songs', value: 3, display: '3 songs', strip: true },
        { key: 'other', label: 'x', value: 1, display: 'not on strip' },
      ],
      events: [],
      highlights: [{ title: 'Song One', subtitle: 'Band' }],
    },
  ],
  points: [],
  paths: [],
  companions: [],
  photoUrls: [],
  theme: { from: '#000', to: '#111', accent: '#222', font: 'sans-serif' },
};

describe('visibleContent', () => {
  it('leaves out personal data and place names by default', () => {
    const c = visibleContent(input, DEFAULT_SHARE_OPTIONS);
    expect(c.stats.map((s) => s.stat.display)).toEqual(['2 places', '3 songs']);
    expect(c.highlights.map((h) => h.highlight.title)).toEqual(['Song One']);
    expect(c.rows.map((r) => r.id)).toEqual(['location']);
  });

  it('includes them when asked', () => {
    const c = visibleContent(input, { ...DEFAULT_SHARE_OPTIONS, personal: true, places: true });
    expect(c.stats.map((s) => s.stat.display)).toEqual(['2 places', 'Good', '3 songs']);
    expect(c.highlights.map((h) => h.highlight.title)).toEqual(['Corner Cafe', 'Good', 'Song One']);
    expect(c.rows.map((r) => r.id)).toEqual(['location', 'mood']);
  });
});

describe('wrapText', () => {
  // 10px per character.
  const ctx = { measureText: (t: string) => ({ width: t.length * 10 }) } as unknown as CanvasRenderingContext2D;

  it('wraps on word boundaries', () => {
    expect(wrapText(ctx, 'one two three four', 90, 5)).toEqual(['one two', 'three', 'four']);
  });

  it('ellipsizes past the line limit', () => {
    const lines = wrapText(ctx, 'one two three four', 90, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith('…')).toBe(true);
    expect(lines[1].length * 10).toBeLessThanOrEqual(90);
  });
});
