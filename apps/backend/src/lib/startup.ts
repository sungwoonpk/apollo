import { randomBytes } from 'node:crypto';
import { createAnthropicProvider, createBraveProvider, createDeepgramProvider, type LlmProvider, type SearchProvider, type SttProvider } from './providers';

export interface StartupKeys {
  sessionSecret: Uint8Array;
  llm: LlmProvider;
  stt: SttProvider;
  search: SearchProvider;
  /** Variables a local run is doing without; what they power will not work. */
  missing: string[];
}

/**
 * A run without DATABASE_URL is a local run (accounts live in memory), and
 * signing in there needs no setup: provider keys may be absent and the session
 * secret is made up for the run. With a database it is a deployment, where a
 * missing variable stops the start instead of failing later in front of a user.
 */
export function readStartupKeys(env: Record<string, string | undefined>): StartupKeys {
  const local = !env['DATABASE_URL'];
  const missing: string[] = [];
  const read = (name: string): string | undefined => {
    const v = env[name];
    if (v) return v;
    if (!local) throw new Error(`missing required env ${name}`);
    missing.push(name);
    return undefined;
  };
  const unavailable = async (): Promise<never> => {
    throw new Error('provider not configured');
  };

  const secret = read('SESSION_SECRET');
  const anthropic = read('ANTHROPIC_API_KEY');
  const deepgram = read('DEEPGRAM_API_KEY');
  const deepgramProject = read('DEEPGRAM_PROJECT_ID');
  const brave = read('BRAVE_API_KEY');

  return {
    sessionSecret: secret ? new TextEncoder().encode(secret) : randomBytes(32),
    llm: anthropic ? createAnthropicProvider(anthropic) : { stream: unavailable },
    stt: deepgram && deepgramProject ? createDeepgramProvider(deepgram, deepgramProject) : { mintToken: unavailable },
    search: brave ? createBraveProvider(brave) : { search: unavailable },
    missing,
  };
}
