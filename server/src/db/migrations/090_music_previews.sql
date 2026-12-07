-- ============================================================================
-- 30-second song previews from Apple's iTunes Search API, for the 3D
-- timeline's weekly soundtrack. One row per song a user has asked for:
-- preview_url NULL = no confident match (asked again after a while).
-- ============================================================================

CREATE TABLE IF NOT EXISTS music_previews (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  song_key TEXT NOT NULL,
  preview_url TEXT,
  looked_up_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, song_key)
);
