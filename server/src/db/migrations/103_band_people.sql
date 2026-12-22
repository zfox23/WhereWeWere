-- ============================================================================
-- Band Class with other people: classroom invites, the guestbook, the link
-- anyone can open, and Band Camp. The tables belong to the band-class package
-- (vendor/band-class/schema.sql); here they point at our users. The class
-- itself stays in music_band.
-- ============================================================================

-- Whether the people someone invited can visit (off until switched on), and
-- the link that shows their class to anyone who has it.
CREATE TABLE IF NOT EXISTS band_people (
  person_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  sharing BOOLEAN NOT NULL DEFAULT FALSE,
  link_token TEXT UNIQUE,
  link_members JSONB NOT NULL DEFAULT '[]'::jsonb,
  link_stories BOOLEAN NOT NULL DEFAULT FALSE
);

-- from_id lets to_id visit their classroom, once to_id accepts.
CREATE TABLE IF NOT EXISTS band_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT band_invites_not_self CHECK (from_id <> to_id),
  CONSTRAINT band_invites_pair UNIQUE (from_id, to_id)
);
CREATE INDEX IF NOT EXISTS idx_band_invites_to ON band_invites (to_id);

-- The guestbook: on a member's page, or on the chalkboard (no member).
CREATE TABLE IF NOT EXISTS band_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_id TEXT,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_band_notes_owner ON band_notes (owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS band_camps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  -- Decides who wanders where, and what they play.
  seed INTEGER NOT NULL,
  -- When anyone last looked: an abandoned camp doesn't go on talking.
  seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_band_camps_host ON band_camps (host_id);

-- Who's invited to a camp, and who has joined (its host included).
CREATE TABLE IF NOT EXISTS band_camp_people (
  camp_id UUID NOT NULL REFERENCES band_camps(id) ON DELETE CASCADE,
  person_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'joined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (camp_id, person_id)
);
CREATE INDEX IF NOT EXISTS idx_band_camp_people_person ON band_camp_people (person_id);

-- The characters they brought. `story`: may come up in conversation.
CREATE TABLE IF NOT EXISTS band_camp_characters (
  camp_id UUID NOT NULL,
  person_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL,
  story BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (camp_id, person_id, member_id),
  FOREIGN KEY (camp_id, person_id) REFERENCES band_camp_people (camp_id, person_id) ON DELETE CASCADE
);

-- Conversations. They go when either character's person leaves.
CREATE TABLE IF NOT EXISTS band_talks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  camp_id UUID NOT NULL,
  a_person UUID NOT NULL,
  a_member TEXT NOT NULL,
  a_name TEXT NOT NULL,
  b_person UUID NOT NULL,
  b_member TEXT NOT NULL,
  b_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'writing' CHECK (status IN ('writing', 'done', 'failed')),
  lines JSONB NOT NULL DEFAULT '[]'::jsonb,
  alone BOOLEAN NOT NULL DEFAULT FALSE,
  spot TEXT,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  told_at TIMESTAMPTZ,
  FOREIGN KEY (camp_id, a_person) REFERENCES band_camp_people (camp_id, person_id) ON DELETE CASCADE,
  FOREIGN KEY (camp_id, b_person) REFERENCES band_camp_people (camp_id, person_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_band_talks_camp ON band_talks (camp_id, created_at DESC);
-- One conversation is written at a time.
CREATE UNIQUE INDEX IF NOT EXISTS idx_band_talks_writing ON band_talks (camp_id) WHERE status = 'writing';
