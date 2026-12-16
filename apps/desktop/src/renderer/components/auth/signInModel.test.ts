import { describe, expect, it } from 'vitest';
import { STRINGS } from '@apollo/shared';
import { canSubmit, clearCodeBox, codeBoxes, EMPTY_FORM, errorMessage, fillCode, forSubmit, validate, type FormValues } from './signInModel';

const filled: FormValues = { email: 'sam@example.com', username: 'sam_1', password: 'A good long password!', name: 'Sam', code: '123456', confirm: 'A good long password!' };

describe('L1.4 sign-in form validation', () => {
  it('accepts a well-formed submission in both modes', () => {
    expect(validate(filled, 'signIn')).toEqual({});
    expect(validate(filled, 'signUp')).toEqual({});
  });

  it('rejects malformed emails when creating an account or asking for a code', () => {
    for (const email of ['', 'nope', 'a@b', 'a b@example.com', '@example.com', 'a@d.sda']) {
      expect(validate({ ...filled, email }, 'signUp').email).toBeTruthy();
      expect(validate({ ...filled, email }, 'forgot').email).toBeTruthy();
    }
  });

  it('signs in with an email or a username, and only checks the shape of something with an @', () => {
    for (const login of ['sam_1', 'Sam', 'sam@example.com', '  sam_1  ']) expect(validate({ ...filled, email: login }, 'signIn')).toEqual({});
    expect(validate({ ...filled, email: '' }, 'signIn').email).toBeTruthy();
    for (const login of ['a@b', 'a b@example.com', '@example.com', 'a@d.sda']) expect(validate({ ...filled, email: login }, 'signIn').email).toBeTruthy();
  });

  it('asks for a username of 3 to 20 letters, numbers or underscores when creating an account', () => {
    for (const username of ['', 'ab', 'x'.repeat(21), 'has space', 'a@b', 'sam.lee']) {
      expect(validate({ ...filled, username }, 'signUp').username, username).toBeTruthy();
    }
    expect(validate({ ...filled, username: ' Sam_1 ' }, 'signUp').username).toBeUndefined();
    // A name kept for Apollo reads as already in use.
    expect(validate({ ...filled, username: 'Admin' }, 'signUp').username).toBe(STRINGS.settings.account.errUsernameTaken);
    // Signing in does not ask for one: the login box takes it.
    expect(validate({ ...filled, username: '' }, 'signIn')).toEqual({});
  });

  it('requires a password in both modes', () => {
    expect(validate({ ...filled, password: '' }, 'signIn').password).toBeTruthy();
    expect(validate({ ...filled, password: '' }, 'signUp').password).toBeTruthy();
  });

  it('applies the password rule only when creating an account', () => {
    // An existing account may predate the rule; enforcing it at sign-in would
    // lock those users out of their own data.
    const short = { ...filled, password: 'short' };
    expect(validate(short, 'signIn').password).toBeUndefined();
    expect(validate(short, 'signUp').password).toBeTruthy();
  });

  it('tolerates surrounding whitespace on the email', () => {
    expect(validate({ ...filled, email: '  sam@example.com  ' }, 'signIn')).toEqual({});
  });
});

describe('forgotten password forms', () => {
  it('asks only for a valid email when requesting a code', () => {
    expect(validate({ ...EMPTY_FORM, email: 'sam@example.com' }, 'forgot')).toEqual({});
    expect(validate(EMPTY_FORM, 'forgot').email).toBeTruthy();
    expect(validate(EMPTY_FORM, 'forgot').password).toBeUndefined();
  });

  it('needs a six digit code on the code screen', () => {
    expect(validate(filled, 'code')).toEqual({});
    for (const code of ['', '12345', '1234567', 'abcdef', '12 456']) {
      expect(validate({ ...filled, code }, 'code').code).toBeTruthy();
    }
    // That screen does not ask for a password.
    expect(validate({ ...filled, password: '', confirm: '' }, 'code')).toEqual({});
  });

  it('needs a password that meets the rule, typed twice the same, on the reset screen', () => {
    expect(validate(filled, 'reset')).toEqual({});
    expect(validate({ ...filled, password: 'short', confirm: 'short' }, 'reset').password).toBeTruthy();
    expect(validate({ ...filled, confirm: 'A good long password?' }, 'reset').confirm).toBeTruthy();
    expect(validate({ ...filled, confirm: '' }, 'reset').confirm).toBeTruthy();
    // Only the reset screen has a second box.
    expect(validate({ ...filled, confirm: '' }, 'signUp')).toEqual({});
  });

  it('trims the code for submission and maps a wrong code to its own message', () => {
    expect(forSubmit({ ...filled, code: ' 123456 ' }).code).toBe('123456');
    expect(errorMessage('invalidCode')).not.toBe(errorMessage('somethingElse'));
  });
});

