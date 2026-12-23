-- Band Camp: what else a character may talk about, besides their story (each
-- ticked by their person; nobody's existing choice is widened), and their
-- trips and cities as places in an invented world. See
-- vendor/band-class/schema.sql.
ALTER TABLE band_camp_characters ADD COLUMN IF NOT EXISTS shares TEXT[] NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS band_disguises (
  person_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL,
  -- A hash of what they were made from: when it changes, they're made again.
  made_from TEXT NOT NULL,
  tales JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- The real names, which no conversation may say.
  reals JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (person_id, member_id)
);
