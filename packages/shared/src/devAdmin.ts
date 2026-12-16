/**
 * A sign-in shortcut for working on Apollo: typing `admin` and `admin` in the
 * sign-in form signs in to a local account made for it. It works only when the
 * app runs from source (`pnpm dev`, demo mode); an installed app ignores it,
 * both in the form and in the main process.
 */
export const DEV_ADMIN = {
  /** What is typed in the email and password boxes. */
  login: 'admin',
  /** The account that actually signs in; it is made the first time. */
  email: 'admin@apollo.dev',
  // Not `admin` itself: that name is kept for Apollo and nobody can sign up with it.
  username: 'apollo_dev',
  password: 'Admin-dev-login-2026!',
  name: 'Admin',
} as const;

/** True when the form holds the shortcut: `admin` for both the email and the password. */
export function isDevAdminLogin(email: string, password: string): boolean {
  return email.trim().toLowerCase() === DEV_ADMIN.login && password === DEV_ADMIN.login;
}
