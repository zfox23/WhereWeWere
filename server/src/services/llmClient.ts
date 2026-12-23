/**
 * Shared LLM client: every feature gets its configuration from
 * getLlmSettings and its reply from callLlm, whichever service that is
 * (services/llmProviders.ts, docs/llm.md). One module, so tests can mock it.
 */

import type Anthropic from '@anthropic-ai/sdk';
import { Agent } from 'undici7';
import { llmConfigFor, type LlmFeature } from './llmConfigs';
import { anthropicClient, anthropicErrorMessage, baseUrlFor, errorDetail, providerInfo, type LlmProvider } from './llmProviders';
import {
  DEFAULT_TOKEN_CONFIG,
  chunkByBudget,
  condenseUntilFits,
  formatDateRange,
  type Chunk,
  type LifeEntry,
} from './llmCompaction';

/** Reasoning levels that switch the model's thinking off entirely. */
const THINKING_OFF_LEVELS = new Set(['none', 'off', 'false', 'no']);

/**
 * Request fields for the configured reasoning level. `reasoning_effort` is
 * honoured by vLLM and reasoning-effort models (gpt-oss); Qwen on llama-server
 * ignores it, but its chat template reads `enable_thinking`, so "none"/"off"
 * turns thinking off there through `chat_template_kwargs` (llama-server needs
 * --jinja, which start.sh passes). OpenAI and Google take "none" as an effort.
 */
export function reasoningFields(level: string, provider: LlmProvider = 'openai_compatible'): Record<string, unknown> {
  const normalized = level.trim().toLowerCase();
  if (!normalized) return {};
  if (provider === 'openai_compatible' && THINKING_OFF_LEVELS.has(normalized)) {
    return { chat_template_kwargs: { enable_thinking: false } };
  }
  return { reasoning_effort: normalized };
}

/**
 * llama-server returns thinking separately (reasoning_content), but a server
 * started with --reasoning-format none leaves <think>…</think> in content.
 */
export function stripThinking(content: string): string {
  return content
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^[\s\S]*?<\/think>/i, '')
    .trim();
}

export interface LlmSettings {
  /** The configuration's name, to say which one failed. */
  name?: string;
  /** Default: an OpenAI-compatible server. */
  provider?: LlmProvider;
  api_url: string;
  api_key?: string | null;
  model: string;
  /** '' = the model's own default. */
  reasoning_level: string;
  /** The longest reply the model can give, when known. */
  max_output_tokens?: number | null;
  context_window: number;
  image_support: boolean;
}

// Token-bucket model shared by every LLM call that condenses life data.
export const TOKEN_CONFIG = {
  ...DEFAULT_TOKEN_CONFIG,
  promptOverheadTokens: 500,
};

/**
 * The LLM the user has set up for a feature: the configuration it's routed
 * to, else their default. Null (rather than throw) when there is none, so
 * callers can return a friendly 400.
 */
export async function getLlmSettings(userId: string, feature: LlmFeature): Promise<LlmSettings | null> {
  const config = await llmConfigFor(userId, feature);
  if (!config) return null;
  return {
    name: config.name,
    provider: config.provider,
    api_url: baseUrlFor(config.provider, config.api_url),
    api_key: config.api_key,
    model: config.model,
    reasoning_level: config.reasoning_level ?? '',
    context_window: config.context_window,
    max_output_tokens: config.max_output_tokens,
    image_support: config.image_support,
  };
}

export interface LlmContentPart {
  type: string;
  [key: string]: unknown;
}

const LLM_REQUEST_TIMEOUT_MS = 15 * 60 * 1000;
/**
 * A model at home takes one request at a time, and says nothing at all to the
 * ones waiting: behind a long reply that can be a quarter of an hour or more.
 */
const LLM_QUEUE_TIMEOUT_MS = 60 * 60 * 1000;

