import { describe, expect, it } from 'vitest';
import { passwordProblem } from './password';

describe('password rule', () => {
  it('accepts 10 characters with an uppercase letter and a special character', () => {
    expect(passwordProblem('Abcdefgh1!')).toBeNull();
    expect(passwordProblem('Apollo demo!')).toBeNull();
  });

  it('refuses anything shorter, without an uppercase letter or without a special character', () => {
    expect(passwordProblem('Abcdefg1!')).toBe('rule');
    expect(passwordProblem('abcdefgh1!')).toBe('rule');
    expect(passwordProblem('Abcdefgh12')).toBe('rule');
  });

  it('does not count a space as the special character', () => {
    expect(passwordProblem('Abcdefgh ij')).toBe('rule');
  });

  it('refuses common passwords dressed up to pass', () => {
    expect(passwordProblem('Password123!')).toBe('common');
  });

  it('refuses an absurdly long one', () => {
    expect(passwordProblem(`A!${'x'.repeat(200)}`)).toBe('tooLong');
  });
});
