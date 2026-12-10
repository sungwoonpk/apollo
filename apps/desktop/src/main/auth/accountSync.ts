import { z } from 'zod';
import { accountSetupSchema, applyAccountSetup, pickAccountSetup, type Settings } from '@apollo/shared';

/**
 * Keeps the personal settings the same wherever the user is signed in, so setup
 * happens once. On sign-in the account's saved setup wins; after that, changes
 * made here are sent up. The one exception: a change that never reached the
 * server (offline, quit too soon) is sent before anything is fetched, so it is
 * not overwritten by the older copy.
 */
export interface AccountSyncDeps {
  baseUrl: string;
  fetchFn: typeof fetch;
  getAccessToken: () => Promise<string | null>;
  settings: { get(): Settings; set(next: Settings): Settings };
  /** The account whose latest changes have not reached the server, kept across launches. */
  unsent: { get(): string | null; set(userId: string | null): void };
  /** The account had a setup and it is now in place here. */
  onRestored?: (wasOnboarded: boolean) => void;
  debounceMs?: number;
  log?: (msg: string) => void;
}

/** restored: the account's setup was applied. empty: it has none yet. sent: ours went up. */
export type SignInSync = 'restored' | 'empty' | 'sent' | 'failed';

const setupResponse = z.object({ setup: accountSetupSchema.nullable() });

export function createAccountSync(deps: AccountSyncDeps) {
  let current: { userId: string; result: Promise<SignInSync> } | null = null;
  /** Set once this session has matched itself with the account. Nothing is sent before that. */
  let matched: string | null = null;
  let lastSynced: string | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const local = (): string => JSON.stringify(pickAccountSetup(deps.settings.get()));

  async function request(method: 'GET' | 'PUT', body?: string): Promise<Response | null> {
    try {
      const token = await deps.getAccessToken();
      if (!token) return null;
      const res = await deps.fetchFn(`${deps.baseUrl}/v1/setup`, {
        method,
        headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
        ...(body ? { body } : {}),
      });
      if (!res.ok) deps.log?.(`account setup ${method} refused: ${res.status}`);
      return res.ok ? res : null;
    } catch (e) {
      deps.log?.(`account setup ${method} failed: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  }

  function cancelTimer(): void {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  async function send(): Promise<boolean> {
    const userId = matched;
    if (!userId) return false;
    const body = local();
    deps.unsent.set(userId);
    if (!(await request('PUT', body))) return false;
    lastSynced = body;
    // A change made while this was on the wire is still unsent.
    if (matched === userId && local() === body) deps.unsent.set(null);
    return true;
  }

  async function match(userId: string): Promise<SignInSync> {
    if (deps.unsent.get() === userId) {
      matched = userId;
      return (await send()) ? 'sent' : 'failed';
    }
    const res = await request('GET');
    const parsed = res ? setupResponse.safeParse(await res.json().catch(() => null)) : null;
    // Signing out or switching accounts while waiting makes the answer stale.
    if (!parsed?.success || current?.userId !== userId) return 'failed';
    matched = userId;
    // Whatever another account left unsent here must never be sent to this one.
    deps.unsent.set(null);
    const { setup } = parsed.data;
    if (!setup) {
      lastSynced = null;
      // An existing install signing in for the first time: its setup becomes the account's.
      if (deps.settings.get().onboarded) await send();
      return 'empty';
    }
    const wasOnboarded = deps.settings.get().onboarded;
    const next = applyAccountSetup(deps.settings.get(), setup);
    lastSynced = JSON.stringify(pickAccountSetup(next));
    deps.settings.set({ ...next, onboarded: true });
    deps.onRestored?.(wasOnboarded);
    return 'restored';
  }

  return {
    /** Call whenever the session is signed in; repeat calls for one account share the first result. */
    signedIn(userId: string): Promise<SignInSync> {
      if (current?.userId === userId) return current.result;
      matched = null;
      const result: Promise<SignInSync> = Promise.resolve()
        .then(() => match(userId))
        .then((outcome) => {
          // A failure is not remembered, so the next call tries again.
          if (outcome === 'failed' && current?.result === result) current = null;
          return outcome;
        });
      current = { userId, result };
      return result;
    },

    signedOut(): void {
      cancelTimer();
      current = null;
      matched = null;
      lastSynced = null;
    },

    /** Call after any settings change. Sends it, once things have been quiet for a moment. */
    changed(): void {
      // Half-finished first-run choices are not a setup another computer should skip to.
      if (!matched || !deps.settings.get().onboarded || local() === lastSynced) return;
      deps.unsent.set(matched);
      cancelTimer();
      timer = setTimeout(() => {
        timer = null;
        void send();
      }, deps.debounceMs ?? 2000);
    },

    /** Sends a waiting change now, before signing out. */
    async flush(): Promise<void> {
      if (!timer) return;
      cancelTimer();
      await send();
    },
  };
}

export type AccountSync = ReturnType<typeof createAccountSync>;
