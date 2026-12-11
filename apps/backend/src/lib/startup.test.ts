import { describe, expect, it } from 'vitest';
import { readStartupKeys } from './startup';

const all = {
  SESSION_SECRET: 'a-session-secret-of-at-least-32-bytes',
  ANTHROPIC_API_KEY: 'a',
  DEEPGRAM_API_KEY: 'b',
  DEEPGRAM_PROJECT_ID: 'c',
  BRAVE_API_KEY: 'd',
};

describe('readStartupKeys', () => {
  it('starts a local run with nothing set', async () => {
    const keys = readStartupKeys({});
    expect(keys.sessionSecret).toHaveLength(32);
    expect(keys.missing).toEqual(Object.keys(all));
    await expect(keys.stt.mintToken()).rejects.toThrow('not configured');
    await expect(keys.search.search('x')).rejects.toThrow('not configured');
    await expect(keys.llm.stream({} as never, () => {})).rejects.toThrow('not configured');
  });

  it('makes a different session secret each run', () => {
    expect(readStartupKeys({}).sessionSecret).not.toEqual(readStartupKeys({}).sessionSecret);
  });

  it('refuses to start a deployment with a variable missing', () => {
    for (const name of Object.keys(all)) {
      const env = { ...all, DATABASE_URL: 'postgres://db', [name]: '' };
      expect(() => readStartupKeys(env)).toThrow(`missing required env ${name}`);
    }
  });

  it('starts a deployment that has everything', () => {
    expect(readStartupKeys({ ...all, DATABASE_URL: 'postgres://db' }).missing).toEqual([]);
  });
});
