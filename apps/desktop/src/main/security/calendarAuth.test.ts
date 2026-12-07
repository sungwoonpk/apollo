import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db/connection';
import { migrate } from '../db/migrate';
import { createRepos, type Repos } from '../db/repos/index';
import { createCalendarAuth, CALENDAR_SCOPE } from './calendarAuth';
import { type SecretCodec } from './secrets';

/** I7.1: incremental calendar grant, stored apart from Gmail, revoked on disconnect. */
const codec: SecretCodec = {
  available: () => true,
  encrypt: (p) => `enc:${Buffer.from(p).toString('base64')}`,
  decrypt: (s) => Buffer.from(s.slice(4), 'base64').toString('utf8'),
};

let repos: Repos;
let authUrl: string;
let requests: Array<{ url: string; body: URLSearchParams }>;
let tokenReplies: Array<{ status: number; json: unknown }>;
let now: number;
let offline: boolean;

beforeEach(() => {
  const db = openDb(':memory:');
  migrate(db);
  repos = createRepos(db);
  authUrl = '';
  requests = [];
  tokenReplies = [];
  now = Date.now();
  offline = false;
});

const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
  if (offline) throw new Error('offline');
  requests.push({ url: String(input), body: new URLSearchParams(String(init?.body ?? '')) });
  const reply = tokenReplies.shift() ?? { status: 200, json: {} };
  return new Response(JSON.stringify(reply.json), { status: reply.status });
}) as typeof fetch;

function auth(over: { clientId?: string | null } = {}) {
  return createCalendarAuth({
    repos,
    codec,
    clientId: () => (over.clientId === undefined ? 'cid' : over.clientId),
    clientSecret: () => 'secret',
    fetchFn,
    now: () => now,
    openExternal: (url) => {
      authUrl = url;
      const q = new URL(url).searchParams;
      void fetch(`${q.get('redirect_uri')}?code=c&state=${q.get('state')}`).catch(() => undefined);
    },
  });
}

const granted = (scope = CALENDAR_SCOPE) => ({ status: 200, json: { access_token: 'at', refresh_token: 'rt', expires_in: 3600, scope } });

describe('connect', () => {
  it('asks for the calendar scope only and stores the grant encrypted, apart from Gmail', async () => {
    repos.oauth.upsert({ provider: 'google', address: 'me@example.com', tokenRef: 'oauth.google.tokens' });
    tokenReplies = [granted()];
    const a = auth();
    expect(await a.connect()).toBe(true);
    expect(new URL(authUrl).searchParams.get('scope')).toBe(CALENDAR_SCOPE);
    expect(a.isConnected()).toBe(true);
    const account = repos.oauth.get('google-calendar')!;
    expect(repos.settings.get(account.tokenRef)).toMatch(/^enc:/);
    expect(repos.oauth.get('google')?.tokenRef).toBe('oauth.google.tokens');
  });

  it('fails without a Google client, without opening a browser', async () => {
    expect(await auth({ clientId: null }).connect()).toBe(false);
    expect(authUrl).toBe('');
  });

  it('fails when the user unticks the calendar permission', async () => {
    tokenReplies = [granted('openid')];
    const a = auth();
    expect(await a.connect()).toBe(false);
    expect(a.isConnected()).toBe(false);
  });
});

describe('access token', () => {
  async function connected() {
    tokenReplies = [granted()];
    const a = auth();
    await a.connect();
    requests = [];
    return a;
  }

  it('is null before connecting', async () => {
    expect(await auth().getAccessToken()).toBeNull();
  });

  it('is reused until it is about to expire, then refreshed once and saved', async () => {
    const a = await connected();
    expect(await a.getAccessToken()).toBe('at');
    expect(requests).toHaveLength(0);
    now += 3600_000;
    tokenReplies = [{ status: 200, json: { access_token: 'at2', expires_in: 7200 } }]; // outlives the shifted clock
    expect(await a.getAccessToken()).toBe('at2');
    expect(await a.getAccessToken()).toBe('at2');
    expect(requests).toHaveLength(1);
    expect(requests[0]!.body.get('refresh_token')).toBe('rt');
  });

  it('flags re-auth when Google no longer honours the grant (H3)', async () => {
    const a = await connected();
    now += 3600_000;
    tokenReplies = [{ status: 400, json: { error: 'invalid_grant' } }];
    expect(await a.getAccessToken()).toBeNull();
    expect(a.needsReauth()).toBe(true);
  });

  it('does not flag re-auth for a server error', async () => {
    const a = await connected();
    now += 3600_000;
    tokenReplies = [{ status: 503, json: {} }];
    expect(await a.getAccessToken()).toBeNull();
    expect(a.needsReauth()).toBe(false);
  });
});

describe('revoke', () => {
  it('revokes the refresh token and forgets the grant, leaving Gmail alone', async () => {
    repos.oauth.upsert({ provider: 'google', address: 'me@example.com', tokenRef: 'oauth.google.tokens' });
    tokenReplies = [granted()];
    const a = auth();
    await a.connect();
    requests = [];
    await a.revoke();
    expect(requests.map((r) => [r.url, r.body.get('token')])).toEqual([['https://oauth2.googleapis.com/revoke', 'rt']]);
    expect(a.isConnected()).toBe(false);
    expect(repos.oauth.get('google')).not.toBeNull();
  });

  it('forgets the grant even when Google cannot be reached', async () => {
    tokenReplies = [granted()];
    const a = auth();
    await a.connect();
    offline = true;
    await a.revoke();
    expect(a.isConnected()).toBe(false);
  });
});
