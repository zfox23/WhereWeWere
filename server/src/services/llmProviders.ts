/**
 * The LLM services a configuration can point at (Data › LLM), what each one
 * accepts, and the parts of talking to them that differ. OpenAI and Google
 * are called through chat completions like a self-hosted server (Google has a
 * compatible endpoint); Anthropic through its own SDK. See docs/llm.md.
 */

import Anthropic from '@anthropic-ai/sdk';

export type LlmProvider = 'openai_compatible' | 'anthropic' | 'google' | 'openai';

export interface LlmProviderInfo {
  id: LlmProvider;
  label: string;
  /** Someone else's servers: what features send leaves the user's network. */
  cloud: boolean;
  /** Offered in the form; null (the model's default) is always allowed. */
  reasoning_levels: string[];
  /** Used when the service doesn't report the model's context window. */
  default_context_window: number;
  /** Has an OpenAI-style /embeddings endpoint. */
  embeddings: boolean;
}

export const LLM_PROVIDERS: LlmProviderInfo[] = [
  {
    id: 'openai_compatible',
    label: 'OpenAI-compatible server',
    cloud: false,
    reasoning_levels: ['none', 'low', 'medium', 'high', 'xhigh', 'max'],
    // llama-server's default CTX in the LLM machine's start.sh.
    default_context_window: 262144,
    embeddings: true,
  },
  {
    id: 'anthropic',
    label: 'Anthropic',
    cloud: true,
    // Several current models can't turn thinking off; "low" is the closest.
    reasoning_levels: ['low', 'medium', 'high', 'xhigh', 'max'],
    default_context_window: 200000,
    embeddings: false,
  },
  {
    id: 'google',
    label: 'Google Gemini',
    cloud: true,
    reasoning_levels: ['none', 'minimal', 'low', 'medium', 'high', 'xhigh'],
    default_context_window: 1000000,
    embeddings: true,
  },
  {
    id: 'openai',
    label: 'OpenAI',
    cloud: true,
    reasoning_levels: ['none', 'low', 'medium', 'high', 'xhigh', 'max'],
    default_context_window: 400000,
    embeddings: true,
  },
];

export function providerInfo(id: unknown): LlmProviderInfo | undefined {
  return LLM_PROVIDERS.find((p) => p.id === id);
}

const GOOGLE_API = 'https://generativelanguage.googleapis.com/v1beta';

/** Where the providers with one fixed address answer OpenAI-style requests. */
const FIXED_BASE_URLS: Record<Exclude<LlmProvider, 'openai_compatible'>, string> = {
  anthropic: 'https://api.anthropic.com',
  google: `${GOOGLE_API}/openai`,
  openai: 'https://api.openai.com/v1',
};

export function baseUrlFor(provider: LlmProvider, apiUrl: string | null): string {
  return provider === 'openai_compatible' ? (apiUrl ?? '').replace(/\/+$/, '') : FIXED_BASE_URLS[provider];
}

/** The key is always passed explicitly: nothing is read from the environment. */
export function anthropicClient(apiKey: string): Anthropic {
  return new Anthropic({
    apiKey,
    authToken: null,
    baseURL: FIXED_BASE_URLS.anthropic,
    fetch: (url, init) => fetch(url, init),
  });
}

/** What went wrong, in the service's words. */
export function anthropicErrorMessage(err: unknown): string {
  if (err instanceof Anthropic.APIError) {
    const body = err.error as { error?: { message?: unknown } } | undefined;
    const detail = typeof body?.error?.message === 'string' ? body.error.message : err.message;
    return `LLM request failed: ${detail}`;
  }
  return err instanceof Error ? err.message : 'LLM request failed';
}

/** The message in an OpenAI- or Google-style error body, else the start of the body. */
export function errorDetail(body: string): string {
  try {
    const json = JSON.parse(body) as unknown;
    // Google's compatible endpoint wraps its errors in an array.
    const first = (Array.isArray(json) ? json[0] : json) as { error?: { message?: string } | string } | undefined;
    const message = typeof first?.error === 'string' ? first.error : first?.error?.message;
    if (message) return message;
  } catch {
    // Not JSON.
  }
  return body.slice(0, 300);
}

// ---------------------------------------------------------------------------
// Models
// ---------------------------------------------------------------------------

export interface LlmModelInfo {
  id: string;
  name: string;
  context_window: number | null;
  max_output_tokens: number | null;
  /** Whether it takes images; null when the service doesn't say. */
  image_support: boolean | null;
  /** The levels it takes; null when the service doesn't say. */
  reasoning_levels: string[] | null;
}

const LIST_TIMEOUT_MS = 20_000;

const positive = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : null;

async function getJson(url: string, headers: Record<string, string>): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(LIST_TIMEOUT_MS) });
  } catch (err) {
    const timedOut = err instanceof Error && err.name === 'TimeoutError';
    throw new Error(timedOut ? 'It didn’t answer in time.' : 'It can’t be reached from the WhereWeWere server.');
  }
  const body = await res.text();
  if (!res.ok) throw new Error(errorDetail(body) || `It answered with status ${res.status}.`);
  try {
    return JSON.parse(body);
  } catch {
    throw new Error('It didn’t answer with a list of models. Check the address (it usually ends in /v1).');
  }
}

