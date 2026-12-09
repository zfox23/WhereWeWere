import { describe, expect, it } from 'vitest';
import {
  KEEP_EVERY_MS,
  PointBuffer,
  TimelineCollector,
  fromE7,
  isHomeOrWork,
  normalizeSemanticType,
  parseInstant,
  parseLatLng,
  planVisitCheckins,
  thinPoints,
  uniqueVisits,
  zoneChanges,
  type TimelineVisit,
} from '../services/googleTimeline';
import { isTimelineJsonPath, streetOf, timelineArchiveNoteBody } from '../services/googleTimelineImport';
import { parseBackupLine } from '../services/locationHistory';

const NOW = Date.UTC(2026, 11, 9);
const t = (iso: string) => Date.parse(iso);

describe('parseInstant', () => {
  it('reads every timestamp form the exports use', () => {
    expect(parseInstant('2024-10-01T20:02:22Z', NOW)).toBe(t('2024-10-01T20:02:22Z'));
    expect(parseInstant('2024-10-01T09:10:41.268Z', NOW)).toBe(t('2024-10-01T09:10:41.268Z'));
    expect(parseInstant('2024-10-01T05:10:41.268-04:00', NOW)).toBe(t('2024-10-01T09:10:41.268Z'));
    expect(parseInstant('2024-10-01T05:10:41.000+0530', NOW)).toBe(t('2024-09-30T23:40:41Z'));
    expect(parseInstant('2024-09-11T00:05:41.628062916Z', NOW)).toBe(t('2024-09-11T00:05:41.628Z'));
    expect(parseInstant('1727773841268', NOW)).toBe(1727773841268);
    expect(parseInstant(1727773841268, NOW)).toBe(1727773841268);
  });

  it('refuses local times, impossible dates and implausible years', () => {
    expect(parseInstant('2024-10-01T09:10:41', NOW)).toBeNull();
    expect(parseInstant('2024-02-30T09:00:00Z', NOW)).toBeNull();
    expect(parseInstant('1970-01-01T00:00:00Z', NOW)).toBeNull();
    expect(parseInstant('2030-01-01T00:00:00Z', NOW)).toBeNull();
    expect(parseInstant('', NOW)).toBeNull();
    expect(parseInstant(null, NOW)).toBeNull();
  });
});

describe('coordinates', () => {
  it('reads E7 values, wrapping the old int32 overflow', () => {
    expect(fromE7(407730261)).toBeCloseTo(40.7730261, 7);
    expect(fromE7(-739181363)).toBeCloseTo(-73.9181363, 7);
    expect(fromE7(4294967296 - 739181363)).toBeCloseTo(-73.9181363, 7);
    expect(fromE7('x')).toBeNull();
  });

  it('reads the on-device formats', () => {
    expect(parseLatLng('40.7728766°, -73.9181595°')).toEqual({ lat: 40.7728766, lng: -73.9181595 });
    expect(parseLatLng('geo:40.772877,-73.918160')).toEqual({ lat: 40.772877, lng: -73.91816 });
    expect(parseLatLng({ latLng: '1.5°, 2.5°' })).toEqual({ lat: 1.5, lng: 2.5 });
    expect(parseLatLng({ latitudeE7: 15_000_000, longitudeE7: 25_000_000 })).toEqual({ lat: 1.5, lng: 2.5 });
    expect(parseLatLng('0°, 0°')).toBeNull();
    expect(parseLatLng('91°, 0°')).toBeNull();
    expect(parseLatLng('nowhere')).toBeNull();
  });

  it('normalizes semantic types', () => {
    expect(normalizeSemanticType('TYPE_HOME')).toBe('HOME');
    expect(normalizeSemanticType('INFERRED_WORK')).toBe('WORK');
    expect(normalizeSemanticType('Home')).toBe('HOME');
    expect(isHomeOrWork('HOME')).toBe(true);
    expect(isHomeOrWork('ALIASED_LOCATION')).toBe(false);
    expect(isHomeOrWork(null)).toBe(false);
  });
});

