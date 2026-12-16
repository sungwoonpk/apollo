import { isPlausibleEmail, isReservedUsername, isValidUsername, looksLikeEmail, normalizeUsername, passwordProblem, STRINGS } from '@apollo/shared';

/**
 * L1.4 sign-in form logic, kept pure so it is testable without a DOM (the
 * renderer suite has no jsdom; models are tested, components stay thin).
 *
 * Client-side validation exists to give fast feedback, never as the check that
 * matters, the backend re-validates everything and is the only authority on
 * whether an account exists or a password is correct.
 */
/**
 * Forgotten password is three screens: forgot (ask for a code by email), code
 * (type it in, it is checked on its own) and reset (choose the new password
 * twice, so a typing slip cannot lock the person out).
 */
export type FormMode = 'signIn' | 'signUp' | 'forgot' | 'code' | 'reset';

export interface FormValues {
  /** The email. When signing in it is the box for an email or a username. */
  email: string;
  username: string;
  password: string;
  name: string;
  code: string;
  /** The new password typed a second time. */
  confirm: string;
}

export interface FieldErrors {
  name?: string;
  username?: string;
  code?: string;
  email?: string;
  password?: string;
  confirm?: string;
}

export const EMPTY_FORM: FormValues = { email: '', username: '', password: '', name: '', code: '', confirm: '' };

/** The emailed code is six digits. */
export const CODE_LENGTH = 6;
const CODE_RE = /^\d{6}$/;

/** The six boxes of a code; an empty box inside the code is kept as a space so later digits keep their place. */
export function codeBoxes(code: string): string[] {
  return Array.from({ length: CODE_LENGTH }, (_, i) => (code[i] && code[i] !== ' ' ? code[i]! : ''));
}

function joinBoxes(boxes: string[]): string {
  return boxes.map((b) => b || ' ').join('').trimEnd();
}

/**
 * Puts typed or pasted digits into the code starting at one box, and says which
 * box gets the cursor next. Anything that is not a digit is ignored.
 */
export function fillCode(code: string, at: number, typed: string): { code: string; next: number } {
  const digits = typed.replace(/\D/g, '');
  if (!digits) return { code, next: at };
  const boxes = codeBoxes(code);
  let i = at;
  for (const d of digits) {
    if (i >= CODE_LENGTH) break;
    boxes[i] = d;
    i += 1;
  }
  return { code: joinBoxes(boxes), next: Math.min(i, CODE_LENGTH - 1) };
}

/** Empties one box. */
export function clearCodeBox(code: string, at: number): string {
  const boxes = codeBoxes(code);
  boxes[at] = '';
  return joinBoxes(boxes);
}

export function validate(values: FormValues, mode: FormMode): FieldErrors {
  const errors: FieldErrors = {};
  const a = STRINGS.settings.account;
  if (mode === 'signUp' && !values.name.trim()) errors.name = a.errNameRequired;
  if (mode === 'signUp' && !isValidUsername(values.username)) errors.username = a.errUsernameInvalid;
  else if (mode === 'signUp' && isReservedUsername(values.username)) errors.username = a.errUsernameTaken;
  if (mode === 'signIn') {
    // An email or a username: only something with an @ has to look like an email.
    const login = values.email.trim();
    if (!login) errors.email = a.errLoginRequired;
    else if (looksLikeEmail(login) && !isPlausibleEmail(login)) errors.email = a.errEmailInvalid;
  } else if (!isPlausibleEmail(values.email)) errors.email = a.errEmailInvalid;
  if (mode === 'forgot') return errors;
  if (mode === 'code') {
    if (!CODE_RE.test(values.code.trim())) errors.code = a.errCodeInvalid;
    return errors;
  }
  if (values.password.length === 0) errors.password = a.errPasswordRequired;
  // The rule is enforced whenever a password is being chosen. Applying it at
  // sign-in would lock out anyone whose existing password predates the rule.
  else if (mode === 'signUp' || mode === 'reset') {
    const problem = passwordProblem(values.password);
    if (problem) errors.password = problem === 'common' ? a.errPasswordCommon : a.errPasswordWeak;
  }
  if (mode === 'reset' && values.confirm !== values.password) errors.confirm = a.errPasswordMismatch;
  return errors;
}

export function canSubmit(values: FormValues, mode: FormMode, busy: boolean): boolean {
  return !busy && Object.keys(validate(values, mode)).length === 0;
}

/**
 * Maps a code from main to display copy. Unknown codes fall back to the generic
 * failure rather than surfacing a raw identifier.
 */
export function errorMessage(code: string | undefined): string {
  const a = STRINGS.settings.account;
  switch (code) {
    case 'invalidCredentials':
      return a.errInvalidCredentials;
    case 'emailTaken':
      return a.errEmailTaken;
    case 'usernameTaken':
      return a.errUsernameTaken;
    case 'weakPassword':
      return a.errPasswordWeak;
    case 'invalidCode':
      return a.errCodeWrong;
    case 'tooManyAttempts':
      return a.errTooManyAttempts;
    case 'network':
      return a.errNetwork;
    case 'busy':
      return a.errBusy;
    default:
      return a.errGeneric;
  }
}

/** Trimmed values for submission; the password is never trimmed. */
export function forSubmit(values: FormValues): { email: string; username: string; password: string; name: string; code: string } {
  return { email: values.email.trim(), username: normalizeUsername(values.username), password: values.password, name: values.name.trim(), code: values.code.trim() };
}
