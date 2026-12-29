import { DateTime } from 'luxon';
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '@apollo/shared';
import { LlmAbortError, type LlmClient, type LlmMessage, type LlmStreamRequest, type LlmTurnResult } from './llm';
import { createOfflineLlm, withOfflineFallback, type LocalModel } from './llmOffline';

const NOW = DateTime.fromISO('2026-11-08T15:00:00');
const TOOLS = [{ name: 'note.save', description: '', input_schema: {} }];
const REPLY = 'offline reply';

function req(messages: LlmMessage[], tools = TOOLS): LlmStreamRequest {
  return { system: '', tools, maxTokens: 100, messages, onText: () => {} };
}
const said = (text: string): LlmMessage => ({ role: 'user', content: [{ type: 'text', text }] });
const answered = (id: string, content = 'Saved the note.'): LlmMessage[] => [
  { role: 'assistant', content: [{ type: 'tool_use', id, name: 'note.save', input: {} }] },
  { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content }] },
];

const turn = (text: string): LlmTurnResult => ({ stopReason: 'end_turn', text, toolUses: [] });

function local(ready: boolean): LocalModel & { calls: LlmStreamRequest[] } {
  const calls: LlmStreamRequest[] = [];
  return { calls, ready: async () => ready, llm: { stream: async (r) => (calls.push(r), turn('from the local model')) } };
}

function offline(l?: LocalModel): LlmClient {
  return createOfflineLlm({ reply: REPLY, now: () => NOW, pauseMs: 0, ...(l ? { local: l } : {}) });
}

describe('offline assistant', () => {
  it('answers an everyday request with the rules, marking the tool call as its own', async () => {
    const r = await offline(local(true)).stream(req([said('note: buy stamps')]));
    expect(r.toolUses[0]).toMatchObject({ name: 'note.save', input: { content: 'buy stamps' } });
    expect(r.toolUses[0]?.id.startsWith('rule_')).toBe(true);
  });

  it('closes a rule turn without the model', async () => {
    const l = local(true);
    const r = await offline(l).stream(req([said('note: buy stamps'), ...answered('rule_1')]));
    expect(r.text).toBe('Done. Saved the note.');
    expect(l.calls).toHaveLength(0);
  });

  it('hands anything else to the local model when it runs', async () => {
    const l = local(true);
    const r = await offline(l).stream(req([said('Write me a poem about rain')]));
    expect(r.text).toBe('from the local model');
    expect(l.calls).toHaveLength(1);
  });

  it('lets the local model finish the turns it started', async () => {
    const l = local(false);
    await offline(l).stream(req([said('do something'), ...answered('local_1')]));
    expect(l.calls).toHaveLength(1);
  });

  it('says what it can do when no model runs', async () => {
    const r = await offline(local(false)).stream(req([said('Write me a poem about rain')]));
    expect(r.text).toBe(REPLY);
    expect(r.toolUses).toHaveLength(0);
  });

  it('fails a background job instead of answering it with the reply', async () => {
    await expect(offline().stream(req([said('[{"title":"news"}]')], []))).rejects.toMatchObject({ code: 'LLM_DOWN' });
  });
});

describe('falling back to the offline assistant', () => {
  const failing = (e: unknown): LlmClient & { calls: number } => {
    const c = { calls: 0, stream: async () => (c.calls++, Promise.reject(e)) };
    return c;
  };
  const off = (): LlmClient & { calls: number } => {
    const c = { calls: 0, stream: async () => (c.calls++, turn('offline')) };
    return c;
  };

  it('uses the configured assistant when it answers', async () => {
    const o = off();
    const r = await withOfflineFallback({ stream: async () => turn('online') }, o).stream(req([said('hi')]));
    expect(r.text).toBe('online');
    expect(o.calls).toBe(0);
  });

  it.each(['KEY_MISSING', 'AUTH_REQUIRED', 'LLM_DOWN', 'OFFLINE', 'TIMEOUT'] as const)('answers offline on %s', async (code) => {
    const r = await withOfflineFallback(failing(new AppError(code, 'x')), off()).stream(req([said('hi')]));
    expect(r.text).toBe('offline');
  });

  it('shows a wrong key, a busy service or a cancel instead of hiding them', async () => {
    for (const e of [new AppError('KEY_INVALID', 'x'), new AppError('RATE_LIMITED', 'x'), new LlmAbortError()]) {
      await expect(withOfflineFallback(failing(e), off()).stream(req([said('hi')]))).rejects.toBe(e);
    }
  });

  it('never switches a reply that already started', async () => {
    const e = new AppError('LLM_DOWN', 'x');
    const halfway: LlmClient = { stream: async (r) => (r.onText('Sure, '), Promise.reject(e)) };
    await expect(withOfflineFallback(halfway, off()).stream(req([said('hi')]))).rejects.toBe(e);
  });

  it('skips an unreachable assistant for a minute, then tries it again', async () => {
    let t = 0;
    const primary = failing(new AppError('LLM_DOWN', 'x'));
    const llm = withOfflineFallback(primary, off(), { clock: () => t });
    await llm.stream(req([said('one')]));
    t = 30_000;
    await llm.stream(req([said('two')]));
    expect(primary.calls).toBe(1);
    t = 61_000;
    await llm.stream(req([said('three')]));
    expect(primary.calls).toBe(2);
  });

  it('asks a missing key again every turn, since that check costs nothing', async () => {
    const primary = failing(new AppError('KEY_MISSING', 'x'));
    const llm = withOfflineFallback(primary, off());
    await llm.stream(req([said('one')]));
    await llm.stream(req([said('two')]));
    expect(primary.calls).toBe(2);
  });

  it('finishes an offline turn offline even once the assistant is back', async () => {
    const primary = { calls: 0, stream: vi.fn(async () => turn('online')) };
    const o = off();
    await withOfflineFallback(primary, o).stream(req([said('note: x'), ...answered('rule_1')]));
    expect(primary.stream).not.toHaveBeenCalled();
    expect(o.calls).toBe(1);
  });
});
