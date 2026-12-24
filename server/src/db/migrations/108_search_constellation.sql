-- ============================================================================
-- Band Class: the Search Constellation (vendor/band-class/schema.sql), each
-- user's Google searches as a night sky only they can see.
--
-- band_skies:      its groups, and what stars are told apart with
-- band_sky_texts:  where each thing searched for belongs, by a hash of it
--
-- google_activity_deleted: searches (and pages) deleted for good, by their
-- source_ref (a hash), so that importing the same history again leaves them out.
-- ============================================================================

CREATE TABLE IF NOT EXISTS band_skies (
  person_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  sky JSONB NOT NULL,
  frame JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS band_sky_texts (
  person_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hash TEXT NOT NULL,
  model TEXT,
  vec BYTEA,
  topic SMALLINT,
  near REAL,
  fit REAL,
  PRIMARY KEY (person_id, hash)
);

CREATE TABLE IF NOT EXISTS google_activity_deleted (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_ref TEXT NOT NULL,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, source_ref)
);
