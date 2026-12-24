-- ============================================================================
-- Google Activity: Google Search history (Takeout/My Activity/Search).
--
-- product 'search' rows in google_activity_entries:
--   kind 'search'  "Searched for X": details.query is X, details.places the
--                  place cards Google showed with the results, details.location
--                  the rough area Google recorded (with its own source label)
--   kind 'visit'   "Visited Y": url is the page, details.page_title its title,
--                  details.ad true for a click on an ad
-- They are private: never on the timeline, never shared, never sent to an LLM
-- by the life summary (server.ts limits those hooks to product 'flights').
--
-- A search history can be 100,000+ rows, so the index leads to a product.
-- ============================================================================

ALTER TABLE google_activity_entries DROP CONSTRAINT IF EXISTS google_activity_entries_kind_check;
ALTER TABLE google_activity_entries
  ADD CONSTRAINT google_activity_entries_kind_check CHECK (kind IN ('search', 'view', 'visit'));

CREATE INDEX IF NOT EXISTS idx_google_activity_user_product_time
  ON google_activity_entries (user_id, product, occurred_at DESC);
DROP INDEX IF EXISTS idx_google_activity_user_time;
