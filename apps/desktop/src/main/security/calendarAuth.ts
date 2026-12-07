import { type Repos } from '../db/repos/index';
import { refreshAccessToken, runOAuthFlow, type OAuthTokens } from './oauthGoogle';
import { type SecretCodec } from './secrets';

/**
 * I7.1 Google Calendar grant: requested only when the user connects, with its
 * own account row and ciphertext so Gmail is untouched. Tokens never leave the
 * main process.
 */
export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar';

const PROVIDER = 'google-calendar';
const TOKEN_KEY = 'oauth.gcal.tokens';
const REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke';

export interface CalendarAuthDeps {
  repos: Repos;
  codec: SecretCodec;
  clientId: () => string | null;
  clientSecret: () => string | null;
  fetchFn?: typeof fetch;
  openExternal?: (url: string) => void;
  now?: () => number;
  log?: (msg: string) => void;
}

export function createCalendarAuth(deps: CalendarAuthDeps) {
  const fetchFn = deps.fetchFn ?? fetch;
  const now = deps.now ?? Date.now;
  let reauthNeeded = false;

  function load(): OAuthTokens | null {
    const account = deps.repos.oauth.get(PROVIDER);
    const cipher = account ? deps.repos.settings.get(account.tokenRef) : null;
    if (!cipher) return null;
    try {
      return JSON.parse(deps.codec.decrypt(cipher)) as OAuthTokens;
    } catch {
      return null;
    }
  }

  function save(tokens: OAuthTokens): void {
    deps.repos.settings.set(TOKEN_KEY, deps.codec.encrypt(JSON.stringify(tokens)));
    deps.repos.oauth.upsert({ provider: PROVIDER, address: null, tokenRef: TOKEN_KEY });
  }

  const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

  return {
    isConnected: (): boolean => load() !== null,
    needsReauth: (): boolean => reauthNeeded,

    /** Runs the consent flow in the system browser. */
    async connect(): Promise<boolean> {
      const clientId = deps.clientId();
      const clientSecret = deps.clientSecret();
      if (!clientId || !clientSecret || !deps.codec.available()) return false;
      try {
        const tokens = await runOAuthFlow({
          clientId, clientSecret, scopes: [CALENDAR_SCOPE], fetchFn, openExternal: deps.openExternal,
        });
        // Google lets the user grant less than was asked for.
        if (!tokens.scope.split(' ').includes(CALENDAR_SCOPE) || !tokens.refreshToken) return false;
        save(tokens);
        reauthNeeded = false;
        return true;
      } catch (e) {
        deps.log?.(`calendar oauth failed: ${message(e)}`);
        return false;
      }
    },

    async getAccessToken(): Promise<string | null> {
      const tokens = load();
      if (!tokens) return null;
      if (tokens.expiresAt > now() + 60_000) return tokens.accessToken;
      const clientId = deps.clientId();
      const clientSecret = deps.clientSecret();
      if (!clientId || !clientSecret) return null;
      try {
        const fresh = await refreshAccessToken(fetchFn, { clientId, clientSecret }, tokens.refreshToken);
        save({ ...tokens, ...fresh });
        reauthNeeded = false;
        return fresh.accessToken;
      } catch (e) {
        deps.log?.(`calendar token refresh failed: ${message(e)}`);
        if (/invalid_grant|\b401\b/.test(message(e))) reauthNeeded = true;
        return null;
      }
    },

    /** Forgets the grant locally first, so a failed request cannot leave it in use. */
    async revoke(): Promise<void> {
      const tokens = load();
      deps.repos.settings.delete(TOKEN_KEY);
      deps.repos.oauth.remove(PROVIDER);
      reauthNeeded = false;
      if (!tokens) return;
      try {
        await fetchFn(REVOKE_ENDPOINT, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ token: tokens.refreshToken }).toString(),
        });
      } catch (e) {
        deps.log?.(`calendar revoke failed: ${message(e)}`);
      }
    },
  };
}

export type CalendarAuth = ReturnType<typeof createCalendarAuth>;
