-- ============================================================================
-- Mood plugin: custom moods.
--
-- Each user has a list of moods to pick from. Every mood sits on one of the
-- five levels (1 = awful .. 5 = excellent) that stats, averages and colours
-- keep using. The five defaults (default_level set, one per level) are seeded
-- lazily by the server and can be renamed, re-iconed, reordered and hidden,
-- never deleted. Custom moods (default_level NULL) can also change level and
-- be deleted (their check-ins move to another mood first).
--
-- icon_emoji / icon_lucide / icon_nature are the mood's icon in each icon
-- pack; NULL means the level's default icon in that pack.
--
-- mood_checkins.mood_option_id names the custom mood a check-in used; NULL
-- means its level's default mood, so existing check-ins need no backfill.
-- mood_checkins.mood stays the level and is kept equal to the option's.
-- ============================================================================

CREATE TABLE IF NOT EXISTS mood_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  level SMALLINT NOT NULL CHECK (level BETWEEN 1 AND 5),
  default_level SMALLINT CHECK (default_level IS NULL OR default_level = level),
  icon_emoji VARCHAR(32),
  icon_lucide VARCHAR(64),
  icon_nature VARCHAR(64),
  display_order INTEGER NOT NULL DEFAULT 0,
  hidden BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One default per level per user (NULLs, i.e. custom moods, never collide).
CREATE UNIQUE INDEX IF NOT EXISTS mood_options_user_default_level
  ON mood_options (user_id, default_level);
CREATE INDEX IF NOT EXISTS mood_options_user ON mood_options (user_id, display_order);

ALTER TABLE mood_checkins
  ADD COLUMN IF NOT EXISTS mood_option_id UUID REFERENCES mood_options(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS mood_checkins_mood_option ON mood_checkins (mood_option_id)
  WHERE mood_option_id IS NOT NULL;
