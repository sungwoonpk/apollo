import { DateTime } from 'luxon';
import { type LlmClient } from './llm';
import { createOfflineLlm, type LocalModel } from './llmOffline';

/**
 * Demo assistant. Dev builds only, behind APOLLO_DEMO=1.
 *
 * It answers a handful of everyday requests with the offline rules and calls
 * the real tools for them, so a screenshot or a recording shows real cards
 * with made-up content. It needs no key and reaches nothing outside this
 * computer: when Ollama runs here (and no screenshots are being taken), it
 * answers the rest. Anything else gets an honest reply that says this is a demo.
 */
export function createDemoLlm(now: () => DateTime = () => DateTime.local(), local?: LocalModel): LlmClient {
  return createOfflineLlm({ reply: DEMO_REPLY, now, ...(local ? { local } : {}) });
}

const DEMO_REPLY =
  'This is demo mode. I answer a few everyday requests from a script: timers, events, reminders, notes, list items, quick math, unit conversions and world clocks. Your messages stay on this computer.';
