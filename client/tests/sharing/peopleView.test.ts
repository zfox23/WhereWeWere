import { describe, expect, it } from 'vitest';
import type { IncomingShare } from '../../src/api/client';
import { activeOverrides, isShown, withShown, withoutPeopleOverrides } from '../../src/sharing/peopleView';

const share = (id: string, show_checkins: boolean, show_photos: boolean): IncomingShare => ({
  id: `share-${id}`,
  owner: { id, username: id, display_name: null },
  all_types: true,
  checkin_types: [],
  share_immich: true,
  share_location_history: false,
  show_checkins,
  show_photos,
  created_at: '',
  updated_at: '',
} as IncomingShare);

const shares = [share('alex', true, false)];
const p = (q: string) => new URLSearchParams(q);

describe('peopleView', () => {
  it('falls back to the saved defaults (yours always on)', () => {
    expect(isShown(p(''), 'me', 'checkins', shares)).toBe(true);
    expect(isShown(p(''), 'alex', 'checkins', shares)).toBe(true);
    expect(isShown(p(''), 'alex', 'photos', shares)).toBe(false);
    expect(isShown(p(''), 'nobody', 'photos', shares)).toBe(false);
  });

  it('reads hide/show overrides', () => {
    const q = p('hide=me.photos,alex.checkins&show=alex.photos');
    expect(isShown(q, 'me', 'photos', shares)).toBe(false);
    expect(isShown(q, 'alex', 'checkins', shares)).toBe(false);
    expect(isShown(q, 'alex', 'photos', shares)).toBe(true);
  });

  it('writes an override only when it differs from the default', () => {
    let q = withShown(p('q=cafe'), 'me', 'checkins', false, shares);
    expect(q.get('hide')).toBe('me.checkins');
    q = withShown(q, 'alex', 'photos', true, shares);
    expect(q.get('show')).toBe('alex.photos');
    q = withShown(q, 'me', 'checkins', true, shares);
    expect(q.has('hide')).toBe(false);
    expect(q.get('q')).toBe('cafe');
    expect(withoutPeopleOverrides(q).toString()).toBe('q=cafe');
  });

  it('lists only overrides that change something', () => {
    // show=alex.checkins is already the default; stale ids are ignored.
    const q = p('hide=me.checkins,gone.photos&show=alex.checkins');
    expect(activeOverrides(q, shares)).toEqual([{ source: 'me', kind: 'checkins', shown: false }]);
  });
});
