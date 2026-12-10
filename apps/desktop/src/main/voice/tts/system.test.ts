import { describe, expect, it } from 'vitest';
import { type TtsAdapter } from './adapter';
import { createSystemTts, systemTtsAvailable, withFallback } from './system';

async function collect(a: TtsAdapter, text: string): Promise<Buffer[]> {
  const out: Buffer[] = [];
  for await (const c of a.synthesize(text)) out.push(c);
  return out;
}

function fakes() {
  const calls: Array<{ file: string; args: string[]; input?: string; env?: Record<string, string> }> = [];
  const removed: string[] = [];
  return {
    calls,
    removed,
    deps: {
      run: (file: string, args: string[], opts: { input?: string; env?: Record<string, string> }) => {
        calls.push({ file, args, ...opts });
        return Promise.resolve();
      },
      tmpPath: () => '/tmp/x.wav',
      read: () => Promise.resolve(Buffer.from('RIFF-audio')),
      remove: (p: string) => {
        removed.push(p);
        return Promise.resolve();
      },
    },
  };
}

describe('system voice', () => {
  it('speaks with say on macOS, text on stdin, and removes the file', async () => {
    const f = fakes();
    const tts = createSystemTts({ platform: 'darwin', rate: () => 1.2, ...f.deps });
    const chunks = await collect(tts, '--version; rm -rf /');
    expect(chunks).toEqual([Buffer.from('RIFF-audio')]);
    expect(f.calls[0]?.file).toBe('/usr/bin/say');
    expect(f.calls[0]?.input).toBe('--version; rm -rf /');
    expect(f.calls[0]?.args).toContain('210'); // 175 wpm at rate 1.2
    expect(f.calls[0]?.args.join(' ')).not.toContain('rm -rf');
    expect(f.removed).toEqual(['/tmp/x.wav']);
  });

  it('speaks with System.Speech on Windows, text in the environment', async () => {
    const f = fakes();
    const tts = createSystemTts({ platform: 'win32', rate: () => 1.5, ...f.deps });
    await collect(tts, "it's 5 o'clock");
    expect(f.calls[0]?.file).toBe('powershell.exe');
    expect(f.calls[0]?.env?.['APOLLO_TTS_TEXT']).toBe("it's 5 o'clock");
    expect(f.calls[0]?.env?.['APOLLO_TTS_RATE']).toBe('5');
    expect(f.calls[0]?.args.join(' ')).not.toContain("5 o'clock");
  });

  it('is unavailable on other platforms and says so', async () => {
    expect(systemTtsAvailable('linux')).toBe(false);
    await expect(collect(createSystemTts({ platform: 'linux', ...fakes().deps }), 'hi')).rejects.toThrow(/not available/);
  });

  it('removes the file even when the program fails', async () => {
    const f = fakes();
    const tts = createSystemTts({ platform: 'darwin', ...f.deps, run: () => Promise.reject(new Error('boom')) });
    await expect(collect(tts, 'hi')).rejects.toThrow('boom');
    expect(f.removed).toEqual(['/tmp/x.wav']);
  });
});

describe('withFallback', () => {
  const good = (label: string): TtsAdapter => ({
    synthesize: async function* () {
      yield Buffer.from(label);
    },
  });
  const failing: TtsAdapter = {
    // eslint-disable-next-line require-yield
    synthesize: async function* () {
      throw new Error('offline');
    },
  };
  const hanging: TtsAdapter = {
    synthesize: async function* () {
      await new Promise(() => undefined);
      yield Buffer.alloc(0);
    },
  };

  it('uses the first adapter when it works', async () => {
    expect(await collect(withFallback(good('a'), good('b'), { firstChunkTimeoutMs: 50 }), 'x')).toEqual([Buffer.from('a')]);
  });
  it('falls back when the first adapter throws', async () => {
    expect(await collect(withFallback(failing, good('b'), { firstChunkTimeoutMs: 50 }), 'x')).toEqual([Buffer.from('b')]);
  });
  it('falls back when the first adapter sends nothing in time', async () => {
    expect(await collect(withFallback(hanging, good('b'), { firstChunkTimeoutMs: 20 }), 'x')).toEqual([Buffer.from('b')]);
  });
  it('does not switch voices in the middle of a sentence', async () => {
    const midway: TtsAdapter = {
      synthesize: async function* () {
        yield Buffer.from('1');
        throw new Error('dropped');
      },
    };
    await expect(collect(withFallback(midway, good('b'), { firstChunkTimeoutMs: 50 }), 'x')).rejects.toThrow('dropped');
  });
});