/**
 * Node's fetch gives up by itself when nothing arrives for five minutes,
 * which is shorter than either wait above. Those decide, so its own are off.
 * (undici 7 is the version inside Node 24: its fetch refuses another's agent.)
 */
const patient = new Agent({ headersTimeout: 0, bodyTimeout: 0 });

/**
 * Cloud models count their hidden thinking towards the token limit, and some
 * can't switch it off. Room for it comes on top of what the reply itself
 * needs; only tokens actually used are billed.
 */
const THINKING_ROOM_TOKENS = 16_000;

const isCloud = (llm: LlmSettings) => providerInfo(llm.provider)?.cloud ?? false;

/** The token limit to send for a reply of up to `maxTokens`. */
function tokenLimit(llm: LlmSettings, maxTokens: number): number {
  const thinks = isCloud(llm) && llm.reasoning_level !== 'none';
  return Math.min(maxTokens + (thinks ? THINKING_ROOM_TOKENS : 0), llm.max_output_tokens ?? Infinity);
}

export interface LlmCallOptions {
  /** Take the reply as it's written, so that a long one isn't taken for a dead server. */
  stream?: boolean;
  /** Called when the last attempt ran into its token limit (what there is of the reply is still returned). */
  onCut?: () => void;
  /** Called with the tokens each request took, hidden thinking included, when the service says. */
  onUsage?: (usage: { input: number; output: number }) => void;
}

/** Ask the configured LLM and return its text. Only this one is tried: a failure is the caller's to show. */
export async function callLlm(
  llm: LlmSettings,
  systemPrompt: string,
  userContent: string | LlmContentPart[],
  maxTokens: number,
  options: LlmCallOptions = {}
): Promise<string> {
  try {
    return await ask(llm, systemPrompt, userContent, maxTokens, options);
  } catch (err) {
    if (!llm.name) throw err;
    throw new Error(`${llm.name}: ${err instanceof Error ? err.message : 'LLM request failed'}`, { cause: err });
  }
}

async function ask(
  llm: LlmSettings,
  systemPrompt: string,
  userContent: string | LlmContentPart[],
  maxTokens: number,
  { stream = false, onCut, onUsage }: LlmCallOptions
): Promise<string> {
  if (isCloud(llm) && !llm.api_key) throw new Error('It has no API key. Add one in Data › LLM.');
  // Reasoning models can spend their entire output budget on hidden thinking
  // and return empty visible content. If that happens with finish_reason
  // 'length', retry once with a larger budget before giving up.
  // (De-duplicated: when the budget is already at the cap the "retry" would be
  // an identical request.)
  const attempts = [...new Set([maxTokens, Math.max(maxTokens, Math.min(maxTokens * 4, 16384))])];
  for (let i = 0; i < attempts.length; i++) {
    const { content, cut, usage } = await attemptLlmCall(llm, systemPrompt, userContent, attempts[i], stream);
    if (usage) onUsage?.(usage);
    if (cut && (content || i === attempts.length - 1)) onCut?.();
    if (content) return content;
    if (i < attempts.length - 1) {
      console.log(
        `LLM returned empty content at ${attempts[i]} max_tokens (likely reasoning budget) — retrying with ${attempts[i + 1]}.`
      );
    }
  }
  throw new Error('LLM returned an empty response.');
}

interface Attempt {
  content: string | null;
  cut: boolean;
  usage?: { input: number; output: number };
}

