-- 3D Timeline lane colours (Settings > Display > 3D Timeline): a preset
-- palette or custom hex per lane, validated by shared/src/laneColors.ts.
-- NULL means the default (each lane coloured by its check-in type). People a
-- user shares with see their track in these colours.
ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS lane_colors JSONB NULL;
