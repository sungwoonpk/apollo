import { accountSetupSchema, defaultSettings, isReservedUsername, pickAccountSetup, type AccountSetup } from '@apollo/shared';

/**
 * Demo mode's account service: sign-up, sign-in and saved settings, held in
 * memory and gone when the app quits. It lets the whole flow be tried with no
 * server and no network. One account already exists with a finished setup, to
 * show what signing in on a second computer looks like.
 */
export const DEMO_ACCOUNT = { email: 'demo@apollo.app', username: 'alex', password: 'Apollo demo!' };
/** In demo mode no mail is sent; every reset uses this fixed code. */
export const DEMO_RESET_CODE = '123456';

interface Account {
  id: string;
  name: string;
  email: string;
  username: string;
  password: string;
  setup: AccountSetup | null;
}

export function createDemoAccountFetch(): typeof fetch {
  const accounts = new Map<string, Account>();
  const sessions = new Map<string, Account>(); // token → account

  const base = defaultSettings();
  accounts.set(DEMO_ACCOUNT.email, {
    id: 'demo_1',
    name: 'Alex',
    ...DEMO_ACCOUNT,
    setup: pickAccountSetup({
      ...base,
      profile: { ...base.profile, name: 'Alex', homePlace: { label: 'Columbus, Ohio, United States', lat: 39.96, lon: -83, tz: 'America/New_York' } },
    }),
  });

  function session(a: Account): Response {
    const token = `demo-token-${sessions.size + 1}`;
    sessions.set(token, a);
    return json({ accessToken: token, refreshToken: token, expiresIn: 3600, user: { id: a.id, name: a.name, email: a.email, username: a.username, plan: 'free' } });
  }

  return async (input, init) => {
    const path = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url).pathname;
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, string>) : {};
    const bearer = new Headers(init?.headers).get('authorization')?.replace('Bearer ', '') ?? '';
    const email = (body['email'] ?? '').trim().toLowerCase();
    const byUsername = (name: string): Account | undefined => [...accounts.values()].find((x) => x.username === name.trim().toLowerCase());

    if (path === '/auth/signup') {
      const username = (body['username'] ?? '').trim().toLowerCase();
      if (accounts.has(email)) return json({ error: 'signup_failed' }, 409);
      if (isReservedUsername(username) || byUsername(username)) return json({ error: 'username_taken' }, 409);
      const a: Account = { id: `demo_${accounts.size + 1}`, name: body['name'] || username, email, username, password: body['password'] ?? '', setup: null };
      accounts.set(email, a);
      return session(a);
    }
    if (path === '/auth/login') {
      // The email or the username, like the real service.
      const typed = (body['login'] ?? body['email'] ?? '').trim().toLowerCase();
      const a = typed.includes('@') ? accounts.get(typed) : byUsername(typed);
      return a && a.password === body['password'] ? session(a) : json({ error: 'invalid_credentials' }, 401);
    }
    if (path === '/auth/password/forgot') return json({ ok: true });
    if (path === '/auth/password/verify') {
      return accounts.has(email) && body['code'] === DEMO_RESET_CODE ? json({ ok: true }) : json({ error: 'invalid_code' }, 400);
    }
    if (path === '/auth/password/reset') {
      const a = accounts.get(email);
      if (!a || body['code'] !== DEMO_RESET_CODE) return json({ error: 'invalid_code' }, 400);
      a.password = body['password'] ?? a.password;
      return session(a);
    }
    if (path === '/auth/refresh') {
      const a = sessions.get(body['refreshToken'] ?? '');
      return a ? session(a) : json({ error: 'invalid_grant' }, 401);
    }

    const account = sessions.get(bearer);
    if (!account) return json({ error: 'unauthorized' }, 401);
    if (path === '/auth/logout') return json({ ok: true });
    if (path === '/v1/setup') {
      if (init?.method === 'PUT') account.setup = accountSetupSchema.parse(body);
      return json(init?.method === 'PUT' ? { ok: true } : { setup: account.setup });
    }
    return json({ error: 'not_in_demo' }, 404);
  };
}

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
