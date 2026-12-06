-- ============================================================================
-- Film and TV runtimes (from TMDB), so the 3D timeline can draw a watch as a
-- bar from start to end. runtime_minutes: NULL = not looked up yet, 0 = the
-- provider has none. runtime_checked_at: when it was last looked up, so a
-- failed lookup is retried later without blocking the rest.
-- ============================================================================

ALTER TABLE media_items ADD COLUMN IF NOT EXISTS runtime_minutes INTEGER;
ALTER TABLE media_items ADD COLUMN IF NOT EXISTS runtime_checked_at TIMESTAMPTZ;
