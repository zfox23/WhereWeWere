-- ============================================================================
-- Band Class: what classmates say to each other in their rooms, and each
-- person's own journal of that and of what's said at Band Camp. See
-- vendor/band-class/schema.sql.
-- ============================================================================

-- The clock they go by (an IANA zone), and when they last looked at their
-- class: one nobody looks at doesn't go on talking.
ALTER TABLE band_people ADD COLUMN IF NOT EXISTS zone TEXT;
ALTER TABLE band_people ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ;

-- Whether a camp's conversation is in the journals of those it's between.
-- (Those from before are copied when the server starts.)
ALTER TABLE band_talks ADD COLUMN IF NOT EXISTS kept BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS band_journal (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  talk_id UUID,
  camp_id UUID,
  camp_name TEXT,
  kit TEXT,
  place TEXT,
  speakers JSONB NOT NULL,
  scene JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'writing' CHECK (status IN ('writing', 'done', 'failed')),
  lines JSONB NOT NULL DEFAULT '[]'::jsonb,
  alone BOOLEAN NOT NULL DEFAULT FALSE,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  told_at TIMESTAMPTZ,
  CONSTRAINT band_journal_one_copy UNIQUE (person_id, talk_id)
);
CREATE INDEX IF NOT EXISTS idx_band_journal_person ON band_journal (person_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_band_journal_writing ON band_journal (person_id) WHERE status = 'writing';
