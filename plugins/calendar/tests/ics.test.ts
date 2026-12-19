import { describe, it, expect } from 'vitest';
import { looksLikeIcs, maskUrl, normalizeIcsUrl, parseCalendar, plainDescription } from '../services/ics';

const NY_TZ = `BEGIN:VTIMEZONE
TZID:America/New_York
BEGIN:DAYLIGHT
TZOFFSETFROM:-0500
TZOFFSETTO:-0400
TZNAME:EDT
DTSTART:19700308T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:-0400
TZOFFSETTO:-0500
TZNAME:EST
DTSTART:19701101T020000
RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU
END:STANDARD
END:VTIMEZONE`;

const WIN_TZ = `BEGIN:VTIMEZONE
TZID:Pacific Standard Time
BEGIN:STANDARD
DTSTART:16010101T020000
TZOFFSETFROM:-0700
TZOFFSETTO:-0800
RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=1SU;BYMONTH=11
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:16010101T020000
TZOFFSETFROM:-0800
TZOFFSETTO:-0700
RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=2SU;BYMONTH=3
END:DAYLIGHT
END:VTIMEZONE`;

function cal(body: string, extra = ''): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Test//EN',
    'X-WR-CALNAME:Personal',
    extra,
    NY_TZ,
    WIN_TZ,
    body,
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');
}

const window2026 = { windowStart: new Date('2026-01-01T00:00:00Z'), windowEnd: new Date('2027-06-01T00:00:00Z') };