describe('L1.4 submit gating', () => {
  it('blocks an empty form and unblocks a valid one', () => {
    expect(canSubmit(EMPTY_FORM, 'signIn', false)).toBe(false);
    expect(canSubmit(filled, 'signIn', false)).toBe(true);
  });

  it('blocks while a request is in flight, so one Enter cannot fire twice', () => {
    expect(canSubmit(filled, 'signIn', true)).toBe(false);
  });
});

describe('L1.4 submission shaping', () => {
  it('trims the email and the name but never the password', () => {
    const out = forSubmit({ email: '  Sam@Example.com ', username: '  Sam_1 ', password: '  pad  ded  ', name: '  Sam  ', code: '', confirm: '' });
    expect(out.email).toBe('Sam@Example.com');
    expect(out.name).toBe('Sam');
    // A username is kept in lower case, the way the service stores it.
    expect(out.username).toBe('sam_1');
    // Leading/trailing spaces are legitimate password characters; trimming them
    // would silently change what the user typed and break their login.
    expect(out.password).toBe('  pad  ded  ');
  });
});

describe('L1.4 error copy', () => {
  it('maps each known code to specific copy', () => {
    const codes = ['invalidCredentials', 'emailTaken', 'usernameTaken', 'weakPassword', 'tooManyAttempts', 'network', 'busy'];
    const messages = codes.map(errorMessage);
    expect(new Set(messages).size).toBe(codes.length); // all distinct
    for (const m of messages) expect(m.length).toBeGreaterThan(0);
  });

  it('falls back to generic copy rather than leaking a raw code', () => {
    const msg = errorMessage('some_unmapped_backend_code');
    expect(msg).not.toContain('some_unmapped_backend_code');
    expect(msg).toBe(errorMessage(undefined));
  });

  it('never tells the user whether the account exists', () => {
    // Mirrors the backend property: wrong password and unknown account are one
    // message. Copy that said "no such account" would undo it client-side.
    const msg = errorMessage('invalidCredentials').toLowerCase();
    expect(msg).not.toMatch(/no such|not found|does not exist|unregistered/);
  });
});

describe('code boxes', () => {
  it('fills from a box and moves on', () => {
    expect(fillCode('', 0, '1')).toEqual({ code: '1', next: 1 });
    expect(fillCode('12', 2, '3')).toEqual({ code: '123', next: 3 });
  });
  it('spreads a pasted code over the boxes and ignores what is not a digit', () => {
    expect(fillCode('', 0, '12 34-56')).toEqual({ code: '123456', next: 5 });
    expect(fillCode('', 3, '987654')).toEqual({ code: '   987', next: 5 });
  });
  it('keeps the other digits in place when one box is emptied', () => {
    expect(clearCodeBox('123456', 1)).toBe('1 3456');
    expect(codeBoxes('1 3456')).toEqual(['1', '', '3', '4', '5', '6']);
    expect(clearCodeBox('123', 2)).toBe('12');
  });
  it('a code with an empty box is not complete', () => {
    expect(validate({ ...EMPTY_FORM, code: '1 3456' }, 'code').code).toBeTruthy();
    expect(validate({ ...EMPTY_FORM, code: '123456' }, 'code').code).toBeUndefined();
  });
});
