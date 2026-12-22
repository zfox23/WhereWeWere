/**
 * Shared LLM client for chat-completions calls (llama.cpp's llama-server,
 * vLLM, or any OpenAI-compatible endpoint; see docs/llm.md). Extracted from routes/llm.ts so both the
 * life-summary route and the postcard route share one code path, and so
 * tests can mock a single module.
 */

import { query } from '../db';
import {
  DEFAULT_TOKEN_CONFIG,
  chunkByBudget,
  condenseUntilFits,
  formatDateRange,
  type Chunk,
  type LifeEntry,
} from './llmCompaction';

/** Default context window: llama-server's default CTX in the LLM machine's start.sh. */
export const DEFAULT_LLM_CONTEXT_WINDOW = 262144;

/** Reasoning levels that switch the model's thinking off entirely. */
const THINKING_OFF_LEVELS = new Set(['none', 'off', 'false', 'no']);

/**
 * Request fields for the configured reasoning level. `reasoning_effort` is
 * honoured by vLLM and reasoning-effort models (gpt-oss); Qwen on llama-server
 * ignores it, but its chat template reads `enable_thinking`, so "none"/"off"
 * turns thinking off there through `chat_template_kwargs` (llama-server needs
 * --jinja, which start.sh passes).
 */
export function reasoningFields(level: string): Record<string, unknown> {
  const normalized = level.trim().toLowerCase();
  if (!normalized) return {};
  if (THINKING_OFF_LEVELS.has(normalized)) {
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
  api_url: string;
  model: string;
  reasoning_level: string;
  context_window: number;
  image_support: boolean;
}

// Token-bucket model shared by every LLM call that condenses life data.
export const TOKEN_CONFIG = {
  ...DEFAULT_TOKEN_CONFIG,
  promptOverheadTokens: 500,
};

/**
 * Read the user's LLM integration settings. Null (rather than throw) when the
 * integration is not configured, so callers can return a friendly 400.
 */
export async function getLlmSettings(userId: string): Promise<LlmSettings | null> {
  const result = await query(
    `SELECT llm_api_url, llm_model, llm_reasoning_level, llm_context_window, llm_image_support
     FROM user_settings WHERE user_id = $1`,
    [userId]
  );
  const row = result.rows[0];
  if (!row?.llm_api_url || !row?.llm_model) return null;
  return {
    api_url: String(row.llm_api_url).replace(/\/+$/, ''),
    model: String(row.llm_model),
    reasoning_level: row.llm_reasoning_level ? String(row.llm_reasoning_level) : 'medium',
    // Matches the default context of the LLM machine's llama-server (start.sh CTX).
    context_window: row.llm_context_window ? Number(row.llm_context_window) : DEFAULT_LLM_CONTEXT_WINDOW,
    image_support: row.llm_image_support !== false,
  };
}

export interface LlmContentPart {
  type: string;
  [key: string]: unknown;
}

const LLM_REQUEST_TIMEOUT_MS = 15 * 60 * 1000;

export interface LlmCallOptions {
  /**
   * Take the reply as it's written. Node's fetch gives up when nothing arrives
   * for five minutes, which a long reply that comes all at once can exceed.
   */
  stream?: boolean;
  /** Called when the last attempt ran into its token limit (what there is of the reply is still returned). */
  onCut?: () => void;
}

/** Call the configured chat-completions endpoint and return the text. */
export async function callLlm(
  llm: LlmSettings,
  systemPrompt: string,
  userContent: string | LlmContentPart[],
  maxTokens: number,
  { stream = false, onCut }: LlmCallOptions = {}
): Promise<string> {
  // Reasoning models can spend their entire output budget on hidden thinking
  // and return empty visible content. If that happens with finish_reason
  // 'length', retry once with a larger budget before giving up.
  // (De-duplicated: when the budget is already at the cap the "retry" would be
  // an identical request.)
  const attempts = [...new Set([maxTokens, Math.max(maxTokens, Math.min(maxTokens * 4, 16384))])];
  for (let i = 0; i < attempts.length; i++) {
    const { content, cut } = await attemptLlmCall(llm, systemPrompt, userContent, attempts[i], stream);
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

async function attemptLlmCall(
  llm: LlmSettings,
  systemPrompt: string,
  userContent: string | LlmContentPart[],
  maxTokens: number,
  stream: boolean
): Promise<{ content: string | null; cut: boolean }> {
  // Streamed, the clock is for silence rather than for the whole reply.
  const silence = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const heard = () => {
    clearTimeout(timer);
    timer = setTimeout(() => silence.abort(new Error('The LLM stopped responding.')), LLM_REQUEST_TIMEOUT_MS);
  };
  if (stream) heard();
  try {
    return await requestCompletion(llm, systemPrompt, userContent, maxTokens, stream, stream ? silence.signal : AbortSignal.timeout(LLM_REQUEST_TIMEOUT_MS), heard);
  } finally {
    clearTimeout(timer);
  }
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
  const line = (l: string) => {
    if (!l.startsWith('data:')) return;
    const data = l.slice(5).trim();
    if (!data || data === '[DONE]') return;
    const part = JSON.parse(data) as {
      error?: { message?: string } | string;
      model?: string;
      choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
    };
    if (part.error) throw new Error(`LLM request failed: ${(typeof part.error === 'string' ? part.error : part.error.message) ?? 'unknown error'}`);
    model = part.model ?? model;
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
  return { model, choices: [{ message: { content }, finish_reason: finish }] };
}

async function requestCompletion(
  llm: LlmSettings,
  systemPrompt: string,
  userContent: string | LlmContentPart[],
  maxTokens: number,
  stream: boolean,
  signal: AbortSignal,
  heard: () => void
): Promise<{ content: string | null; cut: boolean }> {
  const llmResponse = await fetch(`${llm.api_url}/chat/completions`, {
    // Generation on a local model can legitimately take minutes; the cap only
    // keeps a dead endpoint from holding the request open indefinitely.
    signal,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: llm.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
      max_tokens: maxTokens,
      ...(stream ? { stream: true } : {}),
      ...reasoningFields(llm.reasoning_level ?? ''),
    }),
  });

  if (!llmResponse.ok) {
    const body = await llmResponse.text();
    console.error('LLM request failed:', llmResponse.status, body);
    let message = `LLM request failed (${llmResponse.status})`;
    try {
      const parsed = JSON.parse(body) as { error?: { message?: string } | string };
      const errMsg = typeof parsed.error === 'string' ? parsed.error : parsed.error?.message;
      if (errMsg) message = `LLM request failed: ${errMsg}`;
    } catch {
      if (body) message = `LLM request failed: ${body.slice(0, 300)}`;
    }
    throw new Error(message);
  }

  // A server that doesn't stream answers in one piece all the same.
  const streamed = stream && !!llmResponse.body && !!llmResponse.headers.get('content-type')?.includes('text/event-stream');
  const llmData = streamed ? await readStream(llmResponse.body!, heard) : ((await llmResponse.json()) as Completion);
  const choice = llmData.choices?.[0];
  const content = choice?.message?.content ? stripThinking(choice.message.content) : '';
  const cut = choice?.finish_reason === 'length';
  if (!content) {
    // Empty content usually means a reasoning model spent its entire output
    // budget on hidden reasoning (finish_reason 'length'), or the response
    // shape is unexpected. Log everything useful for diagnosis; the caller
    // (callLlm) decides whether to retry with a larger budget.
    console.error(
      'LLM returned empty content.',
      JSON.stringify({ model: llmData.model, finish_reason: choice?.finish_reason, usage: llmData.usage, max_tokens: maxTokens, body: JSON.stringify(llmData).slice(0, 2000) })
    );
    return { content: null, cut };
  }
  return { content, cut };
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
