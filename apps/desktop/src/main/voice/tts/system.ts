import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type TtsAdapter } from './adapter';

/**
 * Operating system voice: macOS `say`, Windows System.Speech. It runs on the
 * computer with no network and no key, so spoken replies work offline and in
 * demo mode. Each sentence is rendered to a short WAV file, read back and
 * removed. The text reaches the program on stdin or in the environment, never
 * on the command line, so it can never be read as an option or a script.
 */
export interface SystemTtsDeps {
  platform: NodeJS.Platform;
  /** 1 is normal speed. */
  rate?: () => number;
  run?: (file: string, args: string[], opts: { input?: string; env?: Record<string, string>; signal?: AbortSignal }) => Promise<void>;
  tmpPath?: () => string;
  read?: (path: string) => Promise<Buffer>;
  remove?: (path: string) => Promise<void>;
}

export function systemTtsAvailable(platform: NodeJS.Platform): boolean {
  return platform === 'darwin' || platform === 'win32';
}

const WINDOWS_SCRIPT =
  'Add-Type -AssemblyName System.Speech;' +
  '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer;' +
  '$s.Rate = [int]$env:APOLLO_TTS_RATE;' +
  '$s.SetOutputToWaveFile($env:APOLLO_TTS_OUT);' +
  '$s.Speak($env:APOLLO_TTS_TEXT);' +
  '$s.Dispose()';

const defaultRun: NonNullable<SystemTtsDeps['run']> = (file, args, opts) =>
  new Promise((resolve, reject) => {
    const child = spawn(file, args, {
      env: { ...process.env, ...opts.env },
      timeout: 20_000,
      windowsHide: true,
      stdio: ['pipe', 'ignore', 'ignore'],
      ...(opts.signal ? { signal: opts.signal } : {}),
    });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${file} exited with code ${code}`))));
    // The program may exit before it reads everything; that is reported by its exit code.
    child.stdin?.on('error', () => undefined);
    child.stdin?.end(opts.input ?? '');
  });

export function createSystemTts(deps: SystemTtsDeps): TtsAdapter {
  const run = deps.run ?? defaultRun;
  const tmpPath = deps.tmpPath ?? ((): string => join(tmpdir(), `apollo-tts-${randomUUID()}.wav`));
  const read = deps.read ?? ((p: string): Promise<Buffer> => readFile(p));
  const remove = deps.remove ?? ((p: string): Promise<void> => rm(p, { force: true }));

  return {
    async *synthesize(text: string, signal?: AbortSignal): AsyncIterable<Buffer> {
      if (!systemTtsAvailable(deps.platform)) throw new Error('system voice is not available on this platform');
      const out = tmpPath();
      const rate = deps.rate?.() ?? 1;
      try {
        if (deps.platform === 'darwin') {
          // Words per minute; 175 is the system default.
          await run('/usr/bin/say', ['-r', String(Math.round(175 * rate)), '-o', out, '--file-format=WAVE', '--data-format=LEI16@22050', '-f', '-'], {
            input: text,
            ...(signal ? { signal } : {}),
          });
        } else {
          await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', WINDOWS_SCRIPT], {
            env: { APOLLO_TTS_TEXT: text, APOLLO_TTS_OUT: out, APOLLO_TTS_RATE: String(Math.max(-10, Math.min(10, Math.round((rate - 1) * 10)))) },
            ...(signal ? { signal } : {}),
          });
        }
        if (signal?.aborted) return;
        yield await read(out);
      } finally {
        await remove(out).catch(() => undefined);
      }
    },
  };
}

/**
 * Tries the first adapter and, if it fails or sends nothing within the
 * deadline, speaks the sentence with the second. Once the first adapter has
 * started sending audio it is never abandoned mid sentence.
 */
export function withFallback(
  primary: TtsAdapter,
  fallback: TtsAdapter,
  opts: { firstChunkTimeoutMs: number; log?: (m: string) => void },
): TtsAdapter {
  return {
    async *synthesize(text: string, signal?: AbortSignal): AsyncIterable<Buffer> {
      const it = primary.synthesize(text, signal)[Symbol.asyncIterator]();
      let first: IteratorResult<Buffer> | null = null;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        first = await Promise.race([
          it.next(),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('no audio before the deadline')), opts.firstChunkTimeoutMs);
          }),
        ]);
      } catch (e) {
        opts.log?.(`tts primary failed, using the system voice: ${e instanceof Error ? e.message : String(e)}`);
        void it.return?.();
      } finally {
        if (timer) clearTimeout(timer);
      }
      if (first === null) {
        if (signal?.aborted) return;
        yield* fallback.synthesize(text, signal);
        return;
      }
      if (first.done) return;
      yield first.value;
      for (let next = await it.next(); !next.done; next = await it.next()) yield next.value;
    },
  };
}
