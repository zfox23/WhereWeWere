-- ============================================================================
-- Calendar plugin: live ICS calendars.
--
-- calendar_sources: each calendar the user subscribed to by its secret ICS
-- address (Google's "secret address in iCal format", Outlook, iCloud...). The
-- URL is a secret: the API only ever returns it masked. A sync re-reads it
-- every ~45 minutes.
--
-- calendar_events: one row per event instance (repeating events are expanded
-- in a window around now). (source_id, uid, instance_key) is stable across
-- syncs: instance_key is '' for a one-off event, else the instance's
-- original start (its RECURRENCE-ID), so a moved instance keeps its row and
-- its attendance. Attendance says whether the user went, worked out from
-- their check-ins once the event is over ('auto') or set by hand ('user',
-- never overwritten).
--
-- calendar_geocodes: cache of event location text -> coordinates (failures
-- too, with NULL coordinates) so each location is looked up once.
-- ============================================================================

CREATE TABLE IF NOT EXISTS calendar_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#0ea5e9',
  -- Upcoming strip on Home, Day Summary and sharing.
  show_on_timeline BOOLEAN NOT NULL DEFAULT TRUE,
  -- My Future and the LLM features (life summary, day narrative).
  use_in_forecast BOOLEAN NOT NULL DEFAULT TRUE,
  -- The user's addresses on this calendar, to skip events they declined.
  self_emails TEXT[] NOT NULL DEFAULT '{}',
  calendar_timezone TEXT,
  content_hash TEXT,
  expanded_at TIMESTAMPTZ,
  last_synced_at TIMESTAMPTZ,
  last_attempt_at TIMESTAMPTZ,
  last_error TEXT,
  event_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, url)
);

CREATE INDEX IF NOT EXISTS idx_calendar_sources_user ON calendar_sources(user_id);

CREATE TABLE IF NOT EXISTS calendar_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_id UUID NOT NULL REFERENCES calendar_sources(id) ON DELETE CASCADE,
  uid TEXT NOT NULL,
  instance_key TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  description TEXT,
  location TEXT,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  all_day BOOLEAN NOT NULL DEFAULT FALSE,
  -- All-day events: local dates, end exclusive.
  start_date DATE,
  end_date DATE,
  timezone TEXT,
  recurring BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT,
  seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attendance TEXT CHECK (attendance IN ('attended', 'missed', 'unknown')),
  attendance_source TEXT CHECK (attendance_source IN ('auto', 'user')),
  matched_refs JSONB NOT NULL DEFAULT '[]'::jsonb,
  match_detail JSONB,
  matched_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_id, uid, instance_key)
);

CREATE INDEX IF NOT EXISTS idx_calendar_events_user_start ON calendar_events(user_id, starts_at);
CREATE INDEX IF NOT EXISTS idx_calendar_events_unmatched
  ON calendar_events(user_id, ends_at DESC) WHERE attendance IS NULL;

CREATE TABLE IF NOT EXISTS calendar_geocodes (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  query TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  name TEXT,
  looked_up_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, query)
);