async function attemptLlmCall(
  llm: LlmSettings,
  systemPrompt: string,
  userContent: string | LlmContentPart[],
  maxTokens: number,
  streamAsked: boolean
): Promise<Attempt> {
  // Anthropic is always streamed: long replies would time out otherwise.
  const stream = streamAsked || llm.provider === 'anthropic';
  // Streamed, the clock is for silence rather than for the whole reply.
  const silence = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const wait = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => silence.abort(new Error('The LLM stopped responding.')), ms);
  };
  const heard = () => wait(LLM_REQUEST_TIMEOUT_MS);
  // Until it starts, it may only be waiting its turn.
  const turn = isCloud(llm) ? LLM_REQUEST_TIMEOUT_MS : LLM_QUEUE_TIMEOUT_MS;
  if (stream) wait(turn);
  const limit = tokenLimit(llm, maxTokens);
  try {
    if (llm.provider === 'anthropic') return await requestAnthropic(llm, systemPrompt, userContent, limit, silence.signal, heard);
    return await requestCompletion(llm, systemPrompt, userContent, limit, stream, stream ? silence.signal : AbortSignal.timeout(turn), heard);
  } finally {
    clearTimeout(timer);
  }
}

/** The same content for Anthropic, whose image parts have another shape. */
function anthropicContent(content: string | LlmContentPart[]): string | Anthropic.ContentBlockParam[] {
  if (typeof content === 'string') return content;
  return content.map((part): Anthropic.ContentBlockParam => {
    if (part.type === 'text') return { type: 'text', text: String(part.text) };
    const url = (part.image_url as { url?: string } | undefined)?.url ?? '';
    const data = /^data:(image\/(?:jpeg|png|gif|webp));base64,(.+)$/s.exec(url);
    if (!data) throw new Error('A photo isn’t in a format this LLM takes.');
    return {
      type: 'image',
      source: { type: 'base64', media_type: data[1] as Anthropic.Base64ImageSource['media_type'], data: data[2] },
    };
  });
}

async function requestAnthropic(
  llm: LlmSettings,
  systemPrompt: string,
  userContent: string | LlmContentPart[],
  maxTokens: number,
  signal: AbortSignal,
  heard: () => void
): Promise<Attempt> {
  const content = anthropicContent(userContent);
  let message: Anthropic.Message;
  try {
    const stream = anthropicClient(llm.api_key!).messages.stream(
      {
        model: llm.model,
        max_tokens: maxTokens,
        system: systemPrompt,
        messages: [{ role: 'user', content }],
        ...(llm.reasoning_level ? { output_config: { effort: llm.reasoning_level as Anthropic.OutputConfig['effort'] } } : {}),
      },
      { signal, timeout: LLM_REQUEST_TIMEOUT_MS }
    );
    stream.on('streamEvent', heard);
    message = await stream.finalMessage();
  } catch (err) {
    if (signal.aborted && signal.reason instanceof Error) throw signal.reason;
    console.error('LLM request failed:', err instanceof Error ? err.message : err);
    throw new Error(anthropicErrorMessage(err), { cause: err });
  }
  if (message.stop_reason === 'refusal') {
    const why = message.stop_details?.explanation;
    throw new Error(`The model declined to answer${why ? `: ${why}` : '.'}`);
  }
  const text = message.content.map((block) => (block.type === 'text' ? block.text : '')).join('').trim();
  const cut = message.stop_reason === 'max_tokens';
  if (!text) {
    console.error('LLM returned empty content.', JSON.stringify({ model: message.model, stop_reason: message.stop_reason, usage: message.usage, max_tokens: maxTokens }));
  }
  return { content: text || null, cut, usage: { input: message.usage?.input_tokens ?? 0, output: message.usage?.output_tokens ?? 0 } };
}

interface Completion {
  choices?: { message?: { content?: string }; finish_reason?: string }[];
  model?: string;
  usage?: Record<string, number>;
}

