import { describe, expect, it } from 'vitest';
import { isPlausibleEmail } from './email';

describe('isPlausibleEmail', () => {
  it.each(['name@school.edu', 'me@mail.co.kr', 'first.last+tag@example.com', 'a@b.io', ' padded@example.org '])('accepts %s', (e) => {
    expect(isPlausibleEmail(e)).toBe(true);
  });

  it.each([
    'a@d.sda',            // not a real ending
    'a@localhost',        // no dot
    'a@@b.com',
    'a b@example.com',
    '.a@example.com',
    'a..b@example.com',
    'a@-example.com',
    'a@example..com',
    '@example.com',
    'a@example.c',
    '',
    `${'x'.repeat(65)}@example.com`,
  ])('rejects %s', (e) => {
    expect(isPlausibleEmail(e)).toBe(false);
  });
});
