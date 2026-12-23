import http from 'node:http';
import type { AddressInfo } from 'node:net';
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
  it('waits its turn at a busy server: Node’s own five-minute limits are off, and an hour is ours', async () => {
    const real = globalThis.fetch;
    let sent: RequestInit & { dispatcher?: unknown } = {};
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => real(url, (sent = init)));
    const timers = vi.spyOn(globalThis, 'setTimeout');
    // A real server and Node's real fetch: an agent it didn't take would fail here.
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.end('data: {"choices":[{"delta":{"content":"At last."},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
    }).listen(0, '127.0.0.1');
    try {
      await new Promise((r) => server.once('listening', r));
      const at = { ...llm, api_url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
      expect(await callLlm(at, 'sys', 'user', 100, { stream: true })).toBe('At last.');
      const options = Object.getOwnPropertySymbols(sent.dispatcher!).map((s) => (sent.dispatcher as Record<symbol, unknown>)[s]).find((v) => v && typeof v === 'object' && 'headersTimeout' in v);
      expect(options).toMatchObject({ headersTimeout: 0, bodyTimeout: 0 });
      expect(timers.mock.calls.some(([, ms]) => ms === 60 * 60 * 1000)).toBe(true);
    } finally {
      timers.mockRestore();
      server.close();
    }
  });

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

  it('passes on what a request took, when the service says', async () => {
    const usage = `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 120, completion_tokens: 45 } })}\n\n`;
    const fetchMock = vi.fn().mockResolvedValue(sse(delta({ content: 'Hi.' }, 'stop') + usage + 'data: [DONE]\n\n'));
    vi.stubGlobal('fetch', fetchMock);
    const onUsage = vi.fn();
    expect(await callLlm(llm, 'sys', 'user', 1024, { stream: true, onUsage })).toBe('Hi.');
    expect(onUsage.mock.calls).toEqual([[{ input: 120, output: 45 }]]);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toMatchObject({ stream_options: { include_usage: true } });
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

describe('callLlm with cloud providers', () => {
  const cloud = { ...llm, name: 'Mine', api_key: 'sk-test', reasoning_level: 'low' };
  const sent = (mock: ReturnType<typeof vi.fn>) => ({
    url: String(mock.mock.calls[0][0]),
    headers: new Headers(mock.mock.calls[0][1].headers),
    body: JSON.parse(String(mock.mock.calls[0][1].body)) as Record<string, any>,
  });

  /** A Messages API stream of one reply. */
  const anthropicReply = (text: string, stop: string, extra: object = {}) => {
    const events: [string, object][] = [
      ['message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: 'claude', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 0 } } }],
      ...(text ? [
        ['content_block_start', { index: 0, content_block: { type: 'text', text: '' } }],
        ['content_block_delta', { index: 0, delta: { type: 'text_delta', text } }],
        ['content_block_stop', { index: 0 }],
      ] as [string, object][] : []),
      ['message_delta', { delta: { stop_reason: stop, stop_sequence: null, ...extra }, usage: { output_tokens: 5 } }],
      ['message_stop', {}],
    ];
    return new Response(events.map(([type, data]) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`).join(''), {
      status: 200, headers: { 'Content-Type': 'text/event-stream' },
    });
  };

  it('sends OpenAI the key, the newer token limit with room to think, and "none" as an effort', async () => {
    const fetchMock = vi.fn().mockResolvedValue(mockCompletion('Hi.'));
    vi.stubGlobal('fetch', fetchMock);
    await callLlm({ ...cloud, provider: 'openai', api_url: 'https://api.openai.com/v1' }, 'sys', 'user', 400);
    const { url, headers, body } = sent(fetchMock);
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect(headers.get('authorization')).toBe('Bearer sk-test');
    expect(body).toMatchObject({ max_completion_tokens: 16400, reasoning_effort: 'low' });
    expect(body.max_tokens).toBeUndefined();
    expect(reasoningFields('none', 'openai')).toEqual({ reasoning_effort: 'none' });
  });

  it('stays within the longest reply the model can give', async () => {
    const fetchMock = vi.fn().mockResolvedValue(mockCompletion('Hi.'));
    vi.stubGlobal('fetch', fetchMock);
    await callLlm({ ...cloud, provider: 'google', max_output_tokens: 8192 }, 'sys', 'user', 400);
    expect(sent(fetchMock).body.max_tokens).toBe(8192);
  });

  it('talks to Anthropic in its own format, photos included', async () => {
    const fetchMock = vi.fn().mockResolvedValue(anthropicReply('Hello.', 'end_turn'));
    vi.stubGlobal('fetch', fetchMock);
    const out = await callLlm({ ...cloud, provider: 'anthropic', model: 'claude-opus-5-5' }, 'sys', [
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,QUJD' } },
      { type: 'text', text: 'What is this?' },
    ], 400);
    expect(out).toBe('Hello.');
    const { url, headers, body } = sent(fetchMock);
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(headers.get('authorization') ?? headers.get('x-api-key')).toMatch(/sk-test$/);
    expect(body).toMatchObject({
      model: 'claude-opus-5-5', system: 'sys', stream: true, max_tokens: 16400, output_config: { effort: 'low' },
      messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'QUJD' } },
        { type: 'text', text: 'What is this?' },
      ] }],
    });
  });

  it('leaves the effort to the model by default, and says when a reply was cut', async () => {
    const fetchMock = vi.fn().mockResolvedValue(anthropicReply('Partly', 'max_tokens'));
    vi.stubGlobal('fetch', fetchMock);
    const onCut = vi.fn();
    expect(await callLlm({ ...cloud, provider: 'anthropic', reasoning_level: '' }, 'sys', 'user', 400, { onCut })).toBe('Partly');
    expect(onCut).toHaveBeenCalledOnce();
    expect(sent(fetchMock).body.output_config).toBeUndefined();
  });

  it('names the configuration in errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => anthropicReply('', 'refusal')));
    await expect(callLlm({ ...cloud, provider: 'anthropic' }, 's', 'u', 400)).rejects.toThrow('Mine: The model declined to answer.');

    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(
      JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }),
      { status: 401, headers: { 'Content-Type': 'application/json' } },
    )));
    await expect(callLlm({ ...cloud, provider: 'anthropic' }, 's', 'u', 400)).rejects.toThrow('Mine: LLM request failed: invalid x-api-key');

    // Google wraps its errors in an array.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify([{ error: { message: 'Quota exceeded' } }]), { status: 429 })));
    await expect(callLlm({ ...cloud, provider: 'google' }, 's', 'u', 400)).rejects.toThrow('Mine: LLM request failed: Quota exceeded');
  });

  it('asks for the key when it is missing (after a restore), without calling anyone', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(callLlm({ ...cloud, provider: 'openai', api_key: null }, 's', 'u', 400)).rejects.toThrow(/Mine: It has no API key/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
