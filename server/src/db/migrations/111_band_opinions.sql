-- ============================================================================
-- Band Camp: what the characters at a camp make of each other. One row each
-- time one says what they think of another; the latest is what they think now.
-- See vendor/band-class/schema.sql.
-- ============================================================================

CREATE TABLE IF NOT EXISTS band_opinions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  camp_id UUID NOT NULL,
  by_person UUID NOT NULL,
  by_member TEXT NOT NULL,
  by_since TEXT,
  of_person UUID NOT NULL,
  of_member TEXT NOT NULL,
  of_since TEXT,
  who TEXT NOT NULL,
  think TEXT NOT NULL,
  likes JSONB NOT NULL DEFAULT '[]'::jsonb,
  dislikes JSONB NOT NULL DEFAULT '[]'::jsonb,
  answer TEXT NOT NULL DEFAULT '',
  why TEXT NOT NULL DEFAULT 'asked' CHECK (why IN ('asked', 'talk')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (camp_id, by_person) REFERENCES band_camp_people (camp_id, person_id) ON DELETE CASCADE,
  FOREIGN KEY (camp_id, of_person) REFERENCES band_camp_people (camp_id, person_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_band_opinions_pair ON band_opinions (camp_id, by_person, by_member, of_person, of_member, created_at DESC);
