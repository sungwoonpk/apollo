import { DEV_ADMIN } from '@apollo/shared';

type SignIn = (email: string, password: string, opts?: { signUp?: boolean; name?: string; username?: string }) => Promise<{ ok: boolean; error?: string }>;

/**
 * Signs in to the account made for working on Apollo, making it the first time.
 * Only for apps run from source: the caller passes whether this is one, and an
 * installed app gets a plain refusal.
 */
export async function signInDevAdmin(signIn: SignIn, runningFromSource: boolean): Promise<{ ok: boolean; error?: string }> {
  if (!runningFromSource) return { ok: false, error: 'invalidCredentials' };
  const first = await signIn(DEV_ADMIN.email, DEV_ADMIN.password);
  if (first.ok || first.error !== 'invalidCredentials') return first;
  return signIn(DEV_ADMIN.email, DEV_ADMIN.password, { signUp: true, name: DEV_ADMIN.name, username: DEV_ADMIN.username });
}

/** True for a server on this computer: the admin shortcut makes an account with a password that is in the source, so it must never reach a shared server. */
export function isLocalBackend(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^\[|\]$/g, '');
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return false;
  }
}
