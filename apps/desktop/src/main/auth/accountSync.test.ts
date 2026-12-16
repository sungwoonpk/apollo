import { describe, expect, it, vi } from 'vitest';
import { defaultSettings, type Settings } from '@apollo/shared';
import { createAccountSync } from './accountSync';
import { createDemoAccountFetch, DEMO_ACCOUNT } from './demoAccounts';
import { createSession } from './session';

/** One computer: its own settings and session, talking to a shared account service. */
function computer(server: typeof fetch, opts: { offline?: () => boolean } = {}) {
  let settings = defaultSettings();
  let token: string | null = null;
  let unsent: string | null = null;
  const restored = vi.fn();
  const fetchFn: typeof fetch = (input, init) => (opts.offline?.() ? Promise.reject(new Error('offline')) : server(input, init));
  const session = createSession({
    baseUrl: 'https://accounts.test',
    fetchFn,
    loadRefreshToken: () => token,
    saveRefreshToken: (t) => (token = t),
    runSignInFlow: () => Promise.reject(new Error('unused')),
    onChange: () => undefined,
  });
  const sync = createAccountSync({
    baseUrl: 'https://accounts.test',
    fetchFn,
    getAccessToken: () => session.getAccessToken(),
    settings: {
      get: () => settings,
      set: (next) => {
        settings = next;
        sync.changed();
        return next;
      },
    },
    unsent: { get: () => unsent, set: (v) => (unsent = v) },
    onRestored: restored,
    debounceMs: 0,
  });

  const change = (patch: (s: Settings) => Settings): void => {
    settings = patch(settings);
    sync.changed();
  };
  return {
    sync,
    restored,
    change,
    settings: () => settings,
    unsent: () => unsent,
    async signUp(email: string, name: string) {
      await session.signInWithPassword(email, 'a long enough password', { signUp: true, name, username: email.split('@')[0]!.replace(/[^a-z0-9_]/gi, '_') });
      return sync.signedIn(session.state().user!.id);
    },
    async signIn(email: string, password = 'a long enough password') {
      await session.signInWithPassword(email, password);
      return sync.signedIn(session.state().user!.id);
    },
    finishSetup: (name: string) => change((s) => ({ ...s, onboarded: true, profile: { ...s.profile, name }, wake: { ...s.wake, enabled: false } })),
  };
}

const settle = () => new Promise((r) => setTimeout(r, 20));

describe('setup follows the account', () => {
  it('set up once: signing in on a second computer goes straight in with the same choices', async () => {
    const server = createDemoAccountFetch();
    const laptop = computer(server);
    expect(await laptop.signUp('sam@example.com', 'Sam')).toBe('empty');
    laptop.finishSetup('Sam');
    await settle();

    const desktop = computer(server);
    expect(await desktop.signIn('sam@example.com')).toBe('restored');
    expect(desktop.settings()).toMatchObject({ onboarded: true, profile: { name: 'Sam' }, wake: { enabled: false } });
    expect(desktop.restored).toHaveBeenCalledWith(false);
  });

  it('sends later changes up', async () => {
    const server = createDemoAccountFetch();
    const laptop = computer(server);
    await laptop.signUp('sam@example.com', 'Sam');
    laptop.finishSetup('Sam');
    laptop.change((s) => ({ ...s, profile: { ...s.profile, units: 'metric' } }));
    await settle();

    const desktop = computer(server);
    await desktop.signIn('sam@example.com');
    expect(desktop.settings().profile.units).toBe('metric');
  });

  it('saves nothing until setup is finished, so another computer still asks', async () => {
    const server = createDemoAccountFetch();
    const laptop = computer(server);
    await laptop.signUp('sam@example.com', 'Sam');
    laptop.change((s) => ({ ...s, wake: { ...s.wake, enabled: false } }));
    await settle();
    expect(await computer(server).signIn('sam@example.com')).toBe('empty');
  });

  it('does not lose a change made offline', async () => {
    const server = createDemoAccountFetch();
    let offline = false;
    const laptop = computer(server, { offline: () => offline });
    await laptop.signUp('sam@example.com', 'Sam');
    laptop.finishSetup('Sam');
    await settle();

    offline = true;
    laptop.change((s) => ({ ...s, profile: { ...s.profile, name: 'Samantha' } }));
    await settle();
    expect(laptop.unsent()).not.toBeNull();

    offline = false;
    laptop.sync.signedOut();
    expect(await laptop.signIn('sam@example.com')).toBe('sent');
    expect(laptop.settings().profile.name).toBe('Samantha');
    const desktop = computer(server);
    await desktop.signIn('sam@example.com');
    expect(desktop.settings().profile.name).toBe('Samantha');
  });

  it('never sends one person’s unsent change to another account', async () => {
    const server = createDemoAccountFetch();
    let offline = false;
    const shared = computer(server, { offline: () => offline });
    await shared.signUp('sam@example.com', 'Sam');
    offline = true;
    shared.finishSetup('Sam');
    await settle();
    offline = false;
    shared.sync.signedOut();

    expect(await shared.signIn(DEMO_ACCOUNT.email, DEMO_ACCOUNT.password)).toBe('restored');
    expect(shared.settings().profile.name).toBe('Alex');
    expect(shared.unsent()).toBeNull();
  });

  it('demo sign-in works with the username, and a taken username is refused at sign-up', async () => {
    const server = createDemoAccountFetch();
    const c = computer(server);
    expect(await c.signIn(DEMO_ACCOUNT.username.toUpperCase(), DEMO_ACCOUNT.password)).toBe('restored');
    const post = (body: object): Promise<Response> => server('https://demo.invalid/auth/signup', { method: 'POST', body: JSON.stringify(body) });
    const taken = await post({ email: 'new@example.com', username: DEMO_ACCOUNT.username, password: 'a long enough password' });
    expect(taken.status).toBe(409);
    expect(await taken.json()).toEqual({ error: 'username_taken' });
  });

  it('answers repeat calls for one account with one result', async () => {
    const server = createDemoAccountFetch();
    const spy = vi.fn(server);
    const c = computer(spy);
    await c.signIn(DEMO_ACCOUNT.email, DEMO_ACCOUNT.password);
    const before = spy.mock.calls.length;
    await c.sync.signedIn('demo_1');
    expect(spy.mock.calls.length).toBe(before);
    expect(c.restored).toHaveBeenCalledTimes(1);
  });
});
