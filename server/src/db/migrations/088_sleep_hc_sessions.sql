-- ============================================================================
-- Sleep sessions Sleep as Android wrote to Health Connect, with their stages
-- (deep / light / REM / awake). They arrive through the health plugin and
-- enrich the matching sleep entry, found by time overlap when read, so it
-- does not matter whether the webhook or Health Connect arrives first.
-- ============================================================================

CREATE TABLE IF NOT EXISTS sleep_hc_sessions (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  record_uuid TEXT NOT NULL,
  source TEXT,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ NOT NULL,
  stages JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_modified TIMESTAMPTZ,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, record_uuid)
);

CREATE INDEX IF NOT EXISTS idx_sleep_hc_sessions_time
  ON sleep_hc_sessions (user_id, started_at, ended_at);