describe('TimelineCollector', () => {
  it('reads Takeout raw records, dropping inaccurate and broken ones', () => {
    const c = new TimelineCollector(NOW);
    c.add('locations', { latitudeE7: 407730261, longitudeE7: -739181363, accuracy: 20, timestamp: '2024-09-11T00:05:39.462Z' }, 'Records.json');
    c.add('locations', { latitudeE7: 407730261, longitudeE7: -739181363, accuracy: 20, timestampMs: '1726013157267' }, 'Records.json');
    c.add('locations', { latitudeE7: 407730261, longitudeE7: -739181363, accuracy: 1800, timestamp: '2024-09-11T01:00:00Z' }, 'Records.json');
    c.add('locations', { latitudeE7: 407730261, timestamp: '2024-09-11T01:00:00Z' }, 'Records.json');
    expect(c.points.length).toBe(2);
    expect(c.inaccurate).toBe(1);
    expect(c.unusable).toBe(1);
    expect([...c.formats]).toEqual(['takeout-records']);
  });

  it('reads Takeout place visits and trips (timed path points and transit stops, not untimed waypoints)', () => {
    const c = new TimelineCollector(NOW);
    c.add('timelineObjects', {
      placeVisit: {
        location: { latitudeE7: 407735087, longitudeE7: -739168858, placeId: 'P1', address: '28-01 24th Ave, Queens', name: 'Mighty Oak Roasters' },
        duration: { startTimestamp: '2024-10-01T12:00:00Z', endTimestamp: '2024-10-01T12:45:00.5Z' },
      },
    }, 'Semantic Location History/2024/2024_OCTOBER.json');
    c.add('timelineObjects', {
      placeVisit: {
        location: { latitudeE7: 407728766, longitudeE7: -739181595, placeId: 'HOME', semanticType: 'TYPE_HOME' },
        duration: { startTimestampMs: '1727773841268', endTimestampMs: '1727812942000' },
      },
    }, 'x.json');
    c.add('timelineObjects', {
      activitySegment: {
        startLocation: { latitudeE7: 407718502, longitudeE7: -739185664 },
        endLocation: { latitudeE7: 407657388, longitudeE7: -739825066 },
        duration: { startTimestamp: '2024-10-03T13:19:45.333Z', endTimestamp: '2024-10-03T13:47:08.999Z' },
        activityType: 'IN_SUBWAY',
        waypointPath: { waypoints: [{ latE7: 1, lngE7: 1 }, { latE7: 2, lngE7: 2 }] },
        simplifiedRawPath: { points: [{ latE7: 407714527, lngE7: -739183793, accuracyMeters: 29, timestamp: '2024-10-03T13:20:20Z' }] },
        transitPath: {
          transitStops: [{ latitudeE7: 407701974, longitudeE7: -739178480, name: 'Astoria Blvd' }, { latitudeE7: 407668090, longitudeE7: -739213661 }],
          stopTimesInfo: [{ realtimeDepartureTimestamp: '2024-10-03T13:24:30Z' }, { scheduleArrivalTimestamp: '2024-10-03T13:25:30Z' }],
        },
      },
    }, 'x.json');
    expect(c.visits.map((v) => [v.name, v.semanticType, v.placeId, v.end - v.start])).toEqual([
      ['Mighty Oak Roasters', null, 'P1', 45 * 60_000 + 500],
      [null, 'HOME', 'HOME', 1727812942000 - 1727773841268],
    ]);
    expect(c.visits[0].file).toBe('Semantic Location History/2024/2024_OCTOBER.json');
    // start, end, one raw path point, two transit stops
    expect(c.points.length).toBe(5);
    expect(c.untimedWaypoints).toBe(2);
    expect(Object.fromEntries(c.trips)).toEqual({ IN_SUBWAY: 1 });
  });

  it('reads the Android on-device export (segments and raw signals)', () => {
    const c = new TimelineCollector(NOW);
    c.add('semanticSegments', {
      startTime: '2024-10-01T05:10:00.000-04:00',
      endTime: '2024-10-01T06:00:00.000-04:00',
      visit: { topCandidate: { placeId: 'P1', semanticType: 'UNKNOWN', placeLocation: { latLng: '40.7735087°, -73.9168858°' } } },
    }, 'Timeline.json');
    c.add('semanticSegments', {
      startTime: '2024-10-01T06:00:00.000-04:00',
      endTime: '2024-10-01T06:30:00.000-04:00',
      activity: { start: { latLng: '40.77°, -73.91°' }, end: { latLng: '40.76°, -73.98°' }, topCandidate: { type: 'WALKING' } },
    }, 'Timeline.json');
    c.add('semanticSegments', {
      startTime: '2024-10-01T06:00:00.000-04:00',
      endTime: '2024-10-01T08:00:00.000-04:00',
      timelinePath: [{ point: '40.775°, -73.915°', time: '2024-10-01T06:10:00.000-04:00' }],
    }, 'Timeline.json');
    c.add('rawSignals', { position: { LatLng: '40.7°, -73.9°', accuracyMeters: 12, timestamp: '2024-10-01T07:00:00.000-04:00' } }, 'Timeline.json');
    c.add('rawSignals', { wifiScan: { deliveryTime: '2024-10-01T07:00:00.000-04:00' } }, 'Timeline.json');
    expect(c.visits).toHaveLength(1);
    expect(c.visits[0]).toMatchObject({ placeId: 'P1', name: null, semanticType: 'UNKNOWN', start: t('2024-10-01T09:10:00Z'), source: 'google-device' });
    expect(c.points.length).toBe(4);
    expect([...c.formats]).toEqual(['device-android']);
  });

  it('reads the iOS on-device export (top-level array, geo: points, minute offsets)', () => {
    const c = new TimelineCollector(NOW);
    c.add(null, {
      startTime: '2024-10-01T05:10:41.268-04:00',
      endTime: '2024-10-01T16:02:22.000-04:00',
      visit: { topCandidate: { placeID: 'HOMEID', semanticType: 'Home', placeLocation: 'geo:40.772877,-73.918160' } },
    }, 'location-history.json');
    c.add(null, {
      startTime: '2024-10-01T16:00:00.000-04:00',
      endTime: '2024-10-01T18:00:00.000-04:00',
      timelinePath: [{ point: 'geo:40.773,-73.917', durationMinutesOffsetFromStartTime: '12' }],
    }, 'location-history.json');
    expect(c.visits[0]).toMatchObject({ placeId: 'HOMEID', semanticType: 'HOME' });
    expect(c.points.length).toBe(1);
    expect(c.points.t[0]).toBe(t('2024-10-01T20:12:00Z'));
    expect([...c.formats]).toEqual(['device-ios']);
  });
});

