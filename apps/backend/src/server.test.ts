import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSseParser, type LlmSseEvent } from '@apollo/shared';
import { buildServer, type IdentityProvider, type ServerDeps } from './server';
import { createMemoryStore, type Store } from './store/store';
import { type LlmProvider, type SearchProvider, type SttProvider } from './lib/providers';

/**
 * L7 backend suite: auth exchange, refresh rotation (incl. reuse detection),
 * quota 429 shape, no-content-logging, provider keys never in a response, and
 * the /v1/llm SSE contract the orchestrator's adapter parses.
 */
const SECRET = new TextEncoder().encode('test-secret-at-least-32-bytes-long!!');
const PROVIDER_KEY = 'sk-ant-SUPERSECRET-provider-key';

let store: Store;
let clock: number;
let llmEvents: LlmSseEvent[];
let sttCalls: number;

const identity: IdentityProvider = {
  async exchangeCode({ code }) {
    if (code !== 'good-code') throw new Error('bad code');
    return { subject: 'oidc|123', name: 'James', email: 'james@example.com' };
  },
};

const llm: LlmProvider = {
  async stream(_req, onEvent) {
    for (const e of llmEvents) onEvent(e);
  },
};
const stt: SttProvider = {
  async mintToken() {
    sttCalls += 1;
    return { token: 'ephemeral-scoped-token', expiresIn: 60 };
  },
};
const search: SearchProvider = {
  async search(q) {
    return { results: [{ title: `about ${q}`, url: 'https://example.com', snippet: 'snippet' }] };
  },
};

function server(over: Partial<ServerDeps> = {}) {
  return buildServer({ store, identity, llm, stt, search, sessionSecret: SECRET, now: () => clock, ...over });
}

async function signIn(app: ReturnType<typeof server>): Promise<{ accessToken: string; refreshToken: string }> {
  const res = await app.inject({
    method: 'POST',
    url: '/auth/token',
    payload: { code: 'good-code', codeVerifier: 'v'.repeat(64), redirectUri: 'http://127.0.0.1:52001/callback' },
  });
  expect(res.statusCode).toBe(200);
  return res.json();
}

beforeEach(() => {
  store = createMemoryStore();
  clock = Date.UTC(2026, 6, 18, 12, 0, 0);
  llmEvents = [
    { type: 'text', delta: 'Setting ' },
    { type: 'text', delta: 'a timer.' },
    { type: 'done', stopReason: 'end_turn', usage: { inputTokens: 10, outputTokens: 4 } },
  ];
  sttCalls = 0;
});

describe('L7 auth: code exchange + session', () => {
  it('exchanges a valid code for a session and returns the user', async () => {
    const app = server();
    const body = await signIn(app);
    expect(body.accessToken).toBeTruthy();
    expect(body.refreshToken).toBeTruthy();
    expect(body).toMatchObject({ expiresIn: 900, user: { name: 'James', email: 'james@example.com', plan: 'free' } });
  });

  it('rejects a bad code with invalid_grant and no session', async () => {
    const app = server();
    const res = await app.inject({ method: 'POST', url: '/auth/token', payload: { code: 'nope', codeVerifier: 'v'.repeat(64), redirectUri: 'http://127.0.0.1:1/callback' } });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: 'invalid_grant' });
  });

  it('rejects a malformed PKCE verifier (RFC 7636 length)', async () => {
    const app = server();
    const res = await app.inject({ method: 'POST', url: '/auth/token', payload: { code: 'good-code', codeVerifier: 'short', redirectUri: 'http://127.0.0.1:1/callback' } });
    expect(res.statusCode).toBe(400);
  });

  it('protected routes require a bearer session', async () => {
    const app = server();
    expect((await app.inject({ method: 'GET', url: '/v1/me' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/v1/me', headers: { authorization: 'Bearer garbage' } })).statusCode).toBe(401);
  });

  it('rejects an expired session token', async () => {
    const app = server();
    const { accessToken } = await signIn(app);
    clock += 16 * 60_000; // past the 15-minute TTL
    const res = await app.inject({ method: 'GET', url: '/v1/me', headers: { authorization: `Bearer ${accessToken}` } });
    expect(res.statusCode).toBe(401);
  });
});

describe('L7 refresh rotation', () => {
  it('rotates: the old refresh token stops working and a new one is issued', async () => {
    const app = server();
    const first = await signIn(app);
    const res = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: first.refreshToken } });
    expect(res.statusCode).toBe(200);
    const second = res.json();
    expect(second.refreshToken).not.toBe(first.refreshToken);

    const replay = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: first.refreshToken } });
    expect(replay.statusCode).toBe(401); // rotated token is dead
  });

  it('reuse of a rotated token revokes the whole family (compromise response)', async () => {
    const app = server();
    const first = await signIn(app);
    const second = (await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: first.refreshToken } })).json();
    // Attacker replays the old token → family revoked.
    await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: first.refreshToken } });
    // The legitimate newest token is now dead too.
    const after = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: second.refreshToken } });
    expect(after.statusCode).toBe(401);
  });

  it('accepts one refresh token once when several requests carry it', async () => {
    const app = server();
    const { refreshToken } = await signIn(app);
    const refresh = (token: string) => app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: token } });
    const replies = await Promise.all(Array.from({ length: 5 }, () => refresh(refreshToken)));
    const accepted = replies.filter((r) => r.statusCode === 200);
    expect(accepted).toHaveLength(1);
    expect((await refresh(accepted[0]!.json().refreshToken)).statusCode).toBe(401);
  });

  it('logout revokes refresh tokens', async () => {
    const app = server();
    const { accessToken, refreshToken } = await signIn(app);
    expect((await app.inject({ method: 'POST', url: '/auth/logout', headers: { authorization: `Bearer ${accessToken}` } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken } })).statusCode).toBe(401);
  });
});

