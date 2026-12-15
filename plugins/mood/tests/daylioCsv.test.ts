import { describe, expect, it } from 'vitest';
import { daylioMoodFromName, parseDaylioCsv, parseDaylioTime } from '../daylioCsv';

describe('parseDaylioTime', () => {
  it('reads 12-hour and 24-hour times', () => {
    expect(parseDaylioTime('11:25 AM')).toEqual([11, 25]);
    expect(parseDaylioTime('7:21 PM')).toEqual([19, 21]);
    expect(parseDaylioTime('12:05 AM')).toEqual([0, 5]);
    expect(parseDaylioTime('12:05 PM')).toEqual([12, 5]);
    expect(parseDaylioTime('19:21')).toEqual([19, 21]);
    expect(parseDaylioTime('25:00')).toBeNull();
    expect(parseDaylioTime('13:00 PM')).toBeNull();
    expect(parseDaylioTime('')).toBeNull();
  });
});

describe('daylioMoodFromName', () => {
  it("maps Daylio's default mood names onto the 1–5 scale", () => {
    expect(['rad', 'Good', ' meh ', 'bad', 'AWFUL'].map(daylioMoodFromName)).toEqual([5, 4, 3, 2, 1]);
    expect(daylioMoodFromName('ecstatic')).toBeNull();
  });
});

describe('parseDaylioCsv', () => {
  it('reads the iOS export without a note column, skipping blank separator rows', () => {
    const csv =
      '﻿full_date,date,weekday,time,mood,activities,scales,note_title\n' +
      ',,,,,,,\n' +
      '2026-12-09,Dec 9,Wednesday,11:25 AM,good,,,\n' +
      ',,,,,,,\n' +
      '2026-12-08,Dec 8,Tuesday,7:21 PM,good,,,\n' +
      ',,,,,,,\n';
    const { entries, errors, skipped } = parseDaylioCsv(csv, () => 'America/Los_Angeles');
    expect(errors).toEqual([]);
    expect(skipped).toBe(0);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toEqual(expect.objectContaining({
      key: 'daylio-csv:2026-12-09T11:25#0',
      instantMs: Date.UTC(2026, 11, 9, 19, 25), // PST is UTC-8
      timeZone: 'America/Los_Angeles',
      mood: null,
      moodName: 'good',
      note: null,
      activities: [],
    }));
    expect(entries[1].instantMs).toBe(Date.UTC(2026, 11, 9, 3, 21));
  });

  it('imports notes (with titles and multi-line text) and activities', () => {
    const csv =
      'full_date,date,weekday,time,mood,activities,scales,note_title,note\n' +
      '2026-06-01,Jun 1,Monday,9:00 AM,rad,reading | gaming | Reading,,Great day,"First line<br>second, with comma\n""third"""\n' +
      '2026-06-01,Jun 1,Monday,9:00 AM,awful,,,,just a note\n' +
      '2026-06-02,Jun 2,Tuesday,10:00 AM,meh,,,Only a title,\n';
    const { entries, errors } = parseDaylioCsv(csv, () => 'UTC');
    expect(errors).toEqual([]);
    expect(entries.map((e) => e.note)).toEqual([
      'Great day\n\nFirst line\nsecond, with comma\n"third"',
      'just a note',
      'Only a title',
    ]);
    expect(entries[0].activities).toEqual([
      { name: 'reading', group: null },
      { name: 'gaming', group: null },
    ]);
    // Two entries in the same minute keep distinct keys.
    expect(entries.map((e) => e.key)).toEqual([
      'daylio-csv:2026-06-01T09:00#0',
      'daylio-csv:2026-06-01T09:00#1',
      'daylio-csv:2026-06-02T10:00#0',
    ]);
  });

  it('reads each row in the zone zoneAt picks for its wall time', () => {
    const csv =
      'full_date,date,weekday,time,mood\n' +
      '2026-07-02,Jul 2,Thursday,9:00 AM,good\n' +
      '2026-06-30,Jun 30,Tuesday,9:00 AM,good\n';
    const asked: number[] = [];
    const { entries } = parseDaylioCsv(csv, (approx) => {
      asked.push(approx);
      return approx >= Date.UTC(2026, 6, 1) ? 'Europe/Paris' : 'America/New_York';
    });
    expect(asked).toEqual([Date.UTC(2026, 6, 2, 9), Date.UTC(2026, 5, 30, 9)]);
    expect(entries.map((e) => [e.timeZone, e.instantMs])).toEqual([
      ['Europe/Paris', Date.UTC(2026, 6, 2, 7)], // CEST is UTC+2
      ['America/New_York', Date.UTC(2026, 5, 30, 13)], // EDT is UTC-4
    ]);
  });

  it('passes mood names through (custom ones too) and reports rows with no mood or unreadable times', () => {
    const csv =
      'full_date,date,weekday,time,mood,activities\n' +
      '2026-06-01,Jun 1,Monday,9:00 AM,sad,\n' +
      '2026-06-01,Jun 1,Monday,later,good,\n' +
      '2026-06-02,Jun 2,Tuesday,10:00,bad,\n' +
      '2026-06-03,Jun 3,Wednesday,10:00,,\n';
    const { entries, errors, skipped } = parseDaylioCsv(csv, () => 'UTC');
    expect(entries.map((e) => [e.moodName, e.mood])).toEqual([['sad', null], ['bad', null]]);
    expect(skipped).toBe(2);
    expect(errors[0]).toMatch(/Row 3 .*unreadable/);
    expect(errors[1]).toMatch(/Row 5 .*no mood/);
  });

});
