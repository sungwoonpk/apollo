/**
 * The rule for a new password: at least 10 characters, with an uppercase letter
 * and a special character. The sign-up form and the server both use this, so
 * they cannot disagree. Sign-in never checks it, so older accounts still open.
 */
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 200;

/** Passwords that lead every stuffing list, compared without case or punctuation. */
const COMMON = new Set([
  'password', 'password1', 'password12', 'password123', 'password1234', '1234567890',
  'qwerty1234', 'qwertyuiop', 'iloveyou123', 'admin12345', 'letmein123', 'welcome123', 'apollo1234',
]);

export type PasswordProblem = 'rule' | 'tooLong' | 'common';

export function passwordProblem(password: string): PasswordProblem | null {
  if (password.length > PASSWORD_MAX_LENGTH) return 'tooLong';
  const hasUppercase = /\p{Lu}/u.test(password);
  const hasSpecial = /[^\p{L}\p{N}\s]/u.test(password);
  if (password.length < PASSWORD_MIN_LENGTH || !hasUppercase || !hasSpecial) return 'rule';
  if (COMMON.has(password.toLowerCase().replace(/[^a-z0-9]/g, ''))) return 'common';
  return null;
}
