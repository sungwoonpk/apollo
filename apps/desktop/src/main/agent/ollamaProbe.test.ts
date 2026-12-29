import { describe, expect, it } from 'vitest';
import { createOllamaProbe } from './ollamaProbe';

function tags(names: string[]): typeof fetch {
  return (async () => new Response(JSON.stringify({ models: names.map((name) => ({ name })) }))) as unknown as typeof fetch;
}

describe('finding a model in Ollama', () => {
  it('uses the model asked for when it is installed, with or without a tag', async () => {
    const probe = createOllamaProbe({ baseUrl: 'http://x', preferred: 'qwen2.5:7b', fetchFn: tags(['llama3.2:latest', 'qwen2.5:7b']) });
    expect(await probe.model()).toBe('qwen2.5:7b');
    const untagged = createOllamaProbe({ baseUrl: 'http://x', preferred: 'llama3.2', fetchFn: tags(['qwen2.5:7b', 'llama3.2:latest']) });
    expect(await untagged.model()).toBe('llama3.2:latest');
  });

  it('falls back to any installed model, and to none when there is none', async () => {
    expect(await createOllamaProbe({ baseUrl: 'http://x', preferred: 'qwen2.5:7b', fetchFn: tags(['llama3.2:latest']) }).model()).toBe('llama3.2:latest');
    expect(await createOllamaProbe({ baseUrl: 'http://x', fetchFn: tags([]) }).model()).toBeNull();
  });

  it('treats Ollama that is not running as no model', async () => {
    const off = (async () => Promise.reject(new TypeError('fetch failed'))) as unknown as typeof fetch;
    expect(await createOllamaProbe({ baseUrl: 'http://x', fetchFn: off }).model()).toBeNull();
  });

  it('asks again only after a few seconds', async () => {
    let t = 0;
    let asked = 0;
    const fetchFn = (async () => (asked++, new Response(JSON.stringify({ models: [{ name: 'm' }] })))) as unknown as typeof fetch;
    const probe = createOllamaProbe({ baseUrl: 'http://x', fetchFn, clock: () => t, cacheMs: 15_000 });
    await Promise.all([probe.model(), probe.model()]);
    t = 10_000;
    await probe.model();
    expect(asked).toBe(1);
    expect(probe.current()).toBe('m');
    t = 16_000;
    await probe.model();
    expect(asked).toBe(2);
  });
});
