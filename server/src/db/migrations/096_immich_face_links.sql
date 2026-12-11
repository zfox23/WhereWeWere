-- ============================================================================
-- Who's who in a user's Immich library.
--
-- Immich people (faces) belong to one Immich account, so only the library's
-- owner can say which of their Immich people is which WhereWeWere user. A
-- link lets "together" (services/proximity.ts) count photos: a photo in
-- owner_id's library puts user_id there at the time it was taken.
--
--   owner_id    - whose Immich library the person is in
--   user_id     - the WhereWeWere account that person is
--   person_id   - the Immich person's id in owner_id's library
--   person_name - their name in Immich when linked (for display)
-- ============================================================================

CREATE TABLE IF NOT EXISTS immich_face_links (
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL,
  person_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (owner_id, user_id),
  CONSTRAINT immich_face_links_not_self CHECK (owner_id <> user_id)
);