const bearer = (key: string | null): Record<string, string> => (key ? { Authorization: `Bearer ${key}` } : {});

interface ListedModel {
  id?: unknown;
  /** vLLM. */
  max_model_len?: unknown;
  /** llama-server. (Its n_ctx_train is the model's limit, not the running server's.) */
  meta?: { n_ctx?: unknown } | null;
}

function listed(json: unknown): ListedModel[] {
  const data = (json as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) throw new Error('It didn’t answer with a list of models. Check the address (it usually ends in /v1).');
  return data as ListedModel[];
}

/** llama-server says elsewhere what context it was started with, and whether vision is on. */
async function llamaServerProps(baseUrl: string, key: string | null): Promise<{ context: number | null; vision: boolean | null }> {
  try {
    const props = (await getJson(`${baseUrl.replace(/\/v1$/, '')}/props`, bearer(key))) as {
      default_generation_settings?: { n_ctx?: unknown };
      modalities?: { vision?: unknown };
    };
    const vision = props.modalities?.vision;
    return { context: positive(props.default_generation_settings?.n_ctx), vision: typeof vision === 'boolean' ? vision : null };
  } catch {
    return { context: null, vision: null };
  }
}

async function compatibleModels(baseUrl: string, key: string | null): Promise<LlmModelInfo[]> {
  const models = listed(await getJson(`${baseUrl}/models`, bearer(key)))
    .filter((m): m is ListedModel & { id: string } => typeof m.id === 'string')
    .map((m) => ({
      id: m.id,
      name: m.id,
      context_window: positive(m.max_model_len) ?? positive(m.meta?.n_ctx),
      max_output_tokens: null,
      image_support: null as boolean | null,
      reasoning_levels: null,
    }));
  // It serves one model, so what it says about itself is about that model.
  if (models.length === 1 && !models[0].context_window) {
    const props = await llamaServerProps(baseUrl, key);
    models[0].context_window = props.context;
    models[0].image_support = props.vision;
  }
  return models;
}

/** OpenAI lists everything it serves; these can't write text from a chat request. */
const NOT_CHAT = /embedding|whisper|tts|transcribe|realtime|audio|image|dall-e|sora|moderation|davinci|babbage|instruct/i;

async function openAiModels(key: string): Promise<LlmModelInfo[]> {
  return listed(await getJson(`${FIXED_BASE_URLS.openai}/models`, bearer(key)))
    .filter((m): m is ListedModel & { id: string } => typeof m.id === 'string' && !NOT_CHAT.test(m.id))
    .map((m) => ({ id: m.id, name: m.id, context_window: null, max_output_tokens: null, image_support: null, reasoning_levels: null }))
    .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
}

async function googleModels(key: string): Promise<LlmModelInfo[]> {
  const json = (await getJson(`${GOOGLE_API}/models?pageSize=1000`, { 'x-goog-api-key': key })) as {
    models?: { name?: string; displayName?: string; inputTokenLimit?: number; outputTokenLimit?: number; supportedGenerationMethods?: string[] }[];
  };
  return (json.models ?? [])
    .filter((m) => m.name && m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => {
      const id = m.name!.replace(/^models\//, '');
      return {
        id,
        name: m.displayName || id,
        context_window: positive(m.inputTokenLimit),
        max_output_tokens: positive(m.outputTokenLimit),
        image_support: null,
        reasoning_levels: null,
      };
    });
}

async function anthropicModels(key: string): Promise<LlmModelInfo[]> {
  const out: LlmModelInfo[] = [];
  try {
    for await (const m of anthropicClient(key).models.list({ limit: 100 }, { timeout: LIST_TIMEOUT_MS })) {
      if (m.lifecycle === 'retired') continue;
      const effort = m.capabilities?.effort as unknown as Record<string, { supported?: boolean } | boolean> | undefined;
      const levels = providerInfo('anthropic')!.reasoning_levels;
      out.push({
        id: m.id,
        name: m.display_name || m.id,
        context_window: positive(m.max_input_tokens),
        max_output_tokens: positive(m.max_tokens),
        image_support: m.capabilities?.image_input?.supported ?? null,
        reasoning_levels: effort ? levels.filter((l) => (effort[l] as { supported?: boolean } | undefined)?.supported) : null,
      });
    }
  } catch (err) {
    throw new Error(anthropicErrorMessage(err).replace(/^LLM request failed: /, ''));
  }
  return out;
}

/** The models a service offers with this key. Throws with a message for the user. */
export async function listModels(provider: LlmProvider, apiUrl: string | null, apiKey: string | null): Promise<LlmModelInfo[]> {
  if (provider === 'openai_compatible') return compatibleModels(baseUrlFor(provider, apiUrl), apiKey);
  if (!apiKey) throw new Error('Enter an API key first.');
  if (provider === 'anthropic') return anthropicModels(apiKey);
  return provider === 'google' ? googleModels(apiKey) : openAiModels(apiKey);
}