describe('normalizeIcsUrl / maskUrl / looksLikeIcs', () => {
  it('turns webcal into https and refuses other schemes', () => {
    expect(normalizeIcsUrl(' webcal://p01-caldav.icloud.com/published/2/abc ')).toBe(
      'https://p01-caldav.icloud.com/published/2/abc',
    );
    expect(normalizeIcsUrl('webcals://x.example/cal.ics')).toBe('https://x.example/cal.ics');
    expect(normalizeIcsUrl('ftp://x.example/cal.ics')).toBeNull();
    expect(normalizeIcsUrl('not a url')).toBeNull();
    expect(normalizeIcsUrl(42)).toBeNull();
  });

  it('masks everything but the host and the last 4 characters', () => {
    const masked = maskUrl('https://calendar.google.com/calendar/ical/me%40gmail.com/private-abcdef123456/basic.ics');
    expect(masked).toBe('https://calendar.google.com/….ics');
    expect(masked).not.toContain('private');
  });

  it('recognises iCalendar text', () => {
    expect(looksLikeIcs('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(looksLikeIcs('﻿BEGIN:VCALENDAR')).toBe(true);
    expect(looksLikeIcs('<html>')).toBe(false);
  });
});

describe('parseCalendar', () => {
  it('reads the calendar name and zone', () => {
    const parsed = parseCalendar(cal('', 'X-WR-TIMEZONE:America/New_York'), window2026);
    expect(parsed.name).toBe('Personal');
    expect(parsed.timezone).toBe('America/New_York');
    expect(parsed.instances).toEqual([]);
    expect(parsed.earliest).toBeNull();
  });

  it('throws on text that is not a calendar', () => {
    expect(() => parseCalendar('<html></html>', window2026)).toThrow();
  });

  it('keeps a weekly event at the same wall-clock time across DST', () => {
    const parsed = parseCalendar(
      cal(`BEGIN:VEVENT
UID:weekly-1
DTSTART;TZID=America/New_York:20260302T090000
DTEND;TZID=America/New_York:20260302T100000
RRULE:FREQ=WEEKLY;COUNT=3
SUMMARY:Standup
END:VEVENT`),
      window2026,
    );
    expect(parsed.instances.map((i) => i.starts_at.toISOString())).toEqual([
      '2026-03-02T14:00:00.000Z', // EST
      '2026-03-09T13:00:00.000Z', // EDT (DST began Mar 8)
      '2026-03-16T13:00:00.000Z',
    ]);
    expect(parsed.instances[0].timezone).toBe('America/New_York');
    expect(parsed.instances[0].recurring).toBe(true);
    expect(parsed.instances[0].instance_key).toBe('2026-03-02T14:00:00.000Z');
    expect(parsed.instances[1].ends_at.toISOString()).toBe('2026-03-09T14:00:00.000Z');
  });

  it('applies EXDATE, moved and cancelled instances', () => {
    const parsed = parseCalendar(
      cal(`BEGIN:VEVENT
UID:series-1
DTSTART;TZID=America/New_York:20260105T180000
DTEND;TZID=America/New_York:20260105T190000
RRULE:FREQ=WEEKLY;UNTIL=20260202T235959Z
EXDATE;TZID=America/New_York:20260112T180000
SUMMARY:Gym
END:VEVENT
BEGIN:VEVENT
UID:series-1
RECURRENCE-ID;TZID=America/New_York:20260119T180000
DTSTART;TZID=America/New_York:20260120T070000
DTEND;TZID=America/New_York:20260120T080000
SUMMARY:Gym (moved)
END:VEVENT
BEGIN:VEVENT
UID:series-1
RECURRENCE-ID;TZID=America/New_York:20260126T180000
DTSTART;TZID=America/New_York:20260126T180000
DTEND;TZID=America/New_York:20260126T190000
STATUS:CANCELLED
SUMMARY:Gym
END:VEVENT`),
      window2026,
    );
    const rows = parsed.instances.map((i) => [i.title, i.starts_at.toISOString(), i.instance_key]);
    expect(rows).toEqual([
      ['Gym', '2026-01-05T23:00:00.000Z', '2026-01-05T23:00:00.000Z'],
      // Jan 12 excluded; Jan 19 moved to Jan 20 07:00 but keeps its key.
      ['Gym (moved)', '2026-01-20T12:00:00.000Z', '2026-01-19T23:00:00.000Z'],
      // Jan 26 cancelled.
      ['Gym', '2026-02-02T23:00:00.000Z', '2026-02-02T23:00:00.000Z'],
    ]);
  });

  it('reads multi-day all-day events as local dates', () => {
    const parsed = parseCalendar(
      cal(`BEGIN:VEVENT
UID:trip-1
DTSTART;VALUE=DATE:20260710
DTEND;VALUE=DATE:20260713
SUMMARY:Beach trip
END:VEVENT
BEGIN:VEVENT
UID:bday-1
DTSTART;VALUE=DATE:20260801
SUMMARY:Birthday
END:VEVENT`, 'X-WR-TIMEZONE:America/New_York'),
      window2026,
    );
    const [trip, bday] = parsed.instances;
    expect(trip).toMatchObject({ all_day: true, start_date: '2026-07-10', end_date: '2026-07-13' });
    expect(trip.starts_at.toISOString()).toBe('2026-07-10T04:00:00.000Z');
    expect(trip.ends_at.toISOString()).toBe('2026-07-13T04:00:00.000Z');
    // No DTEND: one day.
    expect(bday).toMatchObject({ start_date: '2026-08-01', end_date: '2026-08-02' });
  });

  it('reads floating and UTC times', () => {
    const parsed = parseCalendar(
      cal(`BEGIN:VEVENT
UID:float-1
DTSTART:20260601T120000
DTEND:20260601T130000
SUMMARY:Lunch
END:VEVENT
BEGIN:VEVENT
UID:utc-1
DTSTART:20260602T120000Z
DTEND:20260602T130000Z
SUMMARY:Call
END:VEVENT`),
      { ...window2026, fallbackTz: 'Europe/Berlin' },
    );
    const [lunch, call] = parsed.instances;
    // No calendar zone besides VTIMEZONEs: the first IANA VTIMEZONE (New York) wins over the fallback.
    expect(lunch.starts_at.toISOString()).toBe('2026-06-01T16:00:00.000Z');
    expect(call.starts_at.toISOString()).toBe('2026-06-02T12:00:00.000Z');
  });

  it('uses the fallback zone when the calendar names none', () => {
    const text = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:float-2',
      'DTSTART:20260601T120000',
      'DTEND:20260601T130000',
      'SUMMARY:Lunch',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const parsed = parseCalendar(text, { ...window2026, fallbackTz: 'Europe/Berlin' });
    expect(parsed.instances[0].starts_at.toISOString()).toBe('2026-06-01T10:00:00.000Z');
    expect(parsed.instances[0].timezone).toBe('Europe/Berlin');
  });

  it("reads Outlook's Windows zone names through the feed's VTIMEZONE", () => {
    const parsed = parseCalendar(
      cal(`BEGIN:VEVENT
UID:outlook-1
DTSTART;TZID=Pacific Standard Time:20260715T100000
DTEND;TZID=Pacific Standard Time:20260715T110000
SUMMARY:Review
END:VEVENT`, 'X-WR-TIMEZONE:America/New_York'),
      window2026,
    );
    expect(parsed.instances[0].starts_at.toISOString()).toBe('2026-07-15T17:00:00.000Z');
    // Not an IANA name: labelled with the calendar zone.
    expect(parsed.instances[0].timezone).toBe('America/New_York');
  });

  it('reads a TZID without a VTIMEZONE when it is an IANA name', () => {
    const text = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:tz-1',
      'DTSTART;TZID=Asia/Tokyo:20260601T090000',
      'DTEND;TZID=Asia/Tokyo:20260601T100000',
      'SUMMARY:Meeting',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const parsed = parseCalendar(text, { ...window2026, fallbackTz: 'UTC' });
    expect(parsed.instances[0].starts_at.toISOString()).toBe('2026-06-01T00:00:00.000Z');
  });

  it('skips cancelled events and invitations the user declined', () => {
    const parsed = parseCalendar(
      cal(`BEGIN:VEVENT
UID:c-1
DTSTART:20260301T120000Z
DTEND:20260301T130000Z
STATUS:CANCELLED
SUMMARY:Cancelled
END:VEVENT
BEGIN:VEVENT
UID:d-1
DTSTART:20260302T120000Z
DTEND:20260302T130000Z
SUMMARY:Declined
ATTENDEE;PARTSTAT=DECLINED:mailto:Me@Example.com
END:VEVENT
BEGIN:VEVENT
UID:a-1
DTSTART:20260303T120000Z
DTEND:20260303T130000Z
SUMMARY:Accepted
ATTENDEE;PARTSTAT=ACCEPTED:mailto:me@example.com
ATTENDEE;PARTSTAT=DECLINED:mailto:someone@example.com
END:VEVENT`),
      { ...window2026, selfEmails: ['me@example.com'] },
    );
    expect(parsed.instances.map((i) => i.title)).toEqual(['Accepted']);
  });

  it('clips to the window and honours the instance cap', () => {
    const daily = cal(`BEGIN:VEVENT
UID:daily-1
DTSTART:20200101T080000Z
DTEND:20200101T083000Z
RRULE:FREQ=DAILY
SUMMARY:Meditate
END:VEVENT
BEGIN:VEVENT
UID:old-1
DTSTART:20190101T080000Z
DTEND:20190101T090000Z
SUMMARY:Ancient
END:VEVENT`);
    const parsed = parseCalendar(daily, {
      windowStart: new Date('2026-01-01T00:00:00Z'),
      windowEnd: new Date('2026-01-10T00:00:00Z'),
    });
    expect(parsed.instances).toHaveLength(9);
    expect(parsed.earliest?.toISOString()).toBe('2026-01-01T08:00:00.000Z');
    expect(parsed.truncated).toBe(false);

    const capped = parseCalendar(daily, { ...window2026, maxInstances: 5 });
    expect(capped.instances).toHaveLength(5);
    expect(capped.truncated).toBe(true);
  });

  it('turns HTML descriptions into text', () => {
    expect(plainDescription('<p>Bring <b>snacks</b></p><p>Gate&nbsp;4</p>')).toBe('Bring snacks\nGate 4');
    expect(plainDescription('Line 1\\nLine 2')).toBe('Line 1\\nLine 2');
    expect(plainDescription('   ')).toBeNull();
  });
});
