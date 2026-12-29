import { DateTime } from 'luxon';
import { AppError, toErrorCode } from '@apollo/shared';
import { LlmAbortError, type LlmClient, type LlmStreamRequest, type LlmTurnResult } from './llm';
import { FakeLlm, type FakeStep } from './llmFake';
import { LOCAL_TOOL_ID_PREFIX } from './llmOllama';
import { ruleClosing, ruleStep, toolResults } from './offlineRules';

/**
 * The assistant with no key and no account: rules answer the everyday
 * requests, and a model in Ollama on this computer, when one is running,
 * answers the rest. Nothing it does leaves the computer and nothing costs money.
 */

/** Ids of tool calls picked by the rules start with this. */
export const RULE_TOOL_ID_PREFIX = 'rule_';

export interface LocalModel {
  /** Whether a model is running right now; cheap to call every turn. */
  ready: () => Promise<boolean>;
  llm: LlmClient;
}

export interface OfflineLlmDeps {
  /** Ollama on this computer, or nothing when it is turned off. */
  local?: LocalModel;
  /** What to say to a request nothing here can answer. */
  reply: string;
  now?: () => DateTime;
  /** A short pause keeps a reply's timestamp after the message it answers. */
  pauseMs?: number;
}

/** Tool call ids of the assistant message a turn's second round answers. */
function pendingToolIds(req: LlmStreamRequest): string[] {
  const prev = req.messages.at(-2);
  if (!prev || prev.role !== 'assistant') return [];
  return prev.content.flatMap((b) => (b.type === 'tool_use' ? [b.id] : []));
}

/** A second round whose tools were picked here, which only this side can finish. */
export function answersOfflineCall(req: LlmStreamRequest): boolean {
  if (toolResults(req).length === 0) return false;
  return pendingToolIds(req).some((id) => id.startsWith(RULE_TOOL_ID_PREFIX) || id.startsWith(LOCAL_TOOL_ID_PREFIX));
}

async function speak(step: FakeStep, req: LlmStreamRequest, pauseMs: number): Promise<LlmTurnResult> {
  const res = await new FakeLlm([{ ...step, delayMs: pauseMs }]).stream(req);
  return { ...res, toolUses: res.toolUses.map((t) => ({ ...t, id: `${RULE_TOOL_ID_PREFIX}${t.id}` })) };
}

export function createOfflineLlm(deps: OfflineLlmDeps): LlmClient {
  const now = deps.now ?? (() => DateTime.local());
  const pauseMs = deps.pauseMs ?? 350;
  return {
    async stream(req) {
      if (toolResults(req).length > 0) {
        const ids = pendingToolIds(req);
        if (ids.some((id) => id.startsWith(RULE_TOOL_ID_PREFIX))) return speak(ruleClosing(toolResults(req)), req, pauseMs);
        if (deps.local) return deps.local.llm.stream(req);
        throw new AppError('LLM_DOWN', 'no local model to finish the turn');
      }
      const step = ruleStep(req, now());
      if (step) return speak(step, req, pauseMs);
      if (deps.local && (await deps.local.ready())) return deps.local.llm.stream(req);
      // A request with no tools is a background job (news summaries), not a person
      // waiting for an answer: fail it so it degrades instead of reading this out.
      if (req.tools.length === 0) throw new AppError('LLM_DOWN', 'nothing offline can do this');
      return speak({ text: deps.reply }, req, pauseMs);
    },
  };
}

/** Failures that mean the assistant is not set up or cannot be reached. A wrong key is not one: it must be shown, not hidden. */
const FALLBACK_CODES = new Set(['KEY_MISSING', 'AUTH_REQUIRED', 'LLM_DOWN', 'OFFLINE', 'TIMEOUT']);
/** Unreachable is worth trying again later; not set up is decided at once anyway. */
const RETRY_AFTER_MS: Partial<Record<string, number>> = { LLM_DOWN: 60_000, OFFLINE: 60_000, TIMEOUT: 60_000 };

export interface FallbackDeps {
  clock?: () => number;
  log?: (msg: string) => void;
}

/**
 * Uses the configured assistant, and the offline one whenever that cannot
 * answer: no key, signed out, or the server unreachable. A turn that already
 * streamed words is never switched halfway; its error stands.
 */
export function withOfflineFallback(primary: LlmClient, offline: LlmClient, deps: FallbackDeps = {}): LlmClient {
  const clock = deps.clock ?? Date.now;
  let offlineUntil = 0;
  return {
    async stream(req) {
      if (answersOfflineCall(req) || clock() < offlineUntil) return offline.stream(req);
      let streamed = false;
      try {
        return await primary.stream({
          ...req,
          onText: (t) => {
            streamed = true;
            req.onText(t);
          },
        });
      } catch (e) {
        if (streamed || e instanceof LlmAbortError || req.signal?.aborted) throw e;
        const code = toErrorCode(e);
        if (!FALLBACK_CODES.has(code)) throw e;
        const wait = RETRY_AFTER_MS[code];
        if (wait) offlineUntil = clock() + wait;
        deps.log?.(`assistant unavailable (${code}), answering offline`);
        return offline.stream(req);
      }
    },
  };
}