/** A streamed reply put back together. (Thinking comes in fields of its own, and isn't kept.) */
async function readStream(body: AsyncIterable<Uint8Array>, heard: () => void): Promise<Completion> {
  const decoder = new TextDecoder();
  let pending = '';
  let content = '';
  let finish: string | undefined;
  let model: string | undefined;
  let usage: Completion['usage'];
  const line = (l: string) => {
    if (!l.startsWith('data:')) return;
    const data = l.slice(5).trim();
    if (!data || data === '[DONE]') return;
    const part = JSON.parse(data) as {
      error?: { message?: string } | string;
      model?: string;
      usage?: Completion['usage'] | null;
      choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
    };
    if (part.error) throw new Error(`LLM request failed: ${(typeof part.error === 'string' ? part.error : part.error.message) ?? 'unknown error'}`);
    model = part.model ?? model;
    usage = part.usage ?? usage;
    content += part.choices?.[0]?.delta?.content ?? '';
    finish = part.choices?.[0]?.finish_reason ?? finish;
  };
  for await (const chunk of body) {
    heard();
    const lines = (pending + decoder.decode(chunk, { stream: true })).split(/\r?\n/);
    pending = lines.pop() ?? '';
    lines.forEach(line);
  }
  line(pending);
  // Without an ending, the connection was lost partway.
  if (!finish) throw new Error('The LLM’s reply stopped partway.');
  return { model, usage, choices: [{ message: { content }, finish_reason: finish }] };
}

async function requestCompletion(
  llm: LlmSettings,
  systemPrompt: string,
  userContent: string | LlmContentPart[],
  maxTokens: number,
  stream: boolean,
  signal: AbortSignal,
  heard: () => void
): Promise<Attempt> {
  const llmResponse = await fetch(`${llm.api_url}/chat/completions`, {
    // Generation on a local model can legitimately take minutes; the cap only
    // keeps a dead endpoint from holding the request open indefinitely.
    signal,
    dispatcher: patient,
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(llm.api_key ? { Authorization: `Bearer ${llm.api_key}` } : {}) },
    body: JSON.stringify({
      model: llm.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
      // OpenAI's reasoning models refuse the older name.
      [llm.provider === 'openai' ? 'max_completion_tokens' : 'max_tokens']: maxTokens,
      ...(stream ? { stream: true, stream_options: { include_usage: true } } : {}),
      ...reasoningFields(llm.reasoning_level ?? '', llm.provider),
    }),
  } as RequestInit);

  if (!llmResponse.ok) {
    const body = await llmResponse.text();
    console.error('LLM request failed:', llmResponse.status, body);
    const detail = errorDetail(body);
    throw new Error(detail ? `LLM request failed: ${detail}` : `LLM request failed (${llmResponse.status})`);
  }

  // A server that doesn't stream answers in one piece all the same.
  const streamed = stream && !!llmResponse.body && !!llmResponse.headers.get('content-type')?.includes('text/event-stream');
  const llmData = streamed ? await readStream(llmResponse.body!, heard) : ((await llmResponse.json()) as Completion);
  const choice = llmData.choices?.[0];
  const content = choice?.message?.content ? stripThinking(choice.message.content) : '';
  const cut = choice?.finish_reason === 'length';
  const usage = llmData.usage && { input: llmData.usage.prompt_tokens ?? 0, output: llmData.usage.completion_tokens ?? 0 };
  if (!content) {
    // Empty content usually means a reasoning model spent its entire output
    // budget on hidden reasoning (finish_reason 'length'), or the response
    // shape is unexpected. Log everything useful for diagnosis; the caller
    // (callLlm) decides whether to retry with a larger budget.
    console.error(
      'LLM returned empty content.',
      JSON.stringify({ model: llmData.model, finish_reason: choice?.finish_reason, usage: llmData.usage, max_tokens: maxTokens, body: JSON.stringify(llmData).slice(0, 2000) })
    );
    return { content: null, cut, usage };
  }
  return { content, cut, usage };
}

/** Char budget for a final call's text input, given an image token reserve. */
export function finalCharBudget(llm: LlmSettings, imageTokenReserve: number): number {
  const tokens = Math.floor(
    llm.context_window * TOKEN_CONFIG.inputWindowFraction -
      TOKEN_CONFIG.promptOverheadTokens -
      imageTokenReserve
  );
  return Math.max(0, Math.floor(tokens * TOKEN_CONFIG.charsPerToken));
}

