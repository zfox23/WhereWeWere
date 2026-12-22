-- ============================================================================
-- Several LLM configurations per user instead of one (Data > LLM).
--
-- llm_configs: each server or provider the user set up. Exactly one is the
-- default while there are any; it writes everything that isn't routed
-- elsewhere. api_key never leaves the server (not in responses or backups).
--
-- llm_routes: features the user sends to a configuration other than the
-- default. Deleting that configuration returns them to the default.
--
-- The old user_settings.llm_* columns are copied and no longer read. They stay
-- so that the previous version can still run against this schema.
-- ============================================================================

CREATE TABLE IF NOT EXISTS llm_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('openai_compatible', 'anthropic', 'google', 'openai')),
  -- Only for openai_compatible: the others have one address.
  api_url TEXT,
  api_key TEXT,
  model TEXT NOT NULL,
  -- NULL: the model's own default (nothing is sent).
  reasoning_level TEXT,
  context_window INTEGER NOT NULL CHECK (context_window > 0),
  -- NULL: not known; requests aren't capped.
  max_output_tokens INTEGER CHECK (max_output_tokens > 0),
  image_support BOOLEAN NOT NULL DEFAULT FALSE,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT llm_configs_url CHECK ((provider = 'openai_compatible') = (api_url IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_llm_configs_user ON llm_configs (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_llm_configs_default ON llm_configs (user_id) WHERE is_default;

CREATE TABLE IF NOT EXISTS llm_routes (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  feature TEXT NOT NULL,
  config_id UUID NOT NULL REFERENCES llm_configs(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, feature)
);
CREATE INDEX IF NOT EXISTS idx_llm_routes_config ON llm_routes (config_id);

INSERT INTO llm_configs (user_id, name, provider, api_url, model, reasoning_level, context_window, image_support, is_default)
SELECT us.user_id, us.llm_model, 'openai_compatible', regexp_replace(us.llm_api_url, '/+$', ''), us.llm_model,
       COALESCE(NULLIF(us.llm_reasoning_level, ''), 'medium'),
       CASE WHEN us.llm_context_window > 0 THEN us.llm_context_window ELSE 262144 END,
       us.llm_image_support IS DISTINCT FROM FALSE, TRUE
FROM user_settings us
WHERE COALESCE(us.llm_api_url, '') <> '' AND COALESCE(us.llm_model, '') <> ''
  AND NOT EXISTS (SELECT 1 FROM llm_configs c WHERE c.user_id = us.user_id);

-- A blank embeddings URL borrowed the LLM's server. It now names the
-- configuration it borrows, so changing the default never moves it.
INSERT INTO plugin_settings (user_id, plugin_id, key, value)
SELECT c.user_id, 'notes', 'embedding_llm_config_id', to_jsonb(c.id::text)
FROM llm_configs c
JOIN plugin_settings m ON m.user_id = c.user_id AND m.plugin_id = 'notes' AND m.key = 'embedding_model'
  AND COALESCE(TRIM(m.value #>> '{}'), '') <> ''
LEFT JOIN plugin_settings u ON u.user_id = c.user_id AND u.plugin_id = 'notes' AND u.key = 'embedding_api_url'
WHERE c.is_default AND COALESCE(TRIM(u.value #>> '{}'), '') = ''
ON CONFLICT (user_id, plugin_id, key) DO NOTHING;
