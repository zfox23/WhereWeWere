-- Backups leave out calendars' secret addresses, so a restored calendar has
-- none until the user pastes it again. It keeps its events and isn't synced.
ALTER TABLE calendar_sources ALTER COLUMN url DROP NOT NULL;
