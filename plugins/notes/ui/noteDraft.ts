/**
 * Unsaved note drafts in localStorage, one per new note / edited note, so a
 * reload or an accidental back doesn't lose a long entry. Storage can be
 * unavailable (private windows, blocked site data): every access is guarded
 * and a missing draft is simply no draft.
 */

/** What a draft keeps of the form. */
export interface DraftContent {
  title: string;
  body: string;
  tags: string[];
  companions: string[];
  /**
   * The date/time and zone, only once they were changed by hand: an untouched
   * "now" isn't pinned, so a draft restored the next day still means "now"
   * (or, when editing, the note's stored time).
   */
  when: { dateTime: string; timezone: string } | null;
}

export interface NoteDraft extends DraftContent {
  savedAt: number;
}

const PREFIX = 'wwp:notes:draft:';

export function draftKey(editId: string | null | undefined): string {
  return `${PREFIX}${editId || 'new'}`;
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((t): t is string => typeof t === 'string') : []);

export function loadDraft(key: string): NoteDraft | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Record<keyof NoteDraft, unknown>>;
    if (typeof parsed.body !== 'string' || typeof parsed.title !== 'string') return null;
    const w = parsed.when as { dateTime?: unknown; timezone?: unknown } | null | undefined;
    return {
      title: parsed.title,
      body: parsed.body,
      tags: strings(parsed.tags),
      companions: strings(parsed.companions),
      when: w && typeof w.dateTime === 'string' && typeof w.timezone === 'string' ? { dateTime: w.dateTime, timezone: w.timezone } : null,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : 0,
    };
  } catch {
    return null;
  }
}

/** True when the draft holds nothing worth keeping (a date on its own isn't). */
export function isEmptyDraft(d: DraftContent): boolean {
  return !d.title.trim() && !d.body.trim() && d.tags.length === 0 && d.companions.length === 0;
}

/** Saves the draft and returns when, or null when nothing was kept. */
export function saveDraft(key: string, draft: DraftContent): number | null {
  try {
    if (isEmptyDraft(draft)) {
      window.localStorage.removeItem(key);
      return null;
    }
    const savedAt = Date.now();
    window.localStorage.setItem(key, JSON.stringify({ ...draft, savedAt }));
    return savedAt;
  } catch {
    // Storage full or blocked: the draft just isn't kept.
    return null;
  }
}

export function clearDraft(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

const sameList = (a: string[], b: string[]) => a.join('\n') === b.join('\n');

export function sameContent(a: DraftContent, b: DraftContent): boolean {
  return a.title === b.title && a.body === b.body && sameList(a.tags, b.tags) && sameList(a.companions, b.companions)
    && (a.when?.dateTime ?? null) === (b.when?.dateTime ?? null) && (a.when?.timezone ?? null) === (b.when?.timezone ?? null);
}
