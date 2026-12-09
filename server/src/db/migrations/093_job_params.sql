-- ============================================================================
-- Jobs take parameters and hand back a result.
--   params - what the job was started with (e.g. which staged upload to read);
--            set by the plugin route that starts it, never by the client
--   result - what a finished job produced (e.g. an import preview), served
--            with the job's status
-- ============================================================================

ALTER TABLE jobs ADD COLUMN IF NOT EXISTS params JSONB NOT NULL DEFAULT '{}';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS result JSONB NULL;