describe('thinPoints', () => {
  it('keeps one point per 5 minutes while still, more when moving, and drops repeats; sorted', () => {
    const p = new PointBuffer();
    const base = t('2024-10-01T12:00:00Z');
    // Out of order on purpose.
    p.push(base + 60_000, 40.7, -73.9, 10, 'google-records'); // 1 min, still: dropped
    p.push(base, 40.7, -73.9, 10, 'google-records'); // kept (first)
    p.push(base, 40.7, -73.9, 10, 'google-semantic'); // same instant: dropped
    p.push(base + KEEP_EVERY_MS, 40.7, -73.9, 10, 'google-records'); // 5 min: kept
    p.push(base + KEEP_EVERY_MS + 10_000, 40.71, -73.9, 10, 'google-records'); // moved but 10 s: dropped
    p.push(base + KEEP_EVERY_MS + 40_000, 40.71, -73.9, 10, 'google-records'); // moved 1.1 km, 40 s: kept
    const thin = thinPoints(p);
    expect(Array.from(thin.t)).toEqual([base, base + KEEP_EVERY_MS, base + KEEP_EVERY_MS + 40_000]);
    expect(thin.lat[2]).toBeCloseTo(40.71, 7);
  });

  it('marks zone changes only', () => {
    const p = new PointBuffer();
    p.push(1_700_000_000_000, 40.7, -73.9, null, 'google-records');
    p.push(1_700_000_400_000, 40.7, -73.9, null, 'google-records');
    p.push(1_700_100_000_000, 51.5, -0.1, null, 'google-records');
    const thin = thinPoints(p);
    const zone = (lat: number) => (lat > 50 ? 'Europe/London' : 'America/New_York');
    expect(zoneChanges(thin, zone)).toEqual(['America/New_York', null, 'Europe/London']);
  });
});

