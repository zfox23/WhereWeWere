-- ============================================================================
-- Health plugin: watch and phone data from Android Health Connect, pushed by
-- the Life Dashboard companion app to /api/v1/webhook/health/:token.
-- ============================================================================

-- Every payload received. The body is kept until it has been processed (so a
-- failure after the 204 the app needs within 10 s loses nothing), then
-- cleared; the hash stays to drop resent copies of the same payload.
CREATE TABLE IF NOT EXISTS health_payloads (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body_sha256 TEXT NOT NULL,
  sequence BIGINT,
  is_test BOOLEAN NOT NULL DEFAULT FALSE,
  body JSONB,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  counts JSONB,
  error TEXT,
  UNIQUE (user_id, body_sha256)
);

CREATE INDEX IF NOT EXISTS idx_health_payloads_pending
  ON health_payloads (user_id, id) WHERE processed_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_health_payloads_received
  ON health_payloads (user_id, received_at DESC);

-- The per-user HMAC signing secret. Kept out of plugin_settings so it never
-- travels in backups.
CREATE TABLE IF NOT EXISTS health_accounts (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  hmac_secret TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Per-day totals Health Connect computes itself (deduplicated across the
-- phone and the watch). `date` is the phone's local day. Today's row is a
-- running total: a payload created later replaces it.
CREATE TABLE IF NOT EXISTS health_daily_totals (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  steps INTEGER,
  distance_m DOUBLE PRECISION,
  active_kcal DOUBLE PRECISION,
  total_kcal DOUBLE PRECISION,
  floors DOUBLE PRECISION,
  elevation_m DOUBLE PRECISION,
  payload_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, date)
);

-- Series the app sends bucketed (one value per clock-aligned window):
-- measured series carry avg/min/max, accumulated ones a total.
CREATE TABLE IF NOT EXISTS health_buckets (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  metric TEXT NOT NULL,
  bucket_start TIMESTAMPTZ NOT NULL,
  bucket_end TIMESTAMPTZ NOT NULL,
  avg DOUBLE PRECISION,
  min DOUBLE PRECISION,
  max DOUBLE PRECISION,
  total DOUBLE PRECISION,
  sample_count INTEGER NOT NULL DEFAULT 0,
  sources TEXT[] NOT NULL DEFAULT '{}',
  timezone TEXT NOT NULL DEFAULT 'UTC',
  PRIMARY KEY (user_id, metric, bucket_start)
);

-- Single records (a weight, an SpO2 reading, a raw heart rate sample, a
-- step interval), keyed on Health Connect's record id. Samples of a
-- multi-sample record use `<record id>#<epoch ms>`.
CREATE TABLE IF NOT EXISTS health_measurements (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  record_uuid TEXT NOT NULL,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ,
  value DOUBLE PRECISION,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  source TEXT,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  last_modified TIMESTAMPTZ,
  PRIMARY KEY (user_id, type, record_uuid)
);

CREATE INDEX IF NOT EXISTS idx_health_measurements_time
  ON health_measurements (user_id, type, start_at);

-- Workouts (Health Connect exercise sessions): timeline items.
CREATE TABLE IF NOT EXISTS health_workouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  record_uuid TEXT NOT NULL,
  exercise_type TEXT,
  name TEXT,
  title TEXT,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  duration_s INTEGER,
  kcal DOUBLE PRECISION,
  meters DOUBLE PRECISION,
  source TEXT,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_modified TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, record_uuid),
  CONSTRAINT health_workouts_time_order CHECK (ended_at >= started_at)
);

CREATE INDEX IF NOT EXISTS idx_health_workouts_user_started
  ON health_workouts (user_id, started_at DESC);

DROP TRIGGER IF EXISTS trg_health_workouts_updated_at ON health_workouts;
CREATE TRIGGER trg_health_workouts_updated_at
  BEFORE UPDATE ON health_workouts
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
