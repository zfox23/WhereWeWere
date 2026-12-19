import { describe, it, expect } from 'vitest';
import { haversineM, isAddressLike, isOnlineLocation, scoreEvent, type MatchEvent, type MatchRow } from '../services/matching';

const HOUR = 3_600_000;
const start = new Date('2026-11-10T18:00:00Z');
const end = new Date('2026-11-10T20:00:00Z');
const soon = end.getTime() + 2 * HOUR; // 2 h after: still "unmatched" when nothing fits
const later = end.getTime() + 72 * HOUR; // 3 days after: "unknown"

function event(overrides: Partial<MatchEvent> = {}): MatchEvent {
  return {
    id: 'e1',
    title: 'Dinner with Sam',
    location: "Luigi's Trattoria, 12 Main St, Springfield",
    starts_at: start,
    ends_at: end,
    all_day: false,
    start_date: null,
    timezone: 'America/New_York',
    ...overrides,
  };
}

function checkin(overrides: Partial<MatchRow> = {}): MatchRow {
  return {
    type: 'location',
    id: 'c1',
    checked_in_at: '2026-11-10T18:10:00Z',
    venue_name: 'Somewhere',
    venue_latitude: 40.0,
    venue_longitude: -75.0,
    ...overrides,
  };
}

const geo = { lat: 40.0, lng: -75.0 };

describe('location helpers', () => {
  it('spots online meetings and address-like places', () => {
    expect(isOnlineLocation('https://zoom.us/j/123')).toBe(true);
    expect(isOnlineLocation('Microsoft Teams Meeting')).toBe(true);
    expect(isOnlineLocation('Google Meet')).toBe(true);
    expect(isOnlineLocation('Starbucks')).toBe(false);
    expect(isAddressLike('12 Main St')).toBe(true);
    expect(isAddressLike('Starbucks, Downtown')).toBe(true);
    expect(isAddressLike('Starbucks')).toBe(false);
    expect(isAddressLike('https://zoom.us/j/123, room 4')).toBe(false);
  });

  it('measures distances', () => {
    expect(haversineM({ lat: 40, lng: -75 }, { lat: 40.009, lng: -75 })).toBeGreaterThan(950);
    expect(haversineM({ lat: 40, lng: -75 }, { lat: 40.009, lng: -75 })).toBeLessThan(1050);
  });
});

describe('scoreEvent', () => {
  it('counts a check-in near the geocoded place as attended', () => {
    const result = scoreEvent(event(), [checkin({ venue_latitude: 40.001, venue_longitude: -75.001 })], geo, soon);
    expect(result.attendance).toBe('attended');
    expect(result.refs).toEqual([{ type: 'location', id: 'c1', label: 'Somewhere', at: '2026-11-10T18:10:00.000Z' }]);
  });

  it('counts a check-in shortly before the event at the place (a stay)', () => {
    const result = scoreEvent(
      event(),
      [checkin({ checked_in_at: '2026-11-10T16:45:00Z', venue_latitude: 40.0005, venue_longitude: -75.0 })],
      geo,
      soon,
    );
    expect(result.attendance).toBe('attended');
  });

  it('matches venue names without coordinates of the event', () => {
    const result = scoreEvent(event(), [checkin({ venue_name: "Luigi's Trattoria", venue_latitude: 10, venue_longitude: 10 })], null, soon);
    expect(result.attendance).toBe('attended');
    expect(result.reason).toContain('names match');
  });

  it('matches a film or a track against the title', () => {
    const film = scoreEvent(
      event({ title: 'Dune: Part Three', location: 'AMC 16' }),
      [{ type: 'media', id: 'm1', checked_in_at: '2026-11-10T18:20:00Z', media_title: 'Dune: Part Three' }],
      null,
      soon,
    );
    expect(film.attendance).toBe('attended');
    const run = scoreEvent(
      event({ title: 'Parkrun', location: null }),
      [{
        type: 'tracks', id: 't1', checked_in_at: '2026-11-10T17:55:00Z', track_name: 'Saturday parkrun',
        track_started_at: '2026-11-10T17:55:00Z', track_ended_at: '2026-11-10T18:30:00Z',
      }],
      null,
      soon,
    );
    expect(run.attendance).toBe('attended');
  });

  it('calls it missed when every check-in during it was far away (address geocoded nearby)', () => {
    const result = scoreEvent(
      event(),
      [
        checkin({ venue_latitude: 40.2, venue_longitude: -75.0 }), // ~22 km
        checkin({ id: 'c2', checked_in_at: '2026-11-10T08:00:00Z', venue_latitude: 40.05, venue_longitude: -75.0 }), // same day, near
      ],
      geo,
      soon,
    );
    expect(result.attendance).toBe('missed');
    expect(result.refs.map((r) => r.id)).toEqual(['c1']);
  });

  it("doesn't call it missed when the geocode lands far from the user's day (an ambiguous place)", () => {
    const result = scoreEvent(event(), [checkin({ venue_latitude: 48.85, venue_longitude: 2.35 })], geo, later);
    expect(result.attendance).toBe('unknown');
  });

  it('waits for evidence, then gives up as unknown', () => {
    expect(scoreEvent(event(), [], geo, soon).attendance).toBeNull();
    expect(scoreEvent(event(), [], geo, later).attendance).toBe('unknown');
  });

  it('ignores check-ins outside the event window', () => {
    const result = scoreEvent(event(), [checkin({ checked_in_at: '2026-11-10T23:30:00Z', venue_name: "Luigi's Trattoria" })], null, later);
    expect(result.attendance).toBe('unknown');
  });

  it('reads an all-day event over its whole day', () => {
    const allDay = event({
      title: 'Beach day',
      location: null,
      all_day: true,
      start_date: '2026-11-10',
      starts_at: new Date('2026-11-10T05:00:00Z'),
      ends_at: new Date('2026-11-11T05:00:00Z'),
    });
    const result = scoreEvent(allDay, [checkin({ checked_in_at: '2026-11-11T02:00:00Z', venue_name: 'Cape May Beach' })], null, later);
    expect(result.attendance).toBe('attended');
  });
});
