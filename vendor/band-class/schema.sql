-- ============================================================================
-- Band Class tables. A host app creates these in its own migrations, and may
-- type the person ids as its own id column and add foreign keys to it
-- (ON DELETE CASCADE).
-- ============================================================================

-- One's class: era boundaries, characters, guests, catalog (core/state.ts).
CREATE TABLE IF NOT EXISTS band_classes (
  user_id TEXT PRIMARY KEY,
  state JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Whether the people someone invited can visit (off until switched on), and
-- the link that shows their class to anyone who has it.
CREATE TABLE IF NOT EXISTS band_people (
  person_id TEXT PRIMARY KEY,
  sharing BOOLEAN NOT NULL DEFAULT FALSE,
  link_token TEXT UNIQUE,
  link_members JSONB NOT NULL DEFAULT '[]'::jsonb,
  link_stories BOOLEAN NOT NULL DEFAULT FALSE,
  link_notes BOOLEAN NOT NULL DEFAULT FALSE,
  -- The clock they go by (an IANA zone), and when they last looked at their
  -- class: one nobody looks at doesn't go on talking.
  zone TEXT,
  seen_at TIMESTAMPTZ
);

-- from_id lets to_id visit their classroom, once to_id accepts.
CREATE TABLE IF NOT EXISTS band_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_id TEXT NOT NULL,
  to_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT band_invites_not_self CHECK (from_id <> to_id),
  CONSTRAINT band_invites_pair UNIQUE (from_id, to_id)
);
CREATE INDEX IF NOT EXISTS idx_band_invites_to ON band_invites (to_id);

-- The guestbook: on a member's page, or on the chalkboard (no member).
CREATE TABLE IF NOT EXISTS band_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id TEXT NOT NULL,
  author_id TEXT NOT NULL,
  member_id TEXT,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_band_notes_owner ON band_notes (owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS band_camps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id TEXT NOT NULL,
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
  person_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'joined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (camp_id, person_id)
);
CREATE INDEX IF NOT EXISTS idx_band_camp_people_person ON band_camp_people (person_id);

-- The characters they brought. `story`: may come up in conversation.
CREATE TABLE IF NOT EXISTS band_camp_characters (
  camp_id UUID NOT NULL,
  person_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  story BOOLEAN NOT NULL DEFAULT FALSE,
  -- What else may (SHARES in src/core/people.ts, all but 'story').
  shares TEXT[] NOT NULL DEFAULT '{}',
  PRIMARY KEY (camp_id, person_id, member_id),
  FOREIGN KEY (camp_id, person_id) REFERENCES band_camp_people (camp_id, person_id) ON DELETE CASCADE
);

-- Trips and cities as places in an invented world, for conversations: made by
-- their own person's LLM, and kept while any camp may hear of them. `reals` is
-- what must never be said.
CREATE TABLE IF NOT EXISTS band_disguises (
  person_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  made_from TEXT NOT NULL,
  tales JSONB NOT NULL DEFAULT '[]'::jsonb,
  reals JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (person_id, member_id)
);

-- Conversations. They go when either character's person leaves.
CREATE TABLE IF NOT EXISTS band_talks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  camp_id UUID NOT NULL,
  a_person TEXT NOT NULL,
  a_member TEXT NOT NULL,
  a_name TEXT NOT NULL,
  b_person TEXT NOT NULL,
  b_member TEXT NOT NULL,
  b_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'writing' CHECK (status IN ('writing', 'done', 'failed')),
  lines JSONB NOT NULL DEFAULT '[]'::jsonb,
  alone BOOLEAN NOT NULL DEFAULT FALSE,
  spot TEXT,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  told_at TIMESTAMPTZ,
  -- It's in the journals of those it's between.
  kept BOOLEAN NOT NULL DEFAULT FALSE,
  FOREIGN KEY (camp_id, a_person) REFERENCES band_camp_people (camp_id, person_id) ON DELETE CASCADE,
  FOREIGN KEY (camp_id, b_person) REFERENCES band_camp_people (camp_id, person_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_band_talks_camp ON band_talks (camp_id, created_at DESC);
-- One conversation is written at a time.
CREATE UNIQUE INDEX IF NOT EXISTS idx_band_talks_writing ON band_talks (camp_id) WHERE status = 'writing';

-- What the characters at a camp make of each other: one row each time one
-- says what they think of another, the latest being what they think now. They
-- go when either character's person leaves. `*_since`: which of the people
-- they've been (Character.since).
CREATE TABLE IF NOT EXISTS band_opinions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  camp_id UUID NOT NULL,
  by_person TEXT NOT NULL,
  by_member TEXT NOT NULL,
  by_since TEXT,
  of_person TEXT NOT NULL,
  of_member TEXT NOT NULL,
  of_since TEXT,
  who TEXT NOT NULL,
  think TEXT NOT NULL,
  likes JSONB NOT NULL DEFAULT '[]'::jsonb,
  dislikes JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- What the other says to the guesses.
  answer TEXT NOT NULL DEFAULT '',
  -- They were asked, or had just talked.
  why TEXT NOT NULL DEFAULT 'asked' CHECK (why IN ('asked', 'talk')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (camp_id, by_person) REFERENCES band_camp_people (camp_id, person_id) ON DELETE CASCADE,
  FOREIGN KEY (camp_id, of_person) REFERENCES band_camp_people (camp_id, person_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_band_opinions_pair ON band_opinions (camp_id, by_person, by_member, of_person, of_member, created_at DESC);

-- A class's journal: what its students have said in their rooms (`kit`), and
-- its person's own copy of what they've said at camps (`talk_id`, `camp_id`:
-- either may be gone). `speakers`: each as they were then (JournalSpeaker in
-- src/core/journal.ts).
CREATE TABLE IF NOT EXISTS band_journal (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id TEXT NOT NULL,
  talk_id UUID,
  camp_id UUID,
  camp_name TEXT,
  kit TEXT,
  -- Which room of that kind; at a camp, the spot.
  place TEXT,
  speakers JSONB NOT NULL,
  -- What the words are written from: who's there, and why.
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
-- One conversation is written at a time, for each class.
CREATE UNIQUE INDEX IF NOT EXISTS idx_band_journal_writing ON band_journal (person_id) WHERE status = 'writing';

-- The Search Constellation (core/sky.ts): its groups, and what stars are told
-- apart with (`frame`: server/skyDraw.ts).
CREATE TABLE IF NOT EXISTS band_skies (
  person_id TEXT PRIMARY KEY,
  sky JSONB NOT NULL,
  frame JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Where each thing searched for belongs, by a hash of it (never its words).
-- `vec` can be made again: it's kept so that drawing the sky afresh, or going
-- on after a failure, is quick.
CREATE TABLE IF NOT EXISTS band_sky_texts (
  person_id TEXT NOT NULL,
  hash TEXT NOT NULL,
  model TEXT,
  vec BYTEA,
  -- NULL: not in the sky yet; -1: fits nowhere.
  topic SMALLINT,
  near REAL,
  -- How typical it is of its topic.
  fit REAL,
  PRIMARY KEY (person_id, hash)
);
