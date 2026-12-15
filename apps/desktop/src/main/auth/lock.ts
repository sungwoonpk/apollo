/**
 * Whether the app is shut. With an account service, nothing opens and nothing
 * listens until someone has signed in; before the saved session has been
 * looked at (boot) it is not yet known, so nothing is locked yet.
 */
export function isLocked(s: { accounts: boolean; restoreDone: boolean; exempt: boolean; status: 'signedOut' | 'signingIn' | 'signedIn' }): boolean {
  return s.accounts && s.restoreDone && !s.exempt && s.status !== 'signedIn';
}
