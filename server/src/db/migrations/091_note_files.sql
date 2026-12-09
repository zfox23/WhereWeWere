-- ============================================================================
-- File attachments for notes (notes plugin), and a stable key for imports.
--   note_files             - one row per attached file of any type; the file
--                            lives on disk at <DATA_DIR>/<user>/uploads/note_files/<id>
--   note_checkins.source_ref - what an imported note was made from, in the
--                            source's own terms (e.g. a LinkedIn post URL), so a
--                            later import of a fresh export can skip it
-- A note may now consist of attachments alone (the application enforces
-- "title, body, audio or a file").
-- ============================================================================

CREATE TABLE IF NOT EXISTS note_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note_id UUID NOT NULL REFERENCES note_checkins(id) ON DELETE CASCADE,
  filename TEXT NOT NULL CHECK (btrim(filename) <> '' AND length(filename) <= 255),
  mime TEXT NOT NULL,
  bytes BIGINT NOT NULL CHECK (bytes >= 0),
  sha256 TEXT NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  position INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_note_files_note ON note_files (note_id, position);
CREATE INDEX IF NOT EXISTS idx_note_files_user_sha ON note_files (user_id, sha256);

ALTER TABLE note_checkins ADD COLUMN IF NOT EXISTS source_ref TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_note_checkins_source_ref
  ON note_checkins (user_id, source_ref) WHERE source_ref IS NOT NULL;
