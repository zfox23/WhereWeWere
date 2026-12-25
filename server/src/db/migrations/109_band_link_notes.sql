-- Band Class: whether the open link shows what's written in the margins of the
-- students it shows (off until its owner says so). See
-- vendor/band-class/schema.sql.
ALTER TABLE band_people ADD COLUMN IF NOT EXISTS link_notes BOOLEAN NOT NULL DEFAULT FALSE;
