-- ============================================================================
-- Google Activity plugin: entries imported from Google Takeout's My Activity.
--
-- google_activity_entries: one row per activity entry. The first product is
-- Google Flights (Takeout/My Activity/Flights/MyActivity.html or .json):
--   kind 'search'  "Searched for flights from SFO to LIS on ..." (on the timeline)
--   kind 'view'    "Viewed flight on United", "Multiple airlines" (kept for the
--                  flight numbers, never on the timeline)
-- `details` is what the entry's Google Flights link says: the legs (date,
-- origin, destination, and for viewed flights each segment's airline and
-- number), trip type and passengers. `source_ref` is stable across exports
-- ('google-activity:<product>:<md5 of time + title + link>') so re-importing a
-- newer export skips what is already here.
--
-- google_activity_geocodes: a cache of place names (cities in searches, e.g.
-- "Kalamazoo") that aren't airports -> coordinates (failures too, as NULL), so
-- each name is looked up once. Not user data: shared, never backed up.
-- ============================================================================

CREATE TABLE IF NOT EXISTS google_activity_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('search', 'view')),
  title TEXT NOT NULL,
  url TEXT,
  occurred_at TIMESTAMPTZ NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_ref TEXT NOT NULL,
  source_filename TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT google_activity_entries_ref UNIQUE (user_id, source_ref)
);

CREATE INDEX IF NOT EXISTS idx_google_activity_user_time
  ON google_activity_entries (user_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS google_activity_geocodes (
  query TEXT PRIMARY KEY,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  name TEXT,
  looked_up_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
