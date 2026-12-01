-- ============================================================================
-- One-line AI summaries of a day ("Summarize" on /summary/:date), shown on
-- the day's summary page and under its date on the home timeline.
-- ============================================================================

CREATE TABLE IF NOT EXISTS day_narratives (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  local_date DATE NOT NULL,
  text TEXT NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, local_date)
);
