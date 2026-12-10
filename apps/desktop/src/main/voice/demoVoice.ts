import { type FakeSttFixture } from './sttFake';

/**
 * Demo mode has no microphone recognizer, so each press of the talk key plays
 * the next of these requests, word by word like a live transcript. Every one
 * is something the demo assistant or the fast path answers.
 */
export const DEMO_PHRASES: readonly string[] = [
  "what's on my calendar today",
  'set a timer for 5 minutes',
  "what's the weather",
  'remind me to call mom tonight',
  'schedule design review tomorrow at 10am',
  'note: plan the launch',
  'add oat milk to my shopping list',
  "what's 15% of 240",
  'what time is it in Tokyo',
  'good morning',
];

const WORD_DELAY_MS = 140;
const SETTLE_MS = 260;

/** Partial transcripts that grow one word at a time and end in a final. */
export function demoVoiceFixtures(phrases: readonly string[] = DEMO_PHRASES): FakeSttFixture[] {
  return phrases.map((phrase) => {
    const words = phrase.split(/\s+/);
    return {
      steps: words.map((_, i) => {
        const last = i === words.length - 1;
        return {
          delayMs: last ? SETTLE_MS : WORD_DELAY_MS,
          partial: words.slice(0, i + 1).join(' '),
          ...(last ? { final: true } : {}),
        };
      }),
    };
  });
}
