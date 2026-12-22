import { afterEach, describe, expect, it, vi } from 'vitest';
import { callLlm, reasoningFields, stripThinking, type LlmSettings } from '../../src/services/llmClient';

const llm: LlmSettings = {
  api_url: 'http://llm.test',
  model: 'test-model',
  reasoning_level: 'medium',
  context_window: 32000,
  image_support: false,
};

function mockCompletion(content: string | null, finishReason = 'stop') {
  return new Response(
    JSON.stringify({
      model: 'test-model',
      choices: [{ message: { content }, finish_reason: finishReason }],
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('callLlm', () => {
  it('returns the content on a successful response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(mockCompletion('Hello there.')));
    const out = await callLlm(llm, 'sys', 'user', 1024);
    expect(out).toBe('Hello there.');
  });

  it('retries with a larger max_tokens when a reasoning model returns empty content at finish_reason length', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockCompletion(null, 'length'))
      .mockResolvedValueOnce(mockCompletion('Finally some text.'));
    vi.stubGlobal('fetch', fetchMock);

    const out = await callLlm(llm, 'sys', 'user', 1024);
    expect(out).toBe('Finally some text.');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const firstBody = JSON.parse(String(fetchMock.mock.calls[0][1].body)) as { max_tokens: number };
    const secondBody = JSON.parse(String(fetchMock.mock.calls[1][1].body)) as { max_tokens: number };
    expect(secondBody.max_tokens).toBeGreaterThan(firstBody.max_tokens);
  });

  it('caps the retry budget at 16384 tokens', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockCompletion(null, 'length'))
      .mockResolvedValueOnce(mockCompletion('ok'));
    vi.stubGlobal('fetch', fetchMock);

    await callLlm(llm, 'sys', 'user', 8192);
    const secondBody = JSON.parse(String(fetchMock.mock.calls[1][1].body)) as { max_tokens: number };
    expect(secondBody.max_tokens).toBe(16384);
  });

  const sse = (...parts: string[]) => {
    const bytes = new TextEncoder();
    return new Response(new ReadableStream({ start: (c) => { for (const p of parts) c.enqueue(bytes.encode(p)); c.close(); } }), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };
  const delta = (d: object, finish_reason: string | null = null) => `data: ${JSON.stringify({ choices: [{ delta: d, finish_reason }] })}\n\n`;

  it('puts a streamed reply back together, without the thinking', async () => {
    const text = delta({ reasoning_content: 'Hmm.' }) + delta({ content: 'Hello' }) + delta({ content: ' thère.' }) + delta({}, 'stop') + 'data: [DONE]\n\n';
    // Broken anywhere, even inside a line.
    const fetchMock = vi.fn().mockResolvedValue(sse(text.slice(0, 40), text.slice(40, 121), text.slice(121)));
    vi.stubGlobal('fetch', fetchMock);
    const onCut = vi.fn();
    expect(await callLlm(llm, 'sys', 'user', 1024, { stream: true, onCut })).toBe('Hello thère.');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toMatchObject({ stream: true });
    expect(onCut).not.toHaveBeenCalled();
  });

  it('says when a reply was cut off, and never takes a lost connection for the end', async () => {
    const onCut = vi.fn();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sse(delta({ content: '{"a":' }), delta({}, 'length'))));
    expect(await callLlm(llm, 'sys', 'user', 20_000, { stream: true, onCut })).toBe('{"a":');
    expect(onCut).toHaveBeenCalledTimes(1);
    // All thinking, and already past the retry's cap: asked once.
    const all = vi.fn().mockImplementation(async () => sse(delta({ reasoning_content: 'Hmm.' }), delta({}, 'length')));
    vi.stubGlobal('fetch', all);
    await expect(callLlm(llm, 'sys', 'user', 20_000, { stream: true, onCut })).rejects.toThrow('empty response');
    expect(all).toHaveBeenCalledTimes(1);
    expect(onCut).toHaveBeenCalledTimes(2);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sse(delta({ content: 'Hel' }))));
    await expect(callLlm(llm, 'sys', 'user', 1024, { stream: true })).rejects.toThrow('stopped partway');
    // A server that ignores `stream`.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(mockCompletion('Whole.')));
    expect(await callLlm(llm, 'sys', 'user', 1024, { stream: true })).toBe('Whole.');
  });

  it('throws when the response is empty on every attempt', async () => {
    // Fresh Response per call: a Response body can only be read once.
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(mockCompletion(null, 'length'))));
    await expect(callLlm(llm, 'sys', 'user', 1024)).rejects.toThrow('LLM returned an empty response.');
  });

  it('propagates non-OK responses as errors (no retry)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { message: 'boom' } }), { status: 500 })
      )
    );
    await expect(callLlm(llm, 'sys', 'user', 1024)).rejects.toThrow(/LLM request failed/);
  });
});

describe('reasoningFields', () => {
  it('sends reasoning_effort for an effort level', () => {
    expect(reasoningFields('High')).toEqual({ reasoning_effort: 'high' });
  });

  it('turns thinking off through the chat template for none/off', () => {
    expect(reasoningFields('none')).toEqual({ chat_template_kwargs: { enable_thinking: false } });
    expect(reasoningFields('off')).toEqual({ chat_template_kwargs: { enable_thinking: false } });
  });

  it('sends nothing for a blank level', () => {
    expect(reasoningFields('  ')).toEqual({});
  });
});

describe('stripThinking', () => {
  it('removes a full think block', () => {
    expect(stripThinking('<think>hmm</think>\n\nAnswer.')).toBe('Answer.');
  });

  it('removes thinking whose opening tag was in the prompt template', () => {
    expect(stripThinking('reasoning here</think>\nAnswer.')).toBe('Answer.');
  });
});

describe('callLlm request body', () => {
  it('disables Qwen thinking when the reasoning level is none', async () => {
    const fetchMock = vi.fn().mockResolvedValue(mockCompletion('<think></think>Done.'));
    vi.stubGlobal('fetch', fetchMock);
    const out = await callLlm({ ...llm, reasoning_level: 'none' }, 'sys', 'user', 1024);
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body)) as Record<string, unknown>;
    expect(body.chat_template_kwargs).toEqual({ enable_thinking: false });
    expect(body.reasoning_effort).toBeUndefined();
    expect(out).toBe('Done.');
  });
});
