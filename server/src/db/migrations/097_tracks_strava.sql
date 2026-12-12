-- ============================================================================
-- Tracks plugin: Strava.
--
-- Each user brings their own Strava API app (Client ID and Secret) and signs
-- in with it. Credentials and tokens live here, not in plugin_settings, so
-- they never travel in backups.
--
-- tracks_strava_activities remembers every Strava activity a sync has seen
-- and what became of it, so an activity is read once: one with GPS becomes a
-- track; one without GPS, or one already covered by an uploaded track, is
-- skipped. Deleting the track keeps the row (track_id goes NULL), so a
-- deleted track is not imported again.
-- ============================================================================

CREATE TABLE IF NOT EXISTS tracks_strava_accounts (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL,
  client_secret TEXT NOT NULL,
  -- The signed-in athlete (NULL until connected).
  athlete_id BIGINT,
  athlete_name TEXT,
  access_token TEXT,
  refresh_token TEXT,
  token_expires_at TIMESTAMPTZ,
  scope TEXT,
  connected_at TIMESTAMPTZ,
  -- A sign-in in progress: the state Strava must send back, and the redirect
  -- URL it was started with.
  oauth_state TEXT,
  oauth_redirect_uri TEXT,
  oauth_started_at TIMESTAMPTZ,
  -- Sync bookkeeping. rate_limited_until holds syncs back after Strava's
  -- rate limit was reached.
  last_synced_at TIMESTAMPTZ,
  last_attempt_at TIMESTAMPTZ,
  last_error TEXT,
  last_summary JSONB,
  rate_limited_until TIMESTAMPTZ,
  -- The newest activity start of the last complete listing; the next listing
  -- starts a while before it (late uploads of older activities).
  listed_through TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- status: pending (listed, not read yet), imported (track_id is its track,
-- NULL once deleted), no_gps, duplicate (track_id is the uploaded track that
-- already covers it), failed (error says why; not retried).
CREATE TABLE IF NOT EXISTS tracks_strava_activities (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  activity_id BIGINT NOT NULL,
  start_date TIMESTAMPTZ NOT NULL,
  summary JSONB,
  status TEXT NOT NULL DEFAULT 'pending',
  track_id UUID REFERENCES tracks(id) ON DELETE SET NULL,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  PRIMARY KEY (user_id, activity_id),
  CONSTRAINT tracks_strava_activities_status CHECK (status IN ('pending', 'imported', 'no_gps', 'duplicate', 'failed'))
);

CREATE INDEX IF NOT EXISTS idx_tracks_strava_activities_pending
  ON tracks_strava_activities (user_id, start_date DESC) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_tracks_strava_activities_track
  ON tracks_strava_activities (track_id) WHERE track_id IS NOT NULL;
