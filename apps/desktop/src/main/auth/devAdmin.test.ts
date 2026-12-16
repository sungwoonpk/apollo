import { describe, expect, it, vi } from 'vitest';
import { DEV_ADMIN, isDevAdminLogin } from '@apollo/shared';
import { signInDevAdmin } from './devAdmin';

describe('dev admin sign-in', () => {
  it('knows the shortcut', () => {
    expect(isDevAdminLogin('admin', 'admin')).toBe(true);
    expect(isDevAdminLogin(' Admin ', 'admin')).toBe(true);
    expect(isDevAdminLogin('admin', 'Admin')).toBe(false);
    expect(isDevAdminLogin('admin@apollo.dev', 'admin')).toBe(false);
  });
  it('signs in when the account exists', async () => {
    const signIn = vi.fn().mockResolvedValue({ ok: true });
    expect(await signInDevAdmin(signIn, true)).toEqual({ ok: true });
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(signIn).toHaveBeenCalledWith(DEV_ADMIN.email, DEV_ADMIN.password);
  });
  it('makes the account the first time', async () => {
    const signIn = vi.fn().mockResolvedValueOnce({ ok: false, error: 'invalidCredentials' }).mockResolvedValueOnce({ ok: true });
    expect(await signInDevAdmin(signIn, true)).toEqual({ ok: true });
    expect(signIn).toHaveBeenLastCalledWith(DEV_ADMIN.email, DEV_ADMIN.password, { signUp: true, name: DEV_ADMIN.name, username: DEV_ADMIN.username });
  });
  it('does not make an account when the failure is something else', async () => {
    const signIn = vi.fn().mockResolvedValue({ ok: false, error: 'network' });
    expect(await signInDevAdmin(signIn, true)).toEqual({ ok: false, error: 'network' });
    expect(signIn).toHaveBeenCalledTimes(1);
  });
  it('does nothing in an installed app', async () => {
    const signIn = vi.fn();
    expect(await signInDevAdmin(signIn, false)).toEqual({ ok: false, error: 'invalidCredentials' });
    expect(signIn).not.toHaveBeenCalled();
  });
});
