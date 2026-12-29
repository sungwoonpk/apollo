import { AppError, newId } from '@apollo/shared';
import { LlmAbortError, type LlmClient, type LlmMessage, type LlmToolUse } from './llm';
import { sanitizeToolName } from './llmAnthropic';

/**
 * A model running in Ollama on this computer: free, no key, nothing leaves the
 * machine. It talks to Ollama's own /api/chat rather than its Messages-API
 * look-alike because only the native API takes a context size, and Ollama's
 * default window cuts Apollo's system prompt and tool list in half.
 */
export interface OllamaLlmDeps {
  /** For example http://127.0.0.1:11434. */
  baseUrl: string;
  model: () => string;
  /** Tokens the model may see at once: the system prompt and tools alone are about 5k. */
  contextTokens?: number;
  fetchFn?: typeof fetch;
  log?: (msg: string) => void;
}

/** Ids of tool calls this adapter returns start with this, so a turn's second round finds its way back. */
export const LOCAL_TOOL_ID_PREFIX = 'local_';

// The prompt and tools take about 5k tokens and a chat sends up to 20 earlier
// messages. Past the window Ollama drops the oldest tokens, which are the
// system prompt, so the window is sized for a long chat, not a single question.
const DEFAULT_CONTEXT_TOKENS = 16_384;

interface OllamaMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: Array<{ function: { name: string; arguments: unknown } }>;
  tool_name?: string;
}

interface OllamaChunk {
  message?: { content?: string; tool_calls?: Array<{ function?: { name?: string; arguments?: unknown } }> };
  done?: boolean;
  done_reason?: string;
  prompt_eval_count?: number;
  eval_count?: number;
  error?: string;
}

/** Turns Apollo's message history into Ollama's: tool results become their own `tool` messages. */
export function toOllamaMessages(system: string, messages: LlmMessage[]): OllamaMessage[] {
  const out: OllamaMessage[] = [{ role: 'system', content: system }];
  const nameOfCall = new Map<string, string>();
  for (const m of messages) {
    const text = m.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    if (m.role === 'assistant') {
      const calls = m.content.flatMap((b) => (b.type === 'tool_use' ? [b] : []));
      for (const c of calls) nameOfCall.set(c.id, c.name);
      out.push({
        role: 'assistant',
        content: text,
        ...(calls.length ? { tool_calls: calls.map((c) => ({ function: { name: sanitizeToolName(c.name), arguments: c.input ?? {} } })) } : {}),
      });
      continue;
    }
    for (const b of m.content) {
      if (b.type !== 'tool_result') continue;
      const name = nameOfCall.get(b.tool_use_id);
      out.push({ role: 'tool', content: b.content, ...(name ? { tool_name: sanitizeToolName(name) } : {}) });
    }
    if (text) out.push({ role: 'user', content: text });
  }
  return out;
}

export function createOllamaLlm(deps: OllamaLlmDeps): LlmClient {
  const fetchFn = deps.fetchFn ?? fetch;
  return {
    async stream(req) {
      const realNameOf = new Map(req.tools.map((t) => [sanitizeToolName(t.name), t.name]));
      let res: Response;
      try {
        res = await fetchFn(`${deps.baseUrl}/api/chat`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            model: deps.model(),
            messages: toOllamaMessages(req.system, req.messages),
            tools: req.tools.map((t) => ({
              type: 'function',
              function: { name: sanitizeToolName(t.name), description: t.description, parameters: t.input_schema },
            })),
            stream: true,
            options: { num_ctx: deps.contextTokens ?? DEFAULT_CONTEXT_TOKENS, num_predict: req.maxTokens },
          }),
          ...(req.signal ? { signal: req.signal } : {}),
        });
      } catch (e) {
        if (req.signal?.aborted || (e instanceof Error && e.name === 'AbortError')) throw new LlmAbortError();
        throw new AppError('LLM_DOWN', 'ollama unreachable', e);
      }
      if (!res.ok || !res.body) {
        deps.log?.(`ollama error: ${res.status}`);
        throw new AppError('LLM_DOWN', `ollama ${res.status}`);
      }

      let text = '';
      const toolUses: LlmToolUse[] = [];
      let stopReason: 'end_turn' | 'max_tokens' = 'end_turn';
      let usage: { inputTokens: number; outputTokens: number } | undefined;
      const handle = (line: string): void => {
        if (!line.trim()) return;
        const chunk = JSON.parse(line) as OllamaChunk;
        if (chunk.error) throw new AppError('LLM_DOWN', 'ollama stream error');
        const delta = chunk.message?.content ?? '';
        if (delta) {
          text += delta;
          req.onText(delta);
        }
        for (const call of chunk.message?.tool_calls ?? []) {
          const wire = call.function?.name ?? '';
          toolUses.push({ id: `${LOCAL_TOOL_ID_PREFIX}${newId()}`, name: realNameOf.get(wire) ?? wire, input: call.function?.arguments ?? {} });
        }
        if (chunk.done) {
          if (chunk.done_reason === 'length') stopReason = 'max_tokens';
          usage = { inputTokens: chunk.prompt_eval_count ?? 0, outputTokens: chunk.eval_count ?? 0 };
        }
      };

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffered = '';
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffered += decoder.decode(value, { stream: true });
          let nl = buffered.indexOf('\n');
          while (nl >= 0) {
            handle(buffered.slice(0, nl));
            buffered = buffered.slice(nl + 1);
            nl = buffered.indexOf('\n');
          }
        }
        handle(buffered);
      } catch (e) {
        if (req.signal?.aborted) throw new LlmAbortError();
        if (e instanceof AppError) throw e;
        throw new AppError('LLM_DOWN', 'ollama stream failed', e);
      } finally {
        reader.releaseLock();
      }

      return { stopReason: toolUses.length ? 'tool_use' : stopReason, text, toolUses, ...(usage ? { usage } : {}) };
    },
  };
}
