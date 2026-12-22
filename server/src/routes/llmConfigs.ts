/**
 * Data › LLM, mounted at /api/v1/llm. API keys are write-only: responses have
 * them masked, and a masked key sent back keeps the saved one.
 *
 *   GET    /configs               { configs, routes, features, providers }
 *   POST   /configs               add one (the first becomes the default)
 *   PUT    /configs/:id           change one (all fields)
 *   DELETE /configs/:id           remove one; its features return to the default
 *   PUT    /configs/:id/default   make it the default
 *   PUT    /routes/:feature       { config_id } send a feature to one; null = the default
 *   POST   /models                { config_id?, provider, api_url?, api_key? } the models it offers
 *
 * All but /models answer with the whole state, as GET does.
 */

import { Router, type Request, type Response } from 'express';
import { currentUserId } from '../auth/context';
import {
  createLlmConfig,
  deleteLlmConfig,
  effectiveKey,
  getLlmConfig,
  listLlmConfigs,
  listLlmRoutes,
  LLM_FEATURES,
  LlmConfigError,
  parseEndpoint,
  setDefaultLlmConfig,
  setLlmRoute,
  updateLlmConfig,
} from '../services/llmConfigs';
import { listModels, LLM_PROVIDERS } from '../services/llmProviders';

const router = Router();

async function state(userId: string) {
  const [configs, routes] = await Promise.all([listLlmConfigs(userId), listLlmRoutes(userId)]);
  return { configs, routes, features: LLM_FEATURES, providers: LLM_PROVIDERS };
}

/** Run a change, then answer with the new state. */
function handle(run: (userId: string, req: Request) => Promise<unknown>) {
  return async (req: Request, res: Response) => {
    const userId = currentUserId();
    try {
      await run(userId, req);
      res.json(await state(userId));
    } catch (err) {
      if (err instanceof LlmConfigError) return res.status(err.status).json({ error: err.message });
      console.error('Error with LLM configurations:', err);
      res.status(500).json({ error: 'Failed to save the LLM configuration' });
    }
  };
}

const body = (req: Request) => (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

router.get('/configs', handle(async () => {}));
router.post('/configs', handle((userId, req) => createLlmConfig(userId, body(req))));
router.put('/configs/:id', handle((userId, req) => updateLlmConfig(userId, String(req.params.id), body(req))));
router.delete('/configs/:id', handle((userId, req) => deleteLlmConfig(userId, String(req.params.id))));
router.put('/configs/:id/default', handle((userId, req) => setDefaultLlmConfig(userId, String(req.params.id))));
router.put('/routes/:feature', handle((userId, req) => setLlmRoute(userId, req.params.feature, body(req).config_id ?? null)));

router.post('/models', async (req: Request, res: Response) => {
  try {
    const input = body(req);
    const { provider, apiUrl } = parseEndpoint(input);
    const saved = typeof input.config_id === 'string' ? await getLlmConfig(currentUserId(), input.config_id) : null;
    res.json({ models: await listModels(provider, apiUrl, effectiveKey(input.api_key, saved, provider, apiUrl)) });
  } catch (err) {
    const status = err instanceof LlmConfigError ? err.status : 502;
    res.status(status).json({ error: err instanceof Error ? err.message : 'Could not load the models' });
  }
});

export { router as llmConfigsRouter };