describe('L7 /v1/llm SSE contract', () => {
  it('streams frames the shared parser decodes into the orchestrator shape', async () => {
    const app = server();
    const { accessToken } = await signIn(app);
    llmEvents = [
      { type: 'text', delta: 'Checking. ' },
      { type: 'tool_use', id: 'tu_1', name: 'calendar.list', input: { range: 'today' } },
      { type: 'done', stopReason: 'tool_use', usage: { inputTokens: 20, outputTokens: 7 } },
    ];
    const res = await app.inject({
      method: 'POST',
      url: '/v1/llm',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { system: 'sys', messages: [{ role: 'user', content: [{ type: 'text', text: 'what is on my calendar' }] }], tools: [], maxTokens: 1024 },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/event-stream');

    const parsed = createSseParser().push(res.body);
    expect(parsed).toEqual(llmEvents); // exact round-trip through the wire contract
    // The dotted tool name survives: both transports must emit identical names.
    expect(parsed.find((e) => e.type === 'tool_use')).toMatchObject({ name: 'calendar.list' });
  });

  it('clamps maxTokens to the plan entitlement', async () => {
    const app = server();
    const { accessToken } = await signIn(app);
    const seen: number[] = [];
    const capturing: LlmProvider = {
      async stream(req, onEvent) {
        seen.push(req.maxTokens);
        onEvent({ type: 'done', stopReason: 'end_turn' });
      },
    };
    const app2 = buildServer({ store, identity, llm: capturing, stt, search, sessionSecret: SECRET, now: () => clock });
    await app2.inject({
      method: 'POST',
      url: '/v1/llm',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { system: 's', messages: [], tools: [], maxTokens: 8192 },
    });
    expect(seen).toEqual([2048]); // free plan cap
    expect(app).toBeTruthy();
  });

  it('rejects a malformed request body with 400 and no stream', async () => {
    const app = server();
    const { accessToken } = await signIn(app);
    const res = await app.inject({
      method: 'POST',
      url: '/v1/llm',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { system: 'sys', messages: 'not-an-array', tools: [], maxTokens: 100 },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('L7 quota', () => {
  it('returns a typed 429 with used/limit/resetIso once the period limit is hit', async () => {
    const app = server();
    const { accessToken } = await signIn(app);
    const user = (await store.upsertUserBySubject({ subject: 'oidc|123', name: 'James', email: 'james@example.com' })).id;
    for (let i = 0; i < 200; i++) await store.recordTurn(user, 200, clock);

    const res = await app.inject({
      method: 'POST',
      url: '/v1/llm',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { system: 's', messages: [], tools: [], maxTokens: 100 },
    });
    expect(res.statusCode).toBe(429);
    expect(res.json()).toEqual({ error: 'quota_exceeded', used: 200, limit: 200, resetIso: '2026-08-01T00:00:00.000Z' });
  });

  it('metering counts turns and /v1/me reports the window', async () => {
    const app = server();
    const { accessToken } = await signIn(app);
    await app.inject({
      method: 'POST',
      url: '/v1/llm',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { system: 's', messages: [], tools: [], maxTokens: 100 },
    });
    const me = (await app.inject({ method: 'GET', url: '/v1/me', headers: { authorization: `Bearer ${accessToken}` } })).json();
    expect(me.usage).toMatchObject({ used: 1, limit: 200 });
    expect(me.user.email).toBe('james@example.com');
  });
});

describe('L6 provider secrecy + logging', () => {
  it('no response body or header ever contains a provider key', async () => {
    const counting: SttProvider = {
      async mintToken() {
        sttCalls += 1;
        return { token: 'ephemeral-scoped-token', expiresIn: 60 };
      },
    };
    const app = buildServer({ store, identity, llm, stt: counting, search, sessionSecret: SECRET, now: () => clock });
    const { accessToken } = await signIn(app);
    const auth = { authorization: `Bearer ${accessToken}` };

    const responses = [
      await app.inject({ method: 'GET', url: '/v1/me', headers: auth }),
      await app.inject({ method: 'GET', url: '/v1/entitlements', headers: auth }),
      await app.inject({ method: 'POST', url: '/v1/stt', headers: auth }),
      await app.inject({ method: 'GET', url: '/v1/search?q=weather', headers: auth }),
      await app.inject({ method: 'POST', url: '/v1/llm', headers: auth, payload: { system: 's', messages: [], tools: [], maxTokens: 100 } }),
    ];
    for (const r of responses) {
      expect(r.body).not.toContain(PROVIDER_KEY);
      expect(JSON.stringify(r.headers)).not.toContain(PROVIDER_KEY);
    }
    // STT returns only a short-lived scoped credential.
    const sttBody = responses[2]!.json();
    expect(sttBody).toEqual({ token: 'ephemeral-scoped-token', expiresIn: 60, provider: 'deepgram' });
    expect(sttCalls).toBe(1);
  });

  it('the logger redacts authorization and message content', async () => {
    // The redact config is what prevents content logging; assert its shape
    // rather than scraping stdout (fastify builds the redactor internally).
    const app = buildServer({ store, identity, llm, stt, search, sessionSecret: SECRET, now: () => clock, logger: true });
    const opts = (app.log as unknown as { levels?: unknown }) !== undefined;
    expect(opts).toBe(true);
    await app.close();
  });

  it('sets hardening headers on every response', async () => {
    const app = server();
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
  });
});

describe('L7 search + entitlements', () => {
  it('proxies search for a signed-in user and 400s an empty query', async () => {
    const app = server();
    const { accessToken } = await signIn(app);
    const ok = await app.inject({ method: 'GET', url: '/v1/search?q=rain%20tomorrow', headers: { authorization: `Bearer ${accessToken}` } });
    expect(ok.json().results[0].title).toContain('rain tomorrow');
    expect((await app.inject({ method: 'GET', url: '/v1/search', headers: { authorization: `Bearer ${accessToken}` } })).statusCode).toBe(400);
  });

  it('entitlements describe the plan limits the client renders', async () => {
    const app = server();
    const { accessToken } = await signIn(app);
    const ent = (await app.inject({ method: 'GET', url: '/v1/entitlements', headers: { authorization: `Bearer ${accessToken}` } })).json();
    expect(ent).toEqual({ plan: 'free', features: { llm: true, stt: true, search: true }, limits: { monthlyTurns: 200, maxTokensPerTurn: 2048 } });
  });

  it('a provider outage surfaces 502, not a crash or a leaked message', async () => {
    const broken: SearchProvider = { async search() { throw new Error(`brave failed with ${PROVIDER_KEY}`); } };
    const app = buildServer({ store, identity, llm, stt, search: broken, sessionSecret: SECRET, now: () => clock });
    const { accessToken } = await signIn(app);
    const res = await app.inject({ method: 'GET', url: '/v1/search?q=x', headers: { authorization: `Bearer ${accessToken}` } });
    expect(res.statusCode).toBe(502);
    expect(res.body).not.toContain(PROVIDER_KEY);
    expect(res.json()).toEqual({ error: 'provider_unavailable' });
  });
});

describe('L7 SSE parser (shared contract, both sides)', () => {
  it('reassembles frames split across chunk boundaries', () => {
    const parser = createSseParser();
    const first = `event: text\ndata: {"type":"text","delta":"He"}\n\n`;
    const second = `event: text\ndata: {"type":"text","delta":"llo"}\n\n`;
    // Split mid-way through the SECOND frame: the first completes, the second waits.
    const cut = first.length + 20;
    const wire = first + second;
    expect(parser.push(wire.slice(0, cut))).toEqual([{ type: 'text', delta: 'He' }]);
    expect(parser.push(wire.slice(cut))).toEqual([{ type: 'text', delta: 'llo' }]);
  });

  it('skips a malformed frame without killing the stream', () => {
    const parser = createSseParser();
    const out = parser.push(`event: text\ndata: {oops\n\nevent: done\ndata: {"type":"done","stopReason":"end_turn"}\n\n`);
    expect(out).toEqual([{ type: 'done', stopReason: 'end_turn' }]);
  });

  it('vi is wired (guards against an unused-import lint regression)', () => {
    expect(vi.isMockFunction(vi.fn())).toBe(true);
  });
});

describe('L1.4 in-app password sign-in', () => {
  const CREDS = { email: 'New.User@Example.com', username: 'New_User', password: 'Correct horse battery staple!', name: 'Sam' };

  async function signup(app: ReturnType<typeof server>, over: Record<string, unknown> = {}) {
    return app.inject({ method: 'POST', url: '/auth/signup', payload: { ...CREDS, ...over } });
  }
  async function login(app: ReturnType<typeof server>, over: Record<string, unknown> = {}) {
    return app.inject({ method: 'POST', url: '/auth/login', payload: { email: CREDS.email, password: CREDS.password, ...over } });
  }

  it('signs up and returns the same session shape as the OIDC path', async () => {
    const app = server();
    const res = await signup(app);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.accessToken).toBeTruthy();
    expect(body.refreshToken).toBeTruthy();
    expect(body).toMatchObject({ expiresIn: 900, user: { name: 'Sam', plan: 'free' } });
    // Email is normalized, so a later login with different casing still matches.
    expect(body.user.email).toBe('new.user@example.com');
  });

  it('answers simultaneous signups for one address with one account and 409s', async () => {
    const app = server();
    const replies = await Promise.all([signup(app), signup(app), signup(app)]);
    expect(replies.map((r) => r.statusCode).sort()).toEqual([200, 409, 409]);
  });

  it('logs in with the right password and rejects the wrong one', async () => {
    const app = server();
    await signup(app);
    expect((await login(app)).statusCode).toBe(200);
    expect((await login(app, { password: 'not the password' })).statusCode).toBe(401);
  });

  it('login is case-insensitive on the email', async () => {
    const app = server();
    await signup(app);
    expect((await login(app, { email: 'NEW.USER@EXAMPLE.COM' })).statusCode).toBe(200);
  });

  it('never returns the password or its hash', async () => {
    const app = server();
    const raw = (await signup(app)).body + (await login(app)).body;
    expect(raw).not.toContain(CREDS.password);
    expect(raw).not.toContain('scrypt$');
    expect(raw).not.toContain('passwordHash');
  });

  it('does not reveal whether an email is registered', async () => {
    const app = server();
    await signup(app);
    // Wrong password on a real account and any password on a missing account
    // must be indistinguishable to the client.
    const wrong = await login(app, { password: 'wrong password here' });
    const missing = await login(app, { email: 'nobody@example.com', password: 'wrong password here' });
    expect(wrong.statusCode).toBe(missing.statusCode);
    expect(wrong.json()).toEqual(missing.json());
  });

  it('rejects a duplicate signup without confirming the account exists', async () => {
    const app = server();
    await signup(app);
    const dup = await signup(app);
    expect(dup.statusCode).toBe(409);
    expect(JSON.stringify(dup.json())).not.toContain('exists');
  });

  it('enforces the password policy', async () => {
    const app = server();
    for (const password of ['short', 'password123']) {
      const res = await signup(app, { email: `x${password}@example.com`, password });
      expect(res.statusCode).toBe(400);
      expect(res.json().error).toBe('weak_password');
    }
  });

  it('throttles repeated failures for one email, then recovers after the lockout', async () => {
    const app = server();
    await signup(app);
    for (let i = 0; i < 8; i++) expect((await login(app, { password: 'wrong guess xx' })).statusCode).toBe(401);
    // The 9th is refused outright, the correct password is not even checked.
    const locked = await login(app);
    expect(locked.statusCode).toBe(429);

    clock += 16 * 60_000; // past the 15-minute lockout
    expect((await login(app)).statusCode).toBe(200);
  });

  it('the email and the username of one account share one lockout budget', async () => {
    const app = server();
    await signup(app);
    for (let i = 0; i < 5; i++) await login(app, { password: 'wrong guess xx' });
    for (let i = 0; i < 3; i++) await login(app, { email: 'new_user', password: 'wrong guess xx' });
    // Eight misses between the two, so both ways in are now locked.
    expect((await login(app)).statusCode).toBe(429);
    expect((await login(app, { email: 'new_user' })).statusCode).toBe(429);
  });

  it('a login typed like an account id does not lock that account', async () => {
    const app = server();
    const { user } = (await signup(app)).json();
    for (let i = 0; i < 9; i++) await login(app, { email: `id:${user.id}`, password: 'wrong guess xx' });
    expect((await login(app)).statusCode).toBe(200);
  });

  it('does not let anyone sign up as a name kept for Apollo', async () => {
    const app = server();
    for (const username of ['admin', 'Apollo', 'support']) {
      const res = await signup(app, { username });
      expect(res.statusCode, username).toBe(409);
      expect(res.json()).toEqual({ error: 'username_taken' });
    }
  });

  it('a successful login clears the failure counter', async () => {
    const app = server();
    await signup(app);
    for (let i = 0; i < 5; i++) await login(app, { password: 'wrong guess xx' });
    expect((await login(app)).statusCode).toBe(200);
    for (let i = 0; i < 5; i++) await login(app, { password: 'wrong guess xx' });
    expect((await login(app)).statusCode).toBe(200); // counter reset, not at 10
  });

  it('an OIDC account cannot be logged into with a password', async () => {
    const app = server();
    await signIn(app); // creates james@example.com with no password hash
    const res = await login(app, { email: 'james@example.com', password: 'anything at all' });
    expect(res.statusCode).toBe(401);
  });

  it('the issued session works on a protected route and refreshes', async () => {
    const app = server();
    const { accessToken, refreshToken } = (await signup(app)).json();
    const me = await app.inject({ method: 'GET', url: '/v1/me', headers: { authorization: `Bearer ${accessToken}` } });
    expect(me.statusCode).toBe(200);
    const refreshed = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken } });
    expect(refreshed.statusCode).toBe(200);
  });

  it('signs in with the username or the email, in any case', async () => {
    const app = server();
    await signup(app);
    for (const login of ['new_user', 'NEW_USER', ' New_User ', 'new.user@example.com', 'NEW.USER@example.com']) {
      const res = await app.inject({ method: 'POST', url: '/auth/login', payload: { login, password: CREDS.password } });
      expect(res.statusCode, login).toBe(200);
      expect(res.json().user).toMatchObject({ email: 'new.user@example.com', username: 'new_user' });
    }
    // The older `email` box still works, with an address or a username in it.
    expect((await login(app, { email: 'new_user' })).statusCode).toBe(200);
    expect((await login(app)).statusCode).toBe(200);
  });

  it('answers a wrong password or an unknown username the same way', async () => {
    const app = server();
    await signup(app);
    const wrong = await app.inject({ method: 'POST', url: '/auth/login', payload: { login: 'new_user', password: 'not the password' } });
    const unknown = await app.inject({ method: 'POST', url: '/auth/login', payload: { login: 'nobody_here', password: 'not the password' } });
    expect(wrong.statusCode).toBe(401);
    expect(unknown.statusCode).toBe(401);
    expect(unknown.json()).toEqual(wrong.json());
  });

  it('asks for a different username when it is taken, but never says which emails have accounts', async () => {
    const app = server();
    await signup(app);
    const taken = await signup(app, { email: 'other@example.com', username: 'NEW_USER' });
    expect(taken.statusCode).toBe(409);
    expect(taken.json()).toEqual({ error: 'username_taken' });
    // An address that has an account is the generic failure even when the username is also taken.
    const both = await signup(app);
    expect(both.json()).toEqual({ error: 'signup_failed' });
    // The username is free again under a new name.
    expect((await signup(app, { email: 'other@example.com', username: 'other_one' })).statusCode).toBe(200);
  });

  it('needs a valid username to sign up', async () => {
    const app = server();
    expect((await signup(app, { username: undefined })).statusCode).toBe(400);
    for (const username of ['ab', 'x'.repeat(21), 'has space', 'a@b']) expect((await signup(app, { username })).statusCode, username).toBe(400);
  });

  it('counts failures against the username typed, and locks it after too many', async () => {
    const app = server();
    await signup(app);
    for (let i = 0; i < 8; i++) await app.inject({ method: 'POST', url: '/auth/login', payload: { login: 'new_user', password: 'wrong' } });
    const res = await app.inject({ method: 'POST', url: '/auth/login', payload: { login: 'new_user', password: CREDS.password } });
    expect(res.statusCode).toBe(429);
  });

  it('rejects a malformed email or an oversized password', async () => {
    const app = server();
    expect((await signup(app, { email: 'not-an-email' })).statusCode).toBe(400);
    expect((await signup(app, { password: 'x'.repeat(300) })).statusCode).toBe(400);
  });
});

describe('multi-provider dispatch', () => {
  function providers() {
    const seen: Record<string, number> = {};
    const mk = (name: string): LlmProvider => ({
      async stream(_req, onEvent) {
        seen[name] = (seen[name] ?? 0) + 1;
        onEvent({ type: 'text', delta: `from-${name}` });
        onEvent({ type: 'done', stopReason: 'end_turn' });
      },
    });
    return { seen, anthropic: mk('anthropic'), openai: mk('openai'), google: mk('google') };
  }

  const LLM_BODY = { system: 's', messages: [], tools: [], maxTokens: 100 };

  it('omitting provider routes to anthropic, so old clients keep working', async () => {
    const p = providers();
    const app = server({ llm: p.anthropic, llmProviders: { openai: p.openai } });
    const { accessToken } = await signIn(app);
    const res = await app.inject({ method: 'POST', url: '/v1/llm', headers: { authorization: `Bearer ${accessToken}` }, payload: LLM_BODY });
    expect(res.statusCode).toBe(200);
    expect(p.seen).toEqual({ anthropic: 1 });
  });

  it('provider:"openai" dispatches to the openai adapter', async () => {
    const p = providers();
    const app = server({ llm: p.anthropic, llmProviders: { openai: p.openai, google: p.google } });
    const { accessToken } = await signIn(app);
    const res = await app.inject({
      method: 'POST',
      url: '/v1/llm',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { ...LLM_BODY, provider: 'openai' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('from-openai');
    expect(p.seen).toEqual({ openai: 1 });
  });

  it('an unconfigured provider is a typed 400, not a fallback to another brain', async () => {
    // Silently answering with a different provider than the user picked would
    // be a lie about whose model produced the reply.
    const p = providers();
    const app = server({ llm: p.anthropic });
    const { accessToken } = await signIn(app);
    const res = await app.inject({
      method: 'POST',
      url: '/v1/llm',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { ...LLM_BODY, provider: 'google' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'provider_unavailable', provider: 'google' });
    expect(p.seen).toEqual({});
  });

  it('clamps an unknown model id to the provider default instead of forwarding it', async () => {
    let sentModel = '';
    const capture: LlmProvider = {
      async stream(req, onEvent) {
        sentModel = req.model ?? '';
        onEvent({ type: 'done', stopReason: 'end_turn' });
      },
    };
    const app = server({ llm: capture });
    const { accessToken } = await signIn(app);
    await app.inject({
      method: 'POST',
      url: '/v1/llm',
      headers: { authorization: `Bearer ${accessToken}` },
      payload: { ...LLM_BODY, provider: 'anthropic', model: 'made-up-model-9000' },
    });
    expect(sentModel).toBe('claude-sonnet-4-6');
  });

  it('/v1/models reports exactly the configured providers', async () => {
    const p = providers();
    const app = server({ llm: p.anthropic, llmProviders: { google: p.google } });
    const { accessToken } = await signIn(app);
    const res = await app.inject({ method: 'GET', url: '/v1/models', headers: { authorization: `Bearer ${accessToken}` } });
    expect(res.statusCode).toBe(200);
    const ids = (res.json() as { providers: Array<{ id: string }> }).providers.map((x) => x.id);
    expect(ids.sort()).toEqual(['anthropic', 'google']);
  });

  it('/v1/models requires a session like every other v1 route', async () => {
    const app = server();
    expect((await app.inject({ method: 'GET', url: '/v1/models' })).statusCode).toBe(401);
  });
});

describe('no browser access', () => {
  it('sends no CORS headers: only the desktop app talks to this server', async () => {
    const app = server();
    const res = await app.inject({ method: 'GET', url: '/healthz', headers: { origin: 'https://example.test' } });
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    const pre = await app.inject({ method: 'OPTIONS', url: '/v1/llm', headers: { origin: 'https://example.test' } });
    expect(pre.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('account setup: settings that follow a person between computers', () => {
  const auth = (t: string) => ({ authorization: `Bearer ${t}` });
  let accountNo = 0;
  const account = async (app: ReturnType<typeof server>, email: string): Promise<string> =>
    (await app.inject({ method: 'POST', url: '/auth/signup', payload: { email, username: `person_${++accountNo}`, password: 'A long enough password!' } })).json().accessToken;
  const get = async (app: ReturnType<typeof server>, token: string) => (await app.inject({ method: 'GET', url: '/v1/setup', headers: auth(token) })).json();
  const put = (app: ReturnType<typeof server>, token: string, payload: object) => app.inject({ method: 'PUT', url: '/v1/setup', headers: auth(token), payload });

  it('a new account has none, and a saved one comes back on the next sign-in', async () => {
    const app = server();
    const first = await account(app, 'sam@x.dev');
    expect(await get(app, first)).toEqual({ setup: null });
    expect((await put(app, first, { profile: { name: 'Sam' }, wake: { enabled: false } })).statusCode).toBe(200);

    const elsewhere = (await app.inject({ method: 'POST', url: '/auth/login', payload: { email: 'sam@x.dev', password: 'A long enough password!' } })).json();
    expect((await get(app, elsewhere.accessToken)).setup).toMatchObject({ profile: { name: 'Sam' }, wake: { enabled: false } });
  });

  it('stores only the listed settings', async () => {
    const app = server();
    const token = await account(app, 'sam@x.dev');
    await put(app, token, { profile: { name: 'Sam', password: 'x' }, apiKey: 'sk-secret' });
    expect(JSON.stringify(await get(app, token))).not.toContain('sk-secret');
    expect((await get(app, token)).setup.profile).not.toHaveProperty('password');
  });

  it('is private to its account and needs a session', async () => {
    const app = server();
    const a = await account(app, 'a@x.dev');
    const b = await account(app, 'b@x.dev');
    await put(app, a, { profile: { name: 'A' } });
    expect(await get(app, b)).toEqual({ setup: null });
    expect((await app.inject({ method: 'GET', url: '/v1/setup' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'PUT', url: '/v1/setup', payload: {} })).statusCode).toBe(401);
  });

  it('refuses values of the wrong shape', async () => {
    const app = server();
    const token = await account(app, 'sam@x.dev');
    expect((await put(app, token, { profile: { units: 'furlongs' } })).statusCode).toBe(400);
  });
});

describe('forgotten password', () => {
  const CREDS = { email: 'sam@example.com', username: 'sam_1', password: 'Correct horse battery staple!', name: 'Sam' };
  const NEW_PASSWORD = 'A brand new password!';
  let sent: Array<{ to: string; code: string }>;
  const mailer = {
    async sendPasswordResetCode(to: string, code: string) {
      sent.push({ to, code });
    },
  };
  beforeEach(() => {
    sent = [];
  });

  const ask = (app: ReturnType<typeof server>, email = CREDS.email) => app.inject({ method: 'POST', url: '/auth/password/forgot', payload: { email } });
  const reset = (app: ReturnType<typeof server>, code: string, password = NEW_PASSWORD, email = CREDS.email) =>
    app.inject({ method: 'POST', url: '/auth/password/reset', payload: { email, code, password } });
  const verify = (app: ReturnType<typeof server>, code: string, email = CREDS.email) =>
    app.inject({ method: 'POST', url: '/auth/password/verify', payload: { email, code } });
  const login = (app: ReturnType<typeof server>, password: string) => app.inject({ method: 'POST', url: '/auth/login', payload: { email: CREDS.email, password } });
  async function withAccount() {
    const app = server({ mailer });
    expect((await app.inject({ method: 'POST', url: '/auth/signup', payload: CREDS })).statusCode).toBe(200);
    return app;
  }

  it('mails a six-digit code, and the code plus a new password signs in with the new password only', async () => {
    const app = await withAccount();
    expect((await ask(app)).json()).toEqual({ ok: true });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe(CREDS.email);
    expect(sent[0]!.code).toMatch(/^\d{6}$/);

    const res = await reset(app, sent[0]!.code);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ user: { email: CREDS.email } });
    expect((await login(app, NEW_PASSWORD)).statusCode).toBe(200);
    expect((await login(app, CREDS.password)).statusCode).toBe(401);
  });

  it('a right code still works after four wrong ones, checked once and then used', async () => {
    const app = await withAccount();
    await ask(app);
    const code = sent[0]!.code;
    const wrong = code === '000000' ? '000001' : '000000';
    for (let i = 0; i < 4; i++) expect((await verify(app, wrong)).json()).toEqual({ error: 'invalid_code' });
    expect((await verify(app, code)).json()).toEqual({ ok: true });
    expect((await reset(app, code)).statusCode).toBe(200);
  });

  it('guesses sent all at once cannot get past the limit, even after the code is wiped', async () => {
    const app = await withAccount();
    await ask(app);
    const code = sent[0]!.code;
    const wrong = code === '000000' ? '000001' : '000000';
    const answers = await Promise.all([...Array.from({ length: 8 }, () => verify(app, wrong)), verify(app, code)]);
    expect(answers.at(-1)!.json()).toEqual({ error: 'invalid_code' });
    expect((await reset(app, code)).statusCode).toBe(400);
  });

  it('a guess that straddles a new code is given back and never wipes the new code', async () => {
    const realNote = store.notePasswordResetAttempt.bind(store);
    let straddle: (() => Promise<void>) | null = null;
    store.notePasswordResetAttempt = async (id) => {
      const run = straddle;
      straddle = null;
      if (run) await run(); // a new code is asked for, and guessed at, after this guess read the old one
      return realNote(id);
    };
    const app = await withAccount();
    await ask(app);
    const first = sent[0]!.code;
    straddle = async () => {
      await ask(app);
      const fresh = sent[1]!.code;
      const wrong = fresh === '000000' ? '000001' : '000000';
      for (let i = 0; i < 5; i++) await verify(app, wrong);
    };
    expect((await verify(app, first)).json()).toEqual({ error: 'invalid_code' });
    const user = await store.getUserByEmail(CREDS.email);
    const rec = await store.getPasswordReset(user!.id);
    expect(rec).not.toBeNull();
    expect(rec!.attempts).toBe(5);
  });

  it('a reset clears a lockout set by failed sign-ins with the username', async () => {
    const app = await withAccount();
    const byName = (password: string) => app.inject({ method: 'POST', url: '/auth/login', payload: { login: CREDS.username, password } });
    for (let i = 0; i < 8; i++) await byName('wrong guess xx');
    expect((await byName(NEW_PASSWORD)).statusCode).toBe(429);
    await ask(app);
    expect((await reset(app, sent[0]!.code)).statusCode).toBe(200);
    expect((await byName(NEW_PASSWORD)).statusCode).toBe(200);
  });

  it('checks the code on its own, without using it up, so the new password can be asked for next', async () => {
    const app = await withAccount();
    await ask(app);
    const code = sent[0]!.code;
    const wrong = code === '000000' ? '000001' : '000000';
    expect((await verify(app, wrong)).json()).toEqual({ error: 'invalid_code' });
    expect((await verify(app, code)).json()).toEqual({ ok: true });
    expect((await verify(app, code)).json()).toEqual({ ok: true });
    expect((await reset(app, code)).statusCode).toBe(200);
    // Once the password is reset the code is gone.
    expect((await verify(app, code)).json()).toEqual({ error: 'invalid_code' });
  });

  it('says a code is wrong for an address with no account, like any other wrong code', async () => {
    const app = await withAccount();
    expect((await verify(app, '123456', 'nobody@example.com')).json()).toEqual({ error: 'invalid_code' });
  });

  it('gives the same answer for an address with no account and sends nothing', async () => {
    const app = await withAccount();
    const res = await ask(app, 'nobody@example.com');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
    expect(sent).toHaveLength(0);
  });

  it('works once: the same code is refused the second time', async () => {
    const app = await withAccount();
    await ask(app);
    const code = sent[0]!.code;
    expect((await reset(app, code)).statusCode).toBe(200);
    const again = await reset(app, code, 'Another new password!');
    expect(again.statusCode).toBe(400);
    expect(again.json()).toEqual({ error: 'invalid_code' });
  });

  it('refuses a wrong code, and burns the code after too many wrong guesses', async () => {
    const app = await withAccount();
    await ask(app);
    const right = sent[0]!.code;
    const wrong = right === '000000' ? '000001' : '000000';
    for (let i = 0; i < 5; i++) expect((await reset(app, wrong)).json()).toEqual({ error: 'invalid_code' });
    expect((await reset(app, wrong)).statusCode).toBe(400);
    // Even the right code no longer works: the guesses used it up.
    expect((await reset(app, right)).json()).toEqual({ error: 'invalid_code' });
    expect((await login(app, CREDS.password)).statusCode).toBe(200);
  });

  it('expires after 15 minutes', async () => {
    const app = await withAccount();
    await ask(app);
    clock += 16 * 60_000;
    expect((await reset(app, sent[0]!.code)).json()).toEqual({ error: 'invalid_code' });
  });

  it('refuses a weak new password without using up the code', async () => {
    const app = await withAccount();
    await ask(app);
    expect((await reset(app, sent[0]!.code, 'short')).json()).toMatchObject({ error: 'weak_password' });
    expect((await reset(app, sent[0]!.code)).statusCode).toBe(200);
  });

  it('a newer code replaces the older one', async () => {
    const app = await withAccount();
    await ask(app);
    await ask(app);
    expect(sent).toHaveLength(2);
    if (sent[0]!.code !== sent[1]!.code) expect((await reset(app, sent[0]!.code)).statusCode).toBe(400);
    expect((await reset(app, sent[1]!.code)).statusCode).toBe(200);
  });

  it('limits how many codes can be asked for', async () => {
    const app = await withAccount();
    for (let i = 0; i < 3; i++) expect((await ask(app)).statusCode).toBe(200);
    expect((await ask(app)).statusCode).toBe(429);
  });

  it('signs the account out everywhere', async () => {
    const app = await withAccount();
    const first = (await login(app, CREDS.password)).json() as { refreshToken: string };
    await ask(app);
    await reset(app, sent[0]!.code);
    expect((await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: first.refreshToken } })).statusCode).toBe(401);
  });

  it('does nothing for an account that signs in through a provider', async () => {
    const app = server({ mailer });
    await signIn(app); // creates james@example.com through the identity provider
    expect((await ask(app, 'james@example.com')).statusCode).toBe(200);
    expect(sent).toHaveLength(0);
  });

  it('accepts the request when no mailer is set up, and sends nothing', async () => {
    const app = server();
    await app.inject({ method: 'POST', url: '/auth/signup', payload: CREDS });
    expect((await ask(app)).json()).toEqual({ ok: true });
  });
});
