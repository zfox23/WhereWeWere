import { describe, it, expect } from 'vitest';
import { activityTypeName, parseActivity, streamsToPoints } from '../services/stravaSync';
import { limitReachedUntil, nextQuarterHour, nextUtcMidnight, redirectUriFor } from '../services/stravaApi';

describe('parseActivity', () => {
  const base = {
    id: 12345678901,
    name: 'Morning Walk',
    sport_type: 'Walk',
    type: 'Walk',
    start_date: '2026-12-10T15:00:00Z',
    start_latlng: [37.8, -122.5],
    map: { summary_polyline: 'abc' },
    manual: false,
    trainer: false,
  };

  it('reads an outdoor activity as having GPS', () => {
    expect(parseActivity(base)).toEqual({
      id: '12345678901',
      name: 'Morning Walk',
      sportType: 'Walk',
      startDate: new Date('2026-12-10T15:00:00Z'),
      hasGps: true,
    });
  });

  it('counts a polyline alone (start hidden by a privacy zone) as GPS', () => {
    expect(parseActivity({ ...base, start_latlng: [] })?.hasGps).toBe(true);
  });

  it('reads manual, indoor and position-less activities as having no GPS', () => {
    expect(parseActivity({ ...base, manual: true })?.hasGps).toBe(false);
    expect(parseActivity({ ...base, trainer: true })?.hasGps).toBe(false);
    expect(parseActivity({ ...base, start_latlng: [], map: { summary_polyline: '' } })?.hasGps).toBe(false);
  });

  it('falls back to the old type field and a default name', () => {
    const a = parseActivity({ ...base, sport_type: undefined, type: 'Ride', name: '  ' });
    expect(a?.sportType).toBe('Ride');
    expect(a?.name).toBe('Strava activity');
  });

  it('refuses entries without an id or a start', () => {
    expect(parseActivity(null)).toBeNull();
    expect(parseActivity({ ...base, id: 'x1' })).toBeNull();
    expect(parseActivity({ ...base, start_date: 'nope' })).toBeNull();
  });
});

describe('activityTypeName', () => {
  it('names Strava sport types like uploaded tracks do', () => {
    expect(activityTypeName('Walk')).toBe('Walking');
    expect(activityTypeName('Ride')).toBe('Cycling');
    expect(activityTypeName('MountainBikeRide')).toBe('Mountain Biking');
    expect(activityTypeName('Pickleball')).toBe('Pickleball');
    expect(activityTypeName('HighIntensityIntervalTraining')).toBe('High Intensity Interval Training');
    expect(activityTypeName(null)).toBeNull();
  });
});

describe('streamsToPoints', () => {
  const start = new Date('2026-12-10T15:00:00Z');

  it('joins the streams by index, offsetting time from the start', () => {
    const points = streamsToPoints(
      {
        latlng: { data: [[37.8, -122.5], [37.801, -122.5]] },
        time: { data: [0, 5] },
        altitude: { data: [10, 12.5] },
        heartrate: { data: [90, 0] },
      },
      start,
    );
    expect(points).toEqual([
      { lat: 37.8, lon: -122.5, ele: 10, time: start, hr: 90 },
      { lat: 37.801, lon: -122.5, ele: 12.5, time: new Date(start.getTime() + 5000), hr: null },
    ]);
  });

  it('drops points without a valid position, and tolerates missing streams', () => {
    const points = streamsToPoints({ latlng: { data: [[37.8, -122.5], null, [91, 0], [37.802, -122.5]] } }, start);
    expect(points.map((p) => p.lat)).toEqual([37.8, 37.802]);
    expect(points[0]).toMatchObject({ ele: null, time: null, hr: null });
  });

  it('returns nothing without a latlng stream', () => {
    expect(streamsToPoints({ time: { data: [0, 1] } }, start)).toEqual([]);
    expect(streamsToPoints(null, start)).toEqual([]);
  });
});

describe('rate limits', () => {
  const now = new Date('2026-12-10T15:07:30Z');
  const headers = (limit: string, usage: string, prefix = 'X-ReadRateLimit') =>
    new Headers({ [`${prefix}-Limit`]: limit, [`${prefix}-Usage`]: usage });

  it('finds the next window boundaries', () => {
    expect(nextQuarterHour(now).toISOString()).toBe('2026-12-10T15:15:00.000Z');
    expect(nextUtcMidnight(now).toISOString()).toBe('2026-12-11T00:00:00.000Z');
  });

  it('has room while usage is under the limits', () => {
    expect(limitReachedUntil(headers('100,1000', '50,500'), now)).toBeNull();
    expect(limitReachedUntil(new Headers(), now)).toBeNull();
  });

  it('waits for the 15-minute window when it is (nearly) used up', () => {
    expect(limitReachedUntil(headers('100,1000', '97,500'), now)?.toISOString()).toBe('2026-12-10T15:15:00.000Z');
  });

  it('waits for midnight UTC when the day is used up, whichever limit says so', () => {
    const h = new Headers({
      'X-RateLimit-Limit': '200,2000',
      'X-RateLimit-Usage': '10,1999',
      'X-ReadRateLimit-Limit': '100,1000',
      'X-ReadRateLimit-Usage': '99,10',
    });
    expect(limitReachedUntil(h, now)?.toISOString()).toBe('2026-12-11T00:00:00.000Z');
  });
});

describe('redirectUriFor', () => {
  it('builds the callback on the app origin', () => {
    expect(redirectUriFor('https://www.example.com')).toBe('https://www.example.com/api/v1/tracks/strava/callback');
    expect(redirectUriFor('javascript:alert(1)')).toBeNull();
    expect(redirectUriFor(42)).toBeNull();
  });
});
