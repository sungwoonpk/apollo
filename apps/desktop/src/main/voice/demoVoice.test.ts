import { describe, expect, it } from 'vitest';
import { DEMO_PHRASES, demoVoiceFixtures } from './demoVoice';
import { FakeStt } from './sttFake';

describe('demo voice', () => {
  it('reveals each request one word at a time and ends with a final', () => {
    const [fx] = demoVoiceFixtures(['set a timer']);
    expect(fx?.steps.map((s) => s.partial)).toEqual(['set', 'set a', 'set a timer']);
    expect(fx?.steps.map((s) => s.final === true)).toEqual([false, false, true]);
  });

  it('covers every phrase', () => {
    expect(demoVoiceFixtures()).toHaveLength(DEMO_PHRASES.length);
  });

  it('keeps going past the last phrase when looping', async () => {
    const stt = new FakeStt(demoVoiceFixtures(['one', 'two']), true);
    const seen: string[] = [];
    for (let i = 0; i < 5; i++) {
      const session = await stt.open({
        onPartial: (t: string, final: boolean) => {
          if (final) seen.push(t);
        },
        onEndpoint: () => undefined,
        onError: () => undefined,
      });
      await new Promise((r) => setTimeout(r, 600));
      session.close();
    }
    expect(seen).toEqual(['one', 'two', 'one', 'two', 'one']);
  });
});
