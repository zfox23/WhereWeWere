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

  it('media: a session with playtime, or a film/episode with a runtime, is a bar ending at the check-in', () => {
    const end = Date.parse('2026-12-03T10:00:00Z');
    const game = toTrackItem(item('media', { media_type: 'game', data: { time_played_minutes: 95, runtime_minutes: null } }), NOW)!;
    expect([game.start, game.end]).toEqual([end - 95 * 60_000, end]);
    const film = toTrackItem(item('media', { media_type: 'movie', data: { time_played_minutes: null, runtime_minutes: 121 } }), NOW)!;
    expect(film.end! - film.start).toBe(121 * 60_000);
    const episode = toTrackItem(item('media', { media_type: 'tv_show', data: { runtime_minutes: 44 } }), NOW)!;
    expect(episode.end! - episode.start).toBe(44 * 60_000);
    // Books have no runtime; a film without one is a moment.
    expect(toTrackItem(item('media', { media_type: 'book', data: { runtime_minutes: 300 } }), NOW)!.end).toBeNull();
    expect(toTrackItem(item('media', { media_type: 'movie', data: { runtime_minutes: null } }), NOW)!.end).toBeNull();
  });

  it('media with cover art has no text label; without art it keeps its title', () => {
    const withArt = toTrackItem(item('media', { media_title: 'Arrival', media_item_id: 'm1', media_image_url: 'https://x/y.jpg' }), NOW)!;
    expect(withArt.label).toBeNull();
    expect(toTrackItem(item('media', { media_title: 'Arrival' }), NOW)!.label).toBe('Arrival');
  });

  it('media images come through the same-origin cover route', () => {
    const t = toTrackItem(item('media', { media_type: 'movie', media_item_id: 'm1', media_image_url: 'https://image.tmdb.org/x.jpg' }), NOW)!;
    expect(t.image).toBe('/api/v1/media/items/m1/image');
    expect(toTrackItem(item('media', { media_image_url: '/uploads/cover.jpg' }), NOW)!.image).toBe('/uploads/cover.jpg');
    expect(toTrackItem(item('location'), NOW)!.image).toBeNull();
  });

  it('other types are moments at checked_in_at', () => {
    for (const type of ['location', 'mood', 'food', 'notes']) {
      const t = toTrackItem(item(type), NOW)!;
      expect(t.start).toBe(Date.parse('2026-12-03T10:00:00Z'));
      expect(t.end).toBeNull();
      expect(t.key).toBe(`${type}:${type}-1`);
    }
  });
});

describe('itemLabel', () => {
  it('uses the venue, title or data fields, and never just the type', () => {
    expect(itemLabel(item('location', { venue_name: 'Blue Bottle' }))).toBe('Blue Bottle');
    expect(itemLabel(item('food', { data: { recipe_name: 'Ramen' } }))).toBe('Ramen');
    // Music sessions show album covers, not names.
    expect(itemLabel(item('music', { data: { top_artists: ['Björk', 'Low', 'Can'] } }))).toBeNull();
    // "Mood" or "Sleep" on the track would only repeat the lane: no label.
    expect(itemLabel(item('mood', { data: { mood: 4 } }))).toBeNull();
    expect(itemLabel(item('sleep', { data: { started_at: '2026-12-02T23:00:00Z' } }))).toBeNull();
    expect(itemLabel(item('mood', { notes: 'great run' }))).toBe('great run');
  });

  it('truncates long text', () => {
    expect(itemLabel(item('notes', { notes: 'x'.repeat(100) }))!.length).toBeLessThanOrEqual(20);
    expect(itemLabel(item('location', { venue_name: 'The Very Long Name Coffee Roasters' }))).toBe('The Very Long Name …');
  });
});

describe('mood icons and tint', () => {
  it('draws the mood in the chosen icon pack, coloured by mood', () => {
    const good = toTrackItem(item('mood', { data: { mood: 4 } }), NOW, { mood_icon_pack: 'lucide' })!;
    expect(good.icon).toMatch(/^data:image\/svg\+xml/);
    const awful = toTrackItem(item('mood', { data: { mood: 1 } }), NOW, { mood_icon_pack: 'nature' })!;
    expect(awful.icon).toMatch(/^data:image\/svg\+xml/);
    expect(awful.icon).not.toBe(good.icon);
    // Emoji are drawn on a canvas, which jsdom lacks: no icon, but no crash.
    expect(toTrackItem(item('mood', { data: { mood: 3 } }), NOW, { mood_icon_pack: 'emoji' })!.icon).toBeNull();
    expect(toTrackItem(item('location'), NOW)!.icon).toBeNull();
  });

  it('tints the mood lane with the mood\'s colour', () => {
    const t = toTrackItem(item('mood', { data: { mood: 5 } }), NOW)!;
    // (jsdom has no Tailwind stylesheet, so every class resolves to the same
    // colour here; in the browser each mood has its own.)
    expect(t.tint).toBeTruthy();
    expect(toTrackItem(item('mood', { data: { mood: 99 } }), NOW)!.tint).toBeNull();
    expect(toTrackItem(item('location'), NOW)!.tint).toBeNull();
  });
});

describe('location pins', () => {
  it('puts the venue category icon on a pin, not flat', () => {
    const named = toTrackItem(item('location', { venue_name: 'Blue Bottle', data: { category_icon: 'coffee' } }), NOW)!;
    expect(named.pin).toContain('<svg');
    expect(named.icon).toBeNull();
    // An emoji category, and none at all (a plain map pin).
    expect(toTrackItem(item('location', { data: { category_icon: '☕' } }), NOW)!.pin).toContain('☕');
    expect(toTrackItem(item('location', { data: {} }), NOW)!.pin).toContain('<svg');
  });
});
