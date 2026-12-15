/**
 * Daylio CSV export parsing (iOS "Export entries > CSV", also offered on
 * Android). The CSV has one row per entry, newest first:
 *
 *   full_date,date,weekday,time,mood,activities,scales,note_title,note
 *   2026-12-09,Dec 9,Wednesday,11:25 AM,good,reading | gaming,,Title,"Multi
 *   line note"
 *
 * Unlike the .daylio backup it carries no time zone, no activity groups and
 * mood *names* instead of numbers, so this turns each row into a
 * DaylioImportEntry the shared import loop can store: the wall time is read
 * in the zone `zoneAt` picks for it (the route asks the user's other
 * check-ins, as the notes importers do), the mood name is passed on for the
 * route to match against the user's moods, and activities come without a
 * group. Some exports interleave blank
 * rows (",,,,,,,"); those are ignored. Every column but full_date, time and
 * mood is optional.
 */

import { parse } from 'csv-parse/sync';
import { wallTimeToUtcMs } from 'wwp-shared';

/** One entry ready to store, whichever Daylio format it came from. */
export interface DaylioImportEntry {
  /** Names the entry in error messages. */
  label: string;
  /** Stable per-user dedup key, stored as mood_checkins.daylio_hash. */
  key: string;
  /** Epoch milliseconds of the entry. */
  instantMs: number;
  /** IANA zone the entry was recorded in. */
  timeZone: string;
  /**
   * Mood level on WhereWeWere's scale, 1 (awful) to 5 (rad). With moodName
   * set it is only a suggestion (a .daylio custom mood's group) or null (CSV).
   */
  mood: number | null;
  /** A mood name to match against the user's moods, when the source gives one. */
  moodName: string | null;
  note: string | null;
  /** group is null when the source does not say (CSV). */
  activities: { name: string; group: string | null }[];
}

/** Daylio's default mood names, on WhereWeWere's 1–5 scale. */
const MOOD_NAMES: Record<string, number> = {
  rad: 5,
  good: 4,
  meh: 3,
  bad: 2,
  awful: 1,
};

/** "11:25 AM", "7:21 pm" or "19:21" → [hours, minutes], or null. */
export function parseDaylioTime(raw: string): [number, number] | null {
  const m = raw.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp])?\.?\s*[Mm]?\.?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (min > 59) return null;
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    const pm = m[3].toLowerCase() === 'p';
    h = (h % 12) + (pm ? 12 : 0);
  } else if (h > 23) {
    return null;
  }
  return [h, min];
}

/** A mood column value on WhereWeWere's scale, or null when not a known name. */
export function daylioMoodFromName(raw: string): number | null {
  const name = raw.trim().toLowerCase();
  if (name in MOOD_NAMES) return MOOD_NAMES[name];
  // A bare 1–5 in Daylio's own order (1 = rad).
  if (/^[1-5]$/.test(name)) return 6 - Number(name);
  return null;
}

/** Title and body as one note; Daylio's <br> line breaks become newlines. */
function noteFrom(title: string | undefined, body: string | undefined): string | null {
  const clean = (s: string | undefined) =>
    (s ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/\r\n?/g, '\n').trim();
  const t = clean(title);
  const b = clean(body);
  if (t && b) return `${t}\n\n${b}`;
  return t || b || null;
}

/** Activities split on Daylio's " | " separator, duplicates dropped. */
function activitiesFrom(raw: string | undefined): { name: string; group: null }[] {
  const names = new Map<string, string>();
  for (const part of (raw ?? '').split('|')) {
    const name = part.trim();
    if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  return [...names.values()].map((name) => ({ name, group: null }));
}

/**
 * `zoneAt` gets the row's wall time read as if it were UTC (close enough to
 * pick where the user was, since zone changes are hours to days apart) and
 * returns the IANA zone to read that wall time in.
 */
export function parseDaylioCsv(
  text: string,
  zoneAt: (approxMs: number) => string,
): { entries: DaylioImportEntry[]; errors: string[]; skipped: number } {
  const rows = parse(text, {
    columns: (header: string[]) => header.map((h) => h.trim().toLowerCase()),
    skip_empty_lines: true,
    relax_column_count: true,
    relax_quotes: true,
    bom: true,
  }) as Record<string, string | undefined>[];

  const entries: DaylioImportEntry[] = [];
  const errors: string[] = [];
  let skipped = 0;
  // Entries at the same minute get a running index so each keeps its own key.
  const seenMinutes = new Map<string, number>();

  rows.forEach((row, i) => {
    const date = (row.full_date ?? '').trim();
    const time = (row.time ?? '').trim();
    const moodRaw = (row.mood ?? '').trim();
    // Separator rows between entries carry nothing.
    if (!date && !time && !moodRaw) return;

    const label = `Row ${i + 2} (${date || '?'} ${time || '?'})`;
    const d = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const hm = parseDaylioTime(time);
    if (!d || !hm) {
      errors.push(`${label}: unreadable date or time`);
      skipped++;
      return;
    }
    if (!moodRaw) {
      errors.push(`${label}: no mood`);
      skipped++;
      return;
    }

    const [y, mo, day] = [Number(d[1]), Number(d[2]), Number(d[3])];
    const minute = `${date}T${String(hm[0]).padStart(2, '0')}:${String(hm[1]).padStart(2, '0')}`;
    const n = seenMinutes.get(minute) ?? 0;
    seenMinutes.set(minute, n + 1);

    const timeZone = zoneAt(Date.UTC(y, mo - 1, day, hm[0], hm[1]));
    entries.push({
      label,
      key: `daylio-csv:${minute}#${n}`,
      instantMs: wallTimeToUtcMs(y, mo, day, hm[0], hm[1], 0, 0, timeZone),
      timeZone,
      mood: null,
      moodName: moodRaw.replace(/\s+/g, ' '),
      note: noteFrom(row.note_title, row.note),
      activities: activitiesFrom(row.activities),
    });
  });

  return { entries, errors, skipped };
}
