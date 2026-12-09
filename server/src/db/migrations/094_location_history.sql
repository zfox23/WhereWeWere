-- ============================================================================
-- Location history (location plugin): where a user was, imported from a
-- Google Timeline export. Not check-ins and never shown as such; it feeds
-- proximity ("together") and timezone anchors.
--
--   kind 'point'  - a single fix (raw GPS, or a point along a trip)
--   kind 'visit'  - a stay at one place from recorded_at to until
--   timezone      - set where the zone changes (and on every visit), so the
--                   rows double as timezone anchors without one per point
--   source        - which part of which export it came from
--
-- Duplicates (same kind and instant) are skipped on re-import.
--
-- Also:
--   venues.google_place_id      - Google's place id, so later imports (and
--                                  the on-device export, which has no names)
--                                  find the same venue
--   shares.share_location_history - the owner lets the grantee's proximity
--                                  use this history ("All data" includes it)
-- ============================================================================

CREATE TABLE IF NOT EXISTS location_history (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('point', 'visit')),
  recorded_at TIMESTAMPTZ NOT NULL,
  until TIMESTAMPTZ NULL,
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  accuracy_m REAL NULL,
  timezone TEXT NULL,
  source TEXT NOT NULL,
  PRIMARY KEY (user_id, kind, recorded_at),
  CONSTRAINT location_history_visit_until CHECK (
    (kind = 'visit' AND until IS NOT NULL AND until >= recorded_at) OR (kind = 'point' AND until IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_location_history_user_time ON location_history (user_id, recorded_at);
CREATE INDEX IF NOT EXISTS idx_location_history_user_tz
  ON location_history (user_id, recorded_at) WHERE timezone IS NOT NULL;

ALTER TABLE venues ADD COLUMN IF NOT EXISTS google_place_id TEXT NULL;
CREATE INDEX IF NOT EXISTS idx_venues_google_place_id ON venues (google_place_id) WHERE google_place_id IS NOT NULL;

ALTER TABLE shares ADD COLUMN IF NOT EXISTS share_location_history BOOLEAN NOT NULL DEFAULT FALSE;
-- "All data" (all_types) means everything, including kinds added later.
UPDATE shares SET share_location_history = TRUE WHERE all_types;
