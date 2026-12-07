import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The backend accepts a refresh token once and treats a second use as theft,
 * so the client must never send the same one twice.
 */
const KEY = 'apollo.web.session.v1';
const USER = { id: 'usr_1', name: 'Sam', email: 'sam@example.com', plan: 'free' };

let sent: string[];
let storage: Map<string, string>;

/** Each import is a separate browser tab: own memory, shared storage and locks. */
async function openTab() {
  vi.resetModules();
  return import('./api');
}

beforeEach(() => {
  sent = [];
  storage = new Map([[KEY, JSON.stringify({ refreshToken: 'refresh-0', user: USER })]]);
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, v),
    removeItem: (k: string) => void storage.delete(k),
  });
  let queue: Promise<unknown> = Promise.resolve();
  vi.stubGlobal('navigator', {
    locks: {
      request: (_name: string, task: () => Promise<unknown>) => {
        const turn = queue.then(task);
        queue = turn.catch(() => undefined);
        return turn;
      },
    },
  });
  let current = 0;
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    const { refreshToken } = JSON.parse(init.body) as { refreshToken: string };
    sent.push(refreshToken);
    if (refreshToken !== `refresh-${current}`) return new Response('{}', { status: 401 });
    current += 1;
    return new Response(JSON.stringify({ accessToken: `access-${current}`, refreshToken: `refresh-${current}`, expiresIn: 900, user: USER }));
  });
});

afterEach(() => vi.unstubAllGlobals());

describe('web token refresh', () => {
  it('shares one refresh between concurrent callers', async () => {
    const tab = await openTab();
    const tokens = await Promise.all([tab.getAccessToken(), tab.getAccessToken(), tab.getAccessToken()]);
    expect(tokens).toEqual(['access-1', 'access-1', 'access-1']);
    expect(sent).toEqual(['refresh-0']);
  });

  it('takes turns between tabs, so the second sends the token the first stored', async () => {
    const [one, two] = [await openTab(), await openTab()];
    expect(await Promise.all([one.getAccessToken(), two.getAccessToken()])).toEqual(['access-1', 'access-2']);
    expect(sent).toEqual(['refresh-0', 'refresh-1']);
    expect(one.loadSession()?.refreshToken).toBe('refresh-2');
  });
});
