import { z } from 'zod';

/** A username is 3 to 20 letters, numbers or underscores. It is kept in lower case, so Park and park are the same name. */
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
const USERNAME_RE = /^[a-z0-9_]+$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Names that read as the company or its staff; nobody can take them, so no one is mistaken for Apollo. */
const RESERVED = new Set(['admin', 'administrator', 'root', 'apollo', 'support', 'help', 'staff', 'system', 'official', 'moderator', 'security', 'null', 'undefined']);
export function isReservedUsername(raw: string): boolean {
  return RESERVED.has(normalizeUsername(raw));
}

export function isValidUsername(raw: string): boolean {
  const name = normalizeUsername(raw);
  return name.length >= USERNAME_MIN && name.length <= USERNAME_MAX && USERNAME_RE.test(name);
}

/** What someone types to sign in: an email has an @ in it, a username never can. */
export function looksLikeEmail(login: string): boolean {
  return login.includes('@');
}

/** For request schemas: trimmed, 3 to 20 letters, numbers or underscores. */
export const usernameSchema = z.string().trim().max(USERNAME_MAX).refine(isValidUsername, 'invalid username');
