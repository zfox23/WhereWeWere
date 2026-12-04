import { describe, expect, it } from 'vitest';
import { itemLabel, toTrackItem } from '../../../src/pages/timeline3d/items';
import type { TimelineItem } from '../../../src/types';

const NOW = Date.parse('2026-12-04T12:00:00Z');

function item(type: string, extra: Partial<TimelineItem> & Record<string, unknown> = {}): TimelineItem {
  return {
    type,
    id: `${type}-1`,
    user_id: 'u',
    checked_in_at: '2026-12-03T10:00:00Z',
    created_at: '2026-12-03T10:00:00Z',
    notes: null,
    timezone: 'UTC',
    data: {},
    ...extra,
  } as TimelineItem;
}

describe('toTrackItem spans', () => {
  it('sleep, health and music use data.started_at / ended_at', () => {
    for (const type of ['sleep', 'health', 'music']) {
      const t = toTrackItem(
        item(type, { data: { started_at: '2026-12-02T23:00:00Z', ended_at: '2026-12-03T07:00:00Z' } }),
        NOW,
      )!;
      expect(t.start).toBe(Date.parse('2026-12-02T23:00:00Z'));
      expect(t.end).toBe(Date.parse('2026-12-03T07:00:00Z'));
      expect(t.ongoing).toBe(false);
    }
  });

  it('a sleep still going on grows to now', () => {
    const t = toTrackItem(item('sleep', { data: { started_at: '2026-12-04T03:00:00Z', ended_at: null } }), NOW)!;
    expect(t.ongoing).toBe(true);
    expect(t.end).toBe(NOW);
  });

  it('tracks use track_started_at / track_ended_at', () => {
    const t = toTrackItem(
      item('tracks', { track_started_at: '2026-12-03T09:00:00Z', track_ended_at: '2026-12-03T10:30:00Z', track_name: 'Loop' }),
      NOW,
    )!;
    expect(t.end! - t.start).toBe(90 * 60_000);
    expect(t.label).toBe('Loop');
  });

  it('scuba dives last their bottom time', () => {
    const t = toTrackItem(item('scuba', { data: { bottom_time: 42, place: 'Point Lobos' } }), NOW)!;
    expect(t.start).toBe(Date.parse('2026-12-03T10:00:00Z'));
    expect(t.end! - t.start).toBe(42 * 60_000);
    expect(t.label).toBe('Point Lobos');
    expect(toTrackItem(item('scuba', { data: { bottom_time: null } }), NOW)!.end).toBeNull();
  });

  it('other types are moments at checked_in_at', () => {
    for (const type of ['location', 'mood', 'food', 'notes', 'media']) {
      const t = toTrackItem(item(type), NOW)!;
      expect(t.start).toBe(Date.parse('2026-12-03T10:00:00Z'));
      expect(t.end).toBeNull();
      expect(t.key).toBe(`${type}:${type}-1`);
    }
  });
});

describe('itemLabel', () => {
  it('uses the venue, title or data fields, else the type title', () => {
    expect(itemLabel(item('location', { venue_name: 'Blue Bottle' }))).toBe('Blue Bottle');
    expect(itemLabel(item('food', { data: { recipe_name: 'Ramen' } }))).toBe('Ramen');
    expect(itemLabel(item('music', { data: { top_artists: ['Björk', 'Low', 'Can'] } }))).toBe('Björk, Low');
    expect(itemLabel(item('mood'))).toBe('Mood');
  });

  it('truncates long text', () => {
    expect(itemLabel(item('notes', { notes: 'x'.repeat(100) })).length).toBeLessThanOrEqual(32);
  });
});
