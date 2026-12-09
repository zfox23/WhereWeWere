-- ============================================================================
-- Sharing between accounts on the same instance.
--
-- A share is one-way: the owner lets the grantee see some of the owner's
-- data. The owner picks what (check-in types, or every type including ones
-- added later, and/or their Immich library); the grantee picks whether it
-- shows on their own timelines (off until they turn it on).
--
--   all_types      - every check-in type, including plugins added later
--   checkin_types  - plugin ids, used when all_types is false
--   share_immich   - photos from the owner's Immich library, fetched by the
--                    server with the owner's key (the key never leaves it)
--   show_checkins  - grantee's choice: show the owner's check-ins
--   show_photos    - grantee's choice: show the owner's photos
-- ============================================================================

CREATE TABLE IF NOT EXISTS shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  grantee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  all_types BOOLEAN NOT NULL DEFAULT FALSE,
  checkin_types TEXT[] NOT NULL DEFAULT '{}',
  share_immich BOOLEAN NOT NULL DEFAULT FALSE,
  show_checkins BOOLEAN NOT NULL DEFAULT FALSE,
  show_photos BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT shares_not_self CHECK (owner_id <> grantee_id),
  CONSTRAINT shares_owner_grantee_key UNIQUE (owner_id, grantee_id)
);

CREATE INDEX IF NOT EXISTS idx_shares_grantee ON shares (grantee_id);