function visit(partial: Partial<TimelineVisit>): TimelineVisit {
  return {
    start: t('2024-10-01T12:00:00Z'),
    end: t('2024-10-01T13:00:00Z'),
    lat: 40.7735,
    lng: -73.9169,
    placeId: 'P1',
    name: 'Mighty Oak Roasters',
    address: '28-01 24th Ave, Queens, NY 11102, USA',
    semanticType: null,
    source: 'google-semantic',
    file: 'f.json',
    ...partial,
  };
}

describe('uniqueVisits', () => {
  it('sorts and drops the same stay seen twice', () => {
    const a = visit({ start: t('2024-10-02T12:00:00Z'), end: t('2024-10-02T13:00:00Z') });
    const b = visit({});
    expect(uniqueVisits([a, b, { ...b, file: 'other.json' }])).toEqual([b, a]);
  });
});

describe('planVisitCheckins', () => {
  const zoneOf = () => 'America/New_York';
  const localDate = (ms: number) => new Date(ms - 4 * 3_600_000).toISOString().slice(0, 10);

  it('offers named non-Home/Work visits; ticks existing venues only', () => {
    const plan = planVisitCheckins({
      visits: [
        visit({ placeId: 'KNOWN', name: 'Known Cafe' }),
        visit({ placeId: 'NEW', name: 'New Bar', start: t('2024-10-01T15:00:00Z'), end: t('2024-10-01T16:00:00Z') }),
        visit({ placeId: 'HOME', name: 'Home', semanticType: 'HOME' }),
        visit({ placeId: 'UNNAMED', name: null }),
        visit({ placeId: 'DEVICE', name: null, source: 'google-device' }),
      ],
      venueFor: (v) => (v.placeId === 'KNOWN' ? { id: 'v1', name: 'Known Cafe' } : v.placeId === 'DEVICE' ? { id: 'v2', name: 'Matched By Id' } : null),
      existing: [],
      zoneOf,
      localDate,
    });
    expect(plan.homeWork).toBe(1);
    expect(plan.unnamed).toBe(1);
    expect(plan.rows.map((r) => [r.row.index, r.row.name, r.row.selected_default, r.row.venue?.id ?? null])).toEqual([
      [0, 'Known Cafe', true, 'v1'],
      [1, 'New Bar', false, null],
      [2, 'Matched By Id', true, 'v2'],
    ]);
    expect(plan.rows[0].row).toMatchObject({ timezone: 'America/New_York', local_date: '2024-10-01', checked_in_at: '2024-10-01T12:00:00.000Z' });
  });

  it('flags visits you already have a check-in for, nearby during them', () => {
    const plan = planVisitCheckins({
      visits: [
        visit({ placeId: 'A' }),
        visit({ placeId: 'B', start: t('2024-10-02T12:00:00Z'), end: t('2024-10-02T13:00:00Z') }),
        visit({ placeId: 'C', start: t('2024-10-03T12:00:00Z'), end: t('2024-10-03T13:00:00Z') }),
      ],
      venueFor: () => ({ id: 'v1', name: 'Mighty Oak Roasters' }),
      existing: [
        { t: t('2024-10-01T12:00:00Z'), lat: 40.7735, lng: -73.9169, venueId: 'v1' }, // the same check-in: imported
        { t: t('2024-10-02T11:45:00Z'), lat: 40.774, lng: -73.917, venueId: 'other' }, // nearby, just before: overlap
        { t: t('2024-10-03T12:30:00Z'), lat: 40.8, lng: -73.9, venueId: 'other' }, // 3 km away: no
      ],
      zoneOf,
      localDate,
    });
    expect(plan.rows.map((r) => [r.row.duplicate, r.row.selected_default])).toEqual([
      ['imported', false],
      ['overlap', false],
      [null, true],
    ]);
  });
});

