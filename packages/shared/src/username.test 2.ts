import { describe, expect, it } from 'vitest';
import { isValidUsername, looksLikeEmail, normalizeUsername, usernameSchema } from './username';

describe('username', () => {
  it('takes 3 to 20 letters, numbers and underscores, in any case', () => {
    for (const ok of ['abc', 'Park', 'sam_1', 'a'.repeat(20), '  Sam  ']) expect(isValidUsername(ok)).toBe(true);
  });
  it('turns away short, long and odd names', () => {
    for (const bad of ['', 'ab', 'a'.repeat(21), 'sam!', 'a b c', 'sam@home', 'sam.lee', 'sam-lee', '이름이름']) expect(isValidUsername(bad)).toBe(false);
  });
  it('keeps a name in lower case and trimmed', () => {
    expect(normalizeUsername('  Park_S ')).toBe('park_s');
  });
  it('tells an email from a username by the @', () => {
    expect(looksLikeEmail('sam@example.com')).toBe(true);
    expect(looksLikeEmail('sam_1')).toBe(false);
  });
  it('works as a request schema', () => {
    expect(usernameSchema.safeParse(' Sam_1 ').success).toBe(true);
    expect(usernameSchema.safeParse('no').success).toBe(false);
  });
});