/** Max output tokens for a digest call (digests are dense but not a full summary). */
export function digestMaxTokens(llm: LlmSettings): number {
  return Math.max(512, Math.min(Math.floor(llm.context_window * TOKEN_CONFIG.digestOutputFraction), 16384));
}

/**
 * Char budget for the INPUT of a digest (map) call — no images there. The
 * input is sized so that input + output can never exceed the context window
 * (window − output reserve − prompt overhead), unlike the plain
 * input-window-fraction estimate.
 */
export function digestCharBudget(llm: LlmSettings): number {
  const tokens = llm.context_window - digestMaxTokens(llm) - TOKEN_CONFIG.promptOverheadTokens;
  return Math.max(0, Math.floor(tokens * TOKEN_CONFIG.charsPerToken));
}

/**
 * Prompt used to condense one chronological slice of a period (map phase, and
 * each reduce level). Dense and factual: it must preserve every specific the
 * final generation will need, without doing any reflection itself.
 */
export const DIGEST_SYSTEM_PROMPT = `You are condensing personal activity data from a life journal. You are given a chronological slice of the user's check-ins (location, mood, fitness tracks, sleep, media).

Write a dense, factual digest of this slice that preserves all the specifics a later analyst will need:
- Every distinct place, venue, person, title, activity, or mood label mentioned
- Key dates and date ranges (use ranges for repeated events, e.g. "3 visits to X, May 1–3")
- All notes and comments written by the user, quoted or closely paraphrased
- Counts and totals (e.g. "12 workouts, ~45 km total", "7 bad mood check-ins")
- Notable highs, lows, and standout entries (high ratings, unusual locations, significant notes)

Rules:
- Do NOT omit anything significant — when unsure, keep it.
- Do NOT add interpretation, advice, or reflection; that is done later.
- Keep the output compact: plain text with short bullet points, grouped by day or theme.`;

export interface CondensedLifeData {
  /** The (possibly digested) text to include in the final LLM call. */
  text: string;
  /** 'single' = full data in one call, 'map-reduce' = chunked + condensed. */
  mode: 'single' | 'map-reduce';
  /** Number of chunks condensed during the map phase (0 for single). */
  chunks: number;
  /** Number of recursive reduction levels applied to the digests. */
  digest_levels: number;
}

/**
 * Condense a period's life-data entries to fit the final call's char budget.
 * A single call receives the data verbatim when it fits; otherwise the data
 * is split into contiguous chronological chunks, each condensed by the LLM in
 * parallel (map), and the digests merged (reduce). Recursive when the digests
 * still overflow the budget.
 */
export async function condenseLifeData(
  llm: LlmSettings,
  entries: LifeEntry[],
  finalBudget: number
): Promise<CondensedLifeData> {
  const fullText = entries.map((e) => e.lines.join('\n')).join('\n');

  if (finalBudget > 0 && fullText.length <= finalBudget) {
    return { text: fullText, mode: 'single', chunks: 0, digest_levels: 0 };
  }

  const levelChunks = chunkByBudget(entries, digestCharBudget(llm), TOKEN_CONFIG);
  const digestChunk = async (chunk: Chunk, level: number): Promise<string> => {
    const prompt =
      `Chronological slice of activity data from ${formatDateRange(chunk.from, chunk.to)} ` +
      `(slice ${level === 0 ? 'of the period' : `at reduction level ${level}`}).\n\n${chunk.text}`;
    return callLlm(llm, DIGEST_SYSTEM_PROMPT, prompt, digestMaxTokens(llm));
  };

  const result = await condenseUntilFits(levelChunks, finalBudget, digestChunk, TOKEN_CONFIG);
  return {
    text: result.text,
    mode: 'map-reduce',
    chunks: levelChunks.length,
    digest_levels: result.level,
  };
}
