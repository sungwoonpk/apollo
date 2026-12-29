import { describe, expect, it } from 'vitest';
import { createOllamaLlm, toOllamaMessages } from './llmOllama';
import type { LlmStreamRequest } from './llm';

const TOOLS = [{ name: 'calendar.create', description: 'Create an event', input_schema: { type: 'object' } }];

function ndjson(lines: unknown[], splitAt?: number): Response {
  const body = lines.map((l) => JSON.stringify(l)).join('\n') + '\n';
  const parts = splitAt ? [body.slice(0, splitAt), body.slice(splitAt)] : [body];
  return new Response(
    new ReadableStream({
      start(c) {
        for (const p of parts) c.enqueue(new TextEncoder().encode(p));
        c.close();
      },
    }),
  );
}

function req(over: Partial<LlmStreamRequest> = {}): LlmStreamRequest {
  return {
    system: 'sys',
    tools: TOOLS,
    maxTokens: 300,
    messages: [{ role: 'user', content: [{ type: 'text', text: 'lunch tomorrow at noon' }] }],
    onText: () => {},
    ...over,
  };
}

describe('ollama messages', () => {
  it('turns tool calls and results into Ollama messages', () => {
    const out = toOllamaMessages('sys', [
      { role: 'user', content: [{ type: 'text', text: 'lunch at noon' }] },
      { role: 'assistant', content: [{ type: 'text', text: 'On it.' }, { type: 'tool_use', id: 'local_1', name: 'calendar.create', input: { title: 'Lunch' } }] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'local_1', content: 'Created "Lunch".' }] },
    ]);
    expect(out).toEqual([
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'lunch at noon' },
      { role: 'assistant', content: 'On it.', tool_calls: [{ function: { name: 'calendar_create', arguments: { title: 'Lunch' } } }] },
      { role: 'tool', content: 'Created "Lunch".', tool_name: 'calendar_create' },
    ]);
  });
});

describe('ollama adapter', () => {
  it('asks for a window big enough for the prompt and streams the words', async () => {
    let sent: { options?: { num_ctx?: number }; tools?: Array<{ function: { name: string } }> } = {};
    const deltas: string[] = [];
    const llm = createOllamaLlm({
      baseUrl: 'http://127.0.0.1:11434',
      model: () => 'qwen2.5:7b',
      fetchFn: (async (_url: string, init: RequestInit) => {
        sent = JSON.parse(init.body as string);
        return ndjson(
          [
            { message: { content: 'Hello ' } },
            { message: { content: 'there.' } },
            { done: true, done_reason: 'stop', prompt_eval_count: 5000, eval_count: 3 },
          ],
          20,
        );
      }) as unknown as typeof fetch,
    });
    const r = await llm.stream(req({ onText: (t) => deltas.push(t) }));
    expect(sent.options?.num_ctx).toBe(16_384);
    expect(sent.tools?.[0]?.function.name).toBe('calendar_create');
    expect(deltas.join('')).toBe('Hello there.');
    expect(r).toMatchObject({ stopReason: 'end_turn', text: 'Hello there.', usage: { inputTokens: 5000, outputTokens: 3 } });
  });

  it('returns tool calls under their real names with ids it can recognize later', async () => {
    const llm = createOllamaLlm({
      baseUrl: 'http://127.0.0.1:11434',
      model: () => 'm',
      fetchFn: (async () =>
        ndjson([{ message: { content: '', tool_calls: [{ function: { name: 'calendar_create', arguments: { title: 'Lunch' } } }] } }, { done: true }])) as unknown as typeof fetch,
    });
    const r = await llm.stream(req());
    expect(r.stopReason).toBe('tool_use');
    expect(r.toolUses[0]).toMatchObject({ name: 'calendar.create', input: { title: 'Lunch' } });
    expect(r.toolUses[0]?.id.startsWith('local_')).toBe(true);
  });

  it('reports an unreachable or missing model as the assistant being down', async () => {
    const down = createOllamaLlm({ baseUrl: 'http://127.0.0.1:11434', model: () => 'm', fetchFn: (async () => Promise.reject(new TypeError('fetch failed'))) as unknown as typeof fetch });
    await expect(down.stream(req())).rejects.toMatchObject({ code: 'LLM_DOWN' });
    const missing = createOllamaLlm({ baseUrl: 'http://127.0.0.1:11434', model: () => 'm', fetchFn: (async () => new Response('model not found', { status: 404 })) as unknown as typeof fetch });
    await expect(missing.stream(req())).rejects.toMatchObject({ code: 'LLM_DOWN' });
  });
});
