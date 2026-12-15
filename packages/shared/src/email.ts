import { z } from 'zod';
import { KNOWN_TLDS } from './emailTlds';

const LOCAL_RE = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i;
const LABEL_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i;

/**
 * Whether an address could really receive mail: a sane name, a domain of
 * valid parts, and a last part that is a real top-level domain. So
 * "a@d.sda" is turned away while "name@school.edu" and "me@mail.co.kr" pass.
 * It cannot tell whether the mailbox exists. Only sending a code can.
 */
export function isPlausibleEmail(raw: string): boolean {
  const email = raw.trim();
  if (email.length === 0 || email.length > 254) return false;
  const at = email.lastIndexOf('@');
  if (at < 1 || email.indexOf('@') !== at) return false;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.length > 64 || !LOCAL_RE.test(local)) return false;
  const labels = domain.split('.');
  if (labels.length < 2 || !labels.every((l) => LABEL_RE.test(l))) return false;
  return KNOWN_TLDS.has((labels[labels.length - 1] as string).toLowerCase());
}

/** For request schemas: trimmed, at most 254 characters, and plausible. */
export const emailSchema = z.string().trim().max(254).refine(isPlausibleEmail, 'invalid email');
