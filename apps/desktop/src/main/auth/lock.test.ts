import { describe, expect, it } from 'vitest';
import { isLocked } from './lock';

const base = { accounts: true, restoreDone: true, exempt: false, status: 'signedOut' as const };

describe('isLocked', () => {
  it('is locked when signed out or signing in', () => {
    expect(isLocked(base)).toBe(true);
    expect(isLocked({ ...base, status: 'signingIn' })).toBe(true);
  });
  it('is open once signed in', () => {
    expect(isLocked({ ...base, status: 'signedIn' })).toBe(false);
  });
  it('is open without an account service, before the saved session is read, and in screenshot runs', () => {
    expect(isLocked({ ...base, accounts: false })).toBe(false);
    expect(isLocked({ ...base, restoreDone: false })).toBe(false);
    expect(isLocked({ ...base, exempt: true })).toBe(false);
  });
});
