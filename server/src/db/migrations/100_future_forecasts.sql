-- ============================================================================
-- Profile > My Future: saved forecasts.
--
-- A forecast covers a period starting the day it was asked for (next week,
-- next month, next 3 months) in the user's zone at the time. It's generated in
-- the background by the user's own LLM: status moves generating -> done or
-- failed (a restart marks rows still generating as failed). `inputs` keeps the
-- deterministic stats and the calendar events it was built from (the look-back
-- compares against them); `result` the forecast itself.
--
-- Regenerating with a different tone or note makes a new row in the same
-- family (parent_id = the first forecast of the family).
--
-- The "How did it go?" look-back can run any time after the period starts and
-- be re-run; `lookback` holds the latest one.
-- ============================================================================

CREATE TABLE IF NOT EXISTS future_forecasts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES future_forecasts(id) ON DELETE SET NULL,
  horizon TEXT NOT NULL CHECK (horizon IN ('week', 'month', 'quarter')),
  tone TEXT NOT NULL CHECK (tone IN ('coach', 'fortune', 'analytical', 'blunt')),
  note TEXT,
  period_from DATE NOT NULL,
  period_to DATE NOT NULL,
  timezone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'generating' CHECK (status IN ('generating', 'done', 'failed')),
  phase TEXT,
  error TEXT,
  inputs JSONB,
  result JSONB,
  model TEXT,
  lookback JSONB,
  lookback_status TEXT CHECK (lookback_status IN ('generating', 'done', 'failed')),
  lookback_error TEXT,
  lookback_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_future_forecasts_user_created ON future_forecasts(user_id, created_at DESC);
-- One forecast, and one look-back, generating per user at a time.
CREATE UNIQUE INDEX IF NOT EXISTS idx_future_forecasts_one_generating
  ON future_forecasts(user_id) WHERE status = 'generating';
CREATE UNIQUE INDEX IF NOT EXISTS idx_future_forecasts_one_lookback
  ON future_forecasts(user_id) WHERE lookback_status = 'generating';