describe('helpers', () => {
  it('finds Timeline files in an archive', () => {
    expect(isTimelineJsonPath('Takeout/Location History (Timeline)/Records.json')).toBe(true);
    expect(isTimelineJsonPath('Location History/Semantic Location History/2024/2024_OCTOBER.json')).toBe(true);
    expect(isTimelineJsonPath('Timeline.json')).toBe(true);
    expect(isTimelineJsonPath('location-history.json')).toBe(true);
    expect(isTimelineJsonPath('Location History (Timeline)/Settings.json')).toBe(false);
    expect(isTimelineJsonPath('Location History/Timeline Edits.json')).toBe(false);
    expect(isTimelineJsonPath('Takeout/Fit/Daily activity metrics.json')).toBe(false);
    expect(isTimelineJsonPath('Location History/Tombstones.csv')).toBe(false);
  });

  it('keeps only the street part of an address', () => {
    expect(streetOf('24-34 28th St, Queens, NY 11102-1670, USA')).toBe('24-34 28th St');
    expect(streetOf('Queens, NY 11101, USA')).toBeNull();
    expect(streetOf(null)).toBeNull();
  });

  it('reads backup lines, refusing malformed ones', () => {
    expect(parseBackupLine('["visit","2024-10-01T12:00:00.000Z","2024-10-01T13:00:00.000Z",40.7,-73.9,null,"America/New_York","google-semantic"]'))
      .toMatchObject({ kind: 'visit', until: '2024-10-01T13:00:00.000Z', timezone: 'America/New_York' });
    expect(parseBackupLine('["point","2024-10-01T12:00:00.000Z",null,40.7,-73.9,12.5,null,"google-records"]'))
      .toMatchObject({ kind: 'point', until: null, accuracy_m: 12.5 });
    expect(parseBackupLine('["visit","2024-10-01T12:00:00.000Z",null,40.7,-73.9,null,null,"x"]')).toBeNull();
    expect(parseBackupLine('["point","nope",null,40.7,-73.9,null,null,"x"]')).toBeNull();
    expect(parseBackupLine('["point","2024-10-01T12:00:00.000Z",null,100,-73.9,null,null,"x"]')).toBeNull();
    expect(parseBackupLine('not json')).toBeNull();
  });

  it('summarizes the export in the archive note, as CommonMark', () => {
    const body = timelineArchiveNoteBody({
      filename: 'takeout-20241209T130510Z-001.zip',
      bytes: 3 * 1024 * 1024,
      plan: {
        files: [{ path: 'Records.json', bytes: 1 }],
        otherFiles: ['Takeout/Location History (Timeline)/Settings.json', 'Takeout/Location History (Timeline)/Tombstones.csv'],
        formats: ['takeout-records', 'takeout-semantic'],
        rawPoints: 1000,
        inaccurate: 10,
        trips: { WALKING: 3, IN_SUBWAY: 2 },
        untimedWaypoints: 40,
        first: t('2024-09-11T00:05:39Z'),
        last: t('2024-10-03T13:47:08Z'),
      },
      keptPoints: 400,
      visits: 30,
      pointsAdded: 390,
      visitsAdded: 30,
      checkins: 5,
      visitsNotCheckedIn: 7,
      homeWork: 15,
      unnamed: 3,
      timezone: 'America/New_York',
    });
    expect(body).toContain('**takeout-20241209T130510Z-001.zip** (3.0 MB)');
    expect(body).toContain('It covers 2024-09-10 to 2024-10-03: raw locations (Records.json), Semantic Location History.');
    expect(body).toContain('- Location history: 390 points and 30 visits new (of 400 points and 30 visits kept from the export).');
    expect(body).toContain('- 5 place visits as location check-ins.');
    expect(body).toContain('- 7 named place visits not chosen as check-ins.');
    expect(body).toContain('- 15 visits at Home or Work (in the history only).');
    expect(body).toContain('- 5 trips (3 walking, 2 subway)');
    expect(body).toContain('- 10 raw points less accurate than 500 m.');
    expect(body).toContain('- 590 raw points thinned out');
    expect(body).toContain('- Other files: Settings.json, Tombstones.csv.');
    // Lists and paragraphs are separated by blank lines (plain CommonMark).
    expect(body).toMatch(/\n\n\*\*Imported\*\*\n\n- /);
  });
});
