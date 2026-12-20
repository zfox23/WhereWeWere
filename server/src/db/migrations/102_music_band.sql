-- ============================================================================
-- Band Class (a Data Toy of the Music plugin): what the user and the LLM made
-- of their class — era boundaries, students' names, looks, rooms and stories,
-- guest performers, and the user's changes to the catalog. One JSON document
-- per user; the music itself is read from music_scrobbles when the class opens.
-- ============================================================================

CREATE TABLE IF NOT EXISTS music_band (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  state JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
